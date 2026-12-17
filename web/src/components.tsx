import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Mail, MapPin, Menu, Phone, UserRound, X } from 'lucide-react'
import { home, useAuth } from './auth'
import { contact } from './data'

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className={dark ? 'logo logo-dark' : 'logo'}>
      <span className="logo-row">
        <svg viewBox="0 0 184 217" aria-hidden="true">
          <path fill="#42a8cb" d="M10 0h100q10 0 10 10v42H63q-10 0-10 10v53H10q-10 0-10-10V10Q0 0 10 0z" />
          <path fill="#146cb1" d="M121 52h53q10 0 10 10v103q0 10-10 10H63q-10 0-10-10v-50h58q10 0 10-10z" />
          <path fill="#0d254c" d="M10 122h43v43q0 10 10 10h57v32q0 10-10 10H10q-10 0-10-10v-75q0-10 10-10z" />
        </svg>
        <span className="logo-name">RH<br />EXPERT</span>
      </span>
      <span className="logo-tag">CONSEIL &amp; RECRUTEMENT</span>
    </span>
  )
}

const links = [
  ['/', 'Accueil'],
  ['/a-propos', 'À propos'],
  ['/services', 'Services'],
  ['/recrutement', 'Recrutement'],
  ['/offres', 'Offres'],
  ['/entreprise', 'Entreprises'],
  ['/contact', 'Contact'],
]

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { pathname, hash } = useLocation()
  const { me } = useAuth()
  const navigate = useNavigate()
  // Entrée discrète du back-office : trois clics rapprochés sur le logo.
  const clicks = useRef<number[]>([])
  function secret(e: { preventDefault: () => void }) {
    const now = Date.now()
    clicks.current = [...clicks.current.filter((t) => now - t < 1200), now]
    if (clicks.current.length < 3) return
    clicks.current = []
    e.preventDefault()
    navigate('/admin')
  }

  useEffect(() => {
    setOpen(false)
    const target = hash && document.getElementById(hash.slice(1))
    if (target) target.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])

  return (
    <>
      <header className="header">
        <div className="wrap header-in">
          <Link to="/" className="secret" aria-label="RH EXPERT, accueil" onClick={secret}><Logo /></Link>
          <nav id="menu" className={open ? 'nav open' : 'nav'} aria-label="Navigation principale">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>
            ))}
            <NavLink className="nav-account" to={me ? home(me) : '/connexion'}><UserRound size={18} /> {me ? 'Mon espace' : 'Se connecter'}</NavLink>
          </nav>
          <button className="burger" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="menu" aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>{children}</main>
      <footer className="footer">
        <div className="wrap footer-in">
          <div>
            <span className="secret" onClick={secret}><Logo dark /></span>
            <p className="footer-claim">Valoriser les talents, accompagner la performance.</p>
          </div>
          <div>
            <h3>Navigation</h3>
            {links.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
          </div>
          <div>
            <h3>Nous trouver</h3>
            <p><MapPin size={18} /> <span>{contact.address}<br />{contact.office}<br />{contact.city}</span></p>
            <a href={contact.tel}><Phone size={18} /> {contact.phone}</a>
            <a href={`mailto:${contact.email}`}><Mail size={18} /> {contact.email}</a>
          </div>
        </div>
        <p className="wrap footer-note">© {new Date().getFullYear()} RH EXPERT — Conseil &amp; Recrutement</p>
        <p className="wrap footer-legal"><Link to="/confidentialite">Confidentialité</Link><Link to="/conditions">Conditions d’utilisation</Link><Link to="/mentions-legales">Mentions légales</Link><Link to="/documentation">Documentation</Link><Link to="/documentation?guide=api">API</Link></p>
      </footer>
    </>
  )
}

export function PageHead({ title, lead }: { title: string; lead: string }) {
  return (
    <section className="page-head">
      <div className="wrap">
        <h1>{title}</h1>
        <p>{lead}</p>
      </div>
    </section>
  )
}

export function Cta() {
  return (
    <section className="section">
      <div className="wrap">
        <div className="cta">
          <div>
            <h2>Parlons de vos besoins RH</h2>
            <p>Un recrutement, une formation ou une externalisation : notre équipe vous répond.</p>
          </div>
          <Link className="btn btn-light" to="/contact">Nous contacter</Link>
        </div>
      </div>
    </section>
  )
}

export function Faq({ title = 'Questions fréquentes', items }: { title?: string; items: readonly (readonly [string, string])[] }) {
  return (
    <section className="section">
      <div className="wrap medium">
        <h2>{title}</h2>
        <div className="faq">
          {items.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Sectors({ list, title = 'Les secteurs que nous accompagnons' }: { list: readonly string[]; title?: string }) {
  return (
    <section className="section soft">
      <div className="wrap">
        <h2>{title}</h2>
        <ul className="sectors">{list.map((s) => <li key={s}>{s}</li>)}</ul>
      </div>
    </section>
  )
}

export function NationalBand() {
  return (
    <section className="section navy">
      <div className="wrap split band">
        <div>
          <p className="kicker">Préférence nationale</p>
          <h2>Recrutez en règle, preuves à l’appui</h2>
          <p>Avant d’embaucher ou de renouveler un salarié étranger, les entreprises doivent démontrer qu’aucun profil congolais équivalent n’était disponible. Pour chaque recrutement que nous menons, nous constituons ce dossier pour vous.</p>
          <Link className="btn btn-light" to="/contact">En parler avec un consultant</Link>
        </div>
        <ul className="band-list">
          <li><strong>L’annonce diffusée</strong><span>Dates, canaux et poste décrit.</span></li>
          <li><strong>Les candidats congolais évalués</strong><span>Profils reçus, scores de compatibilité.</span></li>
          <li><strong>Les résultats des tests</strong><span>Tests en ligne chronométrés et surveillés.</span></li>
          <li><strong>Les motifs de décision</strong><span>Un rapport imprimable en PDF.</span></li>
        </ul>
      </div>
    </section>
  )
}
