import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Bell, BellRing, Briefcase, CheckCheck, Inbox, Send, UserRound, type LucideIcon } from 'lucide-react'
import { api, json, useAuth } from './auth'
import AccountMenu from './AccountMenu'
import { Logo } from './components'

type Item = { id: number; kind: string; title: string; body: string; link: string; createdAt: number; read: boolean }
type Data = { unread: number; items: Item[] }

let data: Data | undefined
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
async function reload() {
  data = await api<Data>('/me/notifications')
  listeners.forEach((l) => l())
}

/** Pastille du menu : nombre de notifications non lues, relu chaque minute. */
export function Unread() {
  const email = useAuth().me?.email
  const state = useSyncExternalStore(subscribe, () => data)
  useEffect(() => {
    if (!email) return
    const load = () => { if (!document.hidden) reload().catch(() => {}) }
    load()
    const timer = setInterval(load, 60_000)
    return () => clearInterval(timer)
  }, [email])
  return state?.unread ? <span className="notif-count" aria-label={`${state.unread} non lues`}>{state.unread > 99 ? '99+' : state.unread}</span> : null
}

const icons: Record<string, LucideIcon> = { offre: Briefcase, profil: UserRound, candidature: Send, equipe: Inbox }

function keyBytes(text: string) {
  const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

function PushSwitch() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  const [on, setOn] = useState<boolean>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!supported) return
    navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => setOn(Boolean(s)), () => setOn(false))
  }, [supported])
  if (!supported || on == null) return null
  async function toggle() {
    setError('')
    try {
      if (on) {
        const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
        if (sub) {
          await api('/me/push', json('DELETE', { endpoint: sub.endpoint }))
          await sub.unsubscribe()
        }
        return setOn(false)
      }
      if ((await Notification.requestPermission()) !== 'granted') return setError('Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis réessayez.')
      await navigator.serviceWorker.register('/sw.js')
      const registration = await navigator.serviceWorker.ready
      const { publicKey } = await api<{ publicKey: string }>('/me/push')
      const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
      await api('/me/push', json('PUT', { endpoint: sub.endpoint }))
      setOn(true)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <div className="notif-push">
      <button type="button" className={on ? 'btn btn-outline' : 'btn'} onClick={toggle}><BellRing size={18} /> {on ? 'Couper les alertes sur cet appareil' : 'Recevoir les alertes sur cet appareil'}</button>
      {error && <p className="alert" role="alert">{error}</p>}
    </div>
  )
}

export function NotificationList({ open }: { open?: (link: string) => void }) {
  const state = useSyncExternalStore(subscribe, () => data)
  const [error, setError] = useState('')
  const load = useCallback(() => reload().then(() => setError(''), (e: Error) => setError(e.message)), [])
  useEffect(() => { void load() }, [load])
  async function read(id?: number) {
    await api('/me/notifications/read', json('PUT', id ? { id } : {})).catch((e: Error) => setError(e.message))
    void load()
  }
  if (!state) return error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>
  return (
    <div className="notif">
      <div className="notif-top">
        <PushSwitch />
        {state.unread > 0 && <button type="button" className="btn btn-outline" onClick={() => read()}><CheckCheck size={18} /> Tout marquer comme lu</button>}
      </div>
      {error && <p className="alert" role="alert">{error}</p>}
      {state.items.length ? state.items.map((x) => {
        const Icon = icons[x.kind] ?? Bell
        return (
          <Link key={x.id} to={x.link} className={x.read ? 'notif-item' : 'notif-item new'} onClick={() => { void read(x.id); open?.(x.link) }}>
            <span className="dash-icon"><Icon size={19} /></span>
            <span><b>{x.title}</b><span>{x.body}</span><small>{new Date(x.createdAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</small></span>
          </Link>
        )
      }) : <p className="empty">Aucune notification pour l’instant. Vous serez prévenu dès qu’une correspondance apparaît.</p>}
    </div>
  )
}

export default function NotificationsPage() {
  const { me, loading } = useAuth()
  if (loading) return <div className="section wrap" aria-busy="true">Chargement…</div>
  if (!me) return <div className="section wrap"><Logo /><p>Connectez-vous pour voir vos notifications.</p><Link className="btn" to="/connexion">Me connecter</Link></div>
  return (
    <>
      {me.admin && <AccountMenu settings="/espace?onglet=parametres" backOffice />}
      <header className="office-head"><div><h1>Notifications</h1></div></header>
      <div className="office-body"><NotificationList /></div>
    </>
  )
}
