import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { CheckCircle2, Clock } from 'lucide-react'
import { api, json, useAuth } from '../auth'

const MAX_LEAVES = 3

type Session = { remaining: number; left: number; answers: (number | null)[]; questions: { text: string; options: string[] }[] }

export default function Test() {
  const { id } = useParams()
  const { me, loading } = useAuth()
  const [session, setSession] = useState<Session>()
  const [answers, setAnswers] = useState<(number | null)[]>([])
  const [endsAt, setEndsAt] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [phase, setPhase] = useState<'intro' | 'running' | 'sending' | 'done'>('intro')
  const [error, setError] = useState('')
  const [alertBox, setAlertBox] = useState<'leave' | 'confirm' | null>(null)
  const [left, setLeft] = useState(0)
  const state = useRef({ answers, left: 0 })
  state.current.answers = answers
  const queue = useRef(Promise.resolve())

  // Les envois passent l'un après l'autre, pour qu'une ancienne sauvegarde n'écrase pas une plus récente.
  const save = useCallback((done: boolean) => {
    const run = () => api(`/me/applications/${id}/test`, json('PUT', { answers: state.current.answers, left: state.current.left, done }))
    const result = queue.current.then(run)
    queue.current = result.then(() => {}, () => {})
    return result
  }, [id])

  const finish = useCallback(async () => {
    setPhase('sending')
    setError('')
    try {
      await save(true)
    } catch {
      /* les réponses déjà sauvegardées comptent ; le serveur clôt le test à la fin du chrono */
    }
    setPhase('done')
  }, [save])

  useEffect(() => {
    if (phase !== 'running') return
    const timer = setInterval(() => setNow(Date.now()), 500)
    let last = 0
    let wasFullscreen = Boolean(document.fullscreenElement)
    const violation = () => {
      // Quitter l'onglet ferme souvent aussi le plein écran : une seule sortie pour les deux.
      if (Date.now() - last < 1500) return
      last = Date.now()
      state.current.left++
      setLeft(state.current.left)
      if (state.current.left >= MAX_LEAVES) void finish()
      else {
        setAlertBox('leave')
        save(false).catch(() => {})
      }
    }
    const hidden = () => { if (document.hidden) violation() }
    const screen = () => {
      if (!document.fullscreenElement && wasFullscreen) violation()
      wasFullscreen = Boolean(document.fullscreenElement)
    }
    const block = (e: Event) => e.preventDefault()
    const blocked = ['copy', 'cut', 'paste', 'contextmenu', 'dragstart']
    document.addEventListener('visibilitychange', hidden)
    document.addEventListener('fullscreenchange', screen)
    blocked.forEach((e) => document.addEventListener(e, block))
    document.body.classList.add('exam-mode')
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hidden)
      document.removeEventListener('fullscreenchange', screen)
      blocked.forEach((e) => document.removeEventListener(e, block))
      document.body.classList.remove('exam-mode')
    }
  }, [phase, finish, save])
  useEffect(() => {
    if (phase === 'done' && document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [phase])
  useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }, [])
  useEffect(() => {
    if (phase === 'running' && now >= endsAt) void finish()
  }, [phase, now, endsAt, finish])

  if (loading) return <div className="section wrap" aria-busy="true">Chargement…</div>
  if (!me) return <Navigate to="/connexion" replace />

  const fullscreen = () => document.documentElement.requestFullscreen?.().catch(() => {})
  async function start() {
    void fullscreen()
    setError('')
    try {
      const s = await api<Session>(`/me/applications/${id}/test/start`, { method: 'POST' })
      setSession(s)
      state.current.left = s.left
      setLeft(s.left)
      setAnswers(s.questions.map((_, i) => s.answers[i] ?? null))
      setNow(Date.now())
      setEndsAt(Date.now() + s.remaining)
      setPhase('running')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  function choose(i: number, value: number) {
    const next = answers.map((a, j) => (j === i ? value : a))
    state.current.answers = next
    setAnswers(next)
    save(false).then(() => setError(''), () => setError('Connexion instable : vos dernières réponses ne sont pas encore enregistrées. Continuez, nous réessayons à la prochaine réponse.'))
  }
  const missing = answers.filter((a) => a === null).length

  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000))
  return (
    <section className="section soft">
      <div className="wrap medium">
        {phase === 'intro' ? (
          <div className="panel exam-card">
            <Clock size={40} />
            <h1>Test de recrutement</h1>
            <ul>
              <li>Le chrono démarre dès que vous commencez et ne s’arrête pas, même si vous fermez la page.</li>
              <li>Vous n’avez qu’une seule tentative.</li>
              <li>Vos réponses sont enregistrées au fur et à mesure. En cas de coupure, revenez tant qu’il reste du temps.</li>
              <li><strong>Mode antifraude :</strong> le test s’ouvre en plein écran (sur ordinateur et Android), le copier-coller est bloqué.</li>
              <li>Changer d’onglet, d’application ou quitter le plein écran est signalé au recruteur. <strong>À la 3e sortie, le test se termine automatiquement.</strong></li>
            </ul>
            {error && <p className="alert" role="alert">{error}</p>}
            <div className="actions">
              <button className="btn" onClick={start}>Commencer le test</button>
              <Link className="btn btn-outline" to="/espace">Plus tard</Link>
            </div>
          </div>
        ) : phase === 'done' ? (
          <div className="panel exam-card">
            <CheckCircle2 size={48} />
            <h1>Test terminé</h1>
            <p>Merci. L’équipe RH EXPERT va examiner vos réponses et vous tiendra informé dans « Mes candidatures ».</p>
            <div className="actions"><Link className="btn" to="/espace">Retour à mon espace</Link></div>
          </div>
        ) : session && (
          <>
            <div className={`exam-bar${seconds < 60 ? ' urgent' : ''}`}>
              <span><Clock size={19} /> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
              <span>{answers.filter((a) => a !== null).length} / {answers.length} réponses</span>
            </div>
            {error && <p className="alert" role="alert">{error}</p>}
            <div className="list">
              {session.questions.map((q, i) => (
                <fieldset key={i} className="item question" disabled={phase === 'sending'}>
                  <legend>Question {i + 1}</legend>
                  <p className="pre">{q.text}</p>
                  {q.options.map((o, j) => (
                    <label key={j} className={answers[i] === j ? 'option on' : 'option'}>
                      <input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => choose(i, j)} />
                      <span>{o}</span>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
            <div className="actions">
              <button className="btn" disabled={phase === 'sending'} onClick={() => setAlertBox('confirm')}>{phase === 'sending' ? 'Envoi…' : 'Terminer le test'}</button>
            </div>
            {alertBox && phase === 'running' && (
              <div className="exam-overlay" role="alertdialog" aria-modal="true" aria-labelledby="exam-alert">
                <div className="panel exam-card">
                  {alertBox === 'leave' ? (
                    <>
                      <h2 id="exam-alert">Vous avez quitté le test</h2>
                      <p>Cette sortie est signalée au recruteur ({left} sur {MAX_LEAVES}). {MAX_LEAVES - left > 1 ? `Encore ${MAX_LEAVES - left} sorties et` : 'À la prochaine sortie,'} votre test sera terminé automatiquement.</p>
                      <div className="actions"><button className="btn" autoFocus onClick={() => { void fullscreen(); setAlertBox(null) }}>Revenir au test</button></div>
                    </>
                  ) : (
                    <>
                      <h2 id="exam-alert">Terminer le test ?</h2>
                      <p>{missing ? `Il reste ${missing} question(s) sans réponse. ` : ''}Vous ne pourrez plus modifier vos réponses.</p>
                      <div className="actions">
                        <button className="btn" onClick={() => void finish()}>Envoyer mes réponses</button>
                        <button className="btn btn-outline" autoFocus onClick={() => setAlertBox(null)}>Continuer le test</button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
