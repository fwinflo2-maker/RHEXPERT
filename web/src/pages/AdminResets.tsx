import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Copy, KeyRound, MessageCircle } from 'lucide-react'
import { api, json } from '../auth'

/** Propriétaire : remettre un lien de réinitialisation à une personne qui a oublié son mot de passe. */
export default function Resets() {
  const [requests, setRequests] = useState<{ email: string; at: number }[]>([])
  const [link, setLink] = useState<{ email: string; message: string }>()
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const load = useCallback(() => api<{ email: string; at: number }[]>('/admin/owner/resets').then(setRequests, (e: Error) => setError(e.message)), [])
  useEffect(() => { void load() }, [load])
  async function create(email: string) {
    setError('')
    setLink(undefined)
    setCopied(false)
    try {
      const { token } = await api<{ token: string }>('/admin/owner/resets', json('POST', { email }))
      setLink({ email, message: `Bonjour, voici votre lien RH EXPERT pour choisir un nouveau mot de passe (valable 1 heure, une seule fois) :\n${location.origin}/reinitialiser#${token}` })
      await load()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void create(String(new FormData(e.currentTarget).get('email')))
  }
  return (
    <section className="dash-card">
      <h2>Mots de passe oubliés</h2>
      <p className="muted">Vérifiez que c’est bien la bonne personne (appelez-la) avant de lui envoyer un lien.</p>
      <form className="dash-invite" onSubmit={submit}>
        <input name="email" type="email" required aria-label="E-mail du compte" placeholder="E-mail du compte" />
        <button className="btn"><KeyRound size={18} /> Créer le lien</button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
      {link && (
        <div className="dash-code">
          <p>Envoyez ce message à {link.email}, et à personne d’autre.</p>
          <pre>{link.message}</pre>
          <div className="settings-actions">
            <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(link.message)}`} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Envoyer par WhatsApp</a>
            <button type="button" className="btn btn-outline" onClick={() => navigator.clipboard.writeText(link.message).then(() => setCopied(true), () => setError('Copie impossible : sélectionnez le message à la main.'))}><Copy size={17} /> {copied ? 'Copié' : 'Copier'}</button>
          </div>
        </div>
      )}
      {requests.length > 0 && (
        <ul className="dash-recent">
          {requests.map((r) => (
            <li key={r.email}>
              <div><strong>{r.email}</strong><span>Demande du {new Date(r.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span></div>
              <button type="button" className="btn btn-outline" onClick={() => create(r.email)}>Créer le lien</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
