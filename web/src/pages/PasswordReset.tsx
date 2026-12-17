import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, json, useAuth } from '../auth'
import { PasswordInput } from '../PasswordInput'
import { contact } from '../data'
import AuthLayout from './AuthLayout'

export function ForgotPassword() {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    try {
      await api('/auth/forgot', json('POST', { email: new FormData(e.currentTarget).get('email') }))
      setSent(true)
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <AuthLayout title="Mot de passe oublié" lead={sent ? 'Votre demande est enregistrée.' : 'Indiquez l’e-mail de votre compte.'}>
      {sent ? (
        <div className="form">
          <p className="notice" role="status">Si un compte existe avec cette adresse, notre équipe pourra vous remettre un lien pour choisir un nouveau mot de passe.</p>
          <p className="authx-help">Pour aller plus vite, appelez-nous au <a href={contact.tel}>{contact.phone}</a>.</p>
          <Link className="btn" to="/connexion">Retour à la connexion</Link>
        </div>
      ) : (
        <form className="form" onSubmit={submit}>
          <label>E-mail<input name="email" type="email" required autoComplete="email" /></label>
          {error && <p className="alert" role="alert">{error}</p>}
          <button className="btn">Demander un lien</button>
          <p className="form-alt"><Link to="/connexion">Retour à la connexion</Link></p>
        </form>
      )}
    </AuthLayout>
  )
}

export function ResetPassword() {
  const { refresh } = useAuth()
  // Le jeton est après le # : il n'est envoyé ni dans les journaux du serveur ni aux autres sites.
  const token = useLocation().hash.slice(1)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setError('')
    if (f.get('password') !== f.get('confirm')) return setError('Les deux mots de passe ne sont pas identiques.')
    try {
      await api('/auth/reset', json('POST', { token, password: f.get('password') }))
      await refresh()
      setDone(true)
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <AuthLayout title="Nouveau mot de passe" lead={done ? 'C’est fait.' : token ? 'Choisissez votre nouveau mot de passe.' : 'Ce lien est incomplet.'}>
      {done ? (
        <div className="form">
          <p className="notice" role="status">Votre mot de passe est changé. Vous pouvez vous connecter.</p>
          <Link className="btn" to="/connexion">Me connecter</Link>
        </div>
      ) : token ? (
        <form className="form" onSubmit={submit}>
          <label>Nouveau mot de passe<PasswordInput name="password" required minLength={8} autoComplete="new-password" /><small>8 caractères minimum</small></label>
          <label>Confirmez le mot de passe<PasswordInput name="confirm" required minLength={8} autoComplete="new-password" /></label>
          {error && <p className="alert" role="alert">{error}</p>}
          <button className="btn">Enregistrer</button>
        </form>
      ) : (
        <div className="form"><Link className="btn" to="/mot-de-passe-oublie">Demander un nouveau lien</Link></div>
      )}
    </AuthLayout>
  )
}
