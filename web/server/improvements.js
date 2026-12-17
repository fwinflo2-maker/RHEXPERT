// Améliorations : le propriétaire demande à Talia d'améliorer un processus, Talia fait des propositions.
// Rien n'est appliqué sans décision du propriétaire : accepter crée seulement des tâches dans l'agenda.
import crypto from 'node:crypto'
import { query } from './db.js'
import { configured } from './ai.js'
import { isAdmin } from './admin.js'
import { isOwner } from './dashboard.js'
import { think } from './assistant.js'

const text = (v, max) => String(v ?? '').trim().slice(0, max)
const DAY = 864e5
let ready
const init = () => (ready ??= query(`CREATE TABLE IF NOT EXISTS improvements (
  id INT PRIMARY KEY AUTO_INCREMENT,
  dedupe VARCHAR(80) NOT NULL UNIQUE,
  source VARCHAR(20) NOT NULL,
  title VARCHAR(190) NOT NULL,
  problem TEXT NOT NULL,
  steps TEXT NOT NULL,
  status VARCHAR(20) NOT NULL,
  created_at BIGINT NOT NULL,
  decided_at BIGINT NULL
)`).catch((e) => { ready = undefined; throw e }))

const count = async (sql, args = []) => Number((await query(sql, args))[0].n)
const s = (n) => (n > 1 ? 's' : '')

// Ce que Talia repère seul dans les données du cabinet, même sans modèle d'IA branché.
async function observations() {
  const now = Date.now(), today = new Date().toISOString().slice(0, 10), out = []
  const add = (key, n, title, problem, steps) => { if (n > 0) out.push({ key, title, problem, steps }) }
  let n = await count("SELECT COUNT(*) AS n FROM offers WHERE status = 'a_valider' AND created_at < ?", [now - 3 * DAY])
  add('besoins-en-attente', n, 'Répondre plus vite aux entreprises', `${n} besoin${s(n)} déposé${s(n)} par des entreprises attend${n > 1 ? 'ent' : ''} une validation depuis plus de 3 jours.`, ['Valider ou refuser les besoins en attente', 'Désigner la personne qui traite les nouveaux besoins sous 48 h', 'Appeler les entreprises qui attendent'])
  n = await count("SELECT COUNT(*) AS n FROM applications WHERE status = 'recue' AND created_at < ?", [now - 7 * DAY])
  add('candidatures-sans-suite', n, 'Ne laisser aucun candidat sans réponse', `${n} candidature${s(n)} n’${n > 1 ? 'ont' : 'a'} reçu aucune suite depuis plus de 7 jours.`, ['Trier les candidatures de plus de 7 jours', 'Passer en entretien ou refuser chacune d’elles', 'Bloquer un créneau de tri deux fois par semaine'])
  n = await count("SELECT COUNT(*) AS n FROM offers o WHERE o.status = 'publiee' AND o.created_at < ? AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.offer_id = o.id)", [now - 14 * DAY])
  add('offres-sans-candidat', n, 'Relancer les offres qui n’attirent personne', `${n} offre${s(n)} en ligne depuis plus de 14 jours n’${n > 1 ? 'ont' : 'a'} aucune candidature.`, ['Relire le titre et les missions de ces offres', 'Les partager sur WhatsApp et les réseaux depuis l’onglet Diffusion', 'Chercher des profils déjà inscrits et les contacter'])
  n = await count("SELECT COUNT(*) AS n FROM offers o WHERE o.status = 'publiee' AND EXISTS (SELECT 1 FROM applications a WHERE a.offer_id = o.id) AND NOT EXISTS (SELECT 1 FROM offer_tests t WHERE t.offer_id = o.id)")
  add('offres-sans-test', n, 'Tester les candidats avant les entretiens', `${n} offre${s(n)} reçoi${n > 1 ? 'vent' : 't'} des candidatures sans test de recrutement rattaché.`, ['Créer un test court pour chaque poste concerné', 'Rattacher le test aux offres', 'Ne convoquer en entretien qu’après le résultat'])
  n = await count("SELECT COUNT(*) AS n FROM applications a WHERE a.status = 'entretien' AND NOT EXISTS (SELECT 1 FROM interviews i WHERE i.application_id = a.id)")
  add('entretiens-sans-date', n, 'Fixer une date à chaque entretien', `${n} candidat${s(n)} ${n > 1 ? 'sont' : 'est'} en entretien sans aucune date dans l’agenda.`, ['Appeler les candidats concernés', 'Inscrire chaque entretien dans l’agenda'])
  n = await count("SELECT COUNT(*) AS n FROM tasks WHERE done = 0 AND due <> '' AND due < ?", [today])
  add('taches-en-retard', n, 'Remettre l’agenda à jour', `${n} tâche${s(n)} ${n > 1 ? 'ont' : 'a'} dépassé son échéance.`, ['Passer les tâches en retard en revue en réunion d’équipe', 'Réattribuer ou fermer chacune d’elles'])
  n = await count("SELECT COUNT(*) AS n FROM invoices WHERE status = 'attente' AND issued < ?", [new Date(now - 30 * DAY).toISOString().slice(0, 10)])
  add('factures-impayees', n, 'Encaisser plus vite', `${n} facture${s(n)} ${n > 1 ? 'ne sont' : 'n’est'} pas payée${s(n)} plus de 30 jours après émission.`, ['Relancer les clients concernés par téléphone', 'Envoyer une relance écrite', 'Demander un acompte sur les prochaines missions'])
  const total = await count('SELECT COUNT(*) AS n FROM users u WHERE EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id) AND NOT EXISTS (SELECT 1 FROM admins a WHERE a.user_id = u.id) AND NOT EXISTS (SELECT 1 FROM recruiters r WHERE r.user_id = u.id)')
  n = await count('SELECT COUNT(*) AS n FROM users u WHERE EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id) AND NOT EXISTS (SELECT 1 FROM admins a WHERE a.user_id = u.id) AND NOT EXISTS (SELECT 1 FROM recruiters r WHERE r.user_id = u.id) AND NOT EXISTS (SELECT 1 FROM cvs c WHERE c.user_id = u.id)')
  if (total >= 5 && n * 2 >= total) add('candidats-sans-cv', n, 'Faire déposer leur CV aux candidats', `${n} candidats sur ${total} ont commencé leur profil sans déposer de CV.`, ['Lancer une campagne WhatsApp « Déposez votre CV »', 'Proposer une aide à la rédaction du CV en agence'])
  return out
}

// Une proposition déjà tranchée ne revient pas avant 30 jours, et seulement si le problème persiste.
async function save(dedupe, source, p) {
  const steps = JSON.stringify((Array.isArray(p.steps) ? p.steps : []).map((x) => text(x, 180)).filter(Boolean).slice(0, 8))
  const now = Date.now()
  await query(`INSERT INTO improvements (dedupe, source, title, problem, steps, status, created_at) VALUES (?, ?, ?, ?, ?, 'proposee', ?)
    ON DUPLICATE KEY UPDATE
      title = IF(status = 'proposee' OR decided_at < ?, VALUES(title), title),
      problem = IF(status = 'proposee' OR decided_at < ?, VALUES(problem), problem),
      steps = IF(status = 'proposee' OR decided_at < ?, VALUES(steps), steps),
      status = IF(decided_at < ?, 'proposee', status)`,
  [dedupe, source, text(p.title, 190), text(p.problem, 3000), steps, now, now - 30 * DAY, now - 30 * DAY, now - 30 * DAY, now - 30 * DAY])
}

const proposeTool = {
  name: 'proposer',
  description: 'Soumettre une proposition d’amélioration au propriétaire du cabinet.',
  params: { type: 'object', properties: { title: { type: 'string' }, problem: { type: 'string', description: 'Constat et bénéfice attendu, 2 à 4 phrases' }, steps: { type: 'array', items: { type: 'string' }, description: '2 à 6 actions concrètes, courtes' } }, required: ['title', 'problem', 'steps'] },
}
async function askModel(request, facts) {
  const message = await think([
    { role: 'system', content: 'Tu es Talia, consultante IA de RH EXPERT, cabinet de recrutement à Brazzaville. Tu conseilles le propriétaire sur les processus de son cabinet. Réponds uniquement en appelant l’outil « proposer », en français, avec des actions réalistes pour une petite équipe au Congo. N’invente aucun chiffre.' },
    { role: 'user', content: `Demande du propriétaire : ${request}\n\nConstats actuels du cabinet :\n${facts.map((f) => '- ' + f.problem).join('\n') || '- aucun point d’alerte détecté'}` },
  ], [proposeTool], AbortSignal.timeout(120_000))
  const out = []
  for (const c of message.tool_calls ?? []) {
    try {
      const p = JSON.parse(c.function.arguments)
      if (text(p.title, 190) && text(p.problem, 3000)) out.push(p)
    } catch { /* proposition illisible : ignorée */ }
  }
  if (!out.length) throw new Error('Aucune proposition exploitable')
  return out.slice(0, 5)
}

export function mount(api, { auth, limit, fail }) {
  async function team(req, res, next) {
    if (!(await isAdmin(req.user.id))) return fail(res, 403, 'Cet espace est réservé à l’équipe RH EXPERT.')
    await init()
    next()
  }
  async function owner(req, res, next) {
    if (!(await isOwner(req.user.id))) return fail(res, 403, 'Cet espace est réservé au propriétaire du cabinet.')
    next()
  }
  const boss = [auth, team, owner]
  const scan = async () => { for (const o of await observations()) await save(o.key, 'observation', o) }

  api.get('/admin/owner/improvements', ...boss, async (req, res) => {
    await scan()
    const rows = await query('SELECT id, source, title, problem, steps, status, created_at AS createdAt FROM improvements ORDER BY id DESC LIMIT 200')
    res.json({ available: configured(), items: rows.map((r) => ({ ...r, steps: JSON.parse(r.steps), createdAt: Number(r.createdAt) })) })
  })

  api.post('/admin/owner/improvements', ...boss, async (req, res) => {
    const request = text(req.body?.request, 2000)
    if (request.length < 5) return fail(res, 400, 'Décrivez le processus à améliorer.')
    if (configured()) {
      try {
        for (const p of await askModel(request, await observations())) await save('nzela-' + crypto.randomUUID(), 'nzela', p)
        return res.status(201).json({ answered: true })
      } catch (e) {
        console.error('Talia, améliorations :', e)
      }
    }
    // Sans modèle disponible, la demande est conservée et pourra être traitée plus tard.
    await query("INSERT INTO improvements (dedupe, source, title, problem, steps, status, created_at) VALUES (?, 'demande', ?, ?, '[]', 'demande', ?)", ['demande-' + crypto.randomUUID(), text(request, 190), request, Date.now()])
    res.status(201).json({ answered: false })
  })

  api.post('/admin/owner/improvements/:id/answer', ...boss, async (req, res) => {
    const [row] = await query("SELECT problem FROM improvements WHERE id = ? AND status = 'demande'", [req.params.id])
    if (!row) return fail(res, 404, 'Cette demande a déjà été traitée.')
    if (!configured()) return fail(res, 503, 'Talia n’est pas encore branchée. Votre demande est conservée.')
    let proposals
    try { proposals = await askModel(row.problem, await observations()) } catch (e) {
      console.error('Talia, améliorations :', e)
      return fail(res, 502, 'Talia n’a pas pu répondre. Réessayez dans un instant.')
    }
    for (const p of proposals) await save('nzela-' + crypto.randomUUID(), 'nzela', p)
    await query('DELETE FROM improvements WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  api.put('/admin/owner/improvements/:id', ...boss, async (req, res) => {
    const status = String(req.body?.status)
    if (!['acceptee', 'refusee'].includes(status)) return fail(res, 400, 'Acceptez ou refusez la proposition.')
    const [row] = await query('SELECT steps FROM improvements WHERE id = ?', [req.params.id])
    const r = row && await query("UPDATE improvements SET status = ?, decided_at = ? WHERE id = ? AND status = 'proposee'", [status, Date.now(), req.params.id])
    if (!r?.affectedRows) return fail(res, 409, 'Cette proposition a déjà été traitée.')
    let tasks = 0
    if (status === 'acceptee') {
      const due = new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10)
      for (const step of JSON.parse(row.steps)) {
        await query('INSERT INTO tasks (title, due, assignee_id) VALUES (?, ?, NULL)', [text(step, 190), due])
        tasks++
      }
    }
    res.json({ tasks })
  })

  api.delete('/admin/owner/improvements/:id', ...boss, async (req, res) => {
    await query('DELETE FROM improvements WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  // Utilisé par Talia quand elle a une idée en travaillant avec l'équipe : elle part chez le propriétaire.
  api.post('/admin/improvements', limit, auth, team, async (req, res) => {
    if (!text(req.body?.title, 190) || !text(req.body?.problem, 3000)) return fail(res, 400, 'Indiquez un titre et le constat.')
    await save('nzela-' + crypto.randomUUID(), 'nzela', req.body)
    res.status(201).json({ ok: true })
  })
}
