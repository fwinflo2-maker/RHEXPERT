// Accès d'audit : accordé par le propriétaire du cabinet, limité dans le temps, en lecture seule, et journalisé.
// Pas d'usurpation : l'auditeur consulte des données, il ne se connecte jamais à la place d'un utilisateur.
// Le propriétaire voit tous les accès accordés et toutes les actions d'audit.
import { query } from './db.js'
import { isAdmin } from './admin.js'

const n = (v) => Number(v ?? 0)
const text = (v, max) => String(v ?? '').trim().slice(0, max)
const HOUR = 36e5
const MAX_HOURS = 168

const schema = [
  `CREATE TABLE IF NOT EXISTS audit_grants (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    granted_by INT NOT NULL,
    reason VARCHAR(190) NOT NULL,
    expires_at BIGINT NOT NULL,
    revoked_at BIGINT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_log (
    id INT PRIMARY KEY AUTO_INCREMENT,
    actor_id INT NULL,
    action VARCHAR(60) NOT NULL,
    target VARCHAR(190) NOT NULL DEFAULT '',
    created_at BIGINT NOT NULL
  )`,
]
let ready
const init = () => (ready ??= (async () => { for (const s of schema) await query(s) })().catch((e) => { ready = undefined; throw e }))

const log = (actorId, action, target = '') =>
  query('INSERT INTO audit_log (actor_id, action, target, created_at) VALUES (?, ?, ?, ?)', [actorId, action, target.slice(0, 190), Date.now()])

const isOwner = async (userId) => (await query('SELECT 1 FROM owners WHERE id = 1 AND user_id = ?', [userId])).length > 0

const activeGrant = async (userId) => {
  const [g] = await query('SELECT id, expires_at FROM audit_grants WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1', [userId, Date.now()])
  return g ?? null
}

export function mount(api, { auth, limit, fail }) {
  async function owner(req, res, next) {
    await init()
    if (!(await isOwner(req.user.id))) return fail(res, 403, 'Cet espace est réservé au propriétaire du cabinet.')
    next()
  }
  const boss = [auth, owner]

  // ---------- Côté propriétaire : tout est visible ----------
  api.get('/admin/owner/audit', ...boss, async (req, res) => {
    const now = Date.now()
    const grants = await query(`SELECT g.id, g.user_id AS userId, u.email, g.reason, g.expires_at AS expiresAt, g.revoked_at AS revokedAt, g.created_at AS createdAt
      FROM audit_grants g JOIN users u ON u.id = g.user_id ORDER BY g.id DESC LIMIT 30`)
    const entries = await query(`SELECT l.id, l.action, l.target, l.created_at AS at, u.email AS actor
      FROM audit_log l LEFT JOIN users u ON u.id = l.actor_id ORDER BY l.id DESC LIMIT 100`)
    res.json({
      grants: grants.map((g) => ({
        id: g.id,
        userId: g.userId,
        email: g.email,
        reason: g.reason,
        expiresAt: n(g.expiresAt),
        revokedAt: g.revokedAt == null ? null : n(g.revokedAt),
        active: g.revokedAt == null && n(g.expiresAt) > now,
      })),
      log: entries.map((l) => ({ id: l.id, action: l.action, target: l.target, at: n(l.at), actor: l.actor ?? null })),
    })
  })

  api.post('/admin/owner/audit/grants', limit, ...boss, async (req, res) => {
    const userId = Number(req.body?.userId)
    const reason = text(req.body?.reason, 190)
    const hours = Number(req.body?.hours)
    if (!Number.isSafeInteger(userId) || userId === req.user.id || !(await isAdmin(userId))) return fail(res, 400, 'Choisissez un membre de l’équipe (pas vous-même).')
    if (reason.length < 3) return fail(res, 400, 'Indiquez la raison de l’audit.')
    if (!Number.isSafeInteger(hours) || hours < 1 || hours > MAX_HOURS) return fail(res, 400, `La durée doit être comprise entre 1 et ${MAX_HOURS} heures.`)
    const [who] = await query('SELECT email FROM users WHERE id = ?', [userId])
    const now = Date.now()
    await query('INSERT INTO audit_grants (user_id, granted_by, reason, expires_at, created_at) VALUES (?, ?, ?, ?, ?)', [userId, req.user.id, reason, now + hours * HOUR, now])
    await log(req.user.id, 'accès audit accordé', `${who?.email ?? userId} · ${hours} h · ${reason}`)
    res.status(201).json({ ok: true })
  })

  api.delete('/admin/owner/audit/grants/:id', ...boss, async (req, res) => {
    const r = await query('UPDATE audit_grants SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL', [Date.now(), req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cet accès n’est plus actif.')
    await log(req.user.id, 'accès audit retiré', `accès n° ${Number(req.params.id)}`)
    res.json({ ok: true })
  })

  // ---------- Côté auditeur : lecture seule, limitée, journalisée ----------
  api.get('/admin/audit/applications', auth, async (req, res) => {
    await init()
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    const grant = await activeGrant(req.user.id)
    if (!grant) return fail(res, 403, 'Aucun accès d’audit actif. Demandez-le au propriétaire du cabinet.')
    // Pas de CV, pas de profil, pas de coordonnées : seulement ce qu'il faut pour contrôler le processus.
    const rows = await query(`SELECT ap.id, ap.status, ap.created_at AS createdAt, o.title AS offer, c.name AS company
      FROM applications ap JOIN offers o ON o.id = ap.offer_id JOIN companies c ON c.id = o.company_id
      ORDER BY ap.id DESC LIMIT 200`)
    await log(req.user.id, 'audit : consultation des candidatures', `accès n° ${grant.id}`)
    res.json({ expiresAt: n(grant.expires_at), rows: rows.map((r) => ({ ...r, createdAt: n(r.createdAt) })) })
  })
}
