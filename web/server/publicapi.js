// API publique v1 pour les entreprises et les développeurs, et gestion des clés depuis l'application.
// Une clé agit au nom du compte qui l'a créée. Aucune route de l'API ne donne accès aux candidats ni à leurs données.
import crypto from 'node:crypto'
import express from 'express'
import { init as initDb, query } from './db.js'
import { match } from './match.js'

const PER_MINUTE = 120
const MAX_KEYS = 5
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex')
const text = (v, max) => String(v ?? '').trim().slice(0, max)
const list = (v, max) => (Array.isArray(v) ? v : []).map((x) => text(x, 120)).filter(Boolean).slice(0, max)
const today = () => new Date().toISOString().slice(0, 10)

let ready
const init = () => (ready ??= (async () => {
  await initDb()
  await query(`CREATE TABLE IF NOT EXISTS api_keys (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    name VARCHAR(190) NOT NULL,
    hint VARCHAR(20) NOT NULL,
    key_hash CHAR(64) NOT NULL UNIQUE,
    created_at BIGINT NOT NULL,
    used_at BIGINT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`)
})().catch((e) => { ready = undefined; throw e }))

const windows = new Map()
function allowed(userId) {
  const now = Date.now()
  if (windows.size > 5000) windows.clear()
  const w = windows.get(userId)
  if (!w || w.reset < now) { windows.set(userId, { n: 1, reset: now + 60_000 }); return true }
  return ++w.n <= PER_MINUTE
}

const OFFER = `SELECT o.id, o.title, o.city, o.contract, o.sector, o.experience, o.description, o.deadline,
  CASE WHEN o.hide_company = 1 THEN NULL ELSE c.name END AS company
  FROM offers o JOIN companies c ON c.id = o.company_id
  WHERE o.status = 'publiee' AND (o.deadline = '' OR o.deadline >= ?)`

export function mount(app, api, { auth, limit, fail }) {
  // Gestion des clés, avec la session normale de l'application.
  api.get('/me/api-keys', auth, async (req, res) => {
    await init()
    const rows = await query('SELECT id, name, hint, created_at, used_at FROM api_keys WHERE user_id = ? ORDER BY id DESC', [req.user.id])
    res.json(rows.map((r) => ({ id: r.id, name: r.name, hint: r.hint, createdAt: Number(r.created_at), usedAt: r.used_at == null ? null : Number(r.used_at) })))
  })
  api.post('/me/api-keys', limit, auth, async (req, res) => {
    await init()
    const name = text(req.body?.name, 190)
    if (!name) return fail(res, 400, 'Donnez un nom à la clé, par exemple « Site carrières ».')
    const [{ n }] = await query('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ?', [req.user.id])
    if (Number(n) >= MAX_KEYS) return fail(res, 400, `Vous avez déjà ${MAX_KEYS} clés. Révoquez-en une avant d’en créer une autre.`)
    const key = 'rhx_' + crypto.randomBytes(24).toString('hex')
    await query('INSERT INTO api_keys (user_id, name, hint, key_hash, created_at) VALUES (?, ?, ?, ?, ?)', [req.user.id, name, key.slice(0, 8) + '…' + key.slice(-4), sha256(key), Date.now()])
    res.status(201).json({ key })
  })
  api.delete('/me/api-keys/:id', auth, async (req, res) => {
    await init()
    await query('DELETE FROM api_keys WHERE id = ? AND user_id = ?', [req.params.id, req.user.id])
    res.json({ ok: true })
  })

  const v1 = express.Router()
  const error = (res, status, message) => res.status(status).json({ erreur: message })
  v1.use(async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    await init()
    const key = req.headers.authorization?.match(/^Bearer (rhx_[a-f0-9]{48})$/)?.[1]
    const [row] = key ? await query('SELECT id, user_id FROM api_keys WHERE key_hash = ?', [sha256(key)]) : []
    if (!row) return error(res, 401, 'Clé API absente ou invalide. Envoyez l’en-tête Authorization: Bearer rhx_…')
    if (!allowed(row.user_id)) return error(res, 429, `Limite de ${PER_MINUTE} requêtes par minute atteinte.`)
    await query('UPDATE api_keys SET used_at = ? WHERE id = ?', [Date.now(), row.id])
    req.userId = row.user_id
    next()
  })
  v1.use(express.json({ limit: '50kb' }))

  v1.get('/offres', async (req, res) => {
    res.json({ offres: await query(OFFER + ' ORDER BY o.id DESC LIMIT 200', [today()]) })
  })
  v1.get('/offres/:id', async (req, res) => {
    const [offer] = await query(OFFER + ' AND o.id = ?', [today(), Number(req.params.id) || 0])
    if (!offer) return error(res, 404, 'Cette offre n’existe pas ou n’est plus ouverte.')
    res.json(offer)
  })
  v1.post('/compatibilite', (req, res) => {
    const p = req.body?.profil ?? {}, o = req.body?.offre ?? {}
    const profile = { city: text(p.ville, 190), experience: text(p.experience, 60), sector: text(p.secteur, 190), jobTitle: text(p.poste, 190), skills: text(p.competences, 2000) }
    const offer = { title: text(o.titre, 190), city: text(o.ville, 190), experience: text(o.experience, 60), sector: text(o.secteur, 190), description: text(o.description, 8000) }
    if (!offer.title) return error(res, 400, 'Indiquez au moins offre.titre.')
    const result = match(profile, offer)
    if (!result) return error(res, 400, 'Indiquez au moins une information dans profil.')
    res.json({ score: result.score, criteres: result.checks.map((c) => ({ rempli: c.ok, detail: c.label })) })
  })

  const companyOf = async (userId) => (await query('SELECT company_id FROM employers WHERE user_id = ?', [userId]))[0]?.company_id
  v1.get('/besoins', async (req, res) => {
    const companyId = await companyOf(req.userId)
    if (!companyId) return error(res, 403, 'Cette route est réservée aux comptes entreprise.')
    res.json({ besoins: await query('SELECT id, title, city, contract, sector, experience, description, status FROM offers WHERE company_id = ? ORDER BY id DESC', [companyId]) })
  })
  v1.post('/besoins', async (req, res) => {
    const companyId = await companyOf(req.userId)
    if (!companyId) return error(res, 403, 'Cette route est réservée aux comptes entreprise.')
    const b = req.body ?? {}
    const title = text(b.titre, 190), missions = text(b.missions, 5000), must = list(b.competences, 8)
    if (!title || !missions || !must.length) return error(res, 400, 'Les champs titre, missions et competences (liste) sont obligatoires.')
    const [{ n }] = await query("SELECT COUNT(*) AS n FROM offers WHERE company_id = ? AND status = 'a_valider'", [companyId])
    if (Number(n) >= 20) return error(res, 429, 'Vous avez déjà 20 besoins en attente de validation.')
    const description = `Missions\n${missions}\n\nCompétences indispensables\n${must.map((x) => '• ' + x).join('\n')}`
    const r = await query("INSERT INTO offers (company_id, title, city, contract, sector, experience, description, deadline, status, hide_company, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'a_valider', ?, ?)",
      [companyId, title, text(b.ville, 190), text(b.contrat, 60), text(b.secteur, 190), text(b.experience, 60), description, b.confidentiel ? 1 : 0, Date.now()])
    res.status(201).json({ id: r.insertId, status: 'a_valider' })
  })

  v1.use((req, res) => error(res, 404, 'Route inconnue. Voir la documentation : /documentation'))
  v1.use((err, req, res, _next) => {
    if (err.type === 'entity.parse.failed') return error(res, 400, 'Le corps de la requête n’est pas du JSON valide.')
    if (err.type === 'entity.too.large') return error(res, 413, 'Requête trop volumineuse (50 Ko au maximum).')
    console.error(err)
    error(res, 500, 'Un problème est survenu de notre côté.')
  })
  app.use('/api/v1', v1)
}
