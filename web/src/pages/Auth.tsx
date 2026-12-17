import { PasswordInput } from '../PasswordInput'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Building2, UserRound } from 'lucide-react'
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import * as m from 'motion/react-m'
import { api, home, json, useAuth } from '../auth'
import AuthLayout from './AuthLayout'

export default function Auth({ mode }: { mode: 'login' | 'register' }) {
  const { me, loading, refresh } = useAuth()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [twofa, setTwofa] = useState(false)
  const register = mode === 'register'
  const [params, setParams] = useSearchParams()
  const company = params.get('type') === 'entreprise'

  if (!loading && me) return <Navigate to={!register && me.admin ? '/admin' : home(me)} replace />

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setError('')
    setBusy(true)
    try {
      await api(`/auth/${mode}`, json('POST', { email: f.get('email'), password: f.get('password'), code: f.get('code') ?? undefined, consent: f.get('consent') === 'on', kind: register && company ? 'entreprise' : 'candidat' }))
      await refresh()
    } catch (err) {
      if ((err as { twofa?: boolean }).twofa) setTwofa(true)
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
        title={register ? 'Créer mon compte' : 'Se connecter'}
        lead={!register ? 'Accédez à votre espace RH EXPERT.' : company ? 'Déposez vos besoins de recrutement. Nous trouvons les candidats et nous les testons.' : 'Déposez votre CV une fois, et donnez-vous plus de chances d’être repéré.'}
    >
          <LazyMotion features={domAnimation}><MotionConfig reducedMotion="user">
          <m.form key={mode} className="form" onSubmit={submit} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45, ease: [.22, 1, .36, 1] }}>
            {register && (
              <div className="kind" role="group" aria-label="Type de compte">
                <button type="button" aria-pressed={!company} onClick={() => setParams({}, { replace: true })}><UserRound size={22} /> Je cherche un emploi</button>
                <button type="button" aria-pressed={company} onClick={() => setParams({ type: 'entreprise' }, { replace: true })}><Building2 size={22} /> Je recrute</button>
              </div>
            )}
            <label>{register && company ? 'E-mail professionnel' : 'E-mail'}<input name="email" type="email" required autoComplete="email" /></label>
            <label>Mot de passe
              <PasswordInput name="password" required minLength={register ? 8 : undefined} autoComplete={register ? 'new-password' : 'current-password'} />
              {register && <small>8 caractères minimum</small>}
            </label>
            {!register && <Link className="authx-forgot" to="/mot-de-passe-oublie">Mot de passe oublié ?</Link>}
            {!register && twofa && (
              <label>Code de vérification (2FA)
                <input name="code" autoFocus autoComplete="one-time-code" maxLength={20} />
                <small>Les 6 chiffres de votre application, ou un code de secours.</small>
              </label>
            )}
            {register && (
              <label className="check">
                <input key={String(company)} name="consent" type="checkbox" required />
                <m.span key={company ? 'e' : 'c'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .3 }}>{company ? 'J’accepte que RH EXPERT conserve les informations de mon entreprise et mes besoins de recrutement pour traiter mes demandes et me recontacter.' : 'J’accepte que RH EXPERT conserve mon profil et mon CV pour me proposer des opportunités d’emploi.'} Je peux supprimer mon compte à tout moment. J’ai lu les <a href="/conditions" target="_blank" rel="noreferrer">conditions</a> et la <a href="/confidentialite" target="_blank" rel="noreferrer">politique de confidentialité</a>.</m.span>
              </label>
            )}
            {error && <p className="alert" role="alert">{error}</p>}
            <button className="btn" disabled={busy}>{busy ? 'Un instant…' : register ? 'Créer mon compte' : 'Me connecter'}</button>
            <p className="form-alt">
              {register
                ? <>Déjà inscrit ? <Link to="/connexion">Se connecter</Link></>
                : <>Pas encore de compte ? <Link to="/inscription">Créer mon compte</Link></>}
            </p>
          </m.form>
          </MotionConfig></LazyMotion>
    </AuthLayout>
  )
}
