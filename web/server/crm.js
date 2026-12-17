// Outils quotidiens du cabinet : fiche candidat, notes, entretiens, tâches, et facturation (propriétaire).
import { query } from './db.js'
import { isAdmin } from './admin.js'
import { isOwner } from './dashboard.js'

const n = (v) => Number(v ?? 0)
const text = (v, max) => String(v ?? '').trim().slice(0, max)
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const INVOICE_STATUSES = ['attente', 'payee']

export function mount(api, { auth, fail }) {
  async function admin(req, res, next) {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    next()
  }
  async function owner(req, res, next) {
    if (!(await isOwner(req.user.id))) return fail(res, 403, 'Cet espace est réservé au propriétaire du cabinet.')
    next()
  }
  const team = [auth, admin]
  const boss = [auth, admin, owner]

  api.get('/admin/candidates/:id/file', ...team, async (req, res) => {
    const [user] = await query(`SELECT u.id, u.email, u.created_at, p.data, cv.filename
      FROM users u LEFT JOIN profiles p ON p.user_id = u.id LEFT JOIN cvs cv ON cv.user_id = u.id WHERE u.id = ?`, [req.params.id])
    if (!user) return fail(res, 404, 'Ce candidat n’existe plus.')
    const applications = await query(`SELECT ap.id, ap.status, ap.created_at AS createdAt, o.title AS offer, at.questions, at.answers, at.duration, at.started_at, at.submitted_at, at.left_count
      FROM applications ap JOIN offers o ON o.id = ap.offer_id LEFT JOIN attempts at ON at.application_id = ap.id
      WHERE ap.user_id = ? ORDER BY ap.id DESC`, [user.id])
    const interviews = await query(`SELECT i.id, i.at, i.place, o.title AS offer FROM interviews i
      JOIN applications ap ON ap.id = i.application_id JOIN offers o ON o.id = ap.offer_id
      WHERE ap.user_id = ? ORDER BY i.at DESC`, [user.id])
    const notes = await query(`SELECT nt.id, nt.body, nt.created_at AS createdAt, u.email AS author
      FROM notes nt LEFT JOIN users u ON u.id = nt.author_id WHERE nt.user_id = ? ORDER BY nt.id DESC`, [user.id])
    res.json({
      id: user.id,
      email: user.email,
      createdAt: n(user.created_at),
      profile: user.data ? JSON.parse(user.data) : {},
      cv: user.filename,
      applications: applications.map(({ questions, answers, duration, started_at, submitted_at, left_count, ...a }) => {
        let test = null
        if (questions) {
          const q = JSON.parse(questions), given = JSON.parse(answers)
          const done = submitted_at != null || Date.now() > n(started_at) + duration * 60_000 + 15_000
          test = { done, correct: q.filter((x, i) => given[i] === x.answer).length, total: q.length, leftCount: left_count }
        }
        return { ...a, createdAt: n(a.createdAt), test }
      }),
      interviews: interviews.map((i) => ({ ...i, at: n(i.at) })),
      notes: notes.map((x) => ({ ...x, createdAt: n(x.createdAt) })),
    })
  })

  api.post('/admin/candidates/:id/notes', ...team, async (req, res) => {
    const body = text(req.body?.body, 3000)
    if (!body) return fail(res, 400, 'Écrivez votre note.')
    const r = await query('INSERT INTO notes (user_id, author_id, body, created_at) SELECT id, ?, ?, ? FROM users WHERE id = ?', [req.user.id, body, Date.now(), req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Ce candidat n’existe plus.')
    res.status(201).json({ ok: true })
  })
  api.delete('/admin/notes/:id', ...team, async (req, res) => {
    await query('DELETE FROM notes WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  api.get('/admin/agenda', ...team, async (req, res) => {
    const interviews = await query(`SELECT i.id, i.at, i.place, ap.user_id AS userId, o.title AS offer, u.email, p.data
      FROM interviews i JOIN applications ap ON ap.id = i.application_id JOIN offers o ON o.id = ap.offer_id
      JOIN users u ON u.id = ap.user_id LEFT JOIN profiles p ON p.user_id = u.id
      WHERE i.at > ? ORDER BY i.at`, [Date.now() - 12 * 3600_000])
    const tasks = await query(`SELECT t.id, t.title, t.due, t.done, t.assignee_id AS assigneeId, u.email AS assignee
      FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
      ORDER BY t.done, t.due = '', t.due, t.id DESC LIMIT 200`)
    const members = await query('SELECT u.id, u.email FROM admins a JOIN users u ON u.id = a.user_id ORDER BY u.email')
    res.json({
      interviews: interviews.map(({ data, email, ...i }) => {
        const p = data ? JSON.parse(data) : {}
        return { ...i, at: n(i.at), name: [p.firstName, p.lastName].filter(Boolean).join(' ') || email }
      }),
      tasks: tasks.map((t) => ({ ...t, done: Boolean(t.done) })),
      members,
    })
  })

  api.post('/admin/interviews', ...team, async (req, res) => {
    const at = Number(req.body?.at)
    if (!Number.isSafeInteger(at) || at < Date.now() - 3600_000) return fail(res, 400, 'Choisissez une date et une heure à venir.')
    const id = Number(req.body?.applicationId) || 0
    const r = await query('INSERT INTO interviews (application_id, at, place) SELECT id, ?, ? FROM applications WHERE id = ?', [at, text(req.body?.place, 190), id])
    if (!r.affectedRows) return fail(res, 404, 'Cette candidature n’existe plus.')
    await query("UPDATE applications SET status = 'entretien' WHERE id = ? AND status = 'recue'", [id])
    res.status(201).json({ id: r.insertId })
  })
  api.delete('/admin/interviews/:id', ...team, async (req, res) => {
    await query('DELETE FROM interviews WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  api.post('/admin/tasks', ...team, async (req, res) => {
    const title = text(req.body?.title, 190)
    const due = text(req.body?.due, 10)
    if (!title) return fail(res, 400, 'Décrivez la tâche.')
    if (due && !isDay(due)) return fail(res, 400, 'La date n’est pas valide.')
    const assignee = Number(req.body?.assigneeId) || null
    if (assignee && !(await isAdmin(assignee))) return fail(res, 400, 'Cette personne ne fait pas partie de l’équipe.')
    const r = await query('INSERT INTO tasks (title, due, assignee_id) VALUES (?, ?, ?)', [title, due, assignee])
    res.status(201).json({ id: r.insertId })
  })
  api.put('/admin/tasks/:id', ...team, async (req, res) => {
    const r = await query('UPDATE tasks SET done = ? WHERE id = ?', [req.body?.done === true ? 1 : 0, req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cette tâche n’existe plus.')
    res.json({ ok: true })
  })
  api.delete('/admin/tasks/:id', ...team, async (req, res) => {
    await query('DELETE FROM tasks WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  api.get('/admin/owner/invoices', ...boss, async (req, res) => {
    const rows = await query('SELECT id, client, label, amount, issued, status FROM invoices ORDER BY issued DESC, id DESC')
    res.json(rows.map((r) => ({ ...r, amount: n(r.amount) })))
  })
  api.post('/admin/owner/invoices', ...boss, async (req, res) => {
    const client = text(req.body?.client, 190), label = text(req.body?.label, 190), issued = text(req.body?.issued, 10)
    const amount = Number(req.body?.amount)
    if (!client) return fail(res, 400, 'Indiquez le client.')
    if (!Number.isSafeInteger(amount) || amount <= 0) return fail(res, 400, 'Indiquez le montant en FCFA, sans décimales.')
    if (!isDay(issued)) return fail(res, 400, 'Indiquez la date de la facture.')
    const r = await query("INSERT INTO invoices (client, label, amount, issued, status) VALUES (?, ?, ?, ?, 'attente')", [client, label, amount, issued])
    res.status(201).json({ id: r.insertId })
  })
  api.put('/admin/owner/invoices/:id', ...boss, async (req, res) => {
    const status = String(req.body?.status)
    if (!INVOICE_STATUSES.includes(status)) return fail(res, 400, 'Choisissez un statut valide.')
    const r = await query('UPDATE invoices SET status = ? WHERE id = ?', [status, req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cette facture n’existe plus.')
    res.json({ ok: true })
  })
  api.delete('/admin/owner/invoices/:id', ...boss, async (req, res) => {
    await query('DELETE FROM invoices WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })
}
