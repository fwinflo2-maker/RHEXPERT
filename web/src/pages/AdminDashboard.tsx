import Resets from './AdminResets'
import { PasswordInput } from '../PasswordInput'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Briefcase, Building2, CalendarDays, CheckCircle2, ClipboardCheck, Copy, Crown, FileText, Inbox, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import { api, json } from '../auth'
import { applicationLabels } from '../status'

type Go = (tab: string) => void
type Summary = {
  owner: boolean; hasOwner: boolean
  counts: { toValidate: number; published: number; expired: number; silent: number; interviewsSoon: number; tasksDue: number; companies: number; candidates: number }
  pipeline: Record<string, number>
  weekly: { start: number; total: number }[]
  recent: { id: number; status: string; at: number; title: string; name: string }[]
}

export function useSummary() {
  const [data, setData] = useState<Summary>()
  const [error, setError] = useState('')
  const reload = useCallback(() => api<Summary>('/admin/dashboard').then((d) => { setData(d); setError('') }, (e: Error) => setError(e.message)), [])
  useEffect(() => { void reload() }, [reload])
  return { data, error, reload }
}

const date = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

export function Overview({ data, go, reload }: { data: Summary; go: Go; reload: () => void }) {
  const { counts, pipeline, weekly } = data
  const tiles = [
    { label: 'Offres en ligne', value: counts.published, icon: Briefcase, tab: 'Offres' },
    { label: 'Candidatures', value: Object.values(pipeline).reduce((a, b) => a + b, 0), icon: FileText, tab: 'Candidatures' },
    { label: 'Candidats inscrits', value: counts.candidates, icon: Users, tab: 'Candidats' },
    { label: 'Entreprises', value: counts.companies, icon: Building2, tab: 'Entreprises' },
  ]
  const todo = [
    { n: counts.interviewsSoon, one: 'entretien dans les 24 heures', many: 'entretiens dans les 24 heures', tab: 'Agenda', icon: CalendarDays },
    { n: counts.tasksDue, one: 'tâche ou relance à faire aujourd’hui', many: 'tâches ou relances à faire aujourd’hui', tab: 'Agenda', icon: ClipboardCheck },
    { n: counts.toValidate, one: 'besoin d’entreprise à valider', many: 'besoins d’entreprises à valider', tab: 'Offres', icon: ClipboardCheck },
    { n: pipeline.recue, one: 'candidature à étudier', many: 'candidatures à étudier', tab: 'Candidatures', icon: Inbox },
    { n: counts.silent, one: 'offre en ligne sans aucune candidature', many: 'offres en ligne sans aucune candidature', tab: 'Offres', icon: Users },
    { n: counts.expired, one: 'offre à la date limite dépassée', many: 'offres à la date limite dépassée', tab: 'Offres', icon: Briefcase },
  ].filter((t) => t.n > 0)
  const maxStage = Math.max(1, ...Object.values(pipeline))
  const maxWeek = Math.max(1, ...weekly.map((w) => w.total))

  return (
    <div className="dash">
      {!data.hasOwner && <Claim onDone={reload} />}
      <div className="dash-tiles">
        {tiles.map(({ label, value, icon: Icon, tab }) => (
          <button key={label} className="dash-tile" onClick={() => go(tab)}>
            <span className="dash-icon"><Icon size={20} /></span>
            <b>{value}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="dash-grid">
        <section className="dash-card">
          <h2>À traiter</h2>
          {todo.length ? (
            <div className="dash-todo">
              {todo.map(({ n, one, many, tab, icon: Icon }) => (
                <button key={one} onClick={() => go(tab)}>
                  <span className="dash-icon"><Icon size={19} /></span>
                  <span><b>{n}</b> {n > 1 ? many : one}</span>
                  <ArrowRight size={18} />
                </button>
              ))}
            </div>
          ) : <p className="dash-clear"><CheckCircle2 size={20} /> Tout est à jour.</p>}
        </section>
        <section className="dash-card">
          <h2>Parcours des candidatures</h2>
          <div className="dash-bars">
            {Object.entries(applicationLabels).map(([key, label]) => (
              <div key={key} title={`${label} : ${pipeline[key] ?? 0}`}>
                <span>{label}</span>
                <span className="dash-track"><i style={{ width: `${((pipeline[key] ?? 0) / maxStage) * 100}%` }} /></span>
                <b>{pipeline[key] ?? 0}</b>
              </div>
            ))}
          </div>
        </section>
        <section className="dash-card">
          <h2>Candidatures par semaine</h2>
          <div className="dash-weeks" role="img" aria-label={`Candidatures reçues sur les 8 dernières semaines : ${weekly.map((w) => w.total).join(', ')}`}>
            {weekly.map((w) => (
              <div key={w.start} title={`Semaine du ${date(w.start)} : ${w.total}`}>
                <b>{w.total || ''}</b>
                <span><i style={{ height: `${(w.total / maxWeek) * 100}%` }} /></span>
                <small>{date(w.start)}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="dash-card">
          <h2>Dernières candidatures</h2>
          {data.recent.length ? (
            <ul className="dash-recent">
              {data.recent.map((r) => (
                <li key={r.id}>
                  <div><strong>{r.name}</strong><span>{r.title} · {date(r.at)}</span></div>
                  <span className={`badge ${r.status}`}>{applicationLabels[r.status]}</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Les candidatures apparaîtront ici dès qu’un candidat postulera.</p>}
        </section>
      </div>
    </div>
  )
}

function Claim({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    try {
      await api('/admin/owner/claim', json('POST', { code: new FormData(e.currentTarget).get('code') }))
      onDone()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <section className="dash-claim">
      <span className="dash-icon"><Crown size={22} /></span>
      <div>
        <h2>Vous dirigez le cabinet ?</h2>
        <p>Déclarez-vous propriétaire pour voir les résultats du cabinet et gérer les accès de l’équipe. Il ne peut y en avoir qu’un.</p>
        {open && (
          <form onSubmit={submit}>
            <label>Code équipe<PasswordInput name="code" required autoComplete="off" autoFocus /></label>
            <button className="btn">Confirmer</button>
          </form>
        )}
        {error && <p className="alert" role="alert">{error}</p>}
      </div>
      {!open && <button className="btn btn-light" onClick={() => setOpen(true)}>Je suis le propriétaire</button>}
    </section>
  )
}

type OwnerData = {
  applications: number; interviewed: number; hired: number; tests: number; dossiers: number; passports: number; employers: number; companies: number
  employability: { registered: number; withProfile: number; withCv: number; shared: number }
  hiredNationality: { congolese: number; other: number; unknown: number }
  clients: { name: string; offers: number; applications: number; hired: number }[]
}

const pct = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0)

export function Pilotage() {
  const [data, setData] = useState<OwnerData>()
  const [error, setError] = useState('')
  useEffect(() => { api<OwnerData>('/admin/owner/overview').then(setData, (e: Error) => setError(e.message)) }, [])
  if (error) return <p className="alert" role="alert">{error}</p>
  if (!data) return <p aria-busy="true">Chargement…</p>
  const { employability: e, hiredNationality: h } = data
  const meter = (label: string, part: number, whole: number) => (
    <div key={label} title={`${label} : ${part} sur ${whole}`}>
      <span>{label}</span>
      <span className="dash-track"><i style={{ width: `${pct(part, whole)}%` }} /></span>
      <b>{part}</b>
    </div>
  )
  return (
    <div className="dash">
      <div className="dash-tiles">
        {[['Personnes placées', data.hired], ['Taux de placement', `${pct(data.hired, data.applications)} %`], ['Entreprises inscrites en ligne', data.employers], ['Dossiers de préférence nationale', data.dossiers]].map(([label, value]) => (
          <div key={label} className="dash-tile"><b>{value}</b><span>{label}</span></div>
        ))}
      </div>
      <div className="dash-grid">
        <section className="dash-card">
          <h2>Du CV à l’emploi</h2>
          <div className="dash-bars wide">
            {meter('Inscrits', e.registered, e.registered)}
            {meter('CV déposé', e.withCv, e.registered)}
            {meter('Profil complet', e.withProfile, e.registered)}
            {meter('Acceptent d’être présentés', e.shared, e.registered)}
          </div>
        </section>
        <section className="dash-card">
          <h2>Du dépôt à l’embauche</h2>
          <div className="dash-bars wide">
            {meter('Candidatures', data.applications, data.applications)}
            {meter('Tests passés', data.tests, data.applications)}
            {meter('Entretien ou plus', data.interviewed, data.applications)}
            {meter('Retenues', data.hired, data.applications)}
          </div>
        </section>
        <section className="dash-card">
          <h2>Préférence nationale</h2>
          {data.hired ? (
            <>
              <p className="dash-hero"><b>{pct(h.congolese, data.hired)} %</b> des personnes placées se déclarent de nationalité congolaise</p>
              <div className="dash-bars wide">
                {meter('Congolaise', h.congolese, data.hired)}
                {meter('Autre', h.other, data.hired)}
                {meter('Non déclarée', h.unknown, data.hired)}
              </div>
            </>
          ) : <p className="muted">Cet indicateur apparaîtra avec la première personne placée.</p>}
        </section>
        <section className="dash-card">
          <h2>Clients</h2>
          {data.clients.length ? (
            <div className="dash-table">
              <table>
                <thead><tr><th>Entreprise</th><th>Offres</th><th>Candidatures</th><th>Placés</th></tr></thead>
                <tbody>{data.clients.map((c) => <tr key={c.name}><td>{c.name}</td><td>{c.offers}</td><td>{c.applications}</td><td>{c.hired}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <p className="muted">Vos clients apparaîtront ici avec leur première offre.</p>}
        </section>
      </div>
    </div>
  )
}

type TeamData = { sharedCode: boolean; members: { id: number; email: string; owner: boolean }[]; invites: { id: number; label: string; expiresAt: number }[] }

export function Team() {
  const [data, setData] = useState<TeamData>()
  const [error, setError] = useState('')
  const [code, setCode] = useState<{ value: string; label: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const load = useCallback(() => api<TeamData>('/admin/owner/team').then(setData, (e: Error) => setError(e.message)), [])
  useEffect(() => { void load() }, [load])
  if (!data) return error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>

  async function send(path: string, init: RequestInit) {
    setError('')
    try {
      await api(path, init)
      await load()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const label = String(new FormData(form).get('label')).trim()
    setError('')
    try {
      const { code: value } = await api<{ code: string }>('/admin/owner/invites', json('POST', { label }))
      setCode({ value, label })
      setCopied(false)
      form.reset()
      await load()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  const message = code && `Bonjour ${code.label}, voici votre accès à l’équipe RH EXPERT.\n1. Créez votre compte : ${location.origin}/inscription\n2. Ouvrez ${location.origin}/admin\n3. Saisissez ce code : ${code.value}\n(valable 7 jours, une seule fois)`

  return (
    <div className="dash">
      {error && <p className="alert" role="alert">{error}</p>}
      <section className="dash-card">
        <h2>Inviter quelqu’un</h2>
        <form className="dash-invite" onSubmit={invite}>
          <input name="label" required maxLength={190} aria-label="Nom de la personne invitée" placeholder="Nom de la personne" />
          <button className="btn"><UserPlus size={18} /> Créer l’invitation</button>
        </form>
        {message && (
          <div className="dash-code">
            <p>Envoyez ce message à {code.label}. Le code ne sera plus affiché ensuite.</p>
            <pre>{message}</pre>
            <button type="button" className="btn btn-outline" onClick={() => navigator.clipboard.writeText(message).then(() => setCopied(true), () => setError('Copie impossible : sélectionnez le message à la main.'))}><Copy size={17} /> {copied ? 'Copié' : 'Copier le message'}</button>
          </div>
        )}
        {data.invites.length > 0 && (
          <ul className="dash-recent">
            {data.invites.map((i) => (
              <li key={i.id}>
                <div><strong>{i.label}</strong><span>Invitation en attente, expire le {date(i.expiresAt)}</span></div>
                <button className="btn btn-outline" onClick={() => send(`/admin/owner/invites/${i.id}`, { method: 'DELETE' })}>Annuler</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="dash-card">
        <h2>Personnes ayant accès</h2>
        <ul className="dash-recent">
          {data.members.map((m) => (
            <li key={m.id}>
              <div><strong>{m.email}</strong><span>{m.owner ? 'Propriétaire' : 'Équipe'}</span></div>
              {!m.owner && <button className="btn btn-outline" onClick={() => window.confirm(`Retirer l’accès au back-office à ${m.email} ?${data.sharedCode ? '\n\nTant que le code partagé est actif, cette personne pourrait le réutiliser pour revenir.' : ''}`) && send(`/admin/owner/members/${m.id}`, { method: 'DELETE' })}><Trash2 size={17} /> Retirer</button>}
            </li>
          ))}
        </ul>
      </section>
      <Resets />
      <section className="dash-card">
        <h2>Code partagé</h2>
        <label className="dash-switch">
          <input type="checkbox" checked={data.sharedCode} onChange={(e) => send('/admin/owner/shared-code', json('PUT', { enabled: e.target.checked }))} />
          <span>{data.sharedCode ? 'Actif : toute personne qui connaît le code équipe peut entrer dans le back-office.' : 'Désactivé : on n’entre plus que sur invitation.'}</span>
        </label>
      </section>
      <AuditPanel members={data.members} />
    </div>
  )
}

type AuditGrant = { id: number; userId: number; email: string; reason: string; expiresAt: number; revokedAt: number | null; active: boolean }
type AuditEntry = { id: number; action: string; target: string; at: number; actor: string | null }
type AuditData = { grants: AuditGrant[]; log: AuditEntry[] }
const dateTime = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Accès d'audit : accordé par le propriétaire, en lecture seule, limité dans le temps, et entièrement journalisé.
// Jamais d'accès à un compte à la place de son titulaire : voir aussi le journal ci-dessous, visible par le propriétaire.
function AuditPanel({ members }: { members: TeamData['members'] }) {
  const [data, setData] = useState<AuditData>()
  const [error, setError] = useState('')
  const load = useCallback(() => api<AuditData>('/admin/owner/audit').then(setData, (e: Error) => setError(e.message)), [])
  useEffect(() => { void load() }, [load])
  const candidates = members.filter((m) => !m.owner)

  async function grant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const body = Object.fromEntries(new FormData(form)) as Record<string, string>
    setError('')
    try {
      await api('/admin/owner/audit/grants', json('POST', { userId: Number(body.userId), reason: body.reason, hours: Number(body.hours) }))
      form.reset()
      await load()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  async function revoke(id: number) {
    setError('')
    try {
      await api(`/admin/owner/audit/grants/${id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <section className="dash-card">
      <h2><ShieldCheck size={19} /> Accès d’audit</h2>
      <p>Donnez à un membre de l’équipe un accès temporaire, en lecture seule, pour contrôler le processus de recrutement. Aucun accès ne permet d’entrer dans le compte d’un candidat ou d’une entreprise. Tout est journalisé ci-dessous.</p>
      {error && <p className="alert" role="alert">{error}</p>}
      {candidates.length > 0 ? (
        <form className="dash-invite" onSubmit={grant}>
          <select name="userId" required aria-label="Membre de l’équipe">
            <option value="">Choisir une personne…</option>
            {candidates.map((m) => <option key={m.id} value={m.id}>{m.email}</option>)}
          </select>
          <input name="reason" required maxLength={190} aria-label="Raison de l’audit" placeholder="Raison de l’audit" />
          <input name="hours" type="number" min={1} max={168} defaultValue={24} required aria-label="Durée en heures" />
          <button className="btn"><ShieldCheck size={18} /> Accorder l’accès</button>
        </form>
      ) : <p>Invitez d’abord quelqu’un dans l’équipe pour pouvoir lui accorder un accès d’audit.</p>}
      {data && data.grants.filter((g) => g.active).length > 0 && (
        <ul className="dash-recent">
          {data.grants.filter((g) => g.active).map((g) => (
            <li key={g.id}>
              <div><strong>{g.email}</strong><span>{g.reason} — jusqu’au {dateTime(g.expiresAt)}</span></div>
              <button className="btn btn-outline" onClick={() => revoke(g.id)}><Trash2 size={17} /> Retirer</button>
            </li>
          ))}
        </ul>
      )}
      {data && data.log.length > 0 && (
        <details className="dash-recent">
          <summary>Journal des accès et des consultations</summary>
          <ul className="dash-recent">
            {data.log.map((l) => (
              <li key={l.id}>
                <div><strong>{l.action}</strong><span>{[l.actor, l.target].filter(Boolean).join(' · ')} — {dateTime(l.at)}</span></div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
