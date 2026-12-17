// Mot de passe oublié. Sans envoi d'e-mails, la demande arrive chez le propriétaire, qui remet un lien à la personne.
import crypto from 'node:crypto'
import { query } from './db.js'
import { isAdmin } from './admin.js'
import { isOwner } from './dashboard.js'

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex')
const emailOf = (body) => String(body?.email ?? '').trim().toLowerCase()
let ready
const init = () => (ready ??= query(`CREATE TABLE IF NOT EXISTS password_resets (
  user_id INT PRIMARY KEY,
  requested_at BIGINT NOT NULL,
  token_hash CHAR(64) NULL,
  expires_at BIGINT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)`).catch((e) => { ready = undefined; throw e }))

export function mount(api, { auth, limit, fail, hashPassword }) {
  api.post('/auth/forgot', limit, async (req, res) => {
    await init()
    // Même réponse que le compte existe ou non : on ne révèle pas qui est inscrit.
    await query(`INSERT INTO password_resets (user_id, requested_at) SELECT id, ? FROM users WHERE email = ?
      ON DUPLICATE KEY UPDATE requested_at = VALUES(requested_at)`, [Date.now(), emailOf(req.body)])
    res.json({ ok: true })
  })

  api.post('/auth/reset', limit, async (req, res) => {
    await init()
    const password = String(req.body?.password ?? '')
    if (password.length < 8 || password.length > 200) return fail(res, 400, 'Le mot de passe doit contenir au moins 8 caractères.')
    const hash = sha256(String(req.body?.token ?? ''))
    const [row] = await query('SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?', [hash, Date.now()])
    // La suppression conditionnelle consomme le lien : il ne sert qu'une fois, même en cas de double envoi.
    const used = row && await query('DELETE FROM password_resets WHERE user_id = ? AND token_hash = ?', [row.user_id, hash])
    if (!used?.affectedRows) return fail(res, 400, 'Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.')
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(password), row.user_id])
    await query('DELETE FROM sessions WHERE user_id = ?', [row.user_id])
    res.json({ ok: true })
  })

  async function owner(req, res, next) {
    if (!(await isAdmin(req.user.id)) || !(await isOwner(req.user.id))) return fail(res, 403, 'Cet espace est réservé au propriétaire du cabinet.')
    await init()
    next()
  }
  api.get('/admin/owner/resets', auth, owner, async (req, res) => {
    const rows = await query(`SELECT u.email, r.requested_at AS at FROM password_resets r JOIN users u ON u.id = r.user_id
      WHERE r.requested_at > ? ORDER BY r.requested_at DESC LIMIT 100`, [Date.now() - 14 * 864e5])
    res.json(rows.map((r) => ({ email: r.email, at: Number(r.at) })))
  })
  api.post('/admin/owner/resets', auth, owner, async (req, res) => {
    const [user] = await query('SELECT id FROM users WHERE email = ?', [emailOf(req.body)])
    if (!user) return fail(res, 404, 'Aucun compte avec cette adresse e-mail.')
    const token = crypto.randomBytes(32).toString('hex'), now = Date.now()
    await query(`INSERT INTO password_resets (user_id, requested_at, token_hash, expires_at) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE token_hash = VALUES(token_hash), expires_at = VALUES(expires_at)`, [user.id, now, sha256(token), now + Math.min(72, Math.max(1, Math.trunc(Number(req.body?.hours)) || 1)) * 3600_000])
    res.status(201).json({ token })
  })
}
