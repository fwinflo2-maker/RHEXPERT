// Permet d'ouvrir le mode terrain sans réseau. Toujours le réseau d'abord : le site reste à jour.
const CACHE = 'rhx-v1'
async function precache() {
  const cache = await caches.open(CACHE)
  const res = await fetch('/index.html', { cache: 'no-store' })
  if (!res.ok) return
  const html = await res.clone().text()
  await cache.put('/index.html', res)
  const assets = [...new Set(html.match(/\/assets\/[^"']+/g) ?? [])]
  await Promise.all(assets.map((a) => cache.add(a).catch(() => {})))
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(precache().catch(() => {})) })
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
// Le push arrive sans contenu : on lit la dernière notification avec la session de la personne.
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let item
    try {
      const res = await fetch('/api/me/notifications', { credentials: 'same-origin' })
      if (res.ok) item = (await res.json()).items.find((x) => !x.read)
    } catch { /* hors connexion */ }
    await self.registration.showNotification(item?.title ?? 'RH EXPERT', {
      body: item?.body ?? 'Vous avez une nouvelle notification.',
      icon: '/favicon.svg',
      data: item?.link ?? '/notifications',
    })
  })())
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.openWindow(e.notification.data))
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  const key = req.mode === 'navigate' ? '/index.html' : req
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)) }
      return res
    }).catch(() => caches.match(key).then((hit) => hit || Response.error())),
  )
})
