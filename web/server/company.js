import { query } from './db.js'

const clean = (body, spec) => Object.fromEntries(Object.entries(spec).map(([k, max]) => [k, String(body?.[k] ?? '').trim().slice(0, max)]))
const COMPANY = { name: 190, sector: 190, city: 190, contactName: 190, phone: 60, size: 60, role: 190, rccm: 100, niu: 100, website: 300 }
const NEED = { title: 190, city: 190, contract: 60, sector: 190, experience: 60, missions: 5000, success: 800, education: 60, salary: 190, start: 190, positions: 6, brief: 1500 }
const items = (value, max) => (Array.isArray(value) ? value : []).map((x) => String(x ?? '').trim().slice(0, 120)).filter(Boolean).slice(0, max)
const lines = (rows) => rows.filter(([, v]) => v).map(([label, v]) => label + ' : ' + v).join('\n')

export function mount(api, { auth, limit, fail }) {
  const companyOf = async (userId) => (await query(`SELECT c.id, c.name, c.sector, c.city, c.contact_name AS contactName, c.phone
    FROM employers e JOIN companies c ON c.id = e.company_id WHERE e.user_id = ?`, [userId]))[0]

  api.get('/me/company', auth, async (req, res) => {
    const company = await companyOf(req.user.id)
    if (!company) return res.json({ company: null, needs: [] })
    const needs = await query(`SELECT o.id, o.title, o.city, o.contract, o.sector, o.experience, o.description, o.status, COALESCE(b.brief, '') AS brief,
      (SELECT COUNT(*) FROM applications ap WHERE ap.offer_id = o.id) AS applications
      FROM offers o LEFT JOIN offer_briefs b ON b.offer_id = o.id WHERE o.company_id = ? ORDER BY o.id DESC`, [company.id])
    res.json({ company, needs })
  })

  api.post('/me/company', limit, auth, async (req, res) => {
    const d = clean(req.body, COMPANY)
    if (!d.name || !d.contactName || !d.phone) return fail(res, 400, 'Indiquez le nom de l’entreprise, la personne à contacter et un téléphone.')
    if (await companyOf(req.user.id)) return fail(res, 409, 'Ce compte est déjà rattaché à une entreprise.')
    // Toujours une nouvelle fiche : taper le nom d'une entreprise existante ne donne pas accès à ses offres.
    const r = await query("INSERT INTO companies (name, sector, city, contact_name, phone, email, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [d.name, d.sector, d.city, d.contactName, d.phone, req.user.email, ['Inscrite depuis le site. À vérifier.', lines([['Effectif', d.size], ['Fonction du contact', d.role], ['RCCM', d.rccm], ['NIU', d.niu], ['Web', d.website]])].filter(Boolean).join('\n'), Date.now()])
    try {
      await query('INSERT INTO employers (user_id, company_id) VALUES (?, ?)', [req.user.id, r.insertId])
    } catch (e) {
      await query('DELETE FROM companies WHERE id = ?', [r.insertId])
      if (e.code === 'ER_DUP_ENTRY') return fail(res, 409, 'Ce compte est déjà rattaché à une entreprise.')
      throw e
    }
    res.status(201).json({ ok: true })
  })

  api.post('/me/company/needs', auth, async (req, res) => {
    const company = await companyOf(req.user.id)
    if (!company) return fail(res, 403, 'Créez d’abord la fiche de votre entreprise.')
    const d = clean(req.body, NEED)
    const must = items(req.body?.must, 8), nice = items(req.body?.nice, 6)
    if (!d.title || !d.missions || !must.length) return fail(res, 400, 'Indiquez le poste, les missions et au moins une compétence indispensable.')
    const bullets = (list) => list.map((x) => '• ' + x).join('\n')
    // Partie publique : ce que les candidats liront une fois l'offre publiée.
    const description = [
      'Missions\n' + d.missions,
      'Compétences indispensables\n' + bullets(must),
      nice.length ? 'Atouts appréciés\n' + bullets(nice) : '',
      d.education ? 'Niveau d’études minimum : ' + d.education : '',
    ].filter(Boolean).join('\n\n')
    // Partie interne : visible par l'entreprise et l'équipe, jamais par les candidats.
    const brief = lines([['Postes à pourvoir', d.positions], ['Prise de poste', d.start], ['Salaire envisagé (FCFA/mois)', d.salary], ['Réussite à 90 jours', d.success], ['Le test doit prouver', d.brief]])
    const [{ n }] = await query("SELECT COUNT(*) AS n FROM offers WHERE company_id = ? AND status = 'a_valider'", [company.id])
    if (Number(n) >= 20) return fail(res, 429, 'Vous avez déjà 20 besoins en attente de validation. Notre équipe va les traiter.')
    const r = await query("INSERT INTO offers (company_id, title, city, contract, sector, experience, description, deadline, status, hide_company, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'a_valider', ?, ?)", [company.id, d.title, d.city, d.contract, d.sector, d.experience, description, req.body?.confidential ? 1 : 0, Date.now()])
    if (brief) await query('INSERT INTO offer_briefs (offer_id, brief) VALUES (?, ?)', [r.insertId, brief])
    res.status(201).json({ id: r.insertId })
  })

  // L'entreprise ne peut retirer que ce qui n'a pas encore été validé.
  api.delete('/me/company/needs/:id', auth, async (req, res) => {
    const company = await companyOf(req.user.id)
    const r = company ? await query("DELETE FROM offers WHERE id = ? AND company_id = ? AND status = 'a_valider'", [req.params.id, company.id]) : { affectedRows: 0 }
    if (!r.affectedRows) return fail(res, 404, 'Ce besoin n’existe plus ou a déjà été pris en charge.')
    res.json({ ok: true })
  })
}
