import { query } from './db.js'
import { match } from './match.js'
import { grantAccess } from './dashboard.js'

const profileOf = async (userId) => {
  const [row] = await query('SELECT data FROM profiles WHERE user_id = ?', [userId])
  return row ? JSON.parse(row.data) : {}
}

export const isAdmin = async (userId) => (await query('SELECT 1 FROM admins WHERE user_id = ?', [userId])).length > 0

const COMPANY = { name: 190, sector: 190, city: 190, contactName: 190, phone: 60, email: 190, notes: 3000 }
const COMPANY_COLS = { name: 'name', sector: 'sector', city: 'city', contactName: 'contact_name', phone: 'phone', email: 'email', notes: 'notes' }
const OFFER = { title: 190, city: 190, contract: 60, sector: 190, experience: 60, description: 8000, deadline: 10 }
const STATUSES = ['a_valider', 'brouillon', 'publiee', 'fermee']
const APPLICATION_STATUSES = ['recue', 'entretien', 'retenue', 'refusee']

const clean = (body, spec) => Object.fromEntries(Object.entries(spec).map(([k, max]) => [k, String(body?.[k] ?? '').trim().slice(0, max)]))

const today = () => new Date().toISOString().slice(0, 10)

export function mount(api, { auth, limit, fail }) {
  async function admin(req, res, next) {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    next()
  }
  const team = [auth, admin]

  api.post('/admin/activate', limit, auth, async (req, res) => {
    if (!(await grantAccess(req.user.id, req.body?.code))) return fail(res, 403, 'Ce code n’est pas le bon, ou il a expiré. Vérifiez-le puis réessayez.')
    res.json({ ok: true })
  })

  api.get('/admin/companies', ...team, async (req, res) => {
    res.json(await query(`SELECT c.id, c.name, c.sector, c.city, c.contact_name AS contactName, c.phone, c.email, c.notes,
      (SELECT COUNT(*) FROM offers o WHERE o.company_id = c.id) AS offers
      FROM companies c ORDER BY c.name`))
  })
  const cols = Object.values(COMPANY_COLS)
  api.post('/admin/companies', ...team, async (req, res) => {
    const d = clean(req.body, COMPANY)
    if (!d.name) return fail(res, 400, 'Indiquez le nom de l’entreprise.')
    const r = await query(`INSERT INTO companies (${cols.join(', ')}, created_at) VALUES (${cols.map(() => '?').join(', ')}, ?)`, [...Object.keys(COMPANY_COLS).map((k) => d[k]), Date.now()])
    res.status(201).json({ id: r.insertId })
  })
  api.put('/admin/companies/:id', ...team, async (req, res) => {
    const d = clean(req.body, COMPANY)
    if (!d.name) return fail(res, 400, 'Indiquez le nom de l’entreprise.')
    const r = await query(`UPDATE companies SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...Object.keys(COMPANY_COLS).map((k) => d[k]), req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cette entreprise n’existe plus.')
    res.json({ ok: true })
  })
  api.delete('/admin/companies/:id', ...team, async (req, res) => {
    try {
      await query('DELETE FROM companies WHERE id = ?', [req.params.id])
    } catch (e) {
      if (e.code === 'ER_ROW_IS_REFERENCED_2') return fail(res, 409, 'Cette entreprise a encore des offres. Supprimez d’abord ses offres.')
      throw e
    }
    res.json({ ok: true })
  })

  async function offerValues(req, res) {
    const d = clean(req.body, OFFER)
    const companyId = Number(req.body?.companyId)
    const status = String(req.body?.status)
    if (!d.title) return void fail(res, 400, 'Indiquez l’intitulé du poste.')
    if (!STATUSES.includes(status)) return void fail(res, 400, 'Choisissez un statut pour l’offre.')
    if (d.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(d.deadline)) return void fail(res, 400, 'La date limite n’est pas valide.')
    if (!Number.isSafeInteger(companyId) || !(await query('SELECT 1 FROM companies WHERE id = ?', [companyId])).length) return void fail(res, 400, 'Choisissez l’entreprise qui recrute.')
    return [companyId, d.title, d.city, d.contract, d.sector, d.experience, d.description, d.deadline, status, req.body?.hideCompany ? 1 : 0]
  }
  api.get('/admin/offers', ...team, async (req, res) => {
    res.json(await query(`SELECT o.id, o.company_id AS companyId, c.name AS company, o.title, o.city, o.contract, o.sector, o.experience, o.description, o.deadline, o.status, o.hide_company AS hideCompany,
      (SELECT b.brief FROM offer_briefs b WHERE b.offer_id = o.id) AS brief,
      (SELECT COUNT(*) FROM applications ap WHERE ap.offer_id = o.id) AS applications
      FROM offers o JOIN companies c ON c.id = o.company_id ORDER BY o.id DESC`))
  })
  api.post('/admin/offers', ...team, async (req, res) => {
    const v = await offerValues(req, res)
    if (!v) return
    const r = await query('INSERT INTO offers (company_id, title, city, contract, sector, experience, description, deadline, status, hide_company, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...v, Date.now()])
    res.status(201).json({ id: r.insertId })
  })
  api.put('/admin/offers/:id', ...team, async (req, res) => {
    const v = await offerValues(req, res)
    if (!v) return
    const r = await query('UPDATE offers SET company_id = ?, title = ?, city = ?, contract = ?, sector = ?, experience = ?, description = ?, deadline = ?, status = ?, hide_company = ? WHERE id = ?', [...v, req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cette offre n’existe plus.')
    res.json({ ok: true })
  })
  api.delete('/admin/offers/:id', ...team, async (req, res) => {
    await query('DELETE FROM offers WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  api.get('/admin/candidates', ...team, async (req, res) => {
    const rows = await query(`SELECT u.id, u.email, u.created_at, p.data, cv.filename
      FROM users u LEFT JOIN profiles p ON p.user_id = u.id LEFT JOIN cvs cv ON cv.user_id = u.id
      WHERE u.id NOT IN (SELECT user_id FROM admins) AND u.id NOT IN (SELECT user_id FROM employers) AND u.id NOT IN (SELECT user_id FROM recruiters) ORDER BY u.id DESC`)
    res.json(rows.map((r) => ({ id: r.id, email: r.email, createdAt: Number(r.created_at), profile: r.data ? JSON.parse(r.data) : {}, cv: r.filename })))
  })
  api.get('/admin/candidates/:id/cv', ...team, async (req, res) => {
    const [cv] = await query('SELECT filename, mime, content FROM cvs WHERE user_id = ?', [req.params.id])
    if (!cv) return fail(res, 404, 'Ce candidat n’a pas de CV.')
    res.setHeader('Content-Type', cv.mime)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(cv.filename)}`)
    res.end(cv.content)
  })

  api.get('/admin/offers/:id/matches', ...team, async (req, res) => {
    const [offer] = await query('SELECT title, city, sector, experience, description FROM offers WHERE id = ?', [req.params.id])
    if (!offer) return fail(res, 404, 'Cette offre n’existe plus.')
    const rows = await query(`SELECT u.id, u.email, p.data, cv.filename,
      EXISTS (SELECT 1 FROM applications ap WHERE ap.offer_id = ? AND ap.user_id = u.id) AS applied
      FROM users u JOIN profiles p ON p.user_id = u.id LEFT JOIN cvs cv ON cv.user_id = u.id
      WHERE u.id NOT IN (SELECT user_id FROM admins) AND u.id NOT IN (SELECT user_id FROM employers) AND u.id NOT IN (SELECT user_id FROM recruiters)`, [req.params.id])
    const ranked = rows.map(({ data, filename, applied, ...r }) => {
      const profile = JSON.parse(data)
      return { ...r, profile, cv: filename, applied: Boolean(Number(applied)), match: match(profile, offer) }
    }).filter((r) => r.match?.score > 0).sort((x, y) => y.match.score - x.match.score).slice(0, 20)
    res.json(ranked)
  })

  api.get('/offers', auth, async (req, res) => {
    const offers = await query(`SELECT o.id, o.title, o.city, o.contract, o.sector, o.experience, o.description, o.deadline,
      CASE WHEN o.hide_company = 1 THEN NULL ELSE c.name END AS company,
      (SELECT ap.status FROM applications ap WHERE ap.offer_id = o.id AND ap.user_id = ?) AS application
      FROM offers o JOIN companies c ON c.id = o.company_id
      WHERE o.status = 'publiee' AND (o.deadline = '' OR o.deadline >= ?) ORDER BY o.id DESC`, [req.user.id, today()])
    const profile = await profileOf(req.user.id)
    res.json(offers.map((o) => ({ ...o, match: match(profile, o) })))
  })

  api.post('/offers/:id/apply', auth, async (req, res) => {
    if (await isAdmin(req.user.id)) return fail(res, 403, 'Un compte administrateur ne peut pas postuler à une offre.')
    const open = await query("SELECT 1 FROM offers WHERE id = ? AND status = 'publiee' AND (deadline = '' OR deadline >= ?)", [req.params.id, today()])
    if (!open.length) return fail(res, 404, 'Cette offre n’est plus ouverte aux candidatures.')
    if (!(await query('SELECT 1 FROM cvs WHERE user_id = ?', [req.user.id])).length) return fail(res, 400, 'Déposez votre CV dans « Mon espace » avant de postuler.')
    try {
      await query("INSERT INTO applications (offer_id, user_id, status, created_at) VALUES (?, ?, 'recue', ?)", [req.params.id, req.user.id, Date.now()])
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return fail(res, 409, 'Vous avez déjà postulé à cette offre.')
      throw e
    }
    res.status(201).json({ ok: true })
  })

  api.get('/me/applications', auth, async (req, res) => {
    const rows = await query(`SELECT ap.id, ap.status, ap.created_at AS createdAt, o.title,
      CASE WHEN o.hide_company = 1 THEN NULL ELSE c.name END AS company
      FROM applications ap JOIN offers o ON o.id = ap.offer_id JOIN companies c ON c.id = o.company_id
      WHERE ap.user_id = ? ORDER BY ap.id DESC`, [req.user.id])
    res.json(rows.map((r) => ({ ...r, createdAt: Number(r.createdAt) })))
  })

  api.get('/admin/applications', ...team, async (req, res) => {
    const rows = await query(`SELECT ap.id, ap.status, ap.created_at, ap.offer_id AS offerId, o.title AS offer, o.city, o.sector, o.experience, o.description, u.id AS userId, u.email, p.data, cv.filename
      FROM applications ap JOIN offers o ON o.id = ap.offer_id JOIN users u ON u.id = ap.user_id
      LEFT JOIN profiles p ON p.user_id = u.id LEFT JOIN cvs cv ON cv.user_id = u.id
      ORDER BY ap.id DESC`)
    res.json(rows.map(({ data, filename, created_at, city, sector, experience, description, ...r }) => {
      const profile = data ? JSON.parse(data) : {}
      return { ...r, createdAt: Number(created_at), profile, cv: filename, match: match(profile, { title: r.offer, city, sector, experience, description }) }
    }))
  })
  api.put('/admin/applications/:id', ...team, async (req, res) => {
    const status = String(req.body?.status)
    if (!APPLICATION_STATUSES.includes(status)) return fail(res, 400, 'Choisissez un statut valide.')
    const r = await query('UPDATE applications SET status = ? WHERE id = ?', [status, req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cette candidature n’existe plus.')
    res.json({ ok: true })
  })
}
