import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type Me = {
  email: string
  admin: boolean
  company?: boolean
  avatar?: number | null
  twofa?: boolean
  profile: Record<string, string>
  cv: { filename: string; size: number; uploadedAt: number } | null
}

// Animations de chargement : barre en haut pendant toute requête, roue dans le bouton qui vient d'envoyer.
let pending = 0
let pressed: { el: Element; at: number } | null = null
document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest?.('button.btn')
  if (el) pressed = { el, at: Date.now() }
}, true)
document.addEventListener('submit', (e) => {
  const el = (e as SubmitEvent).submitter ?? (e.target as Element).querySelector('button.btn:not([type=button])')
  if (el) pressed = { el, at: Date.now() }
}, true)

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const writes = !['GET', 'HEAD'].includes(init.method ?? 'GET')
  const button = writes && pressed && Date.now() - pressed.at < 1000 ? pressed.el : null
  if (button) pressed = null
  button?.classList.add('is-loading')
  if (++pending === 1) document.documentElement.classList.add('net')
  try {
    return await request<T>(path, init)
  } finally {
    button?.classList.remove('is-loading')
    if (--pending === 0) document.documentElement.classList.remove('net')
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, headers: { 'X-Requested-With': 'rhexpert', ...init.headers } })
  } catch {
    throw new Error('Connexion impossible. Vérifiez votre réseau puis réessayez.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(data?.error ?? 'Un problème est survenu. Réessayez dans un instant.'), { twofa: data?.twofa === true })
  return data as T
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const home = (me: Me) => (me.admin ? '/admin' : me.company ? '/entreprise' : '/espace')

type Ctx = { me: Me | null; loading: boolean; refresh: () => Promise<void> }
const AuthContext = createContext<Ctx>({ me: null, loading: true, refresh: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const refresh = useCallback(async () => {
    try { setMe(await api<Me>('/me')) } catch { setMe(null) }
    setLoading(false)
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  return <AuthContext.Provider value={{ me, loading, refresh }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
