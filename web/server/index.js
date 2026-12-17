import express from 'express'
import crypto from 'node:crypto'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { init, query } from './db.js'
import { isAdmin, mount } from './admin.js'
import { mount as mountAi } from './ai.js'
import { mount as mountAssistant } from './assistant.js'
import { mount as mountConsultant } from './consultant.js'
import { mount as mountDossier } from './dossier.js'
import { mount as mountCompany } from './company.js'
import { mount as mountGenerate } from './generate.js'
import { mount as mountTests } from './tests.js'
import { mount as mountPassport } from './passport.js'
import { mount as mountSearch } from './search.js'
import { mount as mountDashboard } from './dashboard.js'
import { mount as mountCrm } from './crm.js'
import { mount as mountExtras } from './extras.js'
import { mount as mountImprovements } from './improvements.js'
import { mount as mountReset } from './reset.js'
import { mount as mountAudit } from './audit.js'
import { mount as mountVeille } from './veille.js'
import { mount as mountPublicApi } from './publicapi.js'
import { mount as mountNotifications } from './notifications.js'
import { mount as mountAccount, secondFactor, accountInfo } from './account.js'

const scrypt = promisify(crypto.scrypt)
const app = express()
app.set('trust proxy', 1)
app.disable('x-powered-by')

const SESSION_DAYS = 30
const COOKIE = 'rhx_session'
const MAX_CV = 5 * 1024 * 1024

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex')
const fail = (res, status, error) => res.status(status).json({ error })

async function hashPassword(password) {
  const salt = crypto.randomBytes(16)
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 64)).toString('hex')}`
}
async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':')
  const actual = await scrypt(password, Buffer.from(salt, 'hex'), 64)
  return crypto.timingSafeEqual(actual, Buffer.from(key, 'hex'))
}

const attempts = new Map()
function limit(req, res, next) {
  const now = Date.now()
  if (attempts.size > 5000) attempts.clear()
  const entry = attempts.get(req.ip)
  if (!entry || entry.reset < now) attempts.set(req.ip, { n: 1, reset: now + 15 * 60_000 })
  else if (++entry.n > 40) return fail(res, 429, 'Trop de tentatives. Réessayez dans 15 minutes.')
  next()
}

function readToken(req) {
  return (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`))?.[1]
}
function setCookie(res, token, maxAge) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`)
}
async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex')
  await query('DELETE FROM sessions WHERE expires_at < ?', [Date.now()])
  await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [sha256(token), userId, Date.now() + SESSION_DAYS * 864e5])
  setCookie(res, token, SESSION_DAYS * 86400)
}
async function auth(req, res, next) {
  const token = readToken(req)
  const rows = token
    ? await query('SELECT u.id, u.email, u.password_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', [sha256(token), Date.now()])
    : []
  if (!rows.length) return fail(res, 401, 'Connectez-vous pour continuer.')
  req.user = rows[0]
  next()
}

const api = express.Router()
api.use(async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  // Un en-tête personnalisé ne peut pas être envoyé par un autre site sans CORS : protection CSRF.
  if (!['GET', 'HEAD'].includes(req.method) && req.headers['x-requested-with'] !== 'rhexpert') return fail(res, 403, 'Requête refusée.')
  await init()
  next()
})
api.use('/admin/tests', express.json({ limit: '1mb' }))
api.use('/admin/offers/:id/dossier', express.json({ limit: '1mb' }))
api.use(express.json({ limit: '50kb' }))

api.get('/health', (req, res) => res.json({ ok: true }))

api.post('/auth/register', limit, async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) return fail(res, 400, 'Cette adresse e-mail ne semble pas valide.')
  if (password.length < 8 || password.length > 200) return fail(res, 400, 'Le mot de passe doit contenir au moins 8 caractères.')
  if (req.body?.consent !== true) return fail(res, 400, 'Votre accord est nécessaire pour créer le compte.')
  let result
  try {
    result = await query('INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)', [email, await hashPassword(password), Date.now()])
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return fail(res, 409, 'Un compte existe déjà avec cet e-mail. Connectez-vous.')
    throw e
  }
  if (req.body?.kind === 'entreprise') await query('INSERT INTO recruiters (user_id) VALUES (?)', [result.insertId])
  await startSession(res, result.insertId)
  res.status(201).json({ ok: true })
})

api.post('/auth/login', limit, async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const [user] = await query('SELECT id, password_hash FROM users WHERE email = ?', [email])
  if (!user || !(await checkPassword(String(req.body?.password ?? '').slice(0, 200), user.password_hash))) return fail(res, 401, 'E-mail ou mot de passe incorrect.')
  const second = await secondFactor(user.id, req.body?.code)
  if (second) return res.status(401).json({ error: second, twofa: true })
  await startSession(res, user.id)
  res.json({ ok: true })
})

api.post('/auth/logout', async (req, res) => {
  const token = readToken(req)
  if (token) await query('DELETE FROM sessions WHERE token_hash = ?', [sha256(token)])
  setCookie(res, '', 0)
  res.json({ ok: true })
})

api.get('/me', auth, async (req, res) => {
  const [profile] = await query('SELECT data FROM profiles WHERE user_id = ?', [req.user.id])
  const [cv] = await query('SELECT filename, size, uploaded_at FROM cvs WHERE user_id = ?', [req.user.id])
  const company = (await query('SELECT 1 FROM recruiters WHERE user_id = ? UNION SELECT 1 FROM employers WHERE user_id = ?', [req.user.id, req.user.id])).length > 0
  res.json({
    email: req.user.email,
    company,
    ...(await accountInfo(req.user.id)),
    admin: await isAdmin(req.user.id),
    profile: profile ? JSON.parse(profile.data) : {},
    cv: cv ? { filename: cv.filename, size: Number(cv.size), uploadedAt: Number(cv.uploaded_at) } : null,
  })
})

const FIELDS = ['firstName', 'lastName', 'phone', 'city', 'nationality', 'jobTitle', 'sector', 'education', 'experience', 'availability', 'share', 'skills', 'about']
api.put('/me/profile', auth, async (req, res) => {
  if (await isAdmin(req.user.id)) return fail(res, 403, 'Un compte administrateur n’a pas de profil candidat.')
  const data = Object.fromEntries(FIELDS.map((f) => [f, String(req.body?.[f] ?? '').trim().slice(0, f === 'about' ? 2000 : 300)]))
  await query('REPLACE INTO profiles (user_id, data) VALUES (?, ?)', [req.user.id, JSON.stringify(data)])
  res.json(data)
})

const TYPES = {
  pdf: { mime: 'application/pdf', magic: '25504446' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: '504b0304' },
}
api.put('/me/cv', auth, express.raw({ type: () => true, limit: MAX_CV }), async (req, res) => {
  if (await isAdmin(req.user.id)) return fail(res, 403, 'Un compte administrateur ne dépose pas de CV.')
  let filename = ''
  try { filename = decodeURIComponent(String(req.headers['x-filename'] ?? '')) } catch { /* nom illisible */ }
  filename = filename.replace(/[\\/\x00-\x1f"]/g, '_').slice(-200)
  const type = TYPES[filename.split('.').pop()?.toLowerCase()]
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
  if (!type || body.subarray(0, 4).toString('hex') !== type.magic) return fail(res, 400, 'Ce fichier n’est pas un PDF ou un Word (.docx) lisible.')
  await query('DELETE FROM analyses WHERE user_id = ?', [req.user.id])
  await query('REPLACE INTO cvs (user_id, filename, mime, size, content, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)', [req.user.id, filename, type.mime, body.length, body, Date.now()])
  res.json({ ok: true })
})

api.get('/me/cv', auth, async (req, res) => {
  const [cv] = await query('SELECT filename, mime, content FROM cvs WHERE user_id = ?', [req.user.id])
  if (!cv) return fail(res, 404, 'Aucun CV déposé.')
  res.setHeader('Content-Type', cv.mime)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(cv.filename)}`)
  res.end(cv.content)
})

api.delete('/me/cv', auth, async (req, res) => {
  await query('DELETE FROM analyses WHERE user_id = ?', [req.user.id])
  await query('DELETE FROM cvs WHERE user_id = ?', [req.user.id])
  res.json({ ok: true })
})

api.delete('/me', limit, auth, async (req, res) => {
  if (!(await checkPassword(String(req.body?.password ?? '').slice(0, 200), req.user.password_hash))) return fail(res, 403, 'Mot de passe incorrect.')
  await query('DELETE FROM users WHERE id = ?', [req.user.id])
  setCookie(res, '', 0)
  res.json({ ok: true })
})

mount(api, { auth, limit, fail })
mountAi(api, { auth, fail })
mountAssistant(api, { auth, fail, app })
mountConsultant(api, { auth, fail })
mountDossier(api, { auth, fail })
mountCompany(api, { auth, limit, fail })
mountGenerate(api, { auth, fail })
mountTests(api, { auth, fail })
mountPassport(api, { auth, fail })
mountSearch(api, { auth, fail })
mountDashboard(api, { auth, limit, fail })
mountCrm(api, { auth, fail })
mountExtras(api, { auth, fail })
mountReset(api, { auth, limit, fail, hashPassword })
mountImprovements(api, { auth, limit, fail })
mountAudit(api, { auth, limit, fail })
mountVeille(api, { auth, fail })
mountNotifications(api, { auth, fail })
mountPublicApi(app, api, { auth, limit, fail })
mountAccount(api, { auth, limit, fail, hashPassword, checkPassword, currentToken: readToken })

api.use((req, res) => fail(res, 404, 'Introuvable.'))
api.use((err, req, res, _next) => {
  if (err.type === 'entity.too.large') return fail(res, 413, 'Ce fichier dépasse 5 Mo. Choisissez une version plus légère.')
  console.error(err)
  fail(res, 500, 'Un problème est survenu de notre côté. Réessayez dans un instant.')
})

app.use('/api', api)
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
app.use('/assets', express.static(dist + '/assets', { immutable: true, maxAge: '1y' }))
app.use(express.static(dist))
app.use((req, res) => res.sendFile('index.html', { root: dist }))

const port = process.env.PORT || 3000
app.listen(port, () => console.log(`RH EXPERT sur le port ${port}`))
