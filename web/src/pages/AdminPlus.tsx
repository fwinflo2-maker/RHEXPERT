// Onglets ajoutés au back-office : présélections, intégrations (période d'essai), diffusion des offres.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarCheck, Check, Copy, Download, MessageCircle, Send, Share2, UserRound, X } from 'lucide-react'
import { api, json } from '../auth'
import { applicationLabels } from '../status'

type Offer = { id: number; company: string; title: string; city: string; contract: string; sector: string; experience: string; description: string; deadline: string; status: string; hideCompany: number; applications: number }

function useOffers() {
  const [offers, setOffers] = useState<Offer[]>()
  const [error, setError] = useState('')
  useEffect(() => { api<Offer[]>('/admin/offers').then(setOffers, (e: Error) => setError(e.message)) }, [])
  return { offers, error }
}

// ---------------- Présélections ----------------
type Pick = { id: number; code: string; status: string; name: string; jobTitle: string; share: boolean; sent: boolean; answer: string; comment: string; answeredAt: number | null }
const answers: Record<string, string> = { rencontrer: 'Veut le rencontrer', non: 'Pas retenu' }

export function ShortlistTab() {
  const { offers, error } = useOffers()
  const [offerId, setOfferId] = useState(0)
  const [picks, setPicks] = useState<Pick[]>()
  const [fail, setFail] = useState('')
  const load = useCallback((id: number) => { setPicks(undefined); if (id) api<Pick[]>(`/admin/shortlist/${id}`).then(setPicks, (e: Error) => setFail(e.message)) }, [])
  useEffect(() => { load(offerId) }, [offerId, load])

  async function toggle(p: Pick) {
    setFail('')
    try {
      await api(`/admin/shortlist/${p.id}`, json('PUT', { picked: !p.sent }))
      load(offerId)
    } catch (e) { setFail((e as Error).message) }
  }

  if (error) return <p className="alert" role="alert">{error}</p>
  if (!offers) return <p aria-busy="true">Chargement…</p>
  const usable = offers.filter((o) => o.applications > 0)
  const sent = picks?.filter((p) => p.sent) ?? []

  return (
    <div className="plus">
      <p className="muted">Choisissez jusqu’à 5 candidats par offre. L’entreprise les voit sans nom ni coordonnées dans son espace, avec leurs scores et résultats de tests, et répond « je veux le rencontrer ». Une tâche est alors créée dans l’Agenda.</p>
      <label className="status-select">Offre
        <select value={offerId} onChange={(e) => setOfferId(Number(e.target.value))}>
          <option value={0}>Choisir une offre…</option>
          {usable.map((o) => <option key={o.id} value={o.id}>{o.title} · {o.company} ({o.applications})</option>)}
        </select>
      </label>
      {!usable.length && <p className="empty">Aucune offre n’a encore reçu de candidature.</p>}
      {fail && <p className="alert" role="alert">{fail}</p>}
      {offerId > 0 && !picks && !fail && <p aria-busy="true">Chargement…</p>}
      {picks && <>
        <div className="dash-card">
          <h2>Présélection envoyée <span className="badge">{sent.length} / 5</span></h2>
          {sent.length ? (
            <ul className="plus-list">
              {sent.map((p) => (
                <li key={p.id}>
                  <div><b>{p.code} · {p.name}</b><small>{p.jobTitle}</small>{p.comment && <small>« {p.comment} »</small>}</div>
                  <span className={`badge ${p.answer === 'rencontrer' ? 'retenue' : p.answer === 'non' ? 'refusee' : ''}`}>{answers[p.answer] ?? 'En attente de réponse'}</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Aucun candidat envoyé pour cette offre.</p>}
        </div>
        <div className="list">
          {picks.map((p) => (
            <article key={p.id} className="item">
              <div className="item-head">
                <h3>{p.code} · {p.name}</h3>
                <span className={`badge ${p.status}`}>{applicationLabels[p.status]}</span>
              </div>
              <p>{p.jobTitle || 'Poste recherché non renseigné'}</p>
              <div className="actions">
                {!p.share ? <span className="muted">N’a pas accepté d’être présenté aux entreprises.</span>
                  : p.status === 'refusee' ? <span className="muted">Candidature refusée.</span>
                  : <button className={p.sent ? 'btn btn-outline' : 'btn'} onClick={() => toggle(p)}>{p.sent ? <><X size={18} /> Retirer de la présélection</> : <><Send size={18} /> Présenter à l’entreprise</>}</button>}
              </div>
            </article>
          ))}
        </div>
      </>}
    </div>
  )
}

// ---------------- Intégrations (période d'essai) ----------------
type Check = { done: boolean; rating: string; note: string }
type Trial = { id: number; userId: number; offer: string; company: string; name: string; start: string; checks: Record<string, Check> }
const DAYS = [30, 60, 90] as const
const ratings: Record<string, string> = { bien: 'Tout va bien', moyen: 'Points à suivre', difficile: 'En difficulté' }
const addDays = (iso: string, d: number) => { const t = new Date(`${iso}T12:00:00`); t.setDate(t.getDate() + d); return t }
const fr = (t: Date) => t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

export function TrialsTab({ open }: { open: (userId: number) => void }) {
  const [trials, setTrials] = useState<Trial[]>()
  const [error, setError] = useState('')
  const load = useCallback(() => api<Trial[]>('/admin/trials').then(setTrials, (e: Error) => setError(e.message)), [])
  useEffect(() => { void load() }, [load])

  async function save(t: Trial, patch: Partial<Trial>) {
    setError('')
    const next = { ...t, ...patch }
    setTrials((list) => list?.map((x) => (x.id === t.id ? next : x)))
    try { await api(`/admin/trials/${t.id}`, json('PUT', { start: next.start, checks: next.checks })) } catch (e) { setError((e as Error).message); void load() }
  }

  if (!trials) return error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>
  const now = Date.now()
  const due = trials.flatMap((t) => t.start ? DAYS.filter((d) => !t.checks[d]?.done && addDays(t.start, d).getTime() - now < 7 * 864e5).map((d) => ({ t, d, late: addDays(t.start, d).getTime() < now })) : [])

  return (
    <div className="plus">
      <p className="muted">Chaque candidat « retenu » apparaît ici. Indiquez sa date de prise de poste : les points à 30, 60 et 90 jours sont calculés. Appelez l’employeur et le salarié, puis notez ce qui en ressort.</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="dash-card">
        <h2><CalendarCheck size={20} /> Points à faire cette semaine</h2>
        {due.length ? (
          <ul className="plus-list">
            {due.map(({ t, d, late }) => <li key={`${t.id}-${d}`}><div><b>{t.name} · J+{d}</b><small>{t.offer} chez {t.company}</small></div><span className={`badge ${late ? 'refusee' : 'entretien'}`}>{late ? 'En retard' : fr(addDays(t.start, d))}</span></li>)}
          </ul>
        ) : <p className="muted">Rien à faire dans les 7 prochains jours.</p>}
      </div>
      {trials.length ? (
        <div className="list">
          {trials.map((t) => (
            <article key={t.id} className="item">
              <div className="item-head">
                <h3>{t.name}</h3>
                <button className="link-btn" onClick={() => open(t.userId)}><UserRound size={15} /> Fiche</button>
              </div>
              <p>{t.offer} · {t.company}</p>
              <label className="status-select">Prise de poste<input type="date" value={t.start} onChange={(e) => e.target.value && void save(t, { start: e.target.value })} /></label>
              {t.start && (
                <div className="trial-grid">
                  {DAYS.map((d) => {
                    const c = t.checks[d] ?? { done: false, rating: '', note: '' }
                    const set = (p: Partial<Check>) => save(t, { checks: { ...t.checks, [d]: { ...c, ...p } } })
                    return (
                      <div key={d} className={c.done ? 'trial done' : 'trial'}>
                        <div className="trial-head"><b>J+{d}</b><small>{fr(addDays(t.start, d))}</small></div>
                        <select aria-label={`Bilan J+${d}`} value={c.rating} onChange={(e) => void set({ rating: e.target.value })}>
                          <option value="">Bilan…</option>
                          {Object.entries(ratings).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <textarea aria-label={`Notes J+${d}`} rows={2} defaultValue={c.note} placeholder="Ce qu’ont dit l’employeur et le salarié" onBlur={(e) => e.target.value !== c.note && void set({ note: e.target.value })} maxLength={1500} />
                        <label className="consent"><input type="checkbox" checked={c.done} onChange={(e) => void set({ done: e.target.checked })} /> Point fait</label>
                      </div>
                    )
                  })}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : <p className="empty">Aucun candidat retenu pour l’instant. Passez une candidature à l’étape « Retenue » pour suivre sa période d’essai.</p>}
    </div>
  )
}

// ---------------- Diffusion des offres ----------------
const SITE = typeof location === 'undefined' ? '' : location.origin

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > max && line) { lines.push(line); line = word } else line = test
  }
  if (line) lines.push(line)
  return lines
}

function draw(canvas: HTMLCanvasElement, o: Offer) {
  const ctx = canvas.getContext('2d')!
  const W = 1080
  canvas.width = W; canvas.height = W
  const g = ctx.createLinearGradient(0, 0, W, W)
  g.addColorStop(0.15, '#112241'); g.addColorStop(1, '#146cb1')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, W)
  ctx.strokeStyle = 'rgba(66,168,203,.22)'; ctx.lineWidth = 120
  ctx.beginPath(); ctx.roundRect(W - 260, -220, 520, 520, 110); ctx.stroke()
  // Logo
  ctx.save(); ctx.translate(80, 80); ctx.scale(0.42, 0.42)
  const logo: [string, string][] = [
    ['#42a8cb', 'M10 0h100q10 0 10 10v42H63q-10 0-10 10v53H10q-10 0-10-10V10Q0 0 10 0z'],
    ['#ffffff', 'M121 52h53q10 0 10 10v103q0 10-10 10H63q-10 0-10-10v-50h58q10 0 10-10z'],
    ['#9cc8ea', 'M10 122h43v43q0 10 10 10h57v32q0 10-10 10H10q-10 0-10-10v-75q0-10 10-10z'],
  ]
  for (const [c, d] of logo) { ctx.fillStyle = c; ctx.fill(new Path2D(d)) }
  ctx.restore()
  ctx.fillStyle = '#fff'; ctx.font = '700 40px "Montserrat Variable", sans-serif'
  ctx.fillText('RH EXPERT', 180, 130)
  ctx.fillStyle = '#a9dcec'; ctx.font = '600 30px "Montserrat Variable", sans-serif'
  ctx.fillText('ON RECRUTE', 80, 330)
  ctx.fillStyle = '#fff'; ctx.font = '700 76px "Montserrat Variable", sans-serif'
  let y = 420
  for (const l of wrap(ctx, o.title, W - 160).slice(0, 3)) { ctx.fillText(l, 80, y); y += 88 }
  y += 20
  ctx.font = '500 36px "Open Sans Variable", sans-serif'; ctx.fillStyle = '#e1ebf6'
  const company = o.hideCompany ? 'Entreprise confidentielle' : o.company
  for (const l of [company, [o.city, o.contract].filter(Boolean).join(' · '), o.experience && `Expérience : ${o.experience}`].filter(Boolean) as string[]) { ctx.fillText(l, 80, y); y += 54 }
  if (o.deadline) { ctx.fillStyle = '#a9dcec'; ctx.fillText(`Candidatures jusqu’au ${o.deadline.split('-').reverse().join('/')}`, 80, y + 10) }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(80, W - 200, W - 160, 110, 22); ctx.fill()
  ctx.fillStyle = '#112241'; ctx.font = '700 36px "Montserrat Variable", sans-serif'
  ctx.fillText('Postulez sur', 120, W - 132)
  ctx.fillStyle = '#146cb1'; ctx.font = '600 30px "Open Sans Variable", sans-serif'
  ctx.fillText(SITE.replace(/^https?:\/\//, '') + '/offres', 120, W - 96)
}

function message(o: Offer) {
  return [
    `🔵 RH EXPERT recrute : *${o.title}*`,
    o.hideCompany ? 'Entreprise confidentielle' : o.company,
    [o.city, o.contract, o.experience].filter(Boolean).join(' · '),
    o.deadline ? `Candidatures jusqu’au ${o.deadline.split('-').reverse().join('/')}` : '',
    '',
    `Créez votre compte gratuit et postulez en un clic : ${SITE}/offres`,
  ].filter((l, i, a) => l || (i > 0 && a[i - 1])).join('\n')
}

export function ShareTab() {
  const { offers, error } = useOffers()
  const [offerId, setOfferId] = useState(0)
  const [copied, setCopied] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const published = offers?.filter((o) => o.status === 'publiee') ?? []
  const o = published.find((x) => x.id === offerId) ?? published[0]

  useEffect(() => { if (o && canvas.current) void document.fonts.ready.then(() => canvas.current && draw(canvas.current, o)) }, [o])

  if (error) return <p className="alert" role="alert">{error}</p>
  if (!offers) return <p aria-busy="true">Chargement…</p>
  if (!o) return <p className="empty">Aucune offre publiée. Publiez une offre pour préparer sa diffusion.</p>
  const text = message(o)

  function download() {
    canvas.current?.toBlob((b) => {
      if (!b) return
      const url = URL.createObjectURL(b)
      Object.assign(document.createElement('a'), { href: url, download: `offre-${o.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}.png` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }
  async function copy() {
    await navigator.clipboard.writeText(text)
    setCopied(true); setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="plus">
      <p className="muted">Une image carrée prête pour Facebook et les statuts WhatsApp, et le message à coller avec. Les candidats sont envoyés vers la page des offres, où ils créent leur compte.</p>
      <label className="status-select">Offre publiée
        <select value={o.id} onChange={(e) => setOfferId(Number(e.target.value))}>
          {published.map((x) => <option key={x.id} value={x.id}>{x.title} · {x.company}</option>)}
        </select>
      </label>
      <div className="share-grid">
        <canvas ref={canvas} className="share-canvas" aria-label={`Visuel de l’offre ${o.title}`} />
        <div className="dash-card share-side">
          <h2>Message</h2>
          <pre className="share-text">{text}</pre>
          <div className="actions">
            <button className="btn" onClick={download}><Download size={18} /> Télécharger l’image</button>
            <button className="btn btn-outline" onClick={() => void copy()}>{copied ? <><Check size={18} /> Copié</> : <><Copy size={18} /> Copier le message</>}</button>
            <a className="btn btn-outline" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle size={18} /> Envoyer sur WhatsApp</a>
            <a className="btn btn-outline" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${SITE}/offres`)}`} target="_blank" rel="noreferrer"><Share2 size={18} /> Partager sur Facebook</a>
          </div>
        </div>
      </div>
    </div>
  )
}
