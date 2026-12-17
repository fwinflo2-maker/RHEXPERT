import { query } from './db.js'
import { isAdmin } from './admin.js'

// Marge laissée après la fin du chrono, pour les connexions lentes.
const GRACE = 15_000
// Au-delà de ce nombre de sorties (onglet quitté, plein écran fermé), l'épreuve est clôturée.
const MAX_LEAVES = 3

function validate(body) {
  const title = String(body?.title ?? '').trim().slice(0, 190)
  const duration = Number(body?.duration)
  if (!title) return { error: 'Donnez un titre au test.' }
  if (!Number.isInteger(duration) || duration < 1 || duration > 180) return { error: 'La durée doit être comprise entre 1 et 180 minutes.' }
  const input = Array.isArray(body?.questions) ? body.questions : []
  if (!input.length || input.length > 100) return { error: 'Un test contient entre 1 et 100 questions.' }
  const questions = []
  for (const [i, q] of input.entries()) {
    const text = String(q?.text ?? '').trim().slice(0, 1500)
    const options = (Array.isArray(q?.options) ? q.options : []).map((o) => String(o ?? '').trim().slice(0, 500))
    const answer = Number(q?.answer)
    if (!text) return { error: `Question ${i + 1} : écrivez l’énoncé.` }
    if (options.length < 2 || options.length > 8 || options.some((o) => !o)) return { error: `Question ${i + 1} : remplissez entre 2 et 8 réponses.` }
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return { error: `Question ${i + 1} : cochez la bonne réponse.` }
    questions.push({ text, options, answer })
  }
  return { title, duration, questions }
}

const deadline = (a) => Number(a.started_at) + a.duration * 60_000
const finished = (a) => a.submitted_at != null || Date.now() > deadline(a) + GRACE

export function mount(api, { auth, fail }) {
  async function admin(req, res, next) {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    next()
  }
  const team = [auth, admin]

  api.get('/admin/tests', ...team, async (req, res) => {
    const tests = await query('SELECT id, title, duration, questions FROM tests ORDER BY id DESC')
    const links = await query('SELECT offer_id AS offerId, test_id AS testId FROM offer_tests')
    const personal = await query('SELECT application_id AS applicationId, test_id AS testId FROM application_tests')
    const attempts = await query(`SELECT at.application_id AS applicationId, at.duration, at.questions, at.answers, at.started_at, at.submitted_at, at.left_count AS leftCount
      FROM attempts at`)
    res.json({
      tests: tests.map((t) => ({ ...t, questions: JSON.parse(t.questions) })),
      links,
      personal,
      results: attempts.map((a) => {
        const questions = JSON.parse(a.questions), answers = JSON.parse(a.answers)
        return {
          applicationId: a.applicationId,
          done: finished(a),
          correct: questions.filter((q, i) => answers[i] === q.answer).length,
          total: questions.length,
          leftCount: a.leftCount,
        }
      }),
    })
  })

  api.post('/admin/tests', ...team, async (req, res) => {
    const t = validate(req.body)
    if (t.error) return fail(res, 400, t.error)
    const r = await query('INSERT INTO tests (title, duration, questions) VALUES (?, ?, ?)', [t.title, t.duration, JSON.stringify(t.questions)])
    res.status(201).json({ id: r.insertId })
  })
  api.put('/admin/tests/:id', ...team, async (req, res) => {
    const t = validate(req.body)
    if (t.error) return fail(res, 400, t.error)
    const r = await query('UPDATE tests SET title = ?, duration = ?, questions = ? WHERE id = ?', [t.title, t.duration, JSON.stringify(t.questions), req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Ce test n’existe plus.')
    res.json({ ok: true })
  })
  api.delete('/admin/tests/:id', ...team, async (req, res) => {
    await query('DELETE FROM tests WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  api.put('/admin/offers/:id/test', ...team, async (req, res) => {
    const testId = Number(req.body?.testId)
    if (!testId) await query('DELETE FROM offer_tests WHERE offer_id = ?', [req.params.id])
    else {
      try {
        await query('REPLACE INTO offer_tests (offer_id, test_id) VALUES (?, ?)', [req.params.id, testId])
      } catch (e) {
        if (e.code === 'ER_NO_REFERENCED_ROW_2') return fail(res, 404, 'Cette offre ou ce test n’existe plus.')
        throw e
      }
    }
    res.json({ ok: true })
  })

  const attemptOf = async (applicationId) => (await query('SELECT * FROM attempts WHERE application_id = ?', [applicationId]))[0]
  async function own(req, res, next) {
    const [row] = await query('SELECT ap.id, o.status FROM applications ap JOIN offers o ON o.id = ap.offer_id WHERE ap.id = ? AND ap.user_id = ?', [req.params.id, req.user.id])
    if (!row) return fail(res, 404, 'Cette candidature n’existe pas.')
    req.application = row
    next()
  }

  api.get('/me/tests', auth, async (req, res) => {
    const rows = await query(`SELECT ap.id AS applicationId, o.status, t.title, t.duration, t.questions,
      at.duration AS aDuration, at.questions AS aQuestions, at.started_at, at.submitted_at
      FROM applications ap JOIN offers o ON o.id = ap.offer_id
      LEFT JOIN offer_tests ot ON ot.offer_id = o.id LEFT JOIN application_tests pt ON pt.application_id = ap.id
      LEFT JOIN tests t ON t.id = COALESCE(pt.test_id, ot.test_id)
      LEFT JOIN attempts at ON at.application_id = ap.id
      WHERE ap.user_id = ? AND (t.id IS NOT NULL OR at.application_id IS NOT NULL)`, [req.user.id])
    res.json(rows.flatMap((r) => {
      const started = r.started_at != null
      if (!started && r.status !== 'publiee') return []
      const state = !started ? 'todo' : finished({ ...r, duration: r.aDuration }) ? 'done' : 'running'
      return [{ applicationId: r.applicationId, state, duration: started ? r.aDuration : r.duration, count: JSON.parse(started ? r.aQuestions : r.questions).length }]
    }))
  })

  api.post('/me/applications/:id/test/start', auth, own, async (req, res) => {
    let a = await attemptOf(req.params.id)
    if (!a) {
      const [t] = req.application.status === 'publiee'
        ? await query('SELECT t.duration, t.questions FROM applications ap LEFT JOIN offer_tests ot ON ot.offer_id = ap.offer_id LEFT JOIN application_tests pt ON pt.application_id = ap.id JOIN tests t ON t.id = COALESCE(pt.test_id, ot.test_id) WHERE ap.id = ?', [req.params.id])
        : []
      if (!t) return fail(res, 404, 'Aucun test n’est ouvert pour cette candidature.')
      // Les questions sont copiées : modifier le test plus tard ne change pas une épreuve commencée.
      await query("INSERT IGNORE INTO attempts (application_id, duration, questions, answers, started_at, left_count) VALUES (?, ?, ?, '[]', ?, 0)", [req.params.id, t.duration, t.questions, Date.now()])
      a = await attemptOf(req.params.id)
    }
    if (finished(a)) return fail(res, 409, 'Vous avez déjà passé ce test.')
    res.json({
      remaining: Math.max(0, deadline(a) - Date.now()),
      answers: JSON.parse(a.answers),
      left: Number(a.left_count),
      questions: JSON.parse(a.questions).map(({ text, options }) => ({ text, options })),
    })
  })

  api.put('/me/applications/:id/test', auth, own, async (req, res) => {
    const a = await attemptOf(req.params.id)
    if (!a) return fail(res, 404, 'Ce test n’a pas commencé.')
    if (finished(a)) return fail(res, 409, 'Ce test est terminé.')
    const input = Array.isArray(req.body?.answers) ? req.body.answers : []
    const answers = JSON.parse(a.questions).map((q, i) => (Number.isInteger(input[i]) && input[i] >= 0 && input[i] < q.options.length ? input[i] : null))
    const left = Math.min(999, Math.max(Number(a.left_count), Math.trunc(Number(req.body?.left)) || 0))
    await query('UPDATE attempts SET answers = ?, left_count = ?, submitted_at = ? WHERE application_id = ? AND submitted_at IS NULL', [JSON.stringify(answers), left, req.body?.done === true || left >= MAX_LEAVES ? Date.now() : null, req.params.id])
    res.json({ ok: true })
  })
}
