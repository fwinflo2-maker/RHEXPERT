import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bot, Check, ExternalLink, KeyRound, Pause, Play, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { api, json } from '../auth'
import { askAssistant } from '../Assistant'
import { PasswordInput } from '../PasswordInput'

type Kind = 'offres' | 'profils' | 'entreprises'
type Agent = { id: number; kind: Kind | 'acpe'; search: string; location: string; everyHours: number; maxItems: number; active: boolean; running: boolean; lastRun: number | null; error: string }
type State = { connected: boolean; used: number; max: number; counts: Record<Kind, number>; agents: Agent[] }
type Item = { id: number; url: string; title: string; foundAt: number; integrated: boolean; company?: string; city?: string; description?: string; headline?: string; summary?: string; sector?: string; website?: string }
type Analysis = { total: number; week: number; groups: { title: string; items: { label: string; n: number }[] }[] }

const kinds: Record<Kind, { label: string; action: string; example: string }> = {
  offres: { label: 'Offres d’emploi', action: 'Intégrer en brouillon', example: 'comptable' },
  profils: { label: 'Profils', action: 'Ajouter à contacter', example: 'responsable ressources humaines' },
  entreprises: { label: 'Entreprises', action: 'Intégrer aux entreprises', example: 'banque' },
}
const sources: Record<Kind | 'acpe', string> = { acpe: 'Offres de l’ACPE (gratuit)', offres: 'Offres sur LinkedIn', profils: 'Profils sur LinkedIn', entreprises: 'Entreprises sur LinkedIn' }
const places = [['Republic of the Congo', 'Tout le Congo-Brazzaville'], ['Brazzaville', 'Brazzaville'], ['Pointe-Noire', 'Pointe-Noire']]
const frequencies: [number, string][] = [[6, 'Toutes les 6 heures'], [12, 'Deux fois par jour'], [24, 'Chaque jour'], [72, 'Tous les 3 jours'], [168, 'Chaque semaine']]
type View = 'Résultats' | 'Analyse' | 'Agents'

export default function Collected({ changed }: { changed: () => void }) {
  const [view, setView] = useState<View>('Résultats')
  const [kind, setKind] = useState<Kind>('offres')
  const [state, setState] = useState<State>()
  const [items, setItems] = useState<Item[]>()
  const [analysis, setAnalysis] = useState<Analysis>()
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try {
      const [s, i, a] = await Promise.all([api<State>('/admin/veille'), api<Item[]>(`/admin/veille/items?kind=${kind}`), api<Analysis>('/admin/veille/analyse')])
      setState(s); setItems(i); setAnalysis(a)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [kind])
  useEffect(() => { void load() }, [load])

  async function send(path: string, init: RequestInit) {
    setError('')
    try {
      await api(path, init)
      await load()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }
  async function integrate(item: Item) {
    if (await send(`/admin/veille/items/${item.id}`, json('PUT', { action: 'integrer' }))) changed()
  }
  async function addAgent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (await send('/admin/veille/agents', json('POST', Object.fromEntries(new FormData(e.currentTarget))))) setAdding(false)
  }
  async function saveKey(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    if (await send('/admin/veille/key', json('PUT', Object.fromEntries(new FormData(form))))) form.reset()
  }

  if (!state || !items || !analysis) return error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>
  return (
    <div className="collect">
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="collect-tabs" role="tablist">
        {(['Résultats', 'Analyse', 'Agents'] as View[]).map((v) => (
          <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{v}</button>
        ))}
      </div>

      {view === 'Résultats' && (
        <>
          <div className="collect-kinds">
            {(Object.keys(kinds) as Kind[]).map((k) => (
              <button key={k} className={k === kind ? 'btn' : 'btn btn-outline'} aria-pressed={k === kind} onClick={() => setKind(k)}>{kinds[k].label} ({state.counts[k]})</button>
            ))}
          </div>
          <div className="list">
            {items.length ? items.map((x) => (
              <article key={x.id} className="item">
                <div className="item-head">
                  <h3>{x.title}</h3>
                  <span className="badge">{x.integrated ? 'Intégré' : new Date(x.foundAt).toLocaleDateString('fr-FR')}</span>
                </div>
                <p>{[x.company, x.headline, x.sector, x.city].filter(Boolean).join(' · ')}</p>
                {(x.description || x.summary) && <details><summary>Détails</summary><p className="pre">{x.description || x.summary}</p></details>}
                <div className="actions">
                  {!x.integrated && <button className="btn" onClick={() => integrate(x)}><Check size={17} /> {kinds[kind].action}</button>}
                  <a className="btn btn-outline" href={x.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} /> Voir la source</a>
                  <button className="btn btn-outline" onClick={() => window.confirm(`Retirer « ${x.title} » des données collectées ? Ses informations seront effacées et l’agent ne le ramènera plus.`) && send(`/admin/veille/items/${x.id}`, json('PUT', { action: 'retirer' }))}><X size={17} /> Retirer</button>
                </div>
              </article>
            )) : <p className="empty">Rien pour l’instant dans « {kinds[kind].label} ». {state.connected ? 'Les résultats arrivent ici dès qu’un agent a terminé un passage.' : 'L’agent ACPE travaille sans clé. Pour LinkedIn, branchez la clé dans l’onglet Agents.'}</p>}
          </div>
        </>
      )}

      {view === 'Analyse' && (
        <>
          <div className="panel agent-card">
            <div>
              <h2><Bot size={24} /> Comprendre avec Talia</h2>
              <p className="muted">{analysis.total} {analysis.total > 1 ? 'données collectées' : 'donnée collectée'}, dont {analysis.week} ces 7 derniers jours. Les classements ci-dessous sont calculés tout de suite ; Talia les commentera dès que son modèle de langage sera branché.</p>
            </div>
            <button className="btn" onClick={() => askAssistant('Analyse les données collectées : qui recrute, quels postes sont demandés, et quelles entreprises RH EXPERT devrait contacter en premier ?')}><Bot size={19} /> Analyser avec Talia</button>
          </div>
          <div className="collect-grid">
            {analysis.groups.map((g) => (
              <section key={g.title} className="dash-card">
                <h2>{g.title}</h2>
                {g.items.length ? (
                  <ol className="collect-rank">
                    {g.items.map((i) => (
                      <li key={i.label}>
                        <span>{i.label}</span><b>{i.n}</b>
                        <i style={{ width: `${(i.n / g.items[0].n) * 100}%` }} />
                      </li>
                    ))}
                  </ol>
                ) : <p className="muted">Pas encore de données.</p>}
              </section>
            ))}
          </div>
        </>
      )}

      {view === 'Agents' && (
        <>
          <section className="dash-card">
            <h2><KeyRound size={20} /> Clé de collecte (Apify)</h2>
            <p className="muted">{state.connected ? 'La clé est en place. Les agents actifs travaillent seuls.' : <>Créez un compte sur <a href="https://console.apify.com/settings/integrations" target="_blank" rel="noopener noreferrer">apify.com</a>, copiez votre « API token » et collez-le ici. C’est Apify qui lit LinkedIn et qui facture les résultats.</>}</p>
            <form className="form collect-key" onSubmit={saveKey}>
              <label>{state.connected ? 'Remplacer la clé' : 'API token'}<PasswordInput name="token" required autoComplete="off" /></label>
              <div className="actions">
                <button className="btn">Enregistrer la clé</button>
                {state.connected && <button type="button" className="btn btn-outline" onClick={() => window.confirm('Retirer la clé ? Les agents s’arrêteront de collecter.') && send('/admin/veille/key', json('PUT', { token: '' }))}>Retirer la clé</button>}
              </div>
            </form>
            <p className="muted">Ce mois-ci : {state.used} résultats demandés sur un plafond de {state.max}.</p>
          </section>
          {adding ? (
            <form className="form panel editor" onSubmit={addAgent}>
              <h2>Nouvel agent</h2>
              <label>Il cherche
                <select name="kind" defaultValue={kind}>
                  {Object.entries(sources).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label>Mots à rechercher (inutile pour l’ACPE)<input name="search" maxLength={190} placeholder="Ex. : comptable, banque, ingénieur pétrolier" /></label>
              <label>Lieu
                <select name="location">{places.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              <label>Fréquence
                <select name="everyHours" defaultValue={24}>
                  {frequencies.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label>Résultats au maximum par passage<input name="maxItems" type="number" min={1} max={100} defaultValue={25} /></label>
              <div className="actions">
                <button className="btn">Créer l’agent</button>
                <button type="button" className="btn btn-outline" onClick={() => setAdding(false)}>Annuler</button>
              </div>
            </form>
          ) : (
            <div className="actions"><button className="btn" onClick={() => setAdding(true)}><Plus size={19} /> Ajouter un agent</button></div>
          )}
          <div className="list">
            {state.agents.length ? state.agents.map((a) => (
              <article key={a.id} className="item">
                <div className="item-head">
                  <h3>{a.search}</h3>
                  <span className="badge">{a.running ? 'En train de chercher' : a.active ? 'Actif' : 'En pause'}</span>
                </div>
                <p>{sources[a.kind]} · {places.find(([v]) => v === a.location)?.[1] ?? a.location} · {frequencies.find(([v]) => v === a.everyHours)?.[1]} · {a.maxItems} max</p>
                <p className="muted">{a.lastRun ? `Dernier passage : ${new Date(a.lastRun).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Pas encore de passage terminé.'}</p>
                {a.error && <p className="alert">{a.error}</p>}
                <div className="actions">
                  {a.active
                    ? <button className="btn btn-outline" onClick={() => send(`/admin/veille/agents/${a.id}`, json('PUT', { active: false }))}><Pause size={17} /> Mettre en pause</button>
                    : <button className="btn" onClick={() => send(`/admin/veille/agents/${a.id}`, json('PUT', { active: true }))}><Play size={17} /> Reprendre</button>}
                  {a.active && !a.running && <button className="btn btn-outline" onClick={() => send(`/admin/veille/agents/${a.id}`, json('PUT', { active: true, now: true }))}><RefreshCw size={17} /> Lancer maintenant</button>}
                  <button className="btn btn-outline" onClick={() => window.confirm(`Supprimer l’agent « ${a.search} » ? Les données déjà collectées sont conservées.`) && send(`/admin/veille/agents/${a.id}`, { method: 'DELETE' })}><Trash2 size={17} /> Supprimer</button>
                </div>
              </article>
            )) : <p className="empty">Aucun agent pour l’instant. Créez-en un par recherche : « comptable », « banque », « logisticien »…</p>}
          </div>
        </>
      )}
    </div>
  )
}
