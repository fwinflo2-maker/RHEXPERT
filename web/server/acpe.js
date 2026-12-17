// Offres publiées par l'Agence Congolaise Pour l'Emploi (acpe.cg). Son robots.txt autorise la collecte.
const decode = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim()

export function parse(html) {
  return html.split('class="job-card').slice(1).flatMap((card) => {
    const one = (re) => decode(card.match(re)?.[1])
    const url = card.match(/href="(https:\/\/www\.acpe\.cg\/details-offre-emplois\/\d+)"/)?.[1]
    const title = one(/<h4[^>]*>([\s\S]*?)<\/h4>/).slice(0, 190)
    if (!url || !title) return []
    const date = card.match(/\b(\d{2})-(\d{2})-(\d{4})\b/)
    return [{ url, title, data: {
      company: one(/class="name-job[^>]*>([\s\S]*?)<\/a>/).slice(0, 190),
      city: one(/<small>([\s\S]*?)<\/small>/).slice(0, 190),
      contract: one(/private">([\s\S]*?)<\/li>/).slice(0, 60),
      deadline: date ? date[3] + '-' + date[2] + '-' + date[1] : '',
    } }]
  })
}

export async function acpeOffers(max) {
  const base = process.env.ACPE_URL || 'https://www.acpe.cg/offres-emplois'
  const found = new Map()
  for (let page = 1; page <= 10 && found.size < max; page++) {
    const response = await fetch(base + '?page=' + page, { signal: AbortSignal.timeout(25_000), headers: { 'User-Agent': 'RHExpertVeille/1.0' } })
    if (!response.ok) throw new Error('Le site de l’ACPE a répondu HTTP ' + response.status)
    const before = found.size
    for (const o of parse(await response.text())) if (found.size < max) found.set(o.url, o)
    if (found.size === before) break
    // Une page par seconde : on ne charge pas le serveur de l'agence.
    await new Promise((r) => setTimeout(r, 1000))
  }
  if (!found.size) throw new Error('Aucune offre lue sur le site de l’ACPE. Sa page a peut-être changé.')
  return [...found.values()]
}
