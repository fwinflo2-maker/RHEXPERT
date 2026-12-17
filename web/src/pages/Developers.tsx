import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { BookOpen, Copy, KeyRound, Trash2 } from 'lucide-react'
import { api, json, useAuth } from '../auth'

type Key = { id: number; name: string; hint: string; createdAt: number; usedAt: number | null }
const date = (t: number) => new Date(t).toLocaleDateString('fr-FR')

export function ApiKeys() {
  const [keys, setKeys] = useState<Key[]>()
  const [fresh, setFresh] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(() => api<Key[]>('/me/api-keys').then(setKeys, (e: Error) => setError(e.message)), [])
  useEffect(() => { void load() }, [load])

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setError('')
    setCopied(false)
    try {
      const { key } = await api<{ key: string }>('/me/api-keys', json('POST', Object.fromEntries(new FormData(form))))
      setFresh(key)
      form.reset()
      void load()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  async function revoke(k: Key) {
    if (!window.confirm(`Révoquer la clé « ${k.name} » ? Les applications qui l’utilisent cesseront de fonctionner.`)) return
    setError('')
    try {
      await api(`/me/api-keys/${k.id}`, { method: 'DELETE' })
      setFresh('')
      void load()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  if (!keys) return error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>
  return (
    <div className="apikeys">
      <div className="dash-card">
        <h2><KeyRound size={20} /> Créer une clé API</h2>
        <p className="muted">Une clé permet à votre site ou à votre logiciel de lire les offres publiées, de calculer une compatibilité et, avec un compte entreprise, de déposer des besoins. Elle ne donne accès à aucun candidat.</p>
        <form className="form" onSubmit={create}>
          <label>Nom de la clé<input name="name" required maxLength={190} placeholder="Ex. : Site carrières" /></label>
          <div className="actions">
            <button className="btn">Créer la clé</button>
            <Link className="btn btn-outline" to="/documentation?guide=api"><BookOpen size={18} /> Lire la documentation</Link>
          </div>
        </form>
        {fresh && (
          <div className="apikeys-fresh" role="status">
            <p><strong>Copiez cette clé maintenant.</strong> Elle ne sera plus affichée.</p>
            <code>{fresh}</code>
            <div><button type="button" className="btn btn-outline" onClick={() => navigator.clipboard.writeText(fresh).then(() => setCopied(true), () => setError('La copie a échoué. Sélectionnez la clé et copiez-la à la main.'))}><Copy size={17} /> {copied ? 'Copiée' : 'Copier'}</button></div>
          </div>
        )}
        {error && <p className="alert" role="alert">{error}</p>}
      </div>
      <div className="list">
        {keys.length ? keys.map((k) => (
          <article key={k.id} className="item">
            <div className="item-head"><h3>{k.name}</h3><span className="badge">{k.hint}</span></div>
            <p className="muted">Créée le {date(k.createdAt)} · {k.usedAt ? `dernière utilisation le ${date(k.usedAt)}` : 'jamais utilisée'}</p>
            <div className="actions"><button className="btn btn-outline" onClick={() => revoke(k)}><Trash2 size={17} /> Révoquer</button></div>
          </article>
        )) : <p className="empty">Aucune clé pour l’instant.</p>}
      </div>
    </div>
  )
}

export default function Developers() {
  const { me, loading } = useAuth()
  if (loading) return <div className="section wrap" aria-busy="true">Chargement…</div>
  if (!me) return (
    <div className="section wrap narrow">
      <h1>API RH EXPERT</h1>
      <p>Connectez-vous pour créer une clé API.</p>
      <div className="actions"><Link className="btn" to="/connexion">Me connecter</Link><Link className="btn btn-outline" to="/documentation?guide=api">Lire la documentation</Link></div>
    </div>
  )
  if (me.admin) return <Navigate to="/admin" replace />
  return (
    <>
      <header className="office-head"><div><h1>API</h1></div></header>
      <div className="office-body"><ApiKeys /></div>
    </>
  )
}
