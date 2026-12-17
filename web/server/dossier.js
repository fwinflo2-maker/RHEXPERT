import { query } from './db.js'
import { isAdmin } from './admin.js'
import { match } from './match.js'

const FIELDS = { reference: 120, from: 10, to: 10, channels: 2000, conclusion: 5000, consultant: 190 }

export function mount(api, { auth, fail }) {
  async function admin(req, res, next) {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    next()
  }
  const team = [auth, admin]

  api.get('/admin/offers/:id/dossier', ...team, async (req, res) => {
    const [offer] = await query(`SELECT o.id, o.title, o.city, o.contract, o.sector, o.experience, o.description, c.name AS company
      FROM offers o JOIN companies c ON c.id = o.company_id WHERE o.id = ?`, [req.params.id])
    if (!offer) return fail(res, 404, 'Cette offre n’existe plus.')
    const [saved] = await query('SELECT data FROM dossiers WHERE offer_id = ?', [offer.id])
    const rows = await query(`SELECT ap.id, ap.status, ap.created_at, p.data, COALESCE(r.reason, '') AS reason,
      at.questions, at.answers, at.duration, at.started_at, at.submitted_at, at.left_count
      FROM applications ap
      LEFT JOIN profiles p ON p.user_id = ap.user_id
      LEFT JOIN application_reasons r ON r.application_id = ap.id
      LEFT JOIN attempts at ON at.application_id = ap.id
      WHERE ap.offer_id = ? ORDER BY ap.id`, [offer.id])
    res.json({
      offer,
      dossier: saved ? JSON.parse(saved.data) : {},
      // Ni nom, ni e-mail, ni téléphone : le document sort du cabinet.
      candidates: rows.map((r) => {
        const profile = r.data ? JSON.parse(r.data) : {}
        let test = null
        if (r.questions) {
          const questions = JSON.parse(r.questions), answers = JSON.parse(r.answers)
          const done = r.submitted_at != null || Date.now() > Number(r.started_at) + r.duration * 60_000 + 15_000
          test = { done, correct: questions.filter((q, i) => answers[i] === q.answer).length, total: questions.length, leftCount: r.left_count }
        }
        return {
          id: r.id,
          status: r.status,
          appliedAt: Number(r.created_at),
          nationality: profile.nationality ?? '',
          education: profile.education ?? '',
          experience: profile.experience ?? '',
          // Sans poste ni compétences déclarés, un pourcentage ferait passer un profil vide pour un profil inadapté.
          score: profile.jobTitle && profile.skills ? match(profile, offer)?.score ?? null : null,
          test,
          reason: r.reason,
        }
      }),
    })
  })

  api.put('/admin/offers/:id/dossier', ...team, async (req, res) => {
    if (!(await query('SELECT 1 FROM offers WHERE id = ?', [req.params.id])).length) return fail(res, 404, 'Cette offre n’existe plus.')
    const data = Object.fromEntries(Object.entries(FIELDS).map(([k, max]) => [k, String(req.body?.dossier?.[k] ?? '').trim().slice(0, max)]))
    if (data.from && data.to && data.from > data.to) return fail(res, 400, 'La date de fin de recherche précède la date de début.')
    await query('REPLACE INTO dossiers (offer_id, data) VALUES (?, ?)', [req.params.id, JSON.stringify(data)])
    for (const [id, value] of Object.entries(req.body?.reasons ?? {})) {
      // Le SELECT garantit que la candidature appartient bien à cette offre.
      await query('REPLACE INTO application_reasons (application_id, reason) SELECT id, ? FROM applications WHERE id = ? AND offer_id = ?', [String(value ?? '').trim().slice(0, 1000), id, req.params.id])
    }
    res.json({ ok: true })
  })
}
