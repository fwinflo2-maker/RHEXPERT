// Outils ajoutés au back-office : mode terrain, présélection partagée, suivi de période d'essai.
// Ce module crée ses propres tables pour rester indépendant du schéma principal.
import { query } from './db.js'
import { isAdmin } from './admin.js'

const text = (v, max) => String(v ?? '').trim().slice(0, max)
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const code = (i) => `C-${String(i + 1).padStart(2, '0')}`
const nameOf = (p, email) => [p.firstName, p.lastName].filter(Boolean).join(' ') || email
const CHECKPOINTS = [30, 60, 90]

const schema = [
  `CREATE TABLE IF NOT EXISTS field_syncs (
    uuid CHAR(36) PRIMARY KEY,
    company_id INT NOT NULL,
    offers INT NOT NULL,
    author_id INT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS shortlist (
    application_id INT PRIMARY KEY,
    sent_at BIGINT NOT NULL,
    answer VARCHAR(20) NOT NULL DEFAULT '',
    comment VARCHAR(1000) NOT NULL DEFAULT '',
    answered_at BIGINT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS trials (
    application_id INT PRIMARY KEY,
    start VARCHAR(10) NOT NULL,
    checks TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  )`,
]
let ready
const init = () => (ready ??= (async () => { for (const s of schema) await query(s) })().catch((e) => { ready = undefined; throw e }))

// Même numérotation que l'espace entreprise et le dossier de préférence nationale : ordre d'arrivée des candidatures.
async function codesOf(offerId) {
  const rows = await query('SELECT id FROM applications WHERE offer_id = ? ORDER BY id', [offerId])
  return new Map(rows.map((r, i) => [r.id, code(i)]))
}

export function mount(api, { auth, fail }) {
  async function admin(req, res, next) {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    await init()
    next()
  }
  const team = [auth, admin]

  // ---------- Mode terrain ----------
  api.get('/admin/field/companies', ...team, async (req, res) => {
    res.json(await query('SELECT id, name, city FROM companies ORDER BY name'))
  })

  api.post('/admin/field/sync', ...team, async (req, res) => {
    const uuid = text(req.body?.uuid, 36)
    if (!/^[0-9a-f-]{36}$/i.test(uuid)) return fail(res, 400, 'Saisie illisible. Recommencez la fiche.')
    const [done] = await query('SELECT company_id AS companyId, offers FROM field_syncs WHERE uuid = ?', [uuid])
    if (done) return res.json({ ...done, already: true })

    const c = req.body?.company ?? {}
    const offers = (Array.isArray(req.body?.offers) ? req.body.offers : []).slice(0, 20)
      .map((o) => ({ title: text(o?.title, 190), contract: text(o?.contract, 60), city: text(o?.city, 190), experience: text(o?.experience, 60), positions: text(o?.positions, 6), description: text(o?.description, 4000) }))
      .filter((o) => o.title)
    const at = new Date(Number(req.body?.savedAt) || Date.now()).toLocaleDateString('fr-FR')
    const visit = text(c.visit, 2000)

    let companyId = Number(req.body?.companyId) || 0
    if (companyId) {
      const [row] = await query('SELECT notes FROM companies WHERE id = ?', [companyId])
      if (!row) return fail(res, 404, 'Cette entreprise n’existe plus. Choisissez « Nouvelle entreprise ».')
      if (visit) await query('UPDATE companies SET notes = ? WHERE id = ?', [`${row.notes}\n\nVisite terrain du ${at}\n${visit}`.trim().slice(0, 60000), companyId])
    } else {
      const name = text(c.name, 190)
      if (!name) return fail(res, 400, 'Indiquez le nom de l’entreprise.')
      const notes = [`Saisie terrain le ${at}.`, text(c.size, 60) && `Effectif : ${text(c.size, 60)}`, text(c.role, 190) && `Fonction du contact : ${text(c.role, 190)}`, visit].filter(Boolean).join('\n')
      const r = await query('INSERT INTO companies (name, sector, city, contact_name, phone, email, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [name, text(c.sector, 190), text(c.city, 190), text(c.contactName, 190), text(c.phone, 60), text(c.email, 190), notes, Date.now()])
      companyId = r.insertId
    }
    const [company] = await query('SELECT sector, city FROM companies WHERE id = ?', [companyId])
    for (const o of offers) {
      const description = [o.description, o.positions && `Postes à pourvoir : ${o.positions}`].filter(Boolean).join('\n\n')
      // En brouillon : l'équipe relit et complète avant publication.
      await query("INSERT INTO offers (company_id, title, city, contract, sector, experience, description, deadline, status, hide_company, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'brouillon', 0, ?)",
        [companyId, o.title, o.city || company.city, o.contract, company.sector, o.experience, description, Date.now()])
    }
    await query('INSERT INTO field_syncs (uuid, company_id, offers, author_id, created_at) VALUES (?, ?, ?, ?, ?)', [uuid, companyId, offers.length, req.user.id, Date.now()])
    res.status(201).json({ companyId, offers: offers.length })
  })

  // ---------- Présélection partagée ----------
  api.get('/admin/shortlist/:offerId', ...team, async (req, res) => {
    const codes = await codesOf(req.params.offerId)
    const rows = await query(`SELECT ap.id, ap.status, u.email, p.data, s.sent_at, s.answer, s.comment, s.answered_at
      FROM applications ap JOIN users u ON u.id = ap.user_id LEFT JOIN profiles p ON p.user_id = u.id LEFT JOIN shortlist s ON s.application_id = ap.id
      WHERE ap.offer_id = ? ORDER BY ap.id`, [req.params.offerId])
    res.json(rows.map((r) => {
      const p = r.data ? JSON.parse(r.data) : {}
      return {
        id: r.id, code: codes.get(r.id), status: r.status, name: nameOf(p, r.email), jobTitle: p.jobTitle ?? '', share: p.share === 'Oui',
        sent: r.sent_at != null, answer: r.answer ?? '', comment: r.comment ?? '', answeredAt: r.answered_at == null ? null : Number(r.answered_at),
      }
    }))
  })

  api.put('/admin/shortlist/:applicationId', ...team, async (req, res) => {
    const id = Number(req.params.applicationId)
    if (req.body?.picked !== true) {
      await query('DELETE FROM shortlist WHERE application_id = ?', [id])
      return res.json({ ok: true })
    }
    const [row] = await query('SELECT ap.status, p.data FROM applications ap LEFT JOIN profiles p ON p.user_id = ap.user_id WHERE ap.id = ?', [id])
    if (!row) return fail(res, 404, 'Cette candidature n’existe plus.')
    const p = row.data ? JSON.parse(row.data) : {}
    if (p.share !== 'Oui') return fail(res, 400, 'Ce candidat n’a pas accepté d’être présenté aux entreprises.')
    if (row.status === 'refusee') return fail(res, 400, 'Cette candidature est refusée.')
    const [{ n }] = await query('SELECT COUNT(*) AS n FROM shortlist s JOIN applications ap ON ap.id = s.application_id WHERE ap.offer_id = (SELECT offer_id FROM applications WHERE id = ?)', [id])
    if (Number(n) >= 5) return fail(res, 400, 'Une présélection compte 5 candidats au plus.')
    await query('INSERT IGNORE INTO shortlist (application_id, sent_at) VALUES (?, ?)', [id, Date.now()])
    res.json({ ok: true })
  })

  async function own(req, res, next) {
    await init()
    const [offer] = await query(`SELECT o.id, o.title FROM offers o JOIN employers e ON e.company_id = o.company_id WHERE o.id = ? AND e.user_id = ?`, [req.params.id, req.user.id])
    if (!offer) return fail(res, 404, 'Ce recrutement n’existe pas.')
    req.offer = offer
    next()
  }

  // Côté entreprise : sans nom, sans contact. Le candidat a accepté d'être présenté.
  api.get('/me/company/needs/:id/shortlist', auth, own, async (req, res) => {
    const codes = await codesOf(req.offer.id)
    const rows = await query(`SELECT ap.id, p.data, s.answer, s.comment, at.questions, at.answers, at.submitted_at, at.started_at, at.duration
      FROM shortlist s JOIN applications ap ON ap.id = s.application_id LEFT JOIN profiles p ON p.user_id = ap.user_id LEFT JOIN attempts at ON at.application_id = ap.id
      WHERE ap.offer_id = ? AND ap.status <> 'refusee' ORDER BY ap.id`, [req.offer.id])
    res.json(rows.flatMap((r) => {
      const p = r.data ? JSON.parse(r.data) : {}
      if (p.share !== 'Oui') return []
      let test = null
      if (r.questions && (r.submitted_at != null || Date.now() > Number(r.started_at) + r.duration * 60_000 + 15_000)) {
        const q = JSON.parse(r.questions), a = JSON.parse(r.answers)
        test = { correct: q.filter((x, i) => a[i] === x.answer).length, total: q.length }
      }
      return [{ code: codes.get(r.id), jobTitle: p.jobTitle ?? '', city: p.city ?? '', education: p.education ?? '', experience: p.experience ?? '', availability: p.availability ?? '', skills: p.skills ?? '', test, answer: r.answer, comment: r.comment }]
    }))
  })

  api.post('/me/company/needs/:id/shortlist/:code', auth, own, async (req, res) => {
    const answer = String(req.body?.answer)
    if (!['rencontrer', 'non'].includes(answer)) return fail(res, 400, 'Choisissez une réponse.')
    const codes = await codesOf(req.offer.id)
    const appId = [...codes].find(([, c]) => c === req.params.code)?.[0]
    const r = appId ? await query('UPDATE shortlist SET answer = ?, comment = ?, answered_at = ? WHERE application_id = ?', [answer, text(req.body?.comment, 1000), Date.now(), appId]) : { affectedRows: 0 }
    if (!r.affectedRows) return fail(res, 404, 'Ce candidat ne fait plus partie de la présélection.')
    if (answer === 'rencontrer') {
      const [u] = await query('SELECT u.email, p.data FROM applications ap JOIN users u ON u.id = ap.user_id LEFT JOIN profiles p ON p.user_id = u.id WHERE ap.id = ?', [appId])
      const who = nameOf(u?.data ? JSON.parse(u.data) : {}, u?.email ?? '')
      await query("INSERT INTO tasks (title, due, assignee_id) VALUES (?, ?, NULL)", [`Organiser l’entretien : ${req.offer.title} · ${req.params.code} (${who})`.slice(0, 190), new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10)])
    }
    res.json({ ok: true })
  })

  // ---------- Suivi de période d'essai ----------
  api.get('/admin/trials', ...team, async (req, res) => {
    const rows = await query(`SELECT ap.id, ap.user_id AS userId, o.title AS offer, c.name AS company, u.email, p.data, t.start, t.checks
      FROM applications ap JOIN offers o ON o.id = ap.offer_id JOIN companies c ON c.id = o.company_id JOIN users u ON u.id = ap.user_id
      LEFT JOIN profiles p ON p.user_id = u.id LEFT JOIN trials t ON t.application_id = ap.id
      WHERE ap.status = 'retenue' ORDER BY t.start IS NULL DESC, t.start DESC, ap.id DESC`)
    res.json(rows.map((r) => ({
      id: r.id, userId: r.userId, offer: r.offer, company: r.company, name: nameOf(r.data ? JSON.parse(r.data) : {}, r.email),
      start: r.start ?? '', checks: r.checks ? JSON.parse(r.checks) : {},
    })))
  })

  api.put('/admin/trials/:applicationId', ...team, async (req, res) => {
    const start = text(req.body?.start, 10)
    if (!isDay(start)) return fail(res, 400, 'Indiquez la date de prise de poste.')
    const given = req.body?.checks ?? {}
    const checks = Object.fromEntries(CHECKPOINTS.filter((d) => given[d]).map((d) => [d, {
      done: given[d].done === true,
      rating: ['bien', 'moyen', 'difficile'].includes(given[d].rating) ? given[d].rating : '',
      note: text(given[d].note, 1500),
    }]))
    const [row] = await query("SELECT 1 FROM applications WHERE id = ? AND status = 'retenue'", [req.params.applicationId])
    if (!row) return fail(res, 404, 'Cette embauche n’existe plus.')
    await query('REPLACE INTO trials (application_id, start, checks) VALUES (?, ?, ?)', [req.params.applicationId, start, JSON.stringify(checks)])
    res.json({ ok: true })
  })
}

