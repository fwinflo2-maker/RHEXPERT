import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BadgeCheck, Bell, BookOpen, Briefcase, Code, ClipboardList, FileText, KeyRound, LayoutDashboard, Send, UserRound } from 'lucide-react'
import { Unread } from './Notifications'
import { useAuth } from './auth'
import { Logo } from './components'
import AccountMenu from './AccountMenu'

/** Espace connecté : une application avec son propre menu, à la place du menu du site vitrine. */
export default function AppShell({ children }: { children: ReactNode }) {
  const { me } = useAuth()
  const { pathname, search } = useLocation()
  const nav = useRef<HTMLElement>(null)
  const company = Boolean(me?.company && !me.admin)
  const inside = Boolean(me) && !me?.admin && (company
    ? pathname === '/espace' || pathname === '/notifications' || pathname === '/developpeurs' || pathname === '/entreprise' || pathname.startsWith('/entreprise/besoin/')
    : pathname === '/espace' || pathname === '/notifications' || pathname === '/developpeurs' || pathname === '/offres')
  useLayoutEffect(() => {
    if (!inside) return
    document.body.classList.add('app-mode')
    return () => document.body.classList.remove('app-mode')
  }, [inside])
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [inside, pathname, search])
  if (!inside) return children

  const tab = new URLSearchParams(search).get('onglet')
  const space = (t: string | null) => pathname === '/espace' && tab === t
  const items = company
    ? [
        { to: '/entreprise', label: 'Tableau de bord', icon: LayoutDashboard, on: pathname === '/entreprise' && !tab },
        { to: '/entreprise?onglet=besoins', label: 'Mes recrutements', icon: ClipboardList, on: pathname.startsWith('/entreprise/besoin/') || (pathname === '/entreprise' && tab === 'besoins') },
        { to: '/notifications', label: 'Notifications', icon: Bell, on: pathname === '/notifications' },
        { to: '/developpeurs', label: 'API', icon: Code, on: pathname === '/developpeurs' },
        { to: '/documentation?guide=entreprises', label: 'Documentation', icon: BookOpen, on: false },
        { to: '/espace', label: 'Mot de passe et compte', icon: KeyRound, on: pathname === '/espace' },
      ]
    : [
        { to: '/espace', label: 'Tableau de bord', icon: LayoutDashboard, on: space(null) },
        { to: '/offres', label: 'Offres d’emploi', icon: Briefcase, on: pathname === '/offres' },
        { to: '/espace?onglet=candidatures', label: 'Mes candidatures', icon: Send, on: space('candidatures') },
        { to: '/espace?onglet=profil', label: 'Mon profil', icon: UserRound, on: space('profil') },
        { to: '/espace?onglet=cv', label: 'Mon CV', icon: FileText, on: space('cv') },
        { to: '/espace?onglet=passeport', label: 'Passeport Emploi', icon: BadgeCheck, on: space('passeport') },
        { to: '/notifications', label: 'Notifications', icon: Bell, on: pathname === '/notifications' },
        { to: '/developpeurs', label: 'API', icon: Code, on: pathname === '/developpeurs' },
        { to: '/documentation', label: 'Documentation', icon: BookOpen, on: false },
        { to: '/espace?onglet=parametres', label: 'Mot de passe et compte', icon: KeyRound, on: space('parametres') },
      ]
  return (
    <div className="office shell">
      <aside className="office-side">
        <Link to="/" className="office-logo" aria-label="RH EXPERT, voir le site"><Logo dark /></Link>
        <nav ref={nav} aria-label="Mon espace">
          {items.map(({ to, label, icon: Icon, on }) => (
            <Link key={to} to={to} aria-current={on ? 'page' : undefined}><Icon size={19} /> <span>{label}</span>{to === '/notifications' && <Unread />}</Link>
          ))}
        </nav>
      </aside>
      <AccountMenu settings={company ? '/espace' : '/espace?onglet=parametres'} />
      <div className="office-main">{children}</div>
    </div>
  )
}
