import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarPlus, Download, Mail, MapPin, MessageCircle, Phone, Trash2, UserRound, X } from 'lucide-react'
import { api, json } from '../auth'
import { applicationLabels } from '../status'

const day = (t: number) => new Date(t).toLocaleDateString('fr-FR')
const moment = (t: number) => new Date(t).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const isoDay = (iso: string) => iso.split('-').reverse().join('/')
const today = () => new Date().toLocaleDateString('fr-CA')

function useAction(after: () => unknown) {
  const [error, setError] = useState('')
  async function send(path: string, init: RequestInit) {
    setError('')
    try {
      await api(path, init)
      await after()
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    }
  }
  return { error, send }
}

export function exportCsv(name: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    let s = String(v ?? '')
    // Un texte de candidat commençant par = + - @ serait exécuté comme une formule par Excel.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return `"${s.replace(/"/g, '""')}"`
  }
  const csv = '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `${name}-${today()}.csv` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type PipelineRow = { id: number; status: string; offerId: number; offer: string; userId: number; email: string; profile: Record<string, string>; match: { score: number } | null }

export function Pipeline({ applications, offers, move, open }: {
  applications: PipelineRow[]
  offers: { id: number; title: string }[]
  move: (id: number, status: string) => void
  open: (userId: number) => void
}) {
  const [offerId, setOfferId] = useState(0)
  const [over, setOver] = useState('')
  const shown = applications.filter((a) => !offerId || a.offerId === offerId)
  return (
    <>
      <div className="toolbar">
        <select aria-label="Filtrer par offre" value={offerId} onChange={(e) => setOfferId(Number(e.target.value))}>
          <option value={0}>Toutes les offres</option>
          {offers.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
        </select>
      </div>
      <div className="kanban">
        {Object.entries(applicationLabels).map(([status, label]) => {
          const cards = shown.filter((a) => a.status === status)
          return (
            <section key={status} className={over === status ? 'kanban-col over' : 'kanban-col'}
              onDragOver={(e) => { e.preventDefault(); setOver(status) }}
              onDragLeave={() => setOver('')}
              onDrop={(e) => {
                e.preventDefault(); setOver('')
                const a = applications.find((x) => x.id === Number(e.dataTransfer.getData('text/plain')))
                if (a && a.status !== status) move(a.id, status)
              }}>
              <h3>{label} <span>{cards.length}</span></h3>
              {cards.map((a) => (
                <article key={a.id} className="kanban-card" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', String(a.id))}>
                  <button type="button" className="kanban-name" onClick={() => open(a.userId)}>{[a.profile.firstName, a.profile.lastName].filter(Boolean).join(' ') || a.email}</button>
                  <p>{a.offer}</p>
                  {a.match && <span className="badge">Compatible à {a.match.score} %</span>}
                  <select aria-label="Déplacer vers" value={a.status} onChange={(e) => move(a.id, e.target.value)}>
                    {Object.entries(applicationLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </article>
              ))}
              {!cards.length && <p className="kanban-empty">Personne ici</p>}
            </section>
          )
        })}
      </div>
    </>
  )
}

type AgendaData = {
  interviews: { id: number; at: number; place: string; userId: number; offer: string; name: string }[]
  tasks: { id: number; title: string; due: string; done: boolean; assignee: string | null }[]
  members: { id: number; email: string }[]
}

export function Agenda({ open }: { open: (userId: number) => void }) {
  const [data, setData] = useState<AgendaData>()
  const [loadError, setLoadError] = useState('')
  const load = useCallback(() => api<AgendaData>('/admin/agenda').then(setData, (e: Error) => setLoadError(e.message)), [])
  useEffect(() => { void load() }, [load])
  const { error, send } = useAction(load)
  if (!data) return loadError ? <p className="alert" role="alert">{loadError}</p> : <p aria-busy="true">Chargement…</p>

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    if (await send('/admin/tasks', json('POST', Object.fromEntries(new FormData(form))))) form.reset()
  }
  return (
    <div className="dash">
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="dash-grid">
        <section className="dash-card">
          <h2>Entretiens à venir</h2>
          {data.interviews.length ? (
            <ul className="dash-recent">
              {data.interviews.map((i) => (
                <li key={i.id}>
                  <div>
                    <strong>{moment(i.at)}</strong>
                    <span><button type="button" className="link-btn" onClick={() => open(i.userId)}>{i.name}</button> · {i.offer}{i.place && ` · ${i.place}`}</span>
                  </div>
                  <button className="icon-btn" aria-label={`Annuler l’entretien avec ${i.name}`} onClick={() => window.confirm(`Annuler l’entretien avec ${i.name} ?`) && send(`/admin/interviews/${i.id}`, { method: 'DELETE' })}><Trash2 size={18} /></button>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Aucun entretien prévu. Ouvrez la fiche d’un candidat pour en planifier un.</p>}
        </section>
        <section className="dash-card">
          <h2>Tâches et relances</h2>
          <form className="form task-form" onSubmit={add}>
            <label>À faire<input name="title" required maxLength={190} placeholder="Ex. : rappeler la société X" /></label>
            <div className="task-row">
              <label>Pour le<input name="due" type="date" /></label>
              <label>Confiée à
                <select name="assigneeId" defaultValue="">
                  <option value="">Personne en particulier</option>
                  {data.members.map((m) => <option key={m.id} value={m.id}>{m.email}</option>)}
                </select>
              </label>
            </div>
            <button className="btn">Ajouter la tâche</button>
          </form>
          <ul className="dash-recent tasks">
            {data.tasks.map((t) => (
              <li key={t.id} className={t.done ? 'done' : ''}>
                <label className="task-check">
                  <input type="checkbox" checked={t.done} onChange={(e) => send(`/admin/tasks/${t.id}`, json('PUT', { done: e.target.checked }))} />
                  <span>
                    <strong>{t.title}</strong>
                    <small className={!t.done && t.due && t.due < today() ? 'late' : ''}>{[t.due && (!t.done && t.due < today() ? `En retard, prévue le ${isoDay(t.due)}` : `Pour le ${isoDay(t.due)}`), t.assignee].filter(Boolean).join(' · ')}</small>
                  </span>
                </label>
                <button className="icon-btn" aria-label={`Supprimer la tâche ${t.title}`} onClick={() => window.confirm(`Supprimer la tâche « ${t.title} » ?`) && send(`/admin/tasks/${t.id}`, { method: 'DELETE' })}><Trash2 size={18} /></button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

type FileData = {
  id: number; email: string; createdAt: number; profile: Record<string, string>; cv: string | null
  applications: { id: number; status: string; createdAt: number; offer: string; test: { done: boolean; correct: number; total: number; leftCount: number } | null }[]
  interviews: { id: number; at: number; place: string; offer: string }[]
  notes: { id: number; body: string; createdAt: number; author: string | null }[]
}

function whatsapp(phone: string) {
  let digits = phone.replace(/\D/g, '').replace(/^00/, '')
  if (!phone.trim().startsWith('+') && !digits.startsWith('242')) digits = '242' + digits
  return digits.length >= 10 ? digits : null
}
const templates = (name: string) => [
  ['Premier contact', `Bonjour ${name}, ici RH EXPERT. Votre profil nous intéresse. Êtes-vous disponible pour en parler ?`],
  ['Invitation à un entretien', `Bonjour ${name}, ici RH EXPERT. Nous aimerions vous recevoir en entretien. Quelles sont vos disponibilités cette semaine ?`],
  ['Rappel de test', `Bonjour ${name}, ici RH EXPERT. Un test de recrutement vous attend dans votre espace : ${location.origin}/espace`],
  ['Profil à compléter', `Bonjour ${name}, ici RH EXPERT. Complétez votre profil et déposez votre CV pour recevoir les offres qui vous correspondent : ${location.origin}/espace`],
]

export function CandidateFile({ userId, close, changed }: { userId: number; close: () => void; changed: () => unknown }) {
  const [data, setData] = useState<FileData>()
  const [loadError, setLoadError] = useState('')
  const load = useCallback(() => api<FileData>(`/admin/candidates/${userId}/file`).then(setData, (e: Error) => setLoadError(e.message)), [userId])
  useEffect(() => { void load() }, [load])
  const { error, send } = useAction(async () => { await load(); await changed() })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [close])

  async function note(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    if (await send(`/admin/candidates/${userId}/notes`, json('POST', Object.fromEntries(new FormData(form))))) form.reset()
  }
  async function interview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    if (await send('/admin/interviews', json('POST', { applicationId: Number(f.get('applicationId')), at: new Date(String(f.get('at'))).getTime(), place: f.get('place') }))) form.reset()
  }

  const p = data?.profile ?? {}
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ')
  const number = p.phone ? whatsapp(p.phone) : null
  return (
    <div className="drawer-back" onClick={(e) => e.target === e.currentTarget && close()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Fiche candidat">
        <header>
          <span className="dash-icon"><UserRound size={22} /></span>
          <div>
            <h2>{data ? name || data.email : 'Fiche candidat'}</h2>
            {data && <p>{p.jobTitle || 'Poste non renseigné'} · inscrit le {day(data.createdAt)}</p>}
          </div>
          <button type="button" onClick={close} aria-label="Fermer la fiche"><X size={22} /></button>
        </header>
        {!data ? <div className="drawer-body">{loadError ? <p className="alert" role="alert">{loadError}</p> : <p aria-busy="true">Chargement…</p>}</div> : (
          <div className="drawer-body">
            {error && <p className="alert" role="alert">{error}</p>}
            <div className="drawer-actions">
              {data.cv && <a className="btn" href={`/api/admin/candidates/${data.id}/cv`} download><Download size={17} /> CV</a>}
              <a className="btn btn-outline" href={`mailto:${data.email}`}><Mail size={17} /> Écrire</a>
              {p.phone && <a className="btn btn-outline" href={`tel:${p.phone}`}><Phone size={17} /> Appeler</a>}
            </div>
            {number && (
              <section>
                <h3>Message WhatsApp</h3>
                <div className="drawer-templates">
                  {templates(p.firstName || '').map(([label, message]) => (
                    <a key={label} target="_blank" rel="noreferrer" href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`}><MessageCircle size={17} /> {label}</a>
                  ))}
                </div>
              </section>
            )}
            <section>
              <h3>Profil</h3>
              <div className="tags">{['city', 'sector', 'education', 'experience', 'availability', 'nationality'].map((k) => p[k] && <span key={k}>{p[k]}</span>)}</div>
              {p.skills && <p><strong>Compétences :</strong> {p.skills}</p>}
              {p.about && <p className="pre">{p.about}</p>}
              <p className="muted">{data.email}{p.phone && ` · ${p.phone}`}</p>
            </section>
            <section>
              <h3>Candidatures</h3>
              {data.applications.length ? (
                <ul className="dash-recent">
                  {data.applications.map((a) => (
                    <li key={a.id}>
                      <div>
                        <strong>{a.offer}</strong>
                        <span>{day(a.createdAt)}{a.test && (a.test.done ? ` · test ${a.test.correct}/${a.test.total}${a.test.leftCount ? `, ${a.test.leftCount} sortie(s)` : ''}` : ' · test en cours')}</span>
                      </div>
                      <select aria-label={`Étape pour ${a.offer}`} value={a.status} onChange={(e) => send(`/admin/applications/${a.id}`, json('PUT', { status: e.target.value }))}>
                        {Object.entries(applicationLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">Aucune candidature.</p>}
            </section>
            {data.applications.length > 0 && (
              <section>
                <h3>Entretiens</h3>
                {data.interviews.map((i) => (
                  <div key={i.id} className="drawer-line">
                    <MapPin size={17} /> <span><strong>{moment(i.at)}</strong> · {i.offer}{i.place && ` · ${i.place}`}</span>
                    <button className="icon-btn" aria-label="Annuler cet entretien" onClick={() => window.confirm('Annuler cet entretien ?') && send(`/admin/interviews/${i.id}`, { method: 'DELETE' })}><Trash2 size={17} /></button>
                  </div>
                ))}
                <form className="form" onSubmit={interview}>
                  <label>Pour l’offre
                    <select name="applicationId">{data.applications.map((a) => <option key={a.id} value={a.id}>{a.offer}</option>)}</select>
                  </label>
                  <label>Date et heure<input name="at" type="datetime-local" required /></label>
                  <label>Lieu<input name="place" maxLength={190} placeholder="Au cabinet, en visio…" /></label>
                  <button className="btn"><CalendarPlus size={18} /> Planifier l’entretien</button>
                </form>
              </section>
            )}
            <section>
              <h3>Notes internes</h3>
              <form className="form" onSubmit={note}>
                <label>Nouvelle note<textarea name="body" rows={3} required maxLength={3000} placeholder="Visible par l’équipe seulement" /></label>
                <button className="btn btn-outline">Ajouter la note</button>
              </form>
              {data.notes.map((x) => (
                <div key={x.id} className="drawer-note">
                  <p className="pre">{x.body}</p>
                  <small>{x.author ?? 'Ancien membre'} · {day(x.createdAt)}</small>
                  <button className="icon-btn" aria-label="Supprimer cette note" onClick={() => window.confirm('Supprimer cette note ?') && send(`/admin/notes/${x.id}`, { method: 'DELETE' })}><Trash2 size={17} /></button>
                </div>
              ))}
            </section>
          </div>
        )}
      </aside>
    </div>
  )
}

type Invoice = { id: number; client: string; label: string; amount: number; issued: string; status: string }
const fcfa = (v: number) => `${v.toLocaleString('fr-FR')} FCFA`

export function Invoices({ clients }: { clients: string[] }) {
  const [list, setList] = useState<Invoice[]>()
  const [loadError, setLoadError] = useState('')
  const load = useCallback(() => api<Invoice[]>('/admin/owner/invoices').then(setList, (e: Error) => setLoadError(e.message)), [])
  useEffect(() => { void load() }, [load])
  const { error, send } = useAction(load)
  if (!list) return loadError ? <p className="alert" role="alert">{loadError}</p> : <p aria-busy="true">Chargement…</p>

  const sum = (rows: Invoice[]) => rows.reduce((t, x) => t + x.amount, 0)
  const paid = list.filter((x) => x.status === 'payee')
  const year = today().slice(0, 4)
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, f = Object.fromEntries(new FormData(form))
    if (await send('/admin/owner/invoices', json('POST', { ...f, amount: Number(f.amount) }))) form.reset()
  }
  return (
    <div className="dash">
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="dash-tiles three">
        <div className="dash-tile"><b>{fcfa(sum(list.filter((x) => x.issued.startsWith(year))))}</b><span>Facturé en {year}</span></div>
        <div className="dash-tile"><b>{fcfa(sum(paid.filter((x) => x.issued.startsWith(year))))}</b><span>Encaissé en {year}</span></div>
        <div className="dash-tile"><b>{fcfa(sum(list.filter((x) => x.status !== 'payee')))}</b><span>En attente de paiement</span></div>
      </div>
      <div className="dash-grid">
        <section className="dash-card">
          <h2>Nouvelle facture</h2>
          <form className="form" onSubmit={add}>
            <label>Client<input name="client" required maxLength={190} list="invoice-clients" /></label>
            <datalist id="invoice-clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
            <label>Objet<input name="label" maxLength={190} placeholder="Recrutement d’un comptable" /></label>
            <label>Montant (FCFA)<input name="amount" type="number" inputMode="numeric" min={1} step={1} required /></label>
            <label>Date<input name="issued" type="date" required defaultValue={today()} /></label>
            <button className="btn">Enregistrer la facture</button>
          </form>
        </section>
        <section className="dash-card">
          <h2>Factures</h2>
          {list.length ? (
            <ul className="dash-recent">
              {list.map((x) => (
                <li key={x.id} className="invoice">
                  <div>
                    <strong>{x.client} · {fcfa(x.amount)}</strong>
                    <span>{isoDay(x.issued)}{x.label && ` · ${x.label}`}</span>
                  </div>
                  <select aria-label={`Statut de la facture ${x.client}`} value={x.status} onChange={(e) => send(`/admin/owner/invoices/${x.id}`, json('PUT', { status: e.target.value }))}>
                    <option value="attente">En attente</option>
                    <option value="payee">Payée</option>
                  </select>
                  <button className="icon-btn" aria-label={`Supprimer la facture ${x.client}`} onClick={() => window.confirm(`Supprimer définitivement cette facture de ${fcfa(x.amount)} (${x.client}) ?`) && send(`/admin/owner/invoices/${x.id}`, { method: 'DELETE' })}><Trash2 size={18} /></button>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Aucune facture enregistrée pour l’instant.</p>}
        </section>
      </div>
    </div>
  )
}
