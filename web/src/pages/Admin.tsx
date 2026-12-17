import { PasswordInput } from '../PasswordInput'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Briefcase, Building2, CalendarDays, ClipboardList, Crown, Download, FileCheck, FileSpreadsheet, FileText, Kanban, LayoutDashboard, UserRound, Wallet, Mail, Pencil, Phone, Plus, Sparkles, TrendingUp, Trash2, UserCog, Users, Wand2, type LucideIcon } from 'lucide-react'
import { Logo } from '../components'
import { Overview, Pilotage, Team, useSummary } from './AdminDashboard'
import { api, json, useAuth } from '../auth'
import { PageHead } from '../components'
import { applicationLabels } from '../status'
import { Match, type MatchResult } from '../Match'
import { AgentTab } from './AdminAgent'
import Collected from './AdminCollected'
import { Bell, BookOpen, Code, Database, KeyRound } from 'lucide-react'
import { ApiKeys } from './Developers'
import { NotificationList, Unread } from '../Notifications'
import Settings from './Settings'
import AccountMenu from '../AccountMenu'
import { pageIn } from '../PageTransition'
import Improvements from './AdminImprovements'
import { Lightbulb } from 'lucide-react'
import { Agenda, CandidateFile, Invoices, Pipeline, exportCsv } from './AdminCrm'
import { Result, TestsTab, type Draft, type TestData } from './AdminTests'
import { ShareTab, ShortlistTab, TrialsTab } from './AdminPlus'
import { HeartHandshake, ListChecks, MapPinned, Megaphone } from 'lucide-react'

type Application = { id: number; status: string; createdAt: number; offerId: number; offer: string; userId: number; email: string; profile: Record<string, string>; cv: string | null; match: MatchResult }
type Suggestion = { id: number; email: string; profile: Record<string, string>; cv: string | null; applied: boolean; score: number; reason?: string }
type Found = { mode: 'ia' | 'classique'; results: Suggestion[] }

type Company = { id: number; name: string; sector: string; city: string; contactName: string; phone: string; email: string; notes: string; offers: number }
type Offer = { id: number; companyId: number; company: string; title: string; city: string; contract: string; sector: string; experience: string; description: string; deadline: string; status: string; hideCompany: number; applications: number; brief: string | null }
type Candidate = { id: number; email: string; createdAt: number; profile: Record<string, string>; cv: string | null }

const statusLabels: Record<string, string> = { a_valider: 'À valider', brouillon: 'Brouillon', publiee: 'Publiée', fermee: 'Fermée' }
const contracts = ['CDI', 'CDD', 'Stage', 'Alternance', 'Intérim', 'Prestation']
const experiences = ['Première expérience', '1 à 2 ans', '3 à 5 ans', '6 à 10 ans', 'Plus de 10 ans']
type Tab = 'API' | 'Notifications' | 'Données collectées' | 'Améliorations' | 'Paramètres' | 'Tableau de bord' | 'Pipeline' | 'Agenda' | 'Facturation' | 'Offres' | 'Candidatures' | 'Tests' | 'Entreprises' | 'Candidats' | 'Talia' | 'Pilotage' | 'Équipe' | 'Présélections' | 'Intégrations' | 'Diffusion' | 'Terrain'
const nav: { tab: Tab; icon: LucideIcon; owner?: boolean }[] = [
  { tab: 'Tableau de bord', icon: LayoutDashboard },
  { tab: 'Notifications', icon: Bell },
  { tab: 'Agenda', icon: CalendarDays },
  { tab: 'Offres', icon: Briefcase },
  { tab: 'Pipeline', icon: Kanban },
  { tab: 'Candidatures', icon: FileText },
  { tab: 'Présélections', icon: ListChecks },
  { tab: 'Intégrations', icon: HeartHandshake },
  { tab: 'Candidats', icon: Users },
  { tab: 'Entreprises', icon: Building2 },
  { tab: 'Terrain', icon: MapPinned },
  { tab: 'Diffusion', icon: Megaphone },
  { tab: 'Tests', icon: ClipboardList },
  { tab: 'Talia', icon: Bot },
  { tab: 'Pilotage', icon: TrendingUp, owner: true },
  { tab: 'Données collectées', icon: Database, owner: true },
  { tab: 'Améliorations', icon: Lightbulb, owner: true },
  { tab: 'Facturation', icon: Wallet, owner: true },
  { tab: 'Équipe', icon: UserCog, owner: true },
  { tab: 'API', icon: Code, owner: true },
  { tab: 'Paramètres', icon: KeyRound },
]

export default function Admin() {
  const { me, loading } = useAuth()
  if (loading) return <div className="section wrap" aria-busy="true">Chargement…</div>
  if (!me) return <OfficeLogin />
  return me.admin ? <Office /> : <Activate />
}

function OfficeLogin() {
  const { refresh } = useAuth()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [twofa, setTwofa] = useState(false)
  useEffect(() => {
    document.body.classList.add('app-mode')
    return () => document.body.classList.remove('app-mode')
  }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api('/auth/login', json('POST', Object.fromEntries(new FormData(e.currentTarget))))
      await refresh()
    } catch (err) {
      if ((err as { twofa?: boolean }).twofa) setTwofa(true)
      setError((err as Error).message)
      setBusy(false)
    }
  }
  return (
    <div className="office-login">
      <form className="form" onSubmit={submit}>
        <Logo />
        <div>
          <p>Accès réservé</p>
          <h1>Back-office</h1>
        </div>
        <label>E-mail<input name="email" type="email" required autoComplete="username" /></label>
        <label>Mot de passe<PasswordInput name="password" required autoComplete="current-password" /></label>
        {twofa && <label>Code de vérification (2FA)<input name="code" autoFocus autoComplete="one-time-code" maxLength={20} /></label>}
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>Se connecter</button>
        <Link to="/">Retour au site</Link>
      </form>
    </div>
  )
}

function Activate() {
  const { refresh } = useAuth()
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    try {
      await api('/admin/activate', json('POST', { code: new FormData(e.currentTarget).get('code') }))
      await refresh()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <>
      <PageHead title="Espace équipe" lead="Réservé à l’équipe RH EXPERT." />
      <section className="section">
        <div className="wrap narrow">
          <form className="form panel" onSubmit={submit}>
            <label>Code d’activation<PasswordInput name="code" required autoComplete="off" /></label>
            {error && <p className="alert" role="alert">{error}</p>}
            <button className="btn">Activer mon accès</button>
          </form>
        </div>
      </section>
    </>
  )
}

function Office() {
  const { me } = useAuth()
  const [tab, setTab] = useState<Tab>('Tableau de bord')
  const summary = useSummary()
  const [fileId, setFileId] = useState(0)
  const closeFile = useCallback(() => setFileId(0), [])
  // Le back-office est une application : l'en-tête et le pied de page du site vitrine s'effacent.
  useEffect(() => {
    document.body.classList.add('app-mode')
    return () => document.body.classList.remove('app-mode')
  }, [])
  function go(t: string) {
    setTab(t as Tab); setSearch(''); setOfferFilter(0); setError(''); setCompany(null); setOffer(null); setFinder(null); setDraft(null)
    window.scrollTo(0, 0)
    pageIn('.office-body')
  }
  const [companies, setCompanies] = useState<Company[]>()
  const [offers, setOffers] = useState<Offer[]>()
  const [candidates, setCandidates] = useState<Candidate[]>()
  const [applications, setApplications] = useState<Application[]>()
  const [tests, setTests] = useState<TestData>()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [thinking, setThinking] = useState('')
  const [offerFilter, setOfferFilter] = useState(0)
  const [error, setError] = useState('')
  const [finder, setFinder] = useState<{ title: string; found?: Found } | null>(null)
  const [ask, setAsk] = useState('')
  async function find(title: string, body: object) {
    setError('')
    setFinder({ title })
    try {
      const found = await api<Found>('/admin/search', json('POST', body))
      // La personne a pu quitter l'écran pendant que Talia cherchait.
      setFinder((now) => now && now.title === title ? { title, found } : now)
    } catch (err) {
      setFinder(null)
      setError((err as Error).message)
    }
  }
  async function suggest(key: string, body: object, attachTo: string) {
    setError('')
    setThinking(key)
    try {
      const d = await api<Omit<Draft, 'attachTo'>>('/admin/tests/suggest', json('POST', body))
      setDraft({ ...d, attachTo })
      setTab('Tests')
    } catch (err) {
      setError((err as Error).message)
      window.scrollTo(0, 0)
    } finally {
      setThinking('')
    }
  }
  const [search, setSearch] = useState('')
  // null : liste ; 'new' : création ; objet : modification
  const [company, setCompany] = useState<Company | 'new' | null>(null)
  const [offer, setOffer] = useState<Offer | 'new' | null>(null)

  const reloadSummary = summary.reload
  const load = useCallback(async (withSummary = true) => {
    if (withSummary) void reloadSummary()
    try {
      const [c, o, k, a, t] = await Promise.all([api<Company[]>('/admin/companies'), api<Offer[]>('/admin/offers'), api<Candidate[]>('/admin/candidates'), api<Application[]>('/admin/applications'), api<TestData>('/admin/tests')])
      setTests(t)
      setCompanies(c); setOffers(o); setCandidates(k); setApplications(a)
    } catch (err) {
      setError((err as Error).message)
    }
  }, [reloadSummary])
  useEffect(() => { void load(false) }, [load])

  async function send(path: string, init: RequestInit) {
    setError('')
    try {
      await api(path, init)
      await load()
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    }
  }

  async function saveCompany(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
    const edit = company !== 'new' && company
    if (await send(`/admin/companies${edit ? `/${edit.id}` : ''}`, json(edit ? 'PUT' : 'POST', body))) setCompany(null)
  }
  async function saveOffer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const body = { ...Object.fromEntries(f), hideCompany: f.get('hideCompany') === 'on' }
    const edit = offer !== 'new' && offer
    if (await send(`/admin/offers${edit ? `/${edit.id}` : ''}`, json(edit ? 'PUT' : 'POST', body))) setOffer(null)
  }

  const match = (...values: (string | null | undefined)[]) => values.join(' ').toLowerCase().includes(search.trim().toLowerCase())
  const c = company && company !== 'new' ? company : undefined
  const o = offer && offer !== 'new' ? offer : undefined

  return (
    <div className="office">
      <aside className="office-side">
        <Link to="/" className="office-logo" aria-label="RH EXPERT, voir le site"><Logo dark /></Link>
        <nav aria-label="Back-office">
          {nav.filter((x) => !x.owner || summary.data?.owner).map(({ tab: t, icon: Icon }) => (
            <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => go(t)}><Icon size={19} /> <span>{t === 'Paramètres' ? 'Mot de passe et compte' : t}</span>{t === 'Notifications' && <Unread />}</button>
          ))}
          <Link to="/documentation?guide=equipe" className="office-doc"><BookOpen size={19} /> <span>Documentation</span></Link>
        </nav>
      </aside>
      <AccountMenu settings={() => go('Paramètres')} />
      <div className="office-main">
        <header className="office-head">
          <div>
            <p>{summary.data?.owner ? <><Crown size={15} /> Propriétaire</> : 'Équipe RH EXPERT'}</p>
            <h1>{tab}</h1>
          </div>
          <time>{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</time>
        </header>
        <div className="office-body">
          {error && <p className="alert" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
          {tab === 'Paramètres' ? (
            me && <Settings me={me} />
          ) : tab === 'API' ? (
            <ApiKeys />
          ) : tab === 'Notifications' ? (
            <NotificationList />
          ) : tab === 'Données collectées' ? (
            <Collected changed={load} />
          ) : tab === 'Améliorations' ? (
            <Improvements />
          ) : tab === 'Tableau de bord' ? (
            summary.data ? <Overview data={summary.data} go={go} reload={summary.reload} /> : summary.error ? <p className="alert" role="alert">{summary.error}</p> : <p aria-busy="true">Chargement…</p>
          ) : tab === 'Pilotage' ? (
            <Pilotage />
          ) : tab === 'Équipe' ? (
            <Team />
          ) : tab === 'Agenda' ? (
            <Agenda key={fileId} open={setFileId} />
          ) : tab === 'Présélections' ? (
            <ShortlistTab />
          ) : tab === 'Intégrations' ? (
            <TrialsTab open={setFileId} />
          ) : tab === 'Diffusion' ? (
            <ShareTab />
          ) : tab === 'Terrain' ? (
            <div className="dash-card">
              <h2>Mode terrain</h2>
              <p className="muted">Pour vos visites en entreprise : saisissez l’entreprise et ses postes depuis votre téléphone, même sans réseau. Les fiches arrivent ici dès que la connexion revient (entreprise créée, postes en brouillon). Ouvrez la page une fois avec du réseau pour qu’elle reste disponible hors connexion.</p>
              <div className="actions"><Link className="btn" to="/terrain"><MapPinned size={19} /> Ouvrir le mode terrain</Link></div>
            </div>
          ) : !companies || !offers || !candidates || !applications || !tests ? (!error && <p aria-busy="true">Chargement…</p>) : tab === 'Facturation' ? (
            <Invoices clients={companies.map((x) => x.name)} />
          ) : tab === 'Pipeline' ? (
            <Pipeline applications={applications} offers={offers} open={setFileId} move={(id, status) => { void send(`/admin/applications/${id}`, json('PUT', { status })) }} />
          ) : finder ? (
            <>
              <div className="finder-head">
                <h2>Les meilleurs profils pour « {finder.title} »</h2>
                <button className="btn btn-outline" onClick={() => setFinder(null)}>Retour</button>
              </div>
              <div className="list">
                {finder.found && <p className="search-mode">{finder.found.mode === 'ia' ? 'Classé par Talia. Vérifiez les profils avant de les contacter.' : 'Recherche classique, par mots-clés et compatibilité. Talia prendra le relais dès que le serveur IA sera branché.'}</p>}
                {!finder.found ? <p aria-busy="true">Talia cherche, cela peut prendre une minute…</p> : !finder.found.results.length ? <p className="empty">Aucun profil ne correspond pour l’instant.</p> : finder.found.results.map((x) => (
                  <article key={x.id} className="item">
                    <div className="item-head">
                      <h3>{[x.profile.firstName, x.profile.lastName].filter(Boolean).join(' ') || x.email}</h3>
                      {x.applied && <span className="badge">A postulé</span>}
                    </div>
                    {x.profile.jobTitle && <p><strong>{x.profile.jobTitle}</strong></p>}
                    <p><span className="badge">{x.score} %</span></p>
                    {x.reason && <p className="search-reason">{x.reason}</p>}
                    <div className="actions">
                      {x.cv && <a className="btn" href={`/api/admin/candidates/${x.id}/cv`} download><Download size={17} /> Télécharger le CV</a>}
                      <a className="btn btn-outline" href={`mailto:${x.email}`}><Mail size={17} /> Écrire</a>
                      {x.profile.phone && <a className="btn btn-outline" href={`tel:${x.profile.phone}`}><Phone size={17} /> Appeler</a>}
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : tab === 'Talia' ? (
            <AgentTab />
          ) : tab === 'Tests' ? (
            <TestsTab data={tests} reload={load} draft={draft} />
          ) : company ? (
            <form className="form panel editor" onSubmit={saveCompany}>
              <h2>{c ? 'Modifier l’entreprise' : 'Nouvelle entreprise'}</h2>
              <label>Nom de l’entreprise<input name="name" required maxLength={190} defaultValue={c?.name} /></label>
              <label>Secteur d’activité<input name="sector" maxLength={190} defaultValue={c?.sector} /></label>
              <label>Ville<input name="city" maxLength={190} defaultValue={c?.city} /></label>
              <label>Personne à contacter<input name="contactName" maxLength={190} defaultValue={c?.contactName} /></label>
              <label>Téléphone<input name="phone" type="tel" maxLength={60} defaultValue={c?.phone} /></label>
              <label>E-mail<input name="email" type="email" maxLength={190} defaultValue={c?.email} /></label>
              <label>Notes de visite (internes)<textarea name="notes" rows={5} maxLength={3000} defaultValue={c?.notes} /></label>
              <div className="actions">
                <button className="btn">Enregistrer l’entreprise</button>
                <button type="button" className="btn btn-outline" onClick={() => setCompany(null)}>Annuler</button>
              </div>
            </form>
          ) : offer ? (
            <form className="form panel editor" onSubmit={saveOffer}>
              <h2>{o ? 'Modifier l’offre' : 'Nouvelle offre'}</h2>
              <label>Entreprise qui recrute
                <select name="companyId" required defaultValue={o?.companyId ?? ''}>
                  <option value="">Choisir…</option>
                  {companies.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </label>
              <label className="check"><input name="hideCompany" type="checkbox" defaultChecked={Boolean(o?.hideCompany)} /><span>Cacher le nom de l’entreprise aux candidats</span></label>
              <label>Intitulé du poste<input name="title" required maxLength={190} defaultValue={o?.title} /></label>
              <label>Ville<input name="city" maxLength={190} defaultValue={o?.city} /></label>
              <label>Type de contrat
                <select name="contract" defaultValue={o?.contract ?? ''}>
                  <option value="">Choisir…</option>
                  {contracts.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
              <label>Secteur<input name="sector" maxLength={190} defaultValue={o?.sector} /></label>
              <label>Expérience demandée
                <select name="experience" defaultValue={o?.experience ?? ''}>
                  <option value="">Choisir…</option>
                  {experiences.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
              <label>Description du poste<textarea name="description" rows={8} maxLength={8000} defaultValue={o?.description} /></label>
              <label>Date limite (facultative)<input name="deadline" type="date" defaultValue={o?.deadline} /></label>
              <label>Statut
                <select name="status" defaultValue={o?.status ?? 'brouillon'}>
                  <option value="a_valider">À valider (déposée par une entreprise)</option>
                  <option value="brouillon">Brouillon (visible par l’équipe seulement)</option>
                  <option value="publiee">Publiée (visible par les candidats)</option>
                  <option value="fermee">Fermée (retirée du site)</option>
                </select>
              </label>
              <div className="actions">
                <button className="btn">Enregistrer l’offre</button>
                <button type="button" className="btn btn-outline" onClick={() => setOffer(null)}>Annuler</button>
              </div>
            </form>
          ) : (
            <>
              {tab === 'Candidats' && (
                <form className="panel ai-search" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) find(ask.trim(), { query: ask.trim() }) }}>
                  <label htmlFor="ai-search"><Sparkles size={19} /> Quel profil cherchez-vous ?</label>
                  <div>
                    <input id="ai-search" value={ask} maxLength={1000} placeholder="Ex. : comptable à Pointe-Noire, maîtrise Sage" onChange={(e) => setAsk(e.target.value)} />
                    <button className="btn" disabled={!ask.trim()}>Chercher avec Talia</button>
                  </div>
                </form>
              )}
              <div className="toolbar">
                <input type="search" aria-label="Rechercher" placeholder="Rechercher…" value={search} onChange={(e) => setSearch(e.target.value)} />
                {tab === 'Candidatures' && (
                  <select aria-label="Filtrer par offre" value={offerFilter} onChange={(e) => setOfferFilter(Number(e.target.value))}>
                    <option value={0}>Toutes les offres</option>
                    {offers.map((x) => <option key={x.id} value={x.id}>{x.title} ({x.applications})</option>)}
                  </select>
                )}
                {tab === 'Offres' && <button className="btn" onClick={() => companies.length ? setOffer('new') : setError('Ajoutez d’abord l’entreprise qui recrute, dans l’onglet Entreprises.')}><Plus size={19} /> Ajouter une offre</button>}
                {tab === 'Entreprises' && <button className="btn" onClick={() => setCompany('new')}><Plus size={19} /> Ajouter une entreprise</button>}
                {tab === 'Candidats' && candidates.length > 0 && <button className="btn btn-outline" onClick={() => exportCsv('candidats', ['Prénom', 'Nom', 'E-mail', 'Téléphone', 'Ville', 'Poste', 'Secteur', 'Études', 'Expérience', 'Disponibilité', 'Compétences'], candidates.map((x) => [x.profile.firstName, x.profile.lastName, x.email, x.profile.phone, x.profile.city, x.profile.jobTitle, x.profile.sector, x.profile.education, x.profile.experience, x.profile.availability, x.profile.skills]))}><FileSpreadsheet size={19} /> Exporter</button>}
                {tab === 'Candidatures' && applications.length > 0 && <button className="btn btn-outline" onClick={() => exportCsv('candidatures', ['Offre', 'Étape', 'Reçue le', 'Prénom', 'Nom', 'E-mail', 'Téléphone', 'Compatibilité'], applications.filter((x) => !offerFilter || x.offerId === offerFilter).map((x) => [x.offer, applicationLabels[x.status], new Date(x.createdAt).toLocaleDateString('fr-FR'), x.profile.firstName, x.profile.lastName, x.email, x.profile.phone, x.match?.score]))}><FileSpreadsheet size={19} /> Exporter</button>}
              </div>
              <div className="list">
                {tab === 'Offres' && (offers.length ? offers.filter((x) => match(x.title, x.company, x.city, x.sector)).map((x) => (
                  <article key={x.id} className="item">
                    <div className="item-head"><h3>{x.title}</h3><span className={`badge ${x.status}`}>{statusLabels[x.status]}</span></div>
                    <p>{[x.company, x.city, x.contract].filter(Boolean).join(' · ')}</p>
                    {x.brief && <p className="pre"><strong>Précisions de l’entreprise (internes)</strong>{'\n'}{x.brief}</p>}
                    <label className="status-select">Test de recrutement
                      <select value={tests.links.find((l) => l.offerId === x.id)?.testId ?? 0} onChange={(e) => send(`/admin/offers/${x.id}/test`, json('PUT', { testId: Number(e.target.value) }))}>
                        <option value={0}>Aucun test</option>
                        {tests.tests.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.duration} min)</option>)}
                      </select>
                    </label>
                    <div className="actions">
                      {Number(x.applications) > 0 && <button className="btn" onClick={() => { setTab('Candidatures'); setSearch(''); setOfferFilter(x.id) }}><Users size={17} /> {x.applications} {Number(x.applications) > 1 ? 'candidatures' : 'candidature'}</button>}
                      <button className="btn btn-outline" onClick={() => find(x.title, { offerId: x.id })}><Sparkles size={17} /> Trouver des candidats</button>
                      <button className="btn btn-outline" disabled={Boolean(thinking)} onClick={() => suggest(`o${x.id}`, { offerId: x.id }, `/admin/offers/${x.id}/test`)}><Wand2 size={17} /> {thinking === `o${x.id}` ? 'L’IA rédige le test…' : 'Proposer un test avec l’IA'}</button>
                      <Link className="btn btn-outline" to={`/admin/dossier/${x.id}`}><FileCheck size={17} /> Dossier préférence nationale</Link>
                      <button className="btn btn-outline" onClick={() => setOffer(x)}><Pencil size={17} /> Modifier</button>
                      <button className="btn btn-outline" onClick={() => window.confirm(`Supprimer définitivement l’offre « ${x.title} »${Number(x.applications) ? ` et ses ${x.applications} candidature(s) ? Pour la retirer du site en gardant les candidatures, passez-la plutôt en « Fermée ».` : ' ?'}`) && send(`/admin/offers/${x.id}`, { method: 'DELETE' })}><Trash2 size={17} /> Supprimer</button>
                    </div>
                  </article>
                )) : <p className="empty">Aucune offre pour l’instant. Ajoutez la première avec « Ajouter une offre ».</p>)}
                {tab === 'Candidatures' && (applications.length ? applications.filter((x) => (!offerFilter || x.offerId === offerFilter) && match(x.email, x.offer, ...Object.values(x.profile))).map((x) => (
                  <article key={x.id} className="item">
                    <div className="item-head">
                      <h3>{[x.profile.firstName, x.profile.lastName].filter(Boolean).join(' ') || x.email}</h3>
                      <span className={`badge ${x.status}`}>{applicationLabels[x.status]}</span>
                    </div>
                    <p><strong>{x.offer}</strong>, reçue le {new Date(x.createdAt).toLocaleDateString('fr-FR')}</p>
                    <Match value={x.match} />
                    <Result data={tests} applicationId={x.id} />
                    <label className="status-select">Étape
                      <select value={x.status} onChange={(e) => send(`/admin/applications/${x.id}`, json('PUT', { status: e.target.value }))}>
                        {Object.entries(applicationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                    <label className="status-select">Test pour ce candidat
                      <select value={tests.personal.find((l) => l.applicationId === x.id)?.testId ?? 0} onChange={(e) => send(`/admin/applications/${x.id}/test`, json('PUT', { testId: Number(e.target.value) }))}>
                        <option value={0}>Le test de l’offre</option>
                        {tests.tests.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.duration} min)</option>)}
                      </select>
                    </label>
                    <div className="actions">
                      <button className="btn" onClick={() => setFileId(x.userId)}><UserRound size={17} /> Ouvrir la fiche</button>
                      {x.cv && <button className="btn btn-outline" disabled={Boolean(thinking)} onClick={() => suggest(`a${x.id}`, { applicationId: x.id }, `/admin/applications/${x.id}/test`)}><Wand2 size={17} /> {thinking === `a${x.id}` ? 'L’IA lit le CV…' : 'Test adapté à son CV'}</button>}
                      {x.cv ? <a className="btn" href={`/api/admin/candidates/${x.userId}/cv`} download><Download size={17} /> Télécharger le CV</a> : <p>Le candidat a retiré son CV.</p>}
                      <a className="btn btn-outline" href={`mailto:${x.email}`}><Mail size={17} /> Écrire</a>
                      {x.profile.phone && <a className="btn btn-outline" href={`tel:${x.profile.phone}`}><Phone size={17} /> Appeler</a>}
                    </div>
                  </article>
                )) : <p className="empty">Aucune candidature pour l’instant. Elles arriveront ici dès qu’un candidat postulera à une offre publiée.</p>)}
                {tab === 'Entreprises' && (companies.length ? companies.filter((x) => match(x.name, x.city, x.sector, x.contactName)).map((x) => (
                  <article key={x.id} className="item">
                    <div className="item-head"><h3>{x.name}</h3><span className="badge">{x.offers} {Number(x.offers) > 1 ? 'offres' : 'offre'}</span></div>
                    <p>{[x.sector, x.city, x.contactName].filter(Boolean).join(' · ')}</p>
                    {x.notes && <p className="pre">{x.notes}</p>}
                    <div className="actions">
                      {x.phone && <a className="btn btn-outline" href={`tel:${x.phone}`}><Phone size={17} /> {x.phone}</a>}
                      <button className="btn btn-outline" onClick={() => setCompany(x)}><Pencil size={17} /> Modifier</button>
                      <button className="btn btn-outline" onClick={() => window.confirm(`Supprimer définitivement l’entreprise « ${x.name} » ?`) && send(`/admin/companies/${x.id}`, { method: 'DELETE' })}><Trash2 size={17} /> Supprimer</button>
                    </div>
                  </article>
                )) : <p className="empty">Aucune entreprise pour l’instant. Ajoutez la première lors de votre prochaine visite.</p>)}
                {tab === 'Candidats' && (candidates.length ? candidates.filter((x) => match(x.email, ...Object.values(x.profile))).map((x) => (
                  <article key={x.id} className="item">
                    <div className="item-head">
                      <h3>{[x.profile.firstName, x.profile.lastName].filter(Boolean).join(' ') || x.email}</h3>
                      <span className="badge">Inscrit le {new Date(x.createdAt).toLocaleDateString('fr-FR')}</span>
                    </div>
                    {x.profile.jobTitle && <p><strong>{x.profile.jobTitle}</strong></p>}
                    <div className="tags">{['city', 'sector', 'education', 'experience', 'availability'].map((k) => x.profile[k] && <span key={k}>{x.profile[k]}</span>)}</div>
                    {(x.profile.skills || x.profile.about) && (
                      <details><summary>Compétences et présentation</summary>
                        {x.profile.skills && <p>{x.profile.skills}</p>}
                        {x.profile.about && <p className="pre">{x.profile.about}</p>}
                      </details>
                    )}
                    <div className="actions">
                      <button className="btn" onClick={() => setFileId(x.id)}><UserRound size={17} /> Ouvrir la fiche</button>
                      {x.cv ? <a className="btn btn-outline" href={`/api/admin/candidates/${x.id}/cv`} download><Download size={17} /> Télécharger le CV</a> : <p>Pas encore de CV.</p>}
                      <a className="btn btn-outline" href={`mailto:${x.email}`}><Mail size={17} /> Écrire</a>
                      {x.profile.phone && <a className="btn btn-outline" href={`tel:${x.profile.phone}`}><Phone size={17} /> Appeler</a>}
                    </div>
                  </article>
                )) : <p className="empty">Aucun candidat inscrit pour l’instant.</p>)}
              </div>
            </>
          )}
        </div>
      </div>
      {fileId > 0 && <CandidateFile userId={fileId} close={closeFile} changed={load} />}
    </div>
  )
}
