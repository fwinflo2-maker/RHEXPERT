import { useLayoutEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BadgeCheck, Gauge, ShieldCheck } from 'lucide-react'
import { Logo } from '../components'

/** Connexion, inscription, mot de passe : un seul écran, sans menu ni pied de page du site. */
export default function AuthLayout({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  useLayoutEffect(() => {
    document.body.classList.add('app-mode')
    return () => document.body.classList.remove('app-mode')
  }, [])
  return (
    <div className="authx">
      <aside className="authx-side">
        <Link to="/" aria-label="RH EXPERT, accueil"><Logo dark /></Link>
        <div>
          <h2>Valoriser les talents, accompagner la performance</h2>
          <ul>
            <li><BadgeCheck size={20} /> Un seul profil pour toutes vos candidatures</li>
            <li><Gauge size={20} /> Des candidats testés pour les entreprises</li>
            <li><ShieldCheck size={20} /> Vos données protégées</li>
          </ul>
        </div>
        <small>RH EXPERT, conseil et recrutement</small>
      </aside>
      <div className="authx-main">
        <Link to="/" className="authx-back"><ArrowLeft size={17} /> Retour au site</Link>
        <div className="authx-box">
          <Link to="/" className="authx-logo" aria-label="RH EXPERT, accueil"><Logo /></Link>
          <h1>{title}</h1>
          <p className="authx-lead">{lead}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
