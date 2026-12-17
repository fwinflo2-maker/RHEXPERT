import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CompanyHome } from './Dashboards'
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import * as m from 'motion/react-m'
import { ArrowLeft, ArrowRight, Bot, Check, ClipboardCheck, Plus, SearchCheck, Trash2, UserCheck, X } from 'lucide-react'
import { api, json, useAuth } from '../auth'
import { Faq, NationalBand, PageHead } from '../components'
import { companyFaq } from '../data'

type Need = { id: number; title: string; city: string; contract: string; description: string; brief: string; status: string; applications: number }
type Data = { company: { name: string } | null; needs: Need[] }

const labels: Record<string, string> = { a_valider: 'En cours de validation', brouillon: 'En préparation', publiee: 'En ligne', fermee: 'Terminé' }
const contracts = ['CDI', 'CDD', 'Stage', 'Alternance', 'Intérim', 'Prestation']
const experiences = ['Première expérience', '1 à 2 ans', '3 à 5 ans', '6 à 10 ans', 'Plus de 10 ans']
const studies = ['Sans diplôme', 'BEPC', 'Baccalauréat', 'Bac +2', 'Licence', 'Master', 'Doctorat']
const sectors = ['Pétrole et gaz', 'Mines', 'BTP', 'Banque et assurance', 'Télécoms et numérique', 'Commerce et distribution', 'Transport et logistique', 'Agro-industrie et bois', 'Santé', 'Éducation et formation', 'Hôtellerie et restauration', 'ONG et organisations', 'Autre']
const sizes = ['1 à 10 salariés', '11 à 50 salariés', '51 à 250 salariés', 'Plus de 250 salariés']

type Values = Record<string, string | string[] | boolean>
type Step = { title: string; hint: string; required?: string[]; render: (v: Values, set: (k: string, value: Values[string]) => void) => ReactNode }

function Text({ v, set, k, label, ...rest }: { v: Values; set: (k: string, value: string) => void; k: string; label: string; type?: string; placeholder?: string; maxLength?: number; min?: number }) {
  return <label>{label}<input value={String(v[k] ?? '')} onChange={(e) => set(k, e.target.value)} maxLength={190} {...rest} /></label>
}
function Area({ v, set, k, label, placeholder, rows = 5, max = 3000 }: { v: Values; set: (k: string, value: string) => void; k: string; label: string; placeholder?: string; rows?: number; max?: number }) {
  return <label>{label}<textarea value={String(v[k] ?? '')} onChange={(e) => set(k, e.target.value)} rows={rows} maxLength={max} placeholder={placeholder} /></label>
}
function Select({ v, set, k, label, options }: { v: Values; set: (k: string, value: string) => void; k: string; label: string; options: string[] }) {
  return <label>{label}<select value={String(v[k] ?? '')} onChange={(e) => set(k, e.target.value)}><option value="">Choisir…</option>{options.map((o) => <option key={o}>{o}</option>)}</select></label>
}
function Chips({ value, onChange, label, max, placeholder }: { value: string[]; onChange: (v: string[]) => void; label: string; max: number; placeholder: string }) {
  const [text, setText] = useState('')
  function add() {
    const item = text.trim()
    if (item && value.length < max && !value.includes(item)) onChange([...value, item])
    setText('')
  }
  return (
    <div className="chips-field">
      <label>{label} <small>({value.length} / {max})</small>
        <span className="chips-input">
          <input value={text} maxLength={120} placeholder={placeholder} disabled={value.length >= max} onChange={(e) => setText(e.target.value)} onBlur={add}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <button type="button" className="btn btn-outline" aria-label="Ajouter" onClick={add}><Plus size={19} /></button>
        </span>
      </label>
      {value.length > 0 && (
        <ul className="chips">
          {value.map((x) => <li key={x}>{x}<button type="button" aria-label={`Retirer ${x}`} onClick={() => onChange(value.filter((y) => y !== x))}><X size={16} /></button></li>)}
        </ul>
      )}
    </div>
  )
}

const companySteps: Step[] = [
  { title: 'Votre entreprise', hint: 'Pour savoir avec qui nous allons travailler.', required: ['name'], render: (v, set) => <>
    <Text v={v} set={set} k="name" label="Nom de l’entreprise" />
    <Select v={v} set={set} k="sector" label="Secteur d’activité" options={sectors} />
    <Select v={v} set={set} k="size" label="Effectif" options={sizes} />
    <Text v={v} set={set} k="city" label="Ville" placeholder="Brazzaville, Pointe-Noire…" />
  </> },
  { title: 'Votre interlocuteur', hint: 'La personne que notre consultant appellera.', required: ['contactName', 'phone'], render: (v, set) => <>
    <Text v={v} set={set} k="contactName" label="Nom et prénom" />
    <Text v={v} set={set} k="role" label="Fonction" placeholder="DRH, gérant, directeur financier…" />
    <Text v={v} set={set} k="phone" label="Téléphone ou WhatsApp" type="tel" placeholder="+242 …" maxLength={60} />
  </> },
  { title: 'Vérification', hint: 'Facultatif, mais cela accélère la validation de votre compte.', render: (v, set) => <>
    <Text v={v} set={set} k="rccm" label="Numéro RCCM (facultatif)" />
    <Text v={v} set={set} k="niu" label="NIU (facultatif)" />
    <Text v={v} set={set} k="website" label="Site web ou page Facebook (facultatif)" />
  </> },
]

const needSteps: Step[] = [
  { title: 'Le poste', hint: 'Les bases de votre recrutement.', required: ['title'], render: (v, set) => <>
    <Text v={v} set={set} k="title" label="Poste à pourvoir" placeholder="Comptable, chef de chantier…" />
    <Select v={v} set={set} k="sector" label="Secteur" options={sectors} />
    <Text v={v} set={set} k="city" label="Lieu de travail" placeholder="Brazzaville, Pointe-Noire…" />
    <Select v={v} set={set} k="contract" label="Type de contrat" options={contracts} />
    <Text v={v} set={set} k="positions" label="Nombre de personnes à recruter" type="number" min={1} />
    <label className="check"><input type="checkbox" checked={Boolean(v.confidential)} onChange={(e) => set('confidential', e.target.checked)} /><span>Recrutement confidentiel : ne pas afficher le nom de mon entreprise aux candidats</span></label>
  </> },
  { title: 'Les missions', hint: 'Ce que la personne fera, et ce que vous attendez d’elle.', required: ['missions'], render: (v, set) => <>
    <Area v={v} set={set} k="missions" label="Missions principales" rows={7} max={5000} placeholder="Tenir la comptabilité générale, préparer les déclarations fiscales, encadrer une assistante…" />
    <Area v={v} set={set} k="success" label="Dans 90 jours, vous direz que c’est un bon recrutement si…" rows={4} max={800} placeholder="Les clôtures mensuelles sortent avant le 5 du mois." />
  </> },
  { title: 'Le profil', hint: 'Gardez les indispensables courts : chaque exigence en plus écarte de bons candidats.', required: ['must'], render: (v, set) => <>
    <Chips label="Compétences indispensables" max={8} placeholder="Ex. : Sage" value={v.must as string[]} onChange={(x) => set('must', x)} />
    <Chips label="Atouts appréciés" max={6} placeholder="Ex. : anglais" value={v.nice as string[]} onChange={(x) => set('nice', x)} />
    <Select v={v} set={set} k="experience" label="Expérience demandée" options={experiences} />
    <Select v={v} set={set} k="education" label="Niveau d’études minimum" options={studies} />
  </> },
  { title: 'Les conditions et le test', hint: 'Ces informations restent entre vous et RH EXPERT.', render: (v, set) => <>
    <Text v={v} set={set} k="salary" label="Fourchette de salaire, en FCFA par mois (facultatif)" placeholder="400 000 à 600 000" />
    <Text v={v} set={set} k="start" label="Prise de poste souhaitée" placeholder="Immédiate, en mars…" />
    <Area v={v} set={set} k="brief" label="Que doit prouver le candidat pendant le test ?" rows={4} max={1500} placeholder="Qu’il sait rattraper un écart de caisse, qu’il reste calme face à un client mécontent…" />
  </> },
]

function Wizard({ steps, initial, submitLabel, onSubmit, onCancel }: { steps: Step[]; initial: Values; submitLabel: string; onSubmit: (v: Values) => Promise<void>; onCancel?: () => void }) {
  const [values, setValues] = useState(initial)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dir, setDir] = useState(1)
  const step = steps[index]
  const set = (k: string, value: Values[string]) => setValues((old) => ({ ...old, [k]: value }))

  async function next(e: FormEvent) {
    e.preventDefault()
    setError('')
    const missing = step.required?.find((k) => { const x = values[k]; return Array.isArray(x) ? !x.length : !String(x ?? '').trim() })
    if (missing) return setError(missing === 'must' ? 'Ajoutez au moins une compétence indispensable.' : 'Remplissez les informations principales de cette étape pour continuer.')
    if (index < steps.length - 1) { setDir(1); setIndex(index + 1); window.scrollTo(0, 0); return }
    setBusy(true)
    try {
      await onSubmit(values)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <LazyMotion features={domAnimation}><MotionConfig reducedMotion="user">
    <m.form className="form panel editor wizard" onSubmit={next} noValidate initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45, ease: [.22, 1, .36, 1] }}>
      <div>
        <div className="wizard-count">Étape {index + 1} sur {steps.length}</div>
        <ol className="stepper" aria-hidden="true">
          {steps.map((s, i) => (
            <li key={s.title} className={i < index ? 'done' : i === index ? 'now' : ''}>
              <m.span className="stepper-dot" animate={{ scale: i === index ? 1.12 : 1 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
                {i < index ? <m.span key="ok" initial={{ scale: 0 }} animate={{ scale: 1 }}><Check size={16} strokeWidth={3} /></m.span> : i + 1}
              </m.span>
              {i < steps.length - 1 && <span className="stepper-line"><m.i initial={false} animate={{ scaleX: i < index ? 1 : 0 }} transition={{ duration: .5, ease: [.22, 1, .36, 1] }} /></span>}
            </li>
          ))}
        </ol>
      </div>
      <AnimatePresence mode="wait" initial={false} custom={dir}>
        <m.div key={index} className="wizard-step" custom={dir}
          variants={{ enter: (d: number) => ({ opacity: 0, x: 28 * d }), show: { opacity: 1, x: 0 }, leave: (d: number) => ({ opacity: 0, x: -28 * d }) }}
          initial="enter" animate="show" exit="leave" transition={{ duration: .28, ease: [.22, 1, .36, 1] }}>
          <div>
            <h2>{step.title}</h2>
            <p className="muted">{step.hint}</p>
          </div>
          {step.render(values, set)}
        </m.div>
      </AnimatePresence>
      {error && <m.p key={error} className="alert" role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>{error}</m.p>}
      <div className="actions">
        <button className="btn" disabled={busy}>{index < steps.length - 1 ? <>Continuer <ArrowRight size={18} /></> : submitLabel}</button>
        {index > 0 ? <button type="button" className="btn btn-outline" disabled={busy} onClick={() => { setError(''); setDir(-1); setIndex(index - 1) }}><ArrowLeft size={18} /> Retour</button>
          : onCancel && <button type="button" className="btn btn-outline" onClick={onCancel}>Annuler</button>}
      </div>
    </m.form>
    </MotionConfig></LazyMotion>
  )
}

const promises = [
  [ClipboardCheck, 'Décrivez votre besoin', 'En 5 minutes, étape par étape.'],
  [SearchCheck, 'Nous cherchons et nous testons', 'Profils classés par compatibilité, tests en ligne surveillés.'],
  [UserCheck, 'Vous choisissez', 'Notre consultant et Talia, notre consultante IA, vous présentent les meilleurs candidats.'],
] as const

export default function Company() {
  const { me, loading } = useAuth()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [params] = useSearchParams()
  const signedIn = Boolean(me)

  const load = useCallback(() => api<Data>('/me/company').then(setData, (e: Error) => setError(e.message)), [])
  useEffect(() => { if (signedIn) void load() }, [signedIn, load])

  async function remove(n: Need) {
    if (!window.confirm(`Retirer le besoin « ${n.title} » ?`)) return
    setError('')
    try {
      await api(`/me/company/needs/${n.id}`, { method: 'DELETE' })
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <>
      <PageHead title={data?.company?.name ?? 'Espace entreprise'} lead="Dites-nous qui vous cherchez. Nous trouvons les candidats et nous les testons." />
      <section className="section soft">
        <div className={me?.company && !me.admin && data?.company && !adding && params.get('onglet') !== 'besoins' ? 'wrap company-wide' : 'wrap medium'}>
          {loading ? <p aria-busy="true">Chargement…</p> : !me ? (
            <>
              <ol className="promises">
                {promises.map(([Icon, title, text]) => <li key={title}><Icon size={28} /><h3>{title}</h3><p>{text}</p></li>)}
              </ol>
              <div className="cta">
                <div>
                  <h2>Vous recrutez ?</h2>
                  <p>Créez un compte, puis revenez ici déposer votre besoin.</p>
                </div>
                <div className="actions" style={{ marginTop: 0 }}>
                  <Link className="btn btn-light" to="/inscription?type=entreprise">Créer un compte</Link>
                  <Link className="btn" to="/connexion">Me connecter</Link>
                </div>
              </div>
            </>
          ) : !data ? (error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>)
          : !data.company ? (
            <Wizard key="company" steps={companySteps} initial={{}} submitLabel="Créer mon espace entreprise" onSubmit={async (v) => {
              await api('/me/company', json('POST', v))
              await load()
              setAdding(true)
            }} />
          ) : adding ? (
            <Wizard key="need" steps={needSteps} initial={{ must: [], nice: [], positions: '1' }} submitLabel="Envoyer mon besoin" onCancel={() => setAdding(false)} onSubmit={async (v) => {
              await api('/me/company/needs', json('POST', v))
              await load()
              setAdding(false)
            }} />
          ) : me.company && !me.admin && params.get('onglet') !== 'besoins' ? (
            <CompanyHome me={me} add={() => { setAdding(true); window.scrollTo(0, 0) }} />
          ) : (
            <>
              <div className="toolbar"><button className="btn" onClick={() => setAdding(true)}><Plus size={19} /> Déposer un besoin</button></div>
              {error && <p className="alert" role="alert">{error}</p>}
              <div className="list">
                {data.needs.length ? data.needs.map((n) => (
                  <article key={n.id} className="item">
                    <div className="item-head"><h3>{n.title}</h3><span className={`badge ${n.status}`}>{labels[n.status]}</span></div>
                    <p>{[n.city, n.contract, `${n.applications} ${Number(n.applications) > 1 ? 'candidatures' : 'candidature'}`].filter(Boolean).join(' · ')}</p>
                    <details><summary>Voir mon besoin</summary>
                      <p className="pre">{n.description}</p>
                      {n.brief && <p className="pre"><strong>Entre vous et RH EXPERT</strong>{'\n'}{n.brief}</p>}
                    </details>
                    <div className="actions">
                      <Link className="btn" to={`/entreprise/besoin/${n.id}`}><Bot size={18} /> Candidats et consultants</Link>
                      {n.status === 'a_valider' && <button className="btn btn-outline" onClick={() => remove(n)}><Trash2 size={17} /> Retirer</button>}
                    </div>
                  </article>
                )) : <p className="empty">Aucun besoin déposé pour l’instant. Commencez par « Déposer un besoin ».</p>}
              </div>
            </>
          )}
        </div>
      </section>
      {!loading && !me && <>
        <NationalBand />
        <Faq title="Questions des entreprises" items={companyFaq} />
      </>}
    </>
  )
}
