// Compatibilité entre un profil candidat et une offre. Calcul local et explicable :
// seuls la ville, l'expérience, le secteur, le poste et les compétences comptent.
const LEVELS = ['Première expérience', '1 à 2 ans', '3 à 5 ans', '6 à 10 ans', 'Plus de 10 ans']
const STOP = new Set(['les', 'des', 'une', 'aux', 'pour', 'par', 'sur', 'dans', 'avec', 'chez', 'est', 'vos', 'nos'])

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim()
const words = (s) => norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w))
const contains = (haystack, needle) => ` ${haystack} `.includes(` ${needle} `)

export function match(profile, offer) {
  if (!['city', 'experience', 'sector', 'jobTitle', 'skills'].some((k) => profile[k])) return null
  const checks = []
  const add = (weight, part, label) => checks.push({ weight, part, label })

  if (offer.city) {
    if (!profile.city) add(20, 0, 'Ajoutez la ville au profil')
    else if (norm(profile.city) === norm(offer.city)) add(20, 1, `Même ville : ${offer.city}`)
    else add(20, 0, `Poste basé à ${offer.city}`)
  }
  if (LEVELS.includes(offer.experience)) {
    const have = LEVELS.indexOf(profile.experience), want = LEVELS.indexOf(offer.experience)
    if (have < 0) add(30, 0, 'Ajoutez l’expérience au profil')
    else if (have >= want) add(30, 1, `Expérience suffisante : ${profile.experience}`)
    else add(30, have === want - 1 ? 0.5 : 0, `Expérience demandée : ${offer.experience}`)
  }
  if (offer.sector) {
    const mine = words(profile.sector)
    if (!mine.length) add(20, 0, 'Ajoutez le secteur au profil')
    else if (words(offer.sector).some((w) => mine.includes(w))) add(20, 1, `Même secteur : ${offer.sector}`)
    else add(20, 0, `Autre secteur : ${offer.sector}`)
  }
  const text = norm(`${offer.title} ${offer.description}`)
  const job = words(profile.jobTitle)
  if (!job.length) add(25, 0, 'Ajoutez le poste recherché au profil')
  else {
    const title = norm(offer.title)
    const hit = job.filter((w) => contains(title, w)).length / job.length
    add(25, hit, hit ? 'Correspond au poste recherché' : 'Poste différent de celui recherché')
  }
  const skills = String(profile.skills ?? '').split(/[,;\n]+/).map((s) => s.trim()).filter((s) => norm(s))
  if (!skills.length) add(25, 0, 'Ajoutez les compétences au profil')
  else {
    const found = skills.filter((s) => contains(text, norm(s)))
    // Trois compétences retrouvées dans l'annonce suffisent pour le maximum.
    add(25, Math.min(1, found.length / Math.min(3, skills.length)), found.length ? `Compétences demandées : ${found.slice(0, 4).join(', ')}` : 'Aucune compétence citée dans l’annonce')
  }

  const total = checks.reduce((n, c) => n + c.weight, 0)
  const score = Math.round((checks.reduce((n, c) => n + c.weight * c.part, 0) / total) * 100)
  return { score, checks: checks.map((c) => ({ ok: c.part >= 0.99, label: c.label })) }
}
