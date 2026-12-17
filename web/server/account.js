// Paramètres du compte (photo, e-mail, mot de passe, double authentification) et données des tableaux de bord.
import crypto from 'node:crypto'
import express from 'express'
import { query } from './db.js'
import { isAdmin } from './admin.js'

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex')
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
function base32(buf) {
  let bits = 0, value = 0, out = ''
  for (const byte of buf) {
    value = ((value << 8) | byte) & 0xfff; bits += 8
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5 }
  }
  if (bits) out += B32[(value << (5 - bits)) & 31]
  return out
}
function unbase32(text) {
  let bits = 0, value = 0
  const out = []
  for (const ch of text) {
    value = ((value << 5) | B32.indexOf(ch)) & 0xfff; bits += 5
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8 }
  }
  return Buffer.from(out)
}
// TOTP (RFC 6238) : 6 chiffres, pas de 30 secondes, compatible Google Authenticator.
function totp(secret, counter) {
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(counter))
  const h = crypto.createHmac('sha1', unbase32(secret)).update(msg).digest()
  const o = h[19] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}
function matchingCounter(secret, code, after) {
  const now = Math.floor(Date.now() / 30_000)
  for (const c of [now - 1, now, now + 1]) if (c > after && totp(secret, c) === code) return c
  return null
}

/** À appeler après vérification du mot de passe. Renvoie null si la connexion peut continuer, sinon le message à afficher. */
export async function secondFactor(userId, input) {
  const [row] = await query('SELECT secret, last_counter, recovery FROM twofa WHERE user_id = ? AND enabled = 1', [userId])
  if (!row) return null
  const code = String(input ?? '').replace(/[\s-]/g, '').toLowerCase()
  if (!code) return 'Saisissez le code de votre application d’authentification.'
  if (/^\d{6}$/.test(code)) {
    const c = matchingCounter(row.secret, code, Number(row.last_counter))
    // La mise à jour conditionnelle empêche de rejouer un code déjà utilisé.
    if (c != null && (await query('UPDATE twofa SET last_counter = ? WHERE user_id = ? AND last_counter < ?', [c, userId, c])).affectedRows) return null
  } else {
    const list = JSON.parse(row.recovery), hash = sha256(code)
    if (list.includes(hash) && (await query('UPDATE twofa SET recovery = ? WHERE user_id = ? AND recovery = ?', [JSON.stringify(list.filter((x) => x !== hash)), userId, row.recovery])).affectedRows) return null
  }
  return 'Ce code n’est pas valide. Vérifiez-le et réessayez.'
}

export async function accountInfo(userId) {
  const [r] = await query(`SELECT (SELECT updated_at FROM avatars WHERE user_id = ?) AS avatar,
    (SELECT enabled FROM twofa WHERE user_id = ?) AS twofa`, [userId, userId])
  return { avatar: r.avatar == null ? null : Number(r.avatar), twofa: Boolean(Number(r.twofa ?? 0)) }
}

const IMAGES = { ffd8ff: 'image/jpeg', '89504e': 'image/png' }

export function mount(api, { auth, limit, fail, hashPassword, checkPassword, currentToken }) {
  const passwordOk = (req) => checkPassword(String(req.body?.password ?? '').slice(0, 200), req.user.password_hash)
  const others = (req) => query('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [req.user.id, sha256(currentToken(req))])

  async function sendAvatar(res, userId) {
    const [row] = await query('SELECT mime, content FROM avatars WHERE user_id = ?', [userId])
    if (!row) return fail(res, 404, 'Aucune photo.')
    res.setHeader('Content-Type', row.mime)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.end(row.content)
  }
  api.get('/me/avatar', auth, (req, res) => sendAvatar(res, req.user.id))
  api.get('/admin/candidates/:id/avatar', auth, async (req, res) => {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    return sendAvatar(res, req.params.id)
  })
  api.put('/me/avatar', auth, express.raw({ type: () => true, limit: '1mb' }), async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
    const mime = IMAGES[body.subarray(0, 3).toString('hex')]
    if (!mime) return fail(res, 400, 'Choisissez une photo au format JPG ou PNG.')
    await query('REPLACE INTO avatars (user_id, mime, content, updated_at) VALUES (?, ?, ?, ?)', [req.user.id, mime, body, Date.now()])
    res.json({ ok: true })
  })
  api.delete('/me/avatar', auth, async (req, res) => {
    await query('DELETE FROM avatars WHERE user_id = ?', [req.user.id])
    res.json({ ok: true })
  })

  api.put('/me/password', limit, auth, async (req, res) => {
    if (!(await passwordOk(req))) return fail(res, 403, 'Votre mot de passe actuel est incorrect.')
    const next = String(req.body?.newPassword ?? '')
    if (next.length < 8 || next.length > 200) return fail(res, 400, 'Le nouveau mot de passe doit contenir au moins 8 caractères.')
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(next), req.user.id])
    await others(req)
    res.json({ ok: true })
  })
  api.put('/me/email', limit, auth, async (req, res) => {
    if (!(await passwordOk(req))) return fail(res, 403, 'Mot de passe incorrect.')
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) return fail(res, 400, 'Cette adresse e-mail ne semble pas valide.')
    try {
      await query('UPDATE users SET email = ? WHERE id = ?', [email, req.user.id])
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return fail(res, 409, 'Cette adresse est déjà utilisée par un autre compte.')
      throw e
    }
    res.json({ ok: true })
  })
  api.get('/me/sessions', auth, async (req, res) => {
    const [{ n }] = await query('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?', [req.user.id, Date.now()])
    res.json({ count: Number(n) })
  })
  api.delete('/me/sessions', auth, async (req, res) => {
    await others(req)
    res.json({ ok: true })
  })

  api.post('/me/2fa/setup', limit, auth, async (req, res) => {
    if (!(await passwordOk(req))) return fail(res, 403, 'Mot de passe incorrect.')
    if ((await accountInfo(req.user.id)).twofa) return fail(res, 409, 'La double authentification est déjà activée.')
    const secret = base32(crypto.randomBytes(20))
    await query("REPLACE INTO twofa (user_id, secret, enabled, last_counter, recovery) VALUES (?, ?, 0, 0, '[]')", [req.user.id, secret])
    res.json({ secret, uri: `otpauth://totp/${encodeURIComponent(`RH EXPERT:${req.user.email}`)}?secret=${secret}&issuer=${encodeURIComponent('RH EXPERT')}` })
  })
  api.post('/me/2fa/enable', limit, auth, async (req, res) => {
    const [row] = await query('SELECT secret FROM twofa WHERE user_id = ? AND enabled = 0', [req.user.id])
    if (!row) return fail(res, 409, 'Recommencez l’activation.')
    const c = matchingCounter(row.secret, String(req.body?.code ?? '').replace(/\s/g, ''), 0)
    if (c == null) return fail(res, 400, 'Ce code n’est pas valide. Vérifiez l’heure de votre téléphone et réessayez.')
    const codes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex'))
    await query('UPDATE twofa SET enabled = 1, recovery = ? WHERE user_id = ?', [JSON.stringify(codes.map(sha256)), req.user.id])
    await others(req)
    res.json({ recovery: codes })
  })
  api.post('/me/2fa/disable', limit, auth, async (req, res) => {
    if (!(await passwordOk(req))) return fail(res, 403, 'Mot de passe incorrect.')
    await query('DELETE FROM twofa WHERE user_id = ?', [req.user.id])
    res.json({ ok: true })
  })

  api.get('/me/interviews', auth, async (req, res) => {
    const rows = await query(`SELECT i.id, i.at, i.place, o.title, CASE WHEN o.hide_company = 1 THEN NULL ELSE c.name END AS company
      FROM interviews i JOIN applications ap ON ap.id = i.application_id JOIN offers o ON o.id = ap.offer_id JOIN companies c ON c.id = o.company_id
      WHERE ap.user_id = ? AND ap.status <> 'refusee' AND i.at > ? ORDER BY i.at`, [req.user.id, Date.now() - 2 * 3600_000])
    res.json(rows.map((r) => ({ ...r, at: Number(r.at) })))
  })

  // Uniquement des compteurs et des dates : l'entreprise ne reçoit aucune identité de candidat ici.
  api.get('/me/company/overview', auth, async (req, res) => {
    const needs = await query(`SELECT o.id, o.title, o.status FROM offers o JOIN employers e ON e.company_id = o.company_id WHERE e.user_id = ? ORDER BY o.id DESC`, [req.user.id])
    if (!needs.length) return res.json({ needs: [], interviews: [] })
    const ids = needs.map((x) => x.id), marks = ids.map(() => '?').join(',')
    const counts = await query(`SELECT offer_id, status, COUNT(*) AS n FROM applications WHERE offer_id IN (${marks}) GROUP BY offer_id, status`, ids)
    // La table de présélection est créée à la première utilisation par l'équipe.
    const picks = await query(`SELECT ap.offer_id, COUNT(*) AS n FROM shortlist s JOIN applications ap ON ap.id = s.application_id LEFT JOIN profiles p ON p.user_id = ap.user_id
      WHERE ap.offer_id IN (${marks}) AND s.answer = '' AND ap.status <> 'refusee' AND p.data LIKE '%"share":"Oui"%' GROUP BY ap.offer_id`, ids).catch((e) => { if (e.code === 'ER_NO_SUCH_TABLE') return []; throw e })
    const interviews = await query(`SELECT i.id, i.at, o.title FROM interviews i JOIN applications ap ON ap.id = i.application_id JOIN offers o ON o.id = ap.offer_id
      WHERE ap.offer_id IN (${marks}) AND ap.status <> 'refusee' AND i.at > ? ORDER BY i.at LIMIT 10`, [...ids, Date.now() - 2 * 3600_000])
    res.json({
      needs: needs.map((x) => ({
        ...x,
        toReview: Number(picks.find((p) => p.offer_id === x.id)?.n ?? 0),
        pipeline: Object.fromEntries(counts.filter((r) => r.offer_id === x.id).map((r) => [r.status, Number(r.n)])),
      })),
      interviews: interviews.map((r) => ({ ...r, at: Number(r.at) })),
    })
  })
}
