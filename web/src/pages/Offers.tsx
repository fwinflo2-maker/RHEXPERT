import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Gauge, MousePointerClick, Send, Bell } from 'lucide-react'
import { api, useAuth } from '../auth'
import { PageHead } from '../components'
import { sectors } from '../data'

const preview = [
  [Gauge, 'Votre score sur chaque offre', 'Les offres sont classées selon votre compatibilité avec le poste.'],
  [MousePointerClick, 'Postulez en un clic', 'Votre profil et votre CV partent directement, sans lettre à rédiger.'],
  [Bell, 'Suivez vos réponses', 'Reçue, entretien, retenue ou refusée, depuis votre espace.'],
] as const
import { applicationLabels } from '../status'
import { Match, type MatchResult } from '../Match'

type Offer = { id: number; title: string; city: string; contract: string; sector: string; experience: string; description: string; deadline: string; company: string | null; application: string | null; match: MatchResult }

export default function Offers() {
  const { me, loading } = useAuth()
  const [offers, setOffers] = useState<Offer[]>()
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [contract, setContract] = useState('')
  const signedIn = Boolean(me)

  useEffect(() => {
    if (!signedIn) return
    api<Offer[]>('/offers').then(setOffers, (e: Error) => setError(e.message))
  }, [signedIn])

  const [notice, setNotice] = useState<{ id: number; text: string }>()
  const [sending, setSending] = useState<number>()

  async function apply(o: Offer) {
    if (!window.confirm(`Envoyer votre profil et votre CV pour « ${o.title} » ?`)) return
    setNotice(undefined)
    setSending(o.id)
    try {
      await api(`/offers/${o.id}/apply`, { method: 'POST' })
      setOffers((list) => list?.map((x) => (x.id === o.id ? { ...x, application: 'recue' } : x)))
    } catch (e) {
      setNotice({ id: o.id, text: (e as Error).message })
    } finally {
      setSending(undefined)
    }
  }

  const shown = offers?.filter((o) =>
    (!contract || o.contract === contract) &&
    [o.title, o.city, o.sector, o.company, o.description].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  shown?.sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1))
  const contracts = [...new Set(offers?.map((o) => o.contract).filter(Boolean))]

  return (
    <>
      <PageHead title="Offres d’emploi" lead="Les postes à pourvoir chez les entreprises que nous accompagnons." />
      <section className="section soft">
        <div className="wrap medium">
          {loading ? <p aria-busy="true">Chargement…</p> : !me ? (
            <>
            <ol className="promises">
              {preview.map(([Icon, title, text]) => <li key={title}><Icon size={28} /><h3>{title}</h3><p>{text}</p></li>)}
            </ol>
            <h2>Des postes dans tous les secteurs</h2>
            <ul className="sectors" style={{ marginBottom: 32 }}>{sectors.map((s) => <li key={s}>{s}</li>)}</ul>
            <div className="cta">
              <div>
                <h2>Les offres sont réservées aux inscrits</h2>
                <p>Créez votre compte gratuitement pour les consulter.</p>
              </div>
              <div className="actions" style={{ marginTop: 0 }}>
                <Link className="btn btn-light" to="/inscription">Créer mon compte</Link>
                <Link className="btn" to="/connexion">Me connecter</Link>
              </div>
            </div>
            </>
          ) : error ? <p className="alert" role="alert">{error}</p>
          : !shown ? <p aria-busy="true">Chargement…</p>
          : !offers?.length ? <p className="empty">Aucune offre publiée pour le moment. Complétez votre profil, nos consultants le consultent.</p>
          : (
            <>
              <div className="toolbar">
                <input type="search" aria-label="Rechercher une offre" placeholder="Poste, ville, secteur…" value={search} onChange={(e) => setSearch(e.target.value)} />
                <select aria-label="Type de contrat" value={contract} onChange={(e) => setContract(e.target.value)}>
                  <option value="">Tous les contrats</option>
                  {contracts.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="list">
                {shown.length ? shown.map((o) => (
                  <article key={o.id} className="item">
                    <h3>{o.title}</h3>
                    <p>{o.company ?? 'Entreprise confidentielle'}</p>
                    <div className="tags">
                      {[o.city, o.contract, o.sector, o.experience].filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}
                      {o.deadline && <span>Jusqu’au {o.deadline.split('-').reverse().join('/')}</span>}
                    </div>
                    <Match value={o.match} />
                    {o.description && <details><summary>Voir la description</summary><p className="pre">{o.description}</p></details>}
                    {notice?.id === o.id && <p className="alert" role="alert">{notice.text}</p>}
                    <div className="actions">
                      {me.admin ? (
                        <Link className="btn btn-outline" to="/admin">Gérer dans le back-office</Link>
                      ) : o.application ? (
                        <><span className={`badge ${o.application}`}>Candidature : {applicationLabels[o.application]}</span><Link className="btn btn-outline" to="/espace?onglet=candidatures">Suivre mes candidatures</Link></>
                      ) : me.cv ? (
                        <button className="btn" disabled={sending === o.id} onClick={() => apply(o)}><Send size={17} /> Postuler</button>
                      ) : (
                        <Link className="btn" to="/espace?onglet=cv">Déposer mon CV pour postuler</Link>
                      )}
                    </div>
                  </article>
                )) : <p className="empty">Aucune offre ne correspond. Essayez un autre mot ou un autre contrat.</p>}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}
