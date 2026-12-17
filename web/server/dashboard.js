// Tableau de bord du back-office. Deux niveaux : l'équipe (admin) et le propriétaire du cabinet.
import crypto from 'node:crypto'
import { query } from './db.js'
import { isAdmin } from './admin.js'

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest()
const isTeamCode = (code) => Boolean(process.env.ADMIN_CODE) && crypto.timingSafeEqual(hash(code), hash(process.env.ADMIN_CODE))
const ownerId = async () => (await query('SELECT user_id FROM owners WHERE id = 1'))[0]?.user_id ?? null
export const isOwner = async (userId) => (await ownerId()) === userId
const sharedCodeEnabled = async () => (await query("SELECT value FROM settings WHERE name = 'shared_code'"))[0]?.value !== 'off'
const INVITE_DAYS = 7

// Utilisé par l'activation d'un accès équipe : code partagé (tant que le propriétaire le laisse ouvert) ou invitation personnelle.
export async function grantAccess(userId, input) {
  const code = String(input ?? '').trim()
  if (isTeamCode(code) && (await sharedCodeEnabled())) {
    await query('INSERT IGNORE INTO admins (user_id) VALUES (?)', [userId])
    return true
  }
  if (await isAdmin(userId)) return false
  // Une seule requête consomme l'invitation : deux personnes ne peuvent pas utiliser le même code.
  const used = await query('UPDATE invites SET used_by = ? WHERE code_hash = ? AND used_by IS NULL AND expires_at > ?', [userId, hash(code.toUpperCase()).toString('hex'), Date.now()])
  if (!used.affectedRows) return false
  await query('INSERT IGNORE INTO admins (user_id) VALUES (?)', [userId])
  return true
}

const n = (v) => Number(v ?? 0)
const WEEK = 7 * 864e5

export function mount(api, { auth, limit, fail }) {
  async function admin(req, res, next) {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    next()
  }
  async function owner(req, res, next) {
    if ((await ownerId()) !== req.user.id) return fail(res, 403, 'Cet espace est réservé au propriétaire du cabinet.')
    next()
  }
  const team = [auth, admin]
  const boss = [auth, admin, owner]

  api.get('/admin/dashboard', ...team, async (req, res) => {
    const today = new Date().toISOString().slice(0, 10)
    const [c] = await query(`SELECT
      (SELECT COUNT(*) FROM offers WHERE status = 'a_valider') AS toValidate,
      (SELECT COUNT(*) FROM offers WHERE status = 'publiee') AS published,
      (SELECT COUNT(*) FROM offers WHERE status = 'publiee' AND deadline <> '' AND deadline < ?) AS expired,
      (SELECT COUNT(*) FROM offers o WHERE o.status = 'publiee' AND NOT EXISTS (SELECT 1 FROM applications ap WHERE ap.offer_id = o.id)) AS silent,
      (SELECT COUNT(*) FROM companies) AS companies,
      (SELECT COUNT(*) FROM interviews WHERE at BETWEEN ? AND ?) AS interviewsSoon,
      (SELECT COUNT(*) FROM tasks WHERE done = 0 AND due <> '' AND due <= ?) AS tasksDue,
      (SELECT COUNT(*) FROM users u WHERE u.id NOT IN (SELECT user_id FROM admins) AND u.id NOT IN (SELECT user_id FROM employers) AND u.id NOT IN (SELECT user_id FROM recruiters)) AS candidates`, [today, Date.now(), Date.now() + 864e5, today])
    const statuses = await query('SELECT status, COUNT(*) AS total FROM applications GROUP BY status')
    const pipeline = Object.fromEntries(['recue', 'entretien', 'retenue', 'refusee'].map((s) => [s, n(statuses.find((r) => r.status === s)?.total)]))
    const now = Date.now()
    const dates = await query('SELECT created_at FROM applications WHERE created_at > ?', [now - 8 * WEEK])
    const weekly = Array.from({ length: 8 }, (_, i) => ({ start: now - (8 - i) * WEEK, total: 0 }))
    for (const { created_at } of dates) weekly[Math.min(7, Math.max(0, Math.floor((n(created_at) - weekly[0].start) / WEEK)))].total++
    const recent = await query(`SELECT ap.id, ap.status, ap.created_at AS at, o.title, u.email, p.data
      FROM applications ap JOIN offers o ON o.id = ap.offer_id JOIN users u ON u.id = ap.user_id LEFT JOIN profiles p ON p.user_id = u.id
      ORDER BY ap.id DESC LIMIT 6`)
    const owning = await ownerId()
    res.json({
      owner: owning === req.user.id,
      hasOwner: owning !== null,
      counts: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, n(v)])),
      pipeline,
      weekly,
      recent: recent.map(({ data, email, at, ...r }) => {
        const p = data ? JSON.parse(data) : {}
        return { ...r, at: n(at), name: [p.firstName, p.lastName].filter(Boolean).join(' ') || email }
      }),
    })
  })

  api.post('/admin/owner/claim', limit, ...team, async (req, res) => {
    if (!isTeamCode(String(req.body?.code ?? '').trim())) return fail(res, 403, 'Ce code n’est pas le bon. Vérifiez-le puis réessayez.')
    const r = await query('INSERT IGNORE INTO owners (id, user_id) VALUES (1, ?)', [req.user.id])
    if (!r.affectedRows) return fail(res, 409, 'Le cabinet a déjà un propriétaire.')
    res.json({ ok: true })
  })

  api.get('/admin/owner/overview', ...boss, async (req, res) => {
    const [c] = await query(`SELECT
      (SELECT COUNT(*) FROM applications) AS applications,
      (SELECT COUNT(*) FROM applications WHERE status IN ('entretien', 'retenue')) AS interviewed,
      (SELECT COUNT(*) FROM applications WHERE status = 'retenue') AS hired,
      (SELECT COUNT(*) FROM attempts) AS tests,
      (SELECT COUNT(*) FROM dossiers) AS dossiers,
      (SELECT COUNT(*) FROM passports) AS passports,
      (SELECT COUNT(*) FROM employers) AS employers,
      (SELECT COUNT(*) FROM companies) AS companies`)
    const people = await query(`SELECT p.data, cv.user_id AS cv FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id LEFT JOIN cvs cv ON cv.user_id = u.id
      WHERE u.id NOT IN (SELECT user_id FROM admins) AND u.id NOT IN (SELECT user_id FROM employers) AND u.id NOT IN (SELECT user_id FROM recruiters)`)
    const profiles = people.map((r) => (r.data ? JSON.parse(r.data) : {}))
    const hired = await query("SELECT p.data FROM applications ap LEFT JOIN profiles p ON p.user_id = ap.user_id WHERE ap.status = 'retenue'")
    const nationality = hired.map((r) => (r.data ? JSON.parse(r.data).nationality : ''))
    const clients = await query(`SELECT c.name, COUNT(DISTINCT o.id) AS offers, COUNT(ap.id) AS applications, COALESCE(SUM(ap.status = 'retenue'), 0) AS hired
      FROM companies c JOIN offers o ON o.company_id = c.id LEFT JOIN applications ap ON ap.offer_id = o.id
      GROUP BY c.id, c.name ORDER BY hired DESC, applications DESC LIMIT 8`)
    res.json({
      ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, n(v)])),
      employability: {
        registered: people.length,
        withProfile: profiles.filter((p) => p.jobTitle && p.skills).length,
        withCv: people.filter((r) => r.cv != null).length,
        shared: profiles.filter((p) => p.share === 'Oui').length,
      },
      hiredNationality: {
        congolese: nationality.filter((x) => x === 'Congolaise').length,
        other: nationality.filter((x) => x === 'Autre').length,
        unknown: nationality.filter((x) => x !== 'Congolaise' && x !== 'Autre').length,
      },
      clients: clients.map((r) => ({ name: r.name, offers: n(r.offers), applications: n(r.applications), hired: n(r.hired) })),
    })
  })

  api.get('/admin/owner/team', ...boss, async (req, res) => {
    const members = await query('SELECT u.id, u.email, u.created_at FROM admins a JOIN users u ON u.id = a.user_id ORDER BY u.id')
    const invites = await query('SELECT id, label, expires_at FROM invites WHERE used_by IS NULL AND expires_at > ? ORDER BY id DESC', [Date.now()])
    res.json({
      sharedCode: await sharedCodeEnabled(),
      members: members.map((m) => ({ id: m.id, email: m.email, owner: m.id === req.user.id })),
      invites: invites.map((i) => ({ id: i.id, label: i.label, expiresAt: n(i.expires_at) })),
    })
  })
  api.post('/admin/owner/invites', ...boss, async (req, res) => {
    const label = String(req.body?.label ?? '').trim().slice(0, 190)
    if (!label) return fail(res, 400, 'Indiquez pour qui est cette invitation.')
    const code = crypto.randomBytes(8).toString('hex').toUpperCase()
    await query('INSERT INTO invites (code_hash, label, expires_at) VALUES (?, ?, ?)', [hash(code).toString('hex'), label, Date.now() + INVITE_DAYS * 864e5])
    res.status(201).json({ code })
  })
  api.delete('/admin/owner/invites/:id', ...boss, async (req, res) => {
    await query('DELETE FROM invites WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })
  api.delete('/admin/owner/members/:id', ...boss, async (req, res) => {
    if (Number(req.params.id) === req.user.id) return fail(res, 400, 'Vous ne pouvez pas retirer votre propre accès.')
    const r = await query('DELETE FROM admins WHERE user_id = ?', [req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cette personne n’a plus accès.')
    res.json({ ok: true })
  })
  api.put('/admin/owner/shared-code', ...boss, async (req, res) => {
    await query("REPLACE INTO settings (name, value) VALUES ('shared_code', ?)", [req.body?.enabled === false ? 'off' : 'on'])
    res.json({ ok: true })
  })
}
