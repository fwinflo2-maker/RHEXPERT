import crypto from 'node:crypto'
import { query } from './db.js'
import { isAdmin } from './admin.js'

// Seuls ces champs sont publics. Téléphone, e-mail et CV ne le sont jamais.
const PUBLIC = ['firstName', 'lastName', 'city', 'jobTitle', 'sector', 'education', 'experience', 'availability', 'skills', 'about']

export function mount(api, { auth, fail }) {
  api.get('/me/passport', auth, async (req, res) => {
    const [row] = await query('SELECT slug FROM passports WHERE user_id = ?', [req.user.id])
    res.json({ slug: row?.slug ?? null })
  })

  api.post('/me/passport', auth, async (req, res) => {
    if (await isAdmin(req.user.id)) return fail(res, 403, 'Un compte administrateur n’a pas de Passeport Emploi.')
    const [row] = await query('SELECT data FROM profiles WHERE user_id = ?', [req.user.id])
    const profile = row ? JSON.parse(row.data) : {}
    if (!profile.firstName || !profile.jobTitle) return fail(res, 400, 'Renseignez et enregistrez au moins votre prénom et le poste recherché, puis réessayez.')
    await query('INSERT IGNORE INTO passports (user_id, slug) VALUES (?, ?)', [req.user.id, crypto.randomBytes(12).toString('base64url')])
    const [created] = await query('SELECT slug FROM passports WHERE user_id = ?', [req.user.id])
    res.status(201).json({ slug: created.slug })
  })

  api.delete('/me/passport', auth, async (req, res) => {
    await query('DELETE FROM passports WHERE user_id = ?', [req.user.id])
    res.json({ slug: null })
  })

  api.get('/passport/:slug', async (req, res) => {
    const [row] = await query('SELECT p.data FROM passports s JOIN profiles p ON p.user_id = s.user_id WHERE s.slug = ?', [String(req.params.slug)])
    if (!row) return fail(res, 404, 'Ce Passeport Emploi n’existe pas ou a été désactivé.')
    const profile = JSON.parse(row.data)
    res.setHeader('X-Robots-Tag', 'noindex')
    res.json(Object.fromEntries(PUBLIC.map((k) => [k, profile[k] ?? ''])))
  })
}
