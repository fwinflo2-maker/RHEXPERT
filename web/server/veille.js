// Veille du marché congolais (LinkedIn via Apify, ACPE en direct) : des agents qui cherchent en continu des offres, des profils et des entreprises, et remplissent la base
// « Données collectées », réservée au propriétaire. C'est lui qui intègre ensuite un résultat dans la plateforme.
// Ils n'ont pas besoin du modèle de langage. La collecte est confiée à Apify (scrapers HarvestAPI, sans cookie) :
// aucun compte LinkedIn du cabinet n'est utilisé. Les offres entrent en brouillon : rien n'est publié sans l'équipe.
import { init as initDb, query } from './db.js'
import { acpeOffers } from './acpe.js'
import { isAdmin } from './admin.js'

const API = () => process.env.APIFY_URL || 'https://api.apify.com'
const MONTHLY_MAX = Number(process.env.VEILLE_MONTHLY_MAX) || 3000
const TICK = 2 * 60_000
const PROFILE_DAYS = 180
const KINDS = ['offres', 'profils', 'entreprises']
const AGENT_KINDS = [...KINDS, 'acpe']
// Congo-Brazzaville uniquement dans un premier temps.
const LOCATIONS = ['Republic of the Congo', 'Brazzaville', 'Pointe-Noire']
const RDC = /kinshasa|lubumbashi|goma|bukavu|d[ée]mocrati|democratic|\bRDC\b|\bDRC\b/i
const FREQUENCIES = [6, 12, 24, 72, 168]

const text = (v, max) => String(v ?? '').trim().slice(0, max)
const join = (...values) => values.filter(Boolean).join(' · ')
const place = (v) => (typeof v === 'string' ? v : v?.linkedinText || v?.parsed?.text || v?.text || '')

const ACTORS = {
  offres: {
    id: 'harvestapi~linkedin-job-search',
    input: (a) => ({ searchQueries: [a.search], locations: [a.location], maxItems: a.max_items, postedLimit: a.last_run ? 'week' : 'month' }),
    read: (x) => ({
      title: x.title,
      data: { company: x.company?.name || x.companyName || '', city: place(x.location), description: text(x.descriptionText || x.description, 6000) },
    }),
  },
  profils: {
    id: 'harvestapi~linkedin-profile-search',
    input: (a) => ({ searchQuery: a.search, locations: [a.location], maxItems: a.max_items, profileScraperMode: 'Short' }),
    read: (x) => {
      const job = x.currentPositions?.[0] || x.currentPosition?.[0] || {}
      return {
        title: x.name || [x.firstName, x.lastName].filter(Boolean).join(' '),
        data: { headline: text(x.headline || join(job.title || job.position, job.companyName), 400), city: place(x.location), summary: text(x.summary || x.about, 2000) },
      }
    },
  },
  entreprises: {
    id: 'harvestapi~linkedin-company-search',
    input: (a) => ({ searchQuery: a.search, locations: [a.location], maxItems: a.max_items, scraperMode: 'full' }),
    read: (x) => ({
      title: x.name,
      data: {
        sector: text(x.industries?.[0]?.name || x.industries?.[0] || x.industry, 190), city: text(place(x.locations?.find((l) => l.headquarter) || x.locations?.[0] || x.location), 190),
        website: text(x.website, 300), phone: text(x.phone?.number || x.phone, 60), employees: x.employeeCount || '', description: text(x.description || x.summary || x.tagline, 2500),
      },
    }),
  },
}

const schema = [
  `CREATE TABLE IF NOT EXISTS veille_agents (
    id INT PRIMARY KEY AUTO_INCREMENT,
    kind VARCHAR(20) NOT NULL,
    search VARCHAR(190) NOT NULL,
    location VARCHAR(190) NOT NULL,
    every_hours INT NOT NULL,
    max_items INT NOT NULL,
    active TINYINT NOT NULL DEFAULT 1,
    next_run BIGINT NOT NULL DEFAULT 0,
    last_run BIGINT NULL,
    run_id VARCHAR(64) NOT NULL DEFAULT '',
    error VARCHAR(500) NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS veille_items (
    id INT PRIMARY KEY AUTO_INCREMENT,
    kind VARCHAR(20) NOT NULL,
    url VARCHAR(190) NOT NULL,
    title VARCHAR(190) NOT NULL,
    data TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'nouveau',
    found_at BIGINT NOT NULL,
    UNIQUE KEY one_per_url (kind, url)
  )`,
  `CREATE TABLE IF NOT EXISTS veille_runs (
    run_id VARCHAR(64) PRIMARY KEY,
    reserved INT NOT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS veille_key (
    id TINYINT PRIMARY KEY,
    token VARCHAR(255) NOT NULL
  )`,
]
let ready
const init = () => (ready ??= (async () => {
  await initDb()
  for (const s of schema) await query(s)
  // L'agent ACPE est gratuit : il est créé une seule fois, et ne revient pas si le propriétaire le supprime.
  const first = await query("INSERT IGNORE INTO settings (name, value) VALUES ('veille_acpe', '1')")
  if (first.affectedRows) await query("INSERT INTO veille_agents (kind, search, location, every_hours, max_items) VALUES ('acpe', 'Toutes les offres', 'Republic of the Congo', 24, 100)")
})().catch((e) => { ready = undefined; throw e }))

async function token() {
  if (process.env.APIFY_TOKEN) return process.env.APIFY_TOKEN
  const [row] = await query('SELECT token FROM veille_key WHERE id = 1')
  return row?.token || ''
}

async function apify(key, path, body) {
  const response = await fetch(API() + '/v2' + path, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(30_000),
    headers: { Authorization: 'Bearer ' + key, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  })
  if (response.status === 401) throw new Error('La clé Apify est refusée.')
  if (response.status === 402) throw new Error('Le crédit Apify est épuisé.')
  if (!response.ok) throw new Error('Apify a répondu HTTP ' + response.status)
  return response.json()
}

function linkOf(x) {
  try {
    const u = new URL(x.linkedinUrl || x.url)
    if (u.protocol !== 'https:' || !/(^|\.)linkedin\.com$/.test(u.hostname)) return ''
    return ('https://www.linkedin.com' + u.pathname.replace(/\/+$/, '')).slice(0, 190)
  } catch { return '' }
}

const monthStart = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) }
const usedThisMonth = async () => Number((await query('SELECT COALESCE(SUM(reserved), 0) AS n FROM veille_runs WHERE created_at >= ?', [monthStart()]))[0].n)

async function companyId(name, fields) {
  const [found] = await query('SELECT id FROM companies WHERE LOWER(name) = LOWER(?) LIMIT 1', [name])
  if (found) return found.id
  const r = await query("INSERT INTO companies (name, sector, city, contact_name, phone, email, notes, created_at) VALUES (?, ?, ?, '', ?, '', ?, ?)",
    [name, fields.sector || '', fields.city || '', fields.phone || '', fields.notes, Date.now()])
  return r.insertId
}

// Intègre un résultat dans la plateforme : offre en brouillon, fiche entreprise, ou tâche « Contacter » pour un profil.
async function store(kind, url, title, d) {
  if (kind === 'offres') {
    const id = await companyId(text(d.company, 190) || 'Entreprise à identifier (LinkedIn)', { notes: 'Ajoutée par la veille LinkedIn.' })
    await query("INSERT INTO offers (company_id, title, city, contract, sector, experience, description, deadline, status, hide_company, created_at) VALUES (?, ?, ?, ?, '', '', ?, ?, 'brouillon', 0, ?)",
      [id, title, text(d.city, 190), text(d.contract, 60), [d.description, `Source : ${url}`].filter(Boolean).join('\n\n'), text(d.deadline, 10), Date.now()])
  } else if (kind === 'entreprises') {
    const notes = [`Ajoutée par la veille LinkedIn : ${url}`, d.website && `Site : ${d.website}`, d.employees && `Effectif sur LinkedIn : ${d.employees}`, d.description].filter(Boolean).join('\n')
    await companyId(title, { ...d, notes: notes.slice(0, 3000) })
  } else {
    await query("INSERT INTO tasks (title, due, assignee_id) VALUES (?, '', NULL)", [`Contacter ${title} : ${url}`.slice(0, 190)])
  }
}

async function start(key, agent) {
  if ((await usedThisMonth()) + agent.max_items > MONTHLY_MAX) throw new Error(`Plafond du mois atteint (${MONTHLY_MAX} résultats). La collecte reprendra le 1er.`)
  const { data } = await apify(key, `/acts/${ACTORS[agent.kind].id}/runs?maxItems=${agent.max_items}&timeout=600`, ACTORS[agent.kind].input(agent))
  await query('INSERT INTO veille_runs (run_id, reserved, created_at) VALUES (?, ?, ?)', [data.id, agent.max_items, Date.now()])
  await query("UPDATE veille_agents SET run_id = ?, error = '' WHERE id = ?", [data.id, agent.id])
}

async function save(kind, url, title, data) {
  await query('INSERT IGNORE INTO veille_items (kind, url, title, data, found_at) VALUES (?, ?, ?, ?, ?)', [kind, url, title, JSON.stringify(data), Date.now()])
}

async function collectAcpe(agent) {
  for (const { url, title, data } of await acpeOffers(agent.max_items)) await save('offres', url, title, data)
  await query("UPDATE veille_agents SET last_run = ?, error = '' WHERE id = ?", [Date.now(), agent.id])
}

async function collect(key, agent) {
  const { data: run } = await apify(key, `/actor-runs/${encodeURIComponent(agent.run_id)}`)
  if (['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING'].includes(run.status)) return
  // Une collecte interrompue a pu ramener une partie des résultats : ils sont payés, on les garde.
  const rows = await apify(key, `/datasets/${encodeURIComponent(run.defaultDatasetId)}/items?clean=true&limit=${agent.max_items}`)
  for (const raw of rows) {
    const url = linkOf(raw)
    const read = ACTORS[agent.kind].read(raw)
    const title = text(read.title, 190)
    if (!url || !title || RDC.test(read.data.city || '')) continue
    await save(agent.kind, url, title, read.data)
  }
  await query("UPDATE veille_agents SET run_id = '', last_run = ?, error = ? WHERE id = ?", [Date.now(), run.status === 'SUCCEEDED' ? '' : `La dernière collecte s’est terminée en ${run.status}.`, agent.id])
}

let busy = false
export async function tick() {
  if (busy) return
  busy = true
  try {
    await init()
    // Loi 29-2019 : un profil que l'équipe n'a pas retenu n'est pas conservé indéfiniment.
    await query("UPDATE veille_items SET title = '', data = '{}', status = 'expire' WHERE kind = 'profils' AND status = 'nouveau' AND found_at < ?", [Date.now() - PROFILE_DAYS * 864e5])
    const key = await token()
    for (const agent of await query("SELECT * FROM veille_agents WHERE run_id <> '' OR (active = 1 AND next_run <= ?)", [Date.now()])) {
      if (!key && agent.kind !== 'acpe') continue
      try {
        if (agent.run_id) { await collect(key, agent); continue }
        // Réservation atomique : deux processus ne lancent pas la même collecte.
        const claim = await query("UPDATE veille_agents SET next_run = ? WHERE id = ? AND next_run = ? AND run_id = ''", [Date.now() + agent.every_hours * 36e5, agent.id, agent.next_run])
        if (claim.affectedRows) await (agent.kind === 'acpe' ? collectAcpe(agent) : start(key, agent))
      } catch (e) {
        console.error('Veille LinkedIn, agent', agent.id, e)
        await query('UPDATE veille_agents SET error = ? WHERE id = ?', [text(e.message, 500), agent.id])
      }
    }
  } catch (e) {
    console.error('Veille LinkedIn :', e)
  } finally {
    busy = false
  }
}

function agentValues(body) {
  const kind = String(body?.kind)
  const search = text(body?.search, 190) || (kind === 'acpe' ? 'Toutes les offres' : '')
  const location = text(body?.location, 190) || 'Republic of the Congo'
  const every = Number(body?.everyHours) || 24
  const max = Math.trunc(Number(body?.maxItems) || 25)
  if (!AGENT_KINDS.includes(kind)) return { error: 'Choisissez ce que l’agent doit chercher.' }
  if (!LOCATIONS.includes(location)) return { error: 'Pour le moment, la veille est limitée au Congo-Brazzaville.' }
  if (!search) return { error: 'Indiquez les mots à rechercher.' }
  if (!FREQUENCIES.includes(every)) return { error: 'Choisissez une fréquence proposée.' }
  if (max < 1 || max > 100) return { error: 'Entre 1 et 100 résultats par passage.' }
  return { values: [kind, search, location, every, max] }
}

function top(values) {
  const counts = new Map()
  for (const raw of values) {
    const label = text(raw, 120)
    if (!label) continue
    const key = label.toLowerCase()
    counts.set(key, { label: counts.get(key)?.label ?? label, n: (counts.get(key)?.n ?? 0) + 1 })
  }
  return [...counts.values()].sort((x, y) => y.n - x.n).slice(0, 8)
}

export function mount(api, { auth, fail }) {
  async function owner(req, res, next) {
    const allowed = (await isAdmin(req.user.id)) && (await query('SELECT 1 FROM owners WHERE user_id = ?', [req.user.id])).length > 0
    if (!allowed) return fail(res, 403, 'Les données collectées sont réservées au propriétaire.')
    await init()
    next()
  }
  const boss = [auth, owner]

  api.get('/admin/veille', ...boss, async (req, res) => {
    const agents = await query('SELECT * FROM veille_agents ORDER BY id DESC')
    const counts = await query("SELECT kind, COUNT(*) AS n FROM veille_items WHERE status IN ('nouveau', 'importe') GROUP BY kind")
    res.json({
      connected: Boolean(await token()),
      used: await usedThisMonth(),
      max: MONTHLY_MAX,
      counts: Object.fromEntries(KINDS.map((k) => [k, Number(counts.find((c) => c.kind === k)?.n ?? 0)])),
      agents: agents.map((a) => ({ id: a.id, kind: a.kind, search: a.search, location: a.location, everyHours: a.every_hours, maxItems: a.max_items, active: Boolean(a.active), running: Boolean(a.run_id), lastRun: a.last_run == null ? null : Number(a.last_run), error: a.error })),
    })
  })

  api.get('/admin/veille/items', ...boss, async (req, res) => {
    const kind = KINDS.includes(req.query.kind) ? req.query.kind : 'profils'
    const rows = await query("SELECT id, url, title, data, status, found_at FROM veille_items WHERE kind = ? AND status IN ('nouveau', 'importe') ORDER BY id DESC LIMIT 300", [kind])
    res.json(rows.map((r) => ({ ...JSON.parse(r.data), id: r.id, url: r.url, title: r.title, integrated: r.status === 'importe', foundAt: Number(r.found_at) })))
  })

  api.get('/admin/veille/analyse', ...boss, async (req, res) => {
    const rows = await query("SELECT kind, title, data, found_at FROM veille_items WHERE status IN ('nouveau', 'importe') ORDER BY id DESC LIMIT 5000")
    const of = (kind) => rows.filter((r) => r.kind === kind).map((r) => ({ ...JSON.parse(r.data), title: r.title }))
    res.json({
      total: rows.length,
      week: rows.filter((r) => Number(r.found_at) > Date.now() - 7 * 864e5).length,
      groups: [
        { title: 'Entreprises qui recrutent le plus', items: top(of('offres').map((d) => d.company)) },
        { title: 'Postes les plus demandés', items: top(of('offres').map((d) => d.title)) },
        { title: 'Villes qui recrutent', items: top(of('offres').map((d) => d.city)) },
        { title: 'Métiers des profils trouvés', items: top(of('profils').map((d) => d.headline)) },
        { title: 'Secteurs des entreprises trouvées', items: top(of('entreprises').map((d) => d.sector)) },
      ],
    })
  })

  api.put('/admin/veille/items/:id', ...boss, async (req, res) => {
    const action = String(req.body?.action)
    if (!['integrer', 'retirer'].includes(action)) return fail(res, 400, 'Choisissez « intégrer » ou « retirer ».')
    const [item] = await query("SELECT * FROM veille_items WHERE id = ? AND status IN ('nouveau', 'importe')", [req.params.id])
    if (!item) return fail(res, 404, 'Ce résultat n’est plus disponible.')
    if (action === 'retirer') {
      // On ne garde que le lien, pour que l'agent ne le ramène pas une seconde fois.
      await query("UPDATE veille_items SET title = '', data = '{}', status = 'ignore' WHERE id = ?", [item.id])
      return res.json({ ok: true })
    }
    const claim = await query("UPDATE veille_items SET status = 'importe' WHERE id = ? AND status = 'nouveau'", [item.id])
    if (!claim.affectedRows) return fail(res, 409, 'Ce résultat est déjà intégré.')
    try {
      await store(item.kind, item.url, item.title, JSON.parse(item.data))
    } catch (e) {
      await query("UPDATE veille_items SET status = 'nouveau' WHERE id = ?", [item.id])
      throw e
    }
    res.json({ ok: true })
  })

  api.put('/admin/veille/key', ...boss, async (req, res) => {
    const key = text(req.body?.token, 255)
    if (!key) {
      await query('DELETE FROM veille_key WHERE id = 1')
      return res.json({ ok: true })
    }
    try { await apify(key, '/users/me') } catch (e) { return fail(res, 400, e.message) }
    await query('REPLACE INTO veille_key (id, token) VALUES (1, ?)', [key])
    res.json({ ok: true })
    void tick()
  })

  api.post('/admin/veille/agents', ...boss, async (req, res) => {
    const { values, error } = agentValues(req.body)
    if (error) return fail(res, 400, error)
    const [{ n }] = await query('SELECT COUNT(*) AS n FROM veille_agents')
    if (Number(n) >= 20) return fail(res, 400, 'Vous avez déjà 20 agents. Supprimez-en un avant d’en ajouter.')
    const r = await query('INSERT INTO veille_agents (kind, search, location, every_hours, max_items) VALUES (?, ?, ?, ?, ?)', values)
    res.status(201).json({ id: r.insertId })
    void tick()
  })

  api.put('/admin/veille/agents/:id', ...boss, async (req, res) => {
    const active = req.body?.active === true ? 1 : 0
    const now = req.body?.now === true
    const r = await query(`UPDATE veille_agents SET active = ?${now ? ', next_run = 0' : ''} WHERE id = ?`, [active, req.params.id])
    if (!r.affectedRows) return fail(res, 404, 'Cet agent n’existe plus.')
    res.json({ ok: true })
    void tick()
  })

  api.delete('/admin/veille/agents/:id', ...boss, async (req, res) => {
    await query('DELETE FROM veille_agents WHERE id = ?', [req.params.id])
    res.json({ ok: true })
  })

  void tick()
  setInterval(tick, TICK).unref()
}
