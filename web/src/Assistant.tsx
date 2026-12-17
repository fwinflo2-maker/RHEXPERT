import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowUp, ArrowUpRight, Check, RefreshCw, SquarePen, X } from 'lucide-react'
import { api, json, useAuth } from './auth'

type Status = { available: boolean; role: 'admin' | 'entreprise' | 'candidat' }
type Message = { role: 'user' | 'assistant'; content: string; actions?: string[] }

const starters: Record<Status['role'], string[]> = {
  admin: ['Quels besoins attendent ma validation ?', 'Résume les candidatures reçues et dis-moi qui voir en premier', 'Crée un test de 10 questions pour ma dernière offre'],
  entreprise: ['Aide-moi à déposer un besoin de recrutement', 'Qui me conseillez-vous de rencontrer en premier ?', 'Où en sont mes recrutements ?'],
  candidat: ['Quelles offres me correspondent ?', 'Aide-moi à améliorer mon profil', 'Où en sont mes candidatures ?'],
}

const pitch: Record<Status['role'], string> = {
  admin: 'valider des besoins, publier des offres, créer des tests, suivre les candidatures, rédiger les dossiers',
  entreprise: 'déposer vos besoins de recrutement et vous présenter les meilleurs candidats',
  candidat: 'compléter votre profil, trouver les offres qui vous vont et postuler pour vous',
}

/** Le visage de Talia : ses yeux suivent le pointeur et clignent. */
function Orb({ size = 40, thinking = false }: { size?: number; thinking?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const look = (e: PointerEvent) => {
      const el = ref.current
      if (!el) return
      const box = el.getBoundingClientRect()
      const x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2
      const k = size * .085 / Math.max(Math.hypot(x, y), 90)
      el.style.setProperty('--lx', `${x * k}px`)
      el.style.setProperty('--ly', `${y * k}px`)
    }
    addEventListener('pointermove', look)
    return () => removeEventListener('pointermove', look)
  }, [size])
  return (
    <span ref={ref} className={thinking ? 'talia think' : 'talia'} style={{ '--s': `${size}px` } as CSSProperties} aria-hidden="true">
      <span className="talia-face"><i /><i /></span>
    </span>
  )
}

export const openAssistant = () => window.dispatchEvent(new Event('rhx:assistant'))
/** Ouvre Talia avec une question déjà écrite : la personne la relit et l'envoie. */
export const askAssistant = (question: string) => window.dispatchEvent(new CustomEvent('rhx:assistant', { detail: question }))

export default function Assistant() {
  const { me } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<Status>()
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const email = me?.email

  useEffect(() => {
    const show = (e: Event) => {
      setOpen(true)
      if (e instanceof CustomEvent && typeof e.detail === 'string') setText(e.detail)
    }
    addEventListener('rhx:assistant', show)
    return () => removeEventListener('rhx:assistant', show)
  }, [])
  // Une conversation n'appartient qu'au compte qui l'a tenue.
  useEffect(() => {
    setMessages([])
    setStatus(undefined)
    setOpen(false)
  }, [email])
  useEffect(() => {
    if (open && email) api<Status>('/me/assistant').then(setStatus, (e: Error) => setError(e.message))
  }, [open, email, pathname])
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: 'nearest' })
  }, [messages, busy, open])

  if (!me || pathname.startsWith('/test/')) return null

  async function ask(question: string) {
    const content = question.trim()
    if (!content || busy) return
    const next: Message[] = [...messages, { role: 'user', content }]
    setMessages(next)
    setText('')
    setError('')
    setBusy(true)
    try {
      // Les actions déjà faites sont rappelées au modèle, pour qu'il ne les refasse pas.
      const history = next.map((m) => ({ role: m.role, content: m.actions?.length ? `${m.content}\n(Actions effectuées : ${m.actions.join(' ; ')})` : m.content }))
      const { reply, actions } = await api<{ reply: string; actions: string[] }>('/me/assistant', json('POST', { messages: history, page: pathname }))
      setMessages([...next, { role: 'assistant', content: reply, actions }])
    } catch (e) {
      setMessages(messages)
      setText(content)
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    void ask(text)
  }

  if (!open) return (
    <button className="assistant-fab no-print" onClick={() => setOpen(true)} aria-label="Parler à Talia, la consultante IA">
      <Orb size={62} />
      <span className="talia-hint"><b>Talia</b>Besoin d’un coup de main ?</span>
    </button>
  )
  const hello = me.profile.firstName ? `Bonjour ${me.profile.firstName}` : 'Bonjour'
  return (
    <aside className="nzela no-print" aria-label="Talia, consultante IA" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <header>
        <Orb size={44} thinking={busy} />
        <div>
          <strong>Talia</strong>
          <span className={status?.available ? 'online' : undefined}>{status?.available ? 'En ligne · Consultante RH' : 'Consultante RH · IA'}</span>
        </div>
        {messages.length > 0 && <button disabled={busy} onClick={() => { setMessages([]); setError('') }} aria-label="Nouvelle conversation" title="Nouvelle conversation"><SquarePen size={20} /></button>}
        <button onClick={() => setOpen(false)} aria-label="Fermer"><X size={22} /></button>
      </header>
      {status?.available ? (
        <>
          <div className="assistant-body" aria-live="polite">
            {!messages.length && (
              <div className="nzela-welcome">
                <Orb size={112} />
                <h3>{hello}, je suis Talia</h3>
                <p>Je peux {pitch[status.role]}.</p>
                <div className="starters">
                  {starters[status.role].map((x) => <button key={x} type="button" disabled={busy} onClick={() => ask(x)}><span>{x}</span><ArrowUpRight size={18} /></button>)}
                </div>
              </div>
            )}
            <div className="chat">
              {messages.map((m, i) => (
                <div key={i} className={`nzela-row ${m.role}`}>
                  {m.role === 'assistant' && <Orb size={28} />}
                  <div className={`bubble ${m.role}`}>
                    {m.content}
                    {m.actions?.map((a, j) => <span key={j} className="assistant-action"><Check size={15} /> {a}</span>)}
                    {Boolean(m.actions?.length) && <button type="button" className="assistant-refresh" onClick={() => location.reload()}><RefreshCw size={14} /> Actualiser la page</button>}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="nzela-row assistant">
                  <Orb size={28} thinking />
                  <div className="bubble assistant nzela-typing" role="status" aria-label="Talia réfléchit"><i /><i /><i /></div>
                </div>
              )}
              <div ref={end} />
            </div>
          </div>
          {error && <p className="alert" role="alert">{error}</p>}
          <form className="chat-form" onSubmit={submit}>
            <input autoFocus aria-label="Votre message à Talia" placeholder="Écrivez à Talia…" value={text} maxLength={4000} disabled={busy} onChange={(e) => setText(e.target.value)} />
            <button aria-label="Envoyer" disabled={busy || !text.trim()}><ArrowUp size={21} /></button>
          </form>
          <small>Une IA peut se tromper. Vérifiez ce qui compte.</small>
        </>
      ) : (
        <div className="assistant-body">
          {status ? (
            <div className="nzela-welcome">
              <Orb size={112} />
              <span className="nzela-soon">Bientôt disponible</span>
              <h3>{hello}, je suis Talia</h3>
              <p>Votre consultante IA arrive bientôt. Je pourrai {pitch[status.role]}.</p>
            </div>
          ) : error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>}
        </div>
      )}
    </aside>
  )
}
