import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, ChevronDown, ExternalLink, LogOut, Settings as Cog, ShieldCheck } from 'lucide-react'
import { api, useAuth } from './auth'
import { Avatar } from './pages/Settings'
import { Unread } from './Notifications'

/** Menu de compte en haut à droite de l'application. */
export default function AccountMenu({ settings, backOffice, notifications, notificationsOpen }: { settings: string | (() => void); backOffice?: boolean; notifications: string | (() => void); notificationsOpen?: boolean }) {
  const { me, refresh } = useAuth()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key) }
  }, [open])
  if (!me) return null
  const name = [me.profile.firstName, me.profile.lastName].filter(Boolean).join(' ') || 'Mon compte'
  async function logout() {
    setOpen(false)
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    await refresh()
  }
  return (
    <div className="account" ref={root}>
      {typeof notifications === "string"
        ? <Link to={notifications} className="account-bell" aria-label="Notifications" title="Notifications" aria-current={notificationsOpen ? "page" : undefined}><Bell size={20} /><Unread /></Link>
        : <button type="button" className="account-bell" aria-label="Notifications" title="Notifications" aria-current={notificationsOpen ? "page" : undefined} onClick={notifications}><Bell size={20} /><Unread /></button>}
      <button type="button" className="account-btn" aria-expanded={open} aria-label="Mon compte" onClick={() => setOpen(!open)}>
        <Avatar me={me} size={38} />
        <span><strong>{name}</strong><small>{me.email}</small></span>
        <ChevronDown size={17} />
      </button>
      {open && (
        <div className="account-pop">
          <div className="account-who"><strong>{name}</strong><small>{me.email}</small></div>
          {typeof settings === 'string'
            ? <Link to={settings} onClick={() => setOpen(false)}><Cog size={18} /> Paramètres</Link>
            : <button type="button" onClick={() => { setOpen(false); settings() }}><Cog size={18} /> Paramètres</button>}
          {backOffice && <Link to="/admin"><ShieldCheck size={18} /> Back-office</Link>}
          <Link to="/"><ExternalLink size={18} /> Voir le site</Link>
          <button type="button" onClick={logout}><LogOut size={18} /> Me déconnecter</button>
        </div>
      )}
    </div>
  )
}
