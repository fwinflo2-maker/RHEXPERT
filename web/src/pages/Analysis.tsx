import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { api, json, useAuth, type Me } from '../auth'

type Result = { profile: Record<string, string>; strengths: string[]; improvements: string[] }
type State = { available: boolean; analysis: Result | null }

export default function Analysis({ me, onProfileFilled }: { me: Me; onProfileFilled: () => void }) {
  const { refresh } = useAuth()
  const [state, setState] = useState<State>()
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string }>()

  useEffect(() => {
    api<State>('/me/analysis').then(setState, () => {})
  }, [])

  if (!state?.available || !me.cv) return null
  const result = state.analysis
  const fillable = result ? Object.entries(result.profile).filter(([k, v]) => v && !me.profile[k]) : []

  async function run() {
    setBusy(true)
    setMessage(undefined)
    try {
      setState(await api<State>('/me/analysis', json('POST', { consent })))
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function fill() {
    if (!window.confirm('Compléter les champs vides de votre profil avec les informations lues dans votre CV ? Les modifications non enregistrées du formulaire seront perdues.')) return
    setBusy(true)
    setMessage(undefined)
    try {
      await api('/me/profile', json('PUT', { ...me.profile, ...Object.fromEntries(fillable) }))
      await refresh()
      onProfileFilled()
      setMessage({ ok: true, text: 'Profil complété. Relisez-le et corrigez ce qui doit l’être.' })
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel analysis">
      <h3><Sparkles size={20} /> Analyse de mon CV</h3>
      {result ? (
        <>
          {fillable.length > 0 && <button type="button" className="btn" disabled={busy} onClick={fill}>Remplir mon profil avec mon CV</button>}
          <h4>Vos points forts</h4>
          <ul>{result.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
          <h4>Pour améliorer votre CV</h4>
          <ol>{result.improvements.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <small>Conseils générés par une IA. Ils peuvent contenir des erreurs.</small>
        </>
      ) : (
        <>
          <p className="muted">Recevez des conseils pour améliorer votre CV, et remplissez votre profil en un clic.</p>
          <label className="consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>J’accepte que mon CV soit analysé automatiquement par l’IA de RH EXPERT.</span>
          </label>
          <button type="button" className="btn" disabled={busy} onClick={() => consent ? run() : setMessage({ ok: false, text: 'Cochez la case pour autoriser l’analyse.' })}>
            {busy ? 'Analyse en cours, cela peut prendre une ou deux minutes…' : 'Analyser mon CV'}
          </button>
        </>
      )}
      {message && <p className={message.ok ? 'notice' : 'alert'} role="status">{message.text}</p>}
    </div>
  )
}
