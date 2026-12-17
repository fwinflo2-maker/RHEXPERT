import { query } from './db.js'
import { configured } from './ai.js'
import { match } from './match.js'

const code = (i) => `C-${String(i + 1).padStart(2, '0')}`

// Ce que l'entreprise (et donc l'IA) peut voir : uniquement les candidats qui ont accepté d'être présentés, sans identité.
async function shortlist(offer) {
  if (!['publiee', 'fermee'].includes(offer.status)) return []
  const rows = await query(`SELECT ap.status, p.data, at.questions, at.answers, at.duration, at.started_at, at.submitted_at
    FROM applications ap LEFT JOIN profiles p ON p.user_id = ap.user_id LEFT JOIN attempts at ON at.application_id = ap.id
    WHERE ap.offer_id = ? ORDER BY ap.id`, [offer.id])
  return rows.flatMap((r, i) => {
    // Les refusés sont écartés ici et non en SQL : le code C-xx doit rester celui du dossier de préférence nationale.
    const p = r.data ? JSON.parse(r.data) : {}
    if (r.status === 'refusee' || p.share !== 'Oui') return []
    let test = null
    if (r.questions && (r.submitted_at != null || Date.now() > Number(r.started_at) + r.duration * 60_000 + 15_000)) {
      const questions = JSON.parse(r.questions), answers = JSON.parse(r.answers)
      test = { correct: questions.filter((q, j) => answers[j] === q.answer).length, total: questions.length }
    }
    return [{
      code: code(i),
      jobTitle: p.jobTitle ?? '', city: p.city ?? '', education: p.education ?? '', experience: p.experience ?? '',
      availability: p.availability ?? '', skills: p.skills ?? '',
      score: p.jobTitle && p.skills ? match(p, offer)?.score ?? null : null,
      test,
    }]
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 10)
}

export function mount(api, { auth, fail }) {
  async function own(req, res, next) {
    const [offer] = await query(`SELECT o.id, o.title, o.city, o.contract, o.sector, o.experience, o.description, o.status, COALESCE(b.brief, '') AS brief
      FROM offers o JOIN employers e ON e.company_id = o.company_id LEFT JOIN offer_briefs b ON b.offer_id = o.id
      WHERE o.id = ? AND e.user_id = ?`, [req.params.id, req.user.id])
    if (!offer) return fail(res, 404, 'Ce recrutement n’existe pas.')
    req.offer = offer
    next()
  }

  api.get('/me/company/needs/:id/consultant', auth, own, async (req, res) => {
    res.json({ title: req.offer.title, status: req.offer.status, available: configured(), candidates: await shortlist(req.offer) })
  })

}
