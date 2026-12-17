import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Printer, Save } from 'lucide-react'
import { api, json, useAuth } from '../auth'
import { Logo } from '../components'
import { contact } from '../data'
import { applicationLabels } from '../status'

type Candidate = {
  id: number; status: string; appliedAt: number; nationality: string; education: string; experience: string
  score: number | null; test: { done: boolean; correct: number; total: number; leftCount: number } | null; reason: string
}
type Data = {
  offer: { title: string; city: string; contract: string; sector: string; experience: string; description: string; company: string }
  dossier: Record<string, string>
  candidates: Candidate[]
}

const code = (i: number) => `C-${String(i + 1).padStart(2, '0')}`
const day = (iso: string) => iso.split('-').reverse().join('/')

export default function Dossier() {
  const { id } = useParams()
  const { me, loading } = useAuth()
  const [data, setData] = useState<Data>()
  const [form, setForm] = useState<Record<string, string>>({})
  const [reasons, setReasons] = useState<Record<number, string>>({})
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string }>()
  const admin = Boolean(me?.admin)

  useEffect(() => {
    if (!admin) return
    api<Data>(`/admin/offers/${id}/dossier`).then((d) => {
      setData(d)
      setForm(d.dossier)
      setReasons(Object.fromEntries(d.candidates.map((c) => [c.id, c.reason])))
    }, (e: Error) => setMessage({ ok: false, text: e.message }))
  }, [admin, id])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [dirty])

  if (loading) return <div className="section wrap" aria-busy="true">Chargement…</div>
  if (!me?.admin) return <Navigate to="/admin" replace />
  if (!data) return <div className="section wrap">{message ? <p className="alert" role="alert">{message.text}</p> : <p aria-busy="true">Chargement…</p>}</div>

  const set = (k: string) => (e: { target: { value: string } }) => { setForm({ ...form, [k]: e.target.value }); setDirty(true); setMessage(undefined) }
  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      await api(`/admin/offers/${id}/dossier`, json('PUT', { dossier: form, reasons }))
      setDirty(false)
      setMessage({ ok: true, text: 'Dossier enregistré.' })
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message })
    }
  }

  const all = data.candidates
  const nationals = all.filter((c) => c.nationality === 'Congolaise')
  const count = (value: string) => all.filter((c) => c.nationality === value).length
  const tested = nationals.filter((c) => c.test?.done).length
  const { offer } = data

  // Ce que l'équipe doit regarder avant de remettre le document.
  const warnings: string[] = []
  if (!all.length) warnings.push('Aucune candidature sur cette offre : le dossier ne démontre pas encore de recherche.')
  const kept = all.map((c, i) => [c, code(i)] as const).filter(([c]) => c.nationality === 'Congolaise' && ['entretien', 'retenue'].includes(c.status)).map(([, n]) => n)
  if (kept.length) warnings.push(`${kept.join(', ')} : candidat(s) congolais en entretien ou retenu(s). Le dossier ne peut pas conclure à une absence de compétence nationale sans s’en expliquer.`)
  const undecided = nationals.filter((c) => c.status === 'recue').length
  if (undecided) warnings.push(`${undecided} candidature(s) congolaise(s) encore au stade « reçue » : elles n’ont pas été évaluées.`)
  const unexplained = all.filter((c) => c.nationality === 'Congolaise' && c.status === 'refusee' && !reasons[c.id]?.trim()).length
  if (unexplained) warnings.push(`${unexplained} candidat(s) congolais non retenu(s) sans motif renseigné.`)
  const unknown = all.length - nationals.length - count('Autre')
  if (unknown) warnings.push(`${unknown} candidat(s) n’ont pas déclaré leur nationalité.`)
  const incomplete = nationals.filter((c) => c.score === null).length
  if (incomplete) warnings.push(`${incomplete} candidat(s) congolais au profil incomplet : contactez-les avant de conclure sur leurs compétences.`)
  if (!form.channels?.trim()) warnings.push('Les canaux de diffusion de l’offre ne sont pas renseignés.')
  if (!form.from || !form.to) warnings.push('La période de recherche n’est pas renseignée.')
  if (!form.conclusion?.trim()) warnings.push('La conclusion du consultant n’est pas rédigée.')

  return (
    <section className="section soft dossier-page">
      <div className="wrap dossier-layout">
        <form className="form panel no-print" onSubmit={save}>
          <Link className="dossier-back" to="/admin"><ArrowLeft size={18} /> Retour au back-office</Link>
          <h2>Préparer le dossier</h2>
          {warnings.length > 0 && (
            <div className="dossier-warn">
              <strong><AlertTriangle size={18} /> À vérifier avant de le remettre</strong>
              <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}
          <label>Référence du dossier<input value={form.reference ?? ''} maxLength={120} placeholder="PN-2026-001" onChange={set('reference')} /></label>
          <label>Début de la recherche<input type="date" value={form.from ?? ''} onChange={set('from')} /></label>
          <label>Fin de la recherche<input type="date" value={form.to ?? ''} onChange={set('to')} /></label>
          <label>Où l’offre a été diffusée, et quand<textarea rows={4} maxLength={2000} value={form.channels ?? ''} placeholder={'Site RH EXPERT, du …\nACPE, le …\nPresse, le …'} onChange={set('channels')} /></label>
          {all.length > 0 && <h3>Motif de la décision, par candidat</h3>}
          {all.map((c, i) => (
            <label key={c.id}>{code(i)} · {c.nationality || 'Nationalité non déclarée'} · {applicationLabels[c.status]}
              <textarea rows={2} maxLength={1000} value={reasons[c.id] ?? ''} placeholder="Ex. : ne maîtrise pas la soudure sous-marine, exigée pour le poste" onChange={(e) => { setReasons({ ...reasons, [c.id]: e.target.value }); setDirty(true); setMessage(undefined) }} />
            </label>
          ))}
          <label>Conclusion du consultant<textarea rows={6} maxLength={5000} value={form.conclusion ?? ''} onChange={set('conclusion')} /></label>
          <label>Nom du consultant signataire<input value={form.consultant ?? ''} maxLength={190} onChange={set('consultant')} /></label>
          {message && <p className={message.ok ? 'notice' : 'alert'} role="status">{message.text}</p>}
          <div className="actions">
            <button className="btn"><Save size={18} /> Enregistrer</button>
            <button type="button" className="btn btn-outline" onClick={() => window.print()}><Printer size={18} /> Imprimer ou enregistrer en PDF</button>
          </div>
        </form>

        <article className="dossier-doc" aria-label="Aperçu du dossier">
          <header>
            <Logo />
            <div>
              {form.reference && <p>Réf. {form.reference}</p>}
              <p>Édité le {new Date().toLocaleDateString('fr-FR')}</p>
            </div>
          </header>
          <h1>Dossier de recherche de compétences nationales</h1>
          <p className="dossier-sub">{offer.title} · {offer.company}</p>

          <h2>1. Le poste</h2>
          <dl>
            {[['Entreprise', offer.company], ['Poste', offer.title], ['Lieu', offer.city], ['Contrat', offer.contract], ['Secteur', offer.sector], ['Expérience demandée', offer.experience]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {offer.description && <p className="pre">{offer.description}</p>}

          <h2>2. La recherche menée</h2>
          {form.from && form.to && <p>Du {day(form.from)} au {day(form.to)}.</p>}
          <p className="pre">{form.channels || 'Canaux de diffusion non renseignés.'}</p>

          <h2>3. Les candidatures reçues</h2>
          <div className="dossier-stats">
            <div><b>{all.length}</b><span>candidatures</span></div>
            <div><b>{nationals.length}</b><span>de nationalité congolaise déclarée</span></div>
            <div><b>{count('Autre')}</b><span>d’une autre nationalité</span></div>
            <div><b>{unknown}</b><span>nationalité non déclarée</span></div>
            <div><b>{tested}</b><span>Congolais ayant terminé le test</span></div>
          </div>

          <h2>4. L’évaluation, candidat par candidat</h2>
          {all.length ? (
            <div className="dossier-table">
              <table>
                <thead><tr><th>Candidat</th><th>Nationalité</th><th>Études / expérience</th><th>Adéquation</th><th>Test</th><th>Décision et motif</th></tr></thead>
                <tbody>
                  {all.map((c, i) => (
                    <tr key={c.id}>
                      <td>{code(i)}<small>{new Date(c.appliedAt).toLocaleDateString('fr-FR')}</small></td>
                      <td>{c.nationality || 'Non déclarée'}</td>
                      <td>{[c.education, c.experience].filter(Boolean).join(', ') || 'Non renseigné'}</td>
                      <td>{c.score === null ? 'Profil incomplet' : `${c.score} %`}</td>
                      <td>{!c.test ? 'Non passé' : !c.test.done ? 'En cours' : <>{c.test.correct} / {c.test.total}{c.test.leftCount > 0 && <small>{c.test.leftCount} sortie(s) de l’épreuve</small>}</>}</td>
                      <td><strong>{applicationLabels[c.status]}</strong>{reasons[c.id] && <small className="pre">{reasons[c.id]}</small>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p>Aucune candidature reçue à ce jour.</p>}

          <h2>5. Conclusion</h2>
          <p className="pre">{form.conclusion || 'Conclusion non rédigée.'}</p>

          <h2>Méthode</h2>
          <p>Les candidats sont désignés par un code. La nationalité, les études et l’expérience sont déclarées par les candidats ; les pièces justificatives ne sont pas jointes à ce document. Le taux d’adéquation est calculé à partir de la ville, de l’expérience, du secteur, du poste recherché et des compétences déclarées, sans tenir compte de la nationalité. Les notes de test sont calculées par la plateforme RH EXPERT. Les décisions, les motifs et la conclusion sont ceux du cabinet.</p>

          <div className="dossier-sign">
            <p>Fait à Brazzaville, le ……………………</p>
            <p>Pour RH EXPERT{form.consultant ? `, ${form.consultant}` : ''}<br />Signature et cachet</p>
          </div>
          <footer>RH EXPERT · {contact.address}, {contact.city} · {contact.phone}</footer>
        </article>
      </div>
    </section>
  )
}
