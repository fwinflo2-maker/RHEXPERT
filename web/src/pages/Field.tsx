import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CloudOff, CloudUpload, Plus, Trash2, Wifi } from 'lucide-react'
import { api, json } from '../auth'
import { Logo } from '../components'
import { sectors } from '../data'

// Mode terrain : fiches saisies chez l'entreprise, gardées sur le téléphone, envoyées dès que le réseau revient.
type Poste = { title: string; contract: string; city: string; experience: string; positions: string; description: string }
type Entry = {
  uuid: string; savedAt: number; companyId: number
  company: { name: string; sector: string; city: string; size: string; contactName: string; role: string; phone: string; email: string; visit: string }
  offers: Poste[]; error?: string
}
type Known = { id: number; name: string; city: string }

const QUEUE = 'rhx-terrain-queue'
const KNOWN = 'rhx-terrain-companies'
const contracts = ['CDI', 'CDD', 'Stage', 'Alternance', 'Intérim', 'Prestation']
const experiences = ['Première expérience', '1 à 2 ans', '3 à 5 ans', '6 à 10 ans', 'Plus de 10 ans']
const sizes = ['1 à 10 salariés', '11 à 50 salariés', '51 à 250 salariés', 'Plus de 250 salariés']
const emptyPoste = (): Poste => ({ title: '', contract: '', city: '', experience: '', positions: '1', description: '' })
const emptyCompany = (): Entry['company'] => ({ name: '', sector: '', city: '', size: '', contactName: '', role: '', phone: '', email: '', visit: '' })

const read = <T,>(key: string, fallback: T[]): T[] => { try { const v = JSON.parse(localStorage.getItem(key) ?? '') as unknown; return Array.isArray(v) ? v as T[] : fallback } catch { return fallback } }
const uuid = () => crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16))

export default function Field() {
  const [queue, setQueue] = useState<Entry[]>(() => read<Entry>(QUEUE, []))
  const [known, setKnown] = useState<Known[]>(() => read<Known>(KNOWN, []))
  const [online, setOnline] = useState(navigator.onLine)
  const [syncing, setSyncing] = useState(false)
  const [notice, setNotice] = useState('')
  const [companyId, setCompanyId] = useState(0)
  const [company, setCompany] = useState(emptyCompany)
  const [postes, setPostes] = useState<Poste[]>([])

  useEffect(() => { localStorage.setItem(QUEUE, JSON.stringify(queue)) }, [queue])
  useEffect(() => {
    document.body.classList.add('app-mode')
    // Garde la page sur le téléphone pour pouvoir la rouvrir sans réseau.
    navigator.serviceWorker?.register('/sw.js').catch(() => {})
    const up = () => setOnline(true), down = () => setOnline(false)
    addEventListener('online', up); addEventListener('offline', down)
    return () => { document.body.classList.remove('app-mode'); removeEventListener('online', up); removeEventListener('offline', down) }
  }, [])
  useEffect(() => {
    if (!online) return
    api<Known[]>('/admin/field/companies').then((list) => { if (!Array.isArray(list)) return; setKnown(list); localStorage.setItem(KNOWN, JSON.stringify(list)) }, () => {})
  }, [online])

  const sync = useCallback(async () => {
    const pending = read<Entry>(QUEUE, [])
    if (!pending.length || !navigator.onLine) return
    setSyncing(true); setNotice('')
    let sent = 0
    for (const entry of pending) {
      try {
        await api('/admin/field/sync', json('POST', entry))
        sent++
        setQueue((q) => q.filter((x) => x.uuid !== entry.uuid))
      } catch (e) {
        const error = (e as Error).message
        setQueue((q) => q.map((x) => (x.uuid === entry.uuid ? { ...x, error } : x)))
        if (/Connectez-vous|réservé/.test(error)) break
      }
    }
    setSyncing(false)
    if (sent) setNotice(`${sent} fiche${sent > 1 ? 's envoyées' : ' envoyée'} au back-office. Les postes sont en brouillon, à relire avant publication.`)
  }, [])
  useEffect(() => { if (online) void sync() }, [online, sync])

  function setC(k: keyof Entry['company'], v: string) { setCompany((c) => ({ ...c, [k]: v })) }
  function setP(i: number, k: keyof Poste, v: string) { setPostes((list) => list.map((p, j) => (j === i ? { ...p, [k]: v } : p))) }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!companyId && !company.name.trim()) return setNotice('Indiquez le nom de l’entreprise.')
    const entry: Entry = { uuid: uuid(), savedAt: Date.now(), companyId, company, offers: postes.filter((p) => p.title.trim()) }
    setQueue((q) => [...q, entry])
    localStorage.setItem(QUEUE, JSON.stringify([...read<Entry>(QUEUE, []), entry]))
    setCompany(emptyCompany()); setPostes([]); setCompanyId(0)
    setNotice(navigator.onLine ? 'Fiche enregistrée. Envoi en cours…' : 'Fiche gardée sur ce téléphone. Elle partira dès que le réseau revient.')
    window.scrollTo(0, 0)
    if (navigator.onLine) void sync()
  }

  const label = (e: Entry) => e.companyId ? known.find((k) => k.id === e.companyId)?.name ?? 'Entreprise existante' : e.company.name

  return (
    <div className="field">
      <header className="field-head">
        <Link to="/admin" aria-label="Retour au back-office"><ArrowLeft size={20} /></Link>
        <Logo dark />
        <span className={online ? 'field-net on' : 'field-net'}>{online ? <><Wifi size={16} /> En ligne</> : <><CloudOff size={16} /> Hors ligne</>}</span>
      </header>
      <main className="field-body">
        <h1>Visite en entreprise</h1>
        <p className="muted">Saisissez l’entreprise et ses postes. Sans réseau, la fiche reste sur ce téléphone et part automatiquement plus tard.</p>

        {notice && <p className="notice" role="status">{notice}</p>}

        {queue.length > 0 && (
          <section className="panel field-queue">
            <h2>{queue.length} fiche{queue.length > 1 ? 's' : ''} en attente d’envoi</h2>
            <ul>
              {queue.map((e) => (
                <li key={e.uuid}>
                  <div><b>{label(e)}</b><small>{new Date(e.savedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {e.offers.length} poste{e.offers.length > 1 ? 's' : ''}</small>{e.error && <small className="field-error">{e.error}</small>}</div>
                  <button type="button" className="link-btn" onClick={() => window.confirm('Supprimer cette fiche sans l’envoyer ?') && setQueue((q) => q.filter((x) => x.uuid !== e.uuid))}>Supprimer</button>
                </li>
              ))}
            </ul>
            <button className="btn" disabled={!online || syncing} onClick={() => void sync()}><CloudUpload size={19} /> {syncing ? 'Envoi…' : online ? 'Envoyer maintenant' : 'En attente du réseau'}</button>
            {queue.some((e) => e.error && /Connectez-vous/.test(e.error)) && <p className="muted">Votre session a expiré : <Link to="/admin">reconnectez-vous</Link>, puis revenez ici.</p>}
          </section>
        )}

        <form className="form field-form" onSubmit={save}>
          <fieldset>
            <legend>Entreprise</legend>
            <label>Entreprise
              <select value={companyId} onChange={(e) => setCompanyId(Number(e.target.value))}>
                <option value={0}>Nouvelle entreprise</option>
                {known.map((k) => <option key={k.id} value={k.id}>{k.name}{k.city && ` · ${k.city}`}</option>)}
              </select>
            </label>
            {!companyId && <>
              <label>Nom de l’entreprise<input value={company.name} onChange={(e) => setC('name', e.target.value)} maxLength={190} /></label>
              <label>Secteur<select value={company.sector} onChange={(e) => setC('sector', e.target.value)}><option value="">Choisir…</option>{[...sectors, 'Autre'].map((s) => <option key={s}>{s}</option>)}</select></label>
              <label>Ville<input value={company.city} onChange={(e) => setC('city', e.target.value)} placeholder="Brazzaville, Pointe-Noire…" maxLength={190} /></label>
              <label>Effectif<select value={company.size} onChange={(e) => setC('size', e.target.value)}><option value="">Choisir…</option>{sizes.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label>Personne rencontrée<input value={company.contactName} onChange={(e) => setC('contactName', e.target.value)} maxLength={190} /></label>
              <label>Fonction<input value={company.role} onChange={(e) => setC('role', e.target.value)} placeholder="DRH, gérant…" maxLength={190} /></label>
              <label>Téléphone ou WhatsApp<input type="tel" value={company.phone} onChange={(e) => setC('phone', e.target.value)} placeholder="+242 …" maxLength={60} /></label>
              <label>E-mail<input type="email" value={company.email} onChange={(e) => setC('email', e.target.value)} maxLength={190} /></label>
            </>}
            <label>Notes de visite<textarea rows={4} value={company.visit} onChange={(e) => setC('visit', e.target.value)} placeholder="Besoins exprimés, effectif, projets, prochaine étape…" maxLength={2000} /></label>
          </fieldset>

          {postes.map((p, i) => (
            <fieldset key={i}>
              <legend>Poste {i + 1}</legend>
              <label>Intitulé du poste<input value={p.title} onChange={(e) => setP(i, 'title', e.target.value)} placeholder="Comptable, chef de chantier…" maxLength={190} /></label>
              <div className="field-pair">
                <label>Contrat<select value={p.contract} onChange={(e) => setP(i, 'contract', e.target.value)}><option value="">Choisir…</option>{contracts.map((c) => <option key={c}>{c}</option>)}</select></label>
                <label>Nombre<input type="number" min={1} value={p.positions} onChange={(e) => setP(i, 'positions', e.target.value)} /></label>
              </div>
              <label>Expérience<select value={p.experience} onChange={(e) => setP(i, 'experience', e.target.value)}><option value="">Choisir…</option>{experiences.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label>Lieu (si différent)<input value={p.city} onChange={(e) => setP(i, 'city', e.target.value)} maxLength={190} /></label>
              <label>Missions et profil<textarea rows={4} value={p.description} onChange={(e) => setP(i, 'description', e.target.value)} maxLength={4000} /></label>
              <button type="button" className="link-btn" onClick={() => setPostes((list) => list.filter((_, j) => j !== i))}><Trash2 size={15} /> Retirer ce poste</button>
            </fieldset>
          ))}

          <button type="button" className="btn btn-outline" onClick={() => setPostes((list) => [...list, emptyPoste()])}><Plus size={19} /> Ajouter un poste</button>
          <button className="btn">Enregistrer la fiche</button>
        </form>
      </main>
    </div>
  )
}
