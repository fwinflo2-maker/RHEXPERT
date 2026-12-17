// Notifications : offres qui correspondent à un profil, profils qui correspondent au besoin d'une entreprise,
// avancée d'une candidature, et travail à faire pour l'équipe. Les mêmes routes serviront à l'application Android.
// Le push utilise Web Push sans contenu : le téléphone est réveillé, puis lit le texte avec sa propre session.
import crypto from 'node:crypto'
import { init as initDb, query } from './db.js'
import { match } from './match.js'

const THRESHOLD = 60
const TICK = 2 * 60_000
const b64 = (v) => Buffer.from(v).toString('base64url')

const schema = [
  `CREATE TABLE IF NOT EXISTS notifications (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    kind VARCHAR(20) NOT NULL,
    ref VARCHAR(100) NOT NULL,
    title VARCHAR(190) NOT NULL,
    body VARCHAR(400) NOT NULL,
    link VARCHAR(190) NOT NULL,
    created_at BIGINT NOT NULL,
    read_at BIGINT NULL,
    UNIQUE KEY one_per_event (user_id, kind, ref),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint_hash CHAR(64) PRIMARY KEY,
    endpoint TEXT NOT NULL,
    user_id INT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS push_keys (
    id TINYINT PRIMARY KEY,
    jwk TEXT NOT NULL
  )`,
]
let ready
const init = () => (ready ??= (async () => { for (const s of schema) await query(s) })().catch((e) => { ready = undefined; throw e }))

async function keys() {
  let [row] = await query('SELECT jwk FROM push_keys WHERE id = 1')
  if (!row) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    await query('INSERT IGNORE INTO push_keys (id, jwk) VALUES (1, ?)', [JSON.stringify(privateKey.export({ format: 'jwk' }))])
    ;[row] = await query('SELECT jwk FROM push_keys WHERE id = 1')
  }
  const jwk = JSON.parse(row.jwk)
  return {
    key: crypto.createPrivateKey({ key: jwk, format: 'jwk' }),
    publicKey: b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])),
  }
}

// Le serveur ne contacte que les services de push des navigateurs, jamais une adresse choisie par l'utilisateur.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/]
function pushUrl(value) {
  try {
    const u = new URL(String(value))
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((h) => h.test(u.hostname)) ? u : null
  } catch { return null }
}

async function push(userId) {
  const subs = await query('SELECT endpoint_hash, endpoint FROM push_subscriptions WHERE user_id = ?', [userId])
  if (!subs.length) return
  const { key, publicKey } = await keys()
  for (const s of subs) {
    const url = pushUrl(s.endpoint)
    if (!url) continue
    const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
    const claims = b64(JSON.stringify({ aud: url.origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: 'https://' + (process.env.PUBLIC_HOST || 'rhexpert.invalid') }))
    const signature = b64(crypto.sign('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }))
    try {
      const r = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { TTL: '86400', Urgency: 'normal', Authorization: `vapid t=${head}.${claims}.${signature}, k=${publicKey}` } })
      if (r.status === 404 || r.status === 410) await query('DELETE FROM push_subscriptions WHERE endpoint_hash = ?', [s.endpoint_hash])
      else if (!r.ok) console.error('Push refusé :', url.hostname, r.status)
    } catch (e) {
      console.error('Push :', url.hostname, e.message)
    }
  }
}

const STATUS = {
  entretien: 'Votre candidature passe à l’étape entretien.',
  retenue: 'Bonne nouvelle : votre candidature est retenue.',
  refusee: 'Votre candidature n’a pas été retenue cette fois.',
}
const parse = (data) => { try { return JSON.parse(data) } catch { return {} } }

async function events() {
  const out = []
  const add = (userId, kind, ref, title, body, link) => out.push({ userId, kind, ref: String(ref), title: title.slice(0, 190), body: body.slice(0, 400), link })
  const today = new Date().toISOString().slice(0, 10)
  const profiles = await query(`SELECT p.user_id, p.data FROM profiles p
    WHERE p.user_id NOT IN (SELECT user_id FROM admins) AND p.user_id NOT IN (SELECT user_id FROM employers) AND p.user_id NOT IN (SELECT user_id FROM recruiters)`)
  const candidates = profiles.map((r) => ({ id: r.user_id, profile: parse(r.data) }))

  const offers = await query(`SELECT id, company_id, title, city, sector, experience, description, status FROM offers
    WHERE status IN ('a_valider', 'brouillon', 'publiee') AND (deadline = '' OR deadline >= ?)`, [today])
  const employers = await query('SELECT user_id, company_id FROM employers')
  for (const o of offers) {
    const bosses = employers.filter((e) => e.company_id === o.company_id)
    if (o.status !== 'publiee' && !bosses.length) continue
    for (const c of candidates) {
      const m = match(c.profile, o)
      if (!m || m.score < THRESHOLD) continue
      if (o.status === 'publiee') add(c.id, 'offre', o.id, 'Une offre correspond à votre profil', `${o.title}${o.city ? `, ${o.city}` : ''} : ${m.score} % de compatibilité.`, '/offres')
      // Côté entreprise : aucun nom, et seulement les candidats qui ont accepté d'être présentés.
      if (c.profile.share === 'Oui') for (const e of bosses) add(e.user_id, 'profil', `${o.id}:${c.id}`, 'Un profil correspond à votre recrutement', `${o.title} : ${c.profile.jobTitle || 'un candidat'} correspond à ${m.score} %.`, `/entreprise/besoin/${o.id}`)
    }
  }

  const moved = await query(`SELECT ap.id, ap.user_id, ap.status, o.title FROM applications ap JOIN offers o ON o.id = ap.offer_id WHERE ap.status <> 'recue'`)
  for (const a of moved) if (STATUS[a.status]) add(a.user_id, 'candidature', `${a.id}:${a.status}`, a.title, STATUS[a.status], '/espace?onglet=candidatures')

  const admins = await query('SELECT user_id FROM admins')
  const received = await query(`SELECT ap.id, o.title FROM applications ap JOIN offers o ON o.id = ap.offer_id WHERE ap.status = 'recue'`)
  for (const { user_id } of admins) {
    for (const a of received) add(user_id, 'equipe', `candidature:${a.id}`, 'Nouvelle candidature', a.title, '/admin')
    for (const o of offers) if (o.status === 'a_valider') add(user_id, 'equipe', `besoin:${o.id}`, 'Besoin d’entreprise à valider', o.title, '/admin')
  }
  return out
}

let running = null
let last = 0
export function sweep() {
  running ??= (async () => {
    await initDb()
    await init()
    const known = new Set((await query('SELECT user_id, kind, ref FROM notifications')).map((r) => `${r.user_id}|${r.kind}|${r.ref}`))
    const woken = new Set()
    for (const e of await events()) {
      if (known.has(`${e.userId}|${e.kind}|${e.ref}`)) continue
      const r = await query('INSERT IGNORE INTO notifications (user_id, kind, ref, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [e.userId, e.kind, e.ref, e.title, e.body, e.link, Date.now()])
      if (r.affectedRows) woken.add(e.userId)
    }
    // Un seul réveil par personne et par passage, même s'il y a plusieurs nouveautés.
    for (const id of woken) await push(id)
  })().catch((e) => console.error('Notifications :', e)).finally(() => { running = null; last = Date.now() })
  return running
}

export function mount(api, { auth, fail }) {
  api.get('/me/notifications', auth, async (req, res) => {
    if (Date.now() - last > 20_000) await sweep()
    await init()
    const rows = await query('SELECT id, kind, title, body, link, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 60', [req.user.id])
    const [{ n }] = await query('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', [req.user.id])
    res.json({ unread: Number(n), items: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, createdAt: Number(r.created_at), read: r.read_at != null })) })
  })
  api.put('/me/notifications/read', auth, async (req, res) => {
    await init()
    const id = Number(req.body?.id) || 0
    await query(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL${id ? ' AND id = ?' : ''}`, id ? [Date.now(), req.user.id, id] : [Date.now(), req.user.id])
    res.json({ ok: true })
  })
  api.get('/me/push', auth, async (req, res) => {
    await init()
    res.json({ publicKey: (await keys()).publicKey })
  })
  api.put('/me/push', auth, async (req, res) => {
    await init()
    const url = pushUrl(req.body?.endpoint)
    if (!url || url.href.length > 2000) return fail(res, 400, 'Ce navigateur ne propose pas un service de notifications reconnu.')
    await query('REPLACE INTO push_subscriptions (endpoint_hash, endpoint, user_id) VALUES (?, ?, ?)', [crypto.createHash('sha256').update(url.href).digest('hex'), url.href, req.user.id])
    res.json({ ok: true })
  })
  api.delete('/me/push', auth, async (req, res) => {
    await init()
    await query('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?', [req.user.id, crypto.createHash('sha256').update(String(req.body?.endpoint ?? '')).digest('hex')])
    res.json({ ok: true })
  })

  void sweep()
  setInterval(sweep, TICK).unref()
}
