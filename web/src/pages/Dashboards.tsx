import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Briefcase, CalendarDays, CheckCircle2, ClipboardList, FileText, Phone, Send, Timer, UserRound, Users } from 'lucide-react'
import { api, type Me } from '../auth'
import { contact } from '../data'
import { applicationLabels } from '../status'

const when = (t: number) => new Date(t).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

// Dernier état connu de chaque tableau de bord, par compte, en mémoire seulement.
const seen = new Map<string, unknown>()

type Icon = typeof Send
function Tiles({ items }: { items: { icon: Icon; value: number; label: string; to: string }[] }) {
  return (
    <div className="dash-tiles">
      {items.map(({ icon: I, value, label, to }) => (
        <Link key={label} to={to} className="dash-tile dash-link">
          <span className="dash-icon"><I size={20} /></span>
          <b>{value}</b><span>{label}</span>
        </Link>
      ))}
    </div>
  )
}
function Todo({ items, done }: { items: { icon: Icon; text: ReactNode; to: string }[]; done: string }) {
  return items.length ? (
    <ul className="home-todo">
      {items.map(({ icon: I, text, to }, i) => (
        <li key={i}><Link to={to}><span><I size={18} /></span><span>{text}</span><ArrowRight size={17} /></Link></li>
      ))}
    </ul>
  ) : <p className="home-done"><CheckCircle2 size={19} /> {done}</p>
}

type Application = { id: number; status: string; createdAt: number; title: string; company: string | null }
type TestRow = { applicationId: number; state: string; duration: number; count: number }
type Offer = { id: number; title: string; city: string; contract: string; company: string | null; application: string | null; match: { score: number } | null }
type Interview = { id: number; at: number; place?: string; title: string; company?: string | null }

const steps = ['recue', 'entretien', 'retenue']
const profileFields: [string, string][] = [['firstName', 'votre prénom'], ['phone', 'votre téléphone'], ['city', 'votre ville'], ['jobTitle', 'le poste recherché'], ['skills', 'vos compétences'], ['experience', 'votre expérience'], ['education', 'votre niveau d’études'], ['availability', 'votre disponibilité']]

export function CandidateHome({ me }: { me: Me }) {
  const [data, setData] = useState<{ applications: Application[]; tests: TestRow[]; offers: Offer[]; interviews: Interview[] } | undefined>(() => seen.get('candidat:' + me.email) as undefined)
  const [error, setError] = useState('')
  useEffect(() => {
    Promise.all([api<Application[]>('/me/applications'), api<TestRow[]>('/me/tests'), api<Offer[]>('/offers'), api<Interview[]>('/me/interviews')])
      .then(([applications, tests, offers, interviews]) => {
        const fresh = { applications, tests, offers, interviews }
        seen.set('candidat:' + me.email, fresh)
        setData(fresh)
      }, (e: Error) => setError(e.message))
  }, [me.email])
  if (!data) return error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>

  const tests = data.tests.filter((t) => t.state !== 'done')
  const missing = profileFields.filter(([k]) => !me.profile[k]).map(([, label]) => label)
  const todo = [
    ...tests.map((t) => ({ icon: Timer, to: `/test/${t.applicationId}`, text: <><strong>{t.state === 'running' ? 'Reprendre votre test' : 'Passer votre test'}</strong> : {data.applications.find((a) => a.id === t.applicationId)?.title ?? 'recrutement'}, {t.duration} min</> })),
    ...(!me.cv ? [{ icon: FileText, to: '/espace?onglet=cv', text: <><strong>Déposer votre CV</strong>. Sans lui, vous ne pouvez pas postuler.</> }] : []),
    ...(missing.length ? [{ icon: UserRound, to: '/espace?onglet=profil', text: <><strong>Compléter votre profil</strong> : il manque {missing.slice(0, 3).join(', ')}{missing.length > 3 ? ` et ${missing.length - 3} autres` : ''}.</> }] : []),
    ...(!me.avatar ? [{ icon: UserRound, to: '/espace?onglet=parametres', text: <><strong>Ajouter une photo</strong> de profil.</> }] : []),
    ...(!me.twofa ? [{ icon: CheckCircle2, to: '/espace?onglet=parametres', text: <><strong>Protéger votre compte</strong> avec la double authentification.</> }] : []),
  ]
  const open = data.offers.filter((o) => !o.application).sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1))
  return (
    <>
      <Tiles items={[
        { icon: Send, value: data.applications.length, label: 'Candidatures envoyées', to: '/espace?onglet=candidatures' },
        { icon: CalendarDays, value: data.interviews.length, label: 'Entretiens à venir', to: '/espace?onglet=candidatures' },
        { icon: Timer, value: tests.length, label: 'Tests à passer', to: '/espace?onglet=candidatures' },
        { icon: Briefcase, value: open.length, label: 'Offres à découvrir', to: '/offres' },
      ]} />
      <div className="dash-grid">
        <section className="dash-card"><h2>À faire</h2><Todo items={todo} done="Vous êtes à jour." /></section>
        <section className="dash-card">
          <h2>Mes prochains entretiens</h2>
          {data.interviews.length ? (
            <ul className="home-dates">
              {data.interviews.map((i) => <li key={i.id}><span><CalendarDays size={18} /></span><div><strong>{when(i.at)}</strong><small>{[i.title, i.company ?? 'Entreprise confidentielle', i.place].filter(Boolean).join(' · ')}</small></div></li>)}
            </ul>
          ) : <p className="muted">Aucun entretien prévu. Dès qu’un consultant en planifie un, il s’affiche ici.</p>}
        </section>
        <section className="dash-card">
          <h2>Offres recommandées pour vous</h2>
          {open.length ? (
            <>
              <ul className="home-offers">
                {open.slice(0, 3).map((o) => (
                  <li key={o.id}><Link to="/offres">
                    <div><strong>{o.title}</strong><small>{[o.company ?? 'Entreprise confidentielle', o.city, o.contract].filter(Boolean).join(' · ')}</small></div>
                    {o.match && <b>{o.match.score} %</b>}
                  </Link></li>
                ))}
              </ul>
              <Link className="home-more" to="/offres">Voir toutes les offres <ArrowRight size={16} /></Link>
            </>
          ) : <p className="muted">Aucune nouvelle offre pour le moment.</p>}
        </section>
        <section className="dash-card">
          <h2>Mes dernières candidatures</h2>
          {data.applications.length ? (
            <ul className="home-track">
              {data.applications.slice(0, 4).map((a) => (
                <li key={a.id}>
                  <div><strong>{a.title}</strong><span className={`badge ${a.status}`}>{applicationLabels[a.status]}</span></div>
                  {a.status !== 'refusee' && <span className="home-steps" aria-hidden="true">{steps.map((s, i) => <i key={s} className={i <= steps.indexOf(a.status) ? 'on' : ''} />)}</span>}
                  <small>Envoyée le {new Date(a.createdAt).toLocaleDateString('fr-FR')}</small>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Vous n’avez pas encore postulé.</p>}
        </section>
      </div>
    </>
  )
}

type Overview = { needs: { id: number; title: string; status: string; toReview: number; pipeline: Record<string, number> }[]; interviews: Interview[] }
const needLabels: Record<string, string> = { a_valider: 'En cours de validation', brouillon: 'En préparation', publiee: 'En ligne', fermee: 'Terminé' }

export function CompanyHome({ me, add }: { me: Me; add: () => void }) {
  const [data, setData] = useState<Overview | undefined>(() => seen.get('entreprise:' + me.email) as Overview | undefined)
  const [error, setError] = useState('')
  useEffect(() => { api<Overview>('/me/company/overview').then((d) => { seen.set('entreprise:' + me.email, d); setData(d) }, (e: Error) => setError(e.message)) }, [me.email])
  if (!data) return error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>

  const total = (status?: string) => data.needs.reduce((n, x) => n + (status ? x.pipeline[status] ?? 0 : Object.values(x.pipeline).reduce((a, b) => a + b, 0)), 0)
  const waiting = data.needs.filter((x) => x.status === 'a_valider').length
  const todo = [
    ...data.needs.filter((x) => x.toReview > 0).map((x) => ({ icon: Users, to: `/entreprise/besoin/${x.id}`, text: <><strong>{x.toReview} {x.toReview > 1 ? 'profils présélectionnés' : 'profil présélectionné'}</strong> {x.toReview > 1 ? 'attendent' : 'attend'} votre avis : {x.title}</> })),
    ...(waiting ? [{ icon: ClipboardList, to: '/entreprise?onglet=besoins', text: <><strong>{waiting} {waiting > 1 ? 'besoins' : 'besoin'}</strong> en cours de validation par notre équipe.</> }] : []),
    ...(!me.avatar ? [{ icon: UserRound, to: '/espace', text: <><strong>Ajouter votre logo</strong>.</> }] : []),
    ...(!me.twofa ? [{ icon: CheckCircle2, to: '/espace', text: <><strong>Protéger votre compte</strong> avec la double authentification.</> }] : []),
  ]
  return (
    <div className="home">
      <div className="toolbar"><button className="btn" onClick={add}>Déposer un besoin <ArrowRight size={18} /></button></div>
      <Tiles items={[
        { icon: Briefcase, value: data.needs.filter((x) => x.status === 'publiee').length, label: 'Recrutements en ligne', to: '/entreprise?onglet=besoins' },
        { icon: Send, value: total(), label: 'Candidatures reçues', to: '/entreprise?onglet=besoins' },
        { icon: CalendarDays, value: total('entretien'), label: 'Candidats en entretien', to: '/entreprise?onglet=besoins' },
        { icon: CheckCircle2, value: total('retenue'), label: 'Candidats retenus', to: '/entreprise?onglet=besoins' },
      ]} />
      <div className="dash-grid">
        <section className="dash-card"><h2>À faire</h2><Todo items={todo} done="Rien n’attend de réponse de votre part." /></section>
        <section className="dash-card">
          <h2>Prochains entretiens</h2>
          {data.interviews.length ? (
            <ul className="home-dates">
              {data.interviews.map((i) => <li key={i.id}><span><CalendarDays size={18} /></span><div><strong>{when(i.at)}</strong><small>{i.title}</small></div></li>)}
            </ul>
          ) : <p className="muted">Aucun entretien prévu pour le moment.</p>}
        </section>
        <section className="dash-card">
          <h2>Suivi de vos recrutements</h2>
          {data.needs.length ? (
            <ul className="home-track">
              {data.needs.slice(0, 6).map((x) => (
                <li key={x.id}>
                  <div><Link to={`/entreprise/besoin/${x.id}`}><strong>{x.title}</strong></Link><span className={`badge ${x.status}`}>{needLabels[x.status]}</span></div>
                  <dl className="home-funnel">
                    {(['recue', 'entretien', 'retenue', 'refusee'] as const).map((s) => <div key={s}><dt>{applicationLabels[s]}</dt><dd>{x.pipeline[s] ?? 0}</dd></div>)}
                  </dl>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Déposez votre premier besoin : son suivi s’affichera ici.</p>}
        </section>
        <section className="dash-card home-contact">
          <h2>Votre cabinet</h2>
          <p>Une question sur un recrutement ? Un consultant RH EXPERT vous répond.</p>
          <a className="btn" href={contact.tel}><Phone size={18} /> {contact.phone}</a>
          <Link className="btn btn-outline" to="/contact">Nous écrire</Link>
        </section>
      </div>
    </div>
  )
}
