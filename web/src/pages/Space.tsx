import Settings from './Settings'
import { CandidateHome } from './Dashboards'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Download, FileText, Trash2, Upload } from 'lucide-react'
import { api, json, useAuth, type Me } from '../auth'
import { applicationLabels } from '../status'
import Analysis from './Analysis'
import { PassportPanel } from './Passport'

type Application = { id: number; status: string; createdAt: number; title: string; company: string | null }

function Applications() {
  const [list, setList] = useState<Application[]>()
  const [tests, setTests] = useState<{ applicationId: number; state: string; duration: number; count: number }[]>([])
  useEffect(() => {
    api<typeof tests>('/me/tests').then(setTests, () => {})
  }, [])
  const [error, setError] = useState('')
  useEffect(() => {
    api<Application[]>('/me/applications').then(setList, (e: Error) => setError(e.message))
  }, [])
  return (
    <div className="panel">
      <h3>Mes candidatures</h3>
      {error ? <p className="alert" role="alert">{error}</p>
        : !list ? <p className="muted" aria-busy="true">Chargement…</p>
        : !list.length ? <p className="muted">Vous n’avez pas encore postulé. Vos candidatures apparaîtront ici.</p>
        : list.map((a) => {
          const t = tests.find((x) => x.applicationId === a.id)
          return (
          <div key={a.id} className="application-block">
          <div className="application">
            <div>
              <strong>{a.title}</strong>
              <small>{a.company ?? 'Entreprise confidentielle'}, le {new Date(a.createdAt).toLocaleDateString('fr-FR')}</small>
            </div>
            <span className={`badge ${a.status}`}>{applicationLabels[a.status]}</span>
          </div>
          {t?.state === 'done' ? <small className="muted">Test de recrutement terminé</small>
            : t && <Link className="btn" to={`/test/${a.id}`}>{t.state === 'running' ? 'Reprendre le test' : `Passer le test (${t.count} questions, ${t.duration} min)`}</Link>}
          </div>
          )
        })}
    </div>
  )
}

type Field = { name: string; label: string; options?: string[]; long?: boolean; hint?: string; type?: string; note?: string }

const fields: Field[] = [
  { name: 'firstName', label: 'Prénom' },
  { name: 'lastName', label: 'Nom' },
  { name: 'phone', label: 'Téléphone', type: 'tel', hint: '+242 …' },
  { name: 'city', label: 'Ville', hint: 'Brazzaville, Pointe-Noire…' },
  { name: 'nationality', label: 'Nationalité (facultatif)', options: ['Congolaise', 'Autre', 'Je préfère ne pas répondre'], note: 'Ne change pas votre score. Peut figurer, sans votre nom, dans les dossiers de préférence nationale remis aux employeurs et à l’ACPE.' },
  { name: 'jobTitle', label: 'Poste recherché', hint: 'Comptable, commercial…' },
  { name: 'sector', label: 'Secteur d’activité', hint: 'Banque, BTP, pétrole…' },
  { name: 'education', label: 'Niveau d’études', options: ['Sans diplôme', 'BEPC', 'Baccalauréat', 'Bac +2', 'Licence', 'Master', 'Doctorat'] },
  { name: 'experience', label: 'Expérience', options: ['Première expérience', '1 à 2 ans', '3 à 5 ans', '6 à 10 ans', 'Plus de 10 ans'] },
  { name: 'availability', label: 'Disponibilité', options: ['Immédiate', 'Sous 1 mois', 'Sous 3 mois', 'En poste, à l’écoute'] },
  { name: 'share', label: 'Être présenté aux entreprises', options: ['Oui', 'Non'], note: 'Si oui, les entreprises chez qui vous postulez (et Talia, notre consultante IA) verront votre parcours, vos compétences et vos résultats, sans votre nom, votre e-mail, votre téléphone ni votre CV.' },
  { name: 'skills', label: 'Compétences clés', hint: 'Excel, négociation, anglais…' },
  { name: 'about', label: 'Présentez-vous en quelques lignes', long: true },
]

export default function Space() {
  const { me, loading } = useAuth()
  if (loading) return <div className="section wrap" aria-busy="true">Chargement…</div>
  if (!me) return <Navigate to="/connexion" replace />
  if (me.admin) return <Navigate to="/admin" replace />
  return me.company ? <CompanyAccount me={me} /> : <Dashboard me={me} />
}

function CompanyAccount({ me }: { me: Me }) {
  return (
    <>
      <header className="office-head">
        <div>
          <p>Espace entreprise</p>
          <h1>Paramètres</h1>
          <span className="shell-lead">Votre image, votre sécurité et vos accès.</span>
        </div>
      </header>
      <div className="office-body"><Settings me={me} /></div>
    </>
  )
}

const titles: Record<string, [string, string]> = {
  candidatures: ['Mes candidatures', 'Suivez l’avancement de chacune de vos candidatures.'],
  profil: ['Mon profil', 'Plus votre profil est complet, mieux nous vous présentons.'],
  cv: ['Mon CV', 'Déposez votre CV une fois, il accompagne toutes vos candidatures.'],
  passeport: ['Passeport Emploi', 'Votre profil en une page, à partager sur WhatsApp.'],
  parametres: ['Paramètres', 'Votre photo, votre sécurité et vos accès.'],
}

function Dashboard({ me }: { me: Me }) {
  const { refresh } = useAuth()
  const [params] = useSearchParams()
  const asked = params.get('onglet') ?? ''
  const tab = asked in titles ? asked : ''
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string }>()
  const [cvMsg, setCvMsg] = useState<{ ok: boolean; text: string }>()
  const [busy, setBusy] = useState(false)
  const [formKey, setFormKey] = useState(0)

  const done = fields.filter((f) => me.profile[f.name]).length + (me.cv ? 1 : 0)
  const percent = Math.round((done / (fields.length + 1)) * 100)

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setProfileMsg(undefined)
    try {
      await api('/me/profile', json('PUT', Object.fromEntries(new FormData(e.currentTarget))))
      await refresh()
      setProfileMsg({ ok: true, text: 'Profil enregistré.' })
    } catch (err) {
      setProfileMsg({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) return setCvMsg({ ok: false, text: 'Ce fichier dépasse 5 Mo. Choisissez une version plus légère.' })
    setCvMsg({ ok: true, text: 'Envoi en cours…' })
    try {
      await api('/me/cv', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name) }, body: file })
      await refresh()
      setCvMsg({ ok: true, text: 'CV enregistré.' })
    } catch (err) {
      setCvMsg({ ok: false, text: (err as Error).message })
    }
  }

  async function removeCv() {
    if (!window.confirm(`Supprimer le CV « ${me.cv?.filename} » ?`)) return
    try {
      await api('/me/cv', { method: 'DELETE' })
      await refresh()
      setCvMsg({ ok: true, text: 'CV supprimé.' })
    } catch (err) {
      setCvMsg({ ok: false, text: (err as Error).message })
    }
  }

  return (
    <>
      <header className="office-head">
        <div>
          <p>Espace candidat</p>
          <h1>{tab ? titles[tab][0] : me.profile.firstName ? `Bonjour ${me.profile.firstName}` : 'Bonjour'}</h1>
          <span className="shell-lead">{tab ? titles[tab][1] : 'Voici où vous en êtes aujourd’hui.'}</span>
        </div>
      </header>
      <div className="office-body shell-body">
        <div className="shell-home" hidden={tab !== ''}>
          <div className="shell-progress">
            <div className="shell-ring" style={{ background: `conic-gradient(var(--cyan) ${percent * 3.6}deg, rgb(255 255 255 / .14) 0)` }}><span>{percent}<i>%</i></span></div>
            <div>
              <h2>{percent < 100 ? 'Complétez votre profil' : 'Votre profil est prêt'}</h2>
              <p>{percent < 100 ? 'Un profil complet avec CV remonte plus souvent dans les recherches de nos consultants.' : 'Il ne vous reste qu’à postuler aux offres qui vous correspondent.'}</p>
              <Link className="btn btn-light" to={percent < 100 ? (me.cv ? '/espace?onglet=profil' : '/espace?onglet=cv') : '/offres'}>{percent < 100 ? (me.cv ? 'Continuer mon profil' : 'Déposer mon CV') : 'Voir les offres'} <ArrowRight size={18} /></Link>
            </div>
          </div>
          {tab === '' && <CandidateHome me={me} />}
        </div>

        <div className="shell-narrow wide" hidden={tab !== 'profil'}>
          <form key={formKey} className="form panel" onSubmit={save}>
            <div className="fields">
              {fields.map((f) => (
                <label key={f.name} className={f.long ? 'full' : undefined}>
                  {f.label}
                  {f.options ? (
                    <select name={f.name} defaultValue={me.profile[f.name] ?? ''}>
                      <option value="">Choisir…</option>
                      {f.options.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : f.long ? (
                    <textarea name={f.name} rows={5} maxLength={2000} defaultValue={me.profile[f.name]} />
                  ) : (
                    <input name={f.name} type={f.type} maxLength={300} placeholder={f.hint} defaultValue={me.profile[f.name]} />
                  )}
                  {f.note && <small className="field-note">{f.note}</small>}
                </label>
              ))}
            </div>
            {profileMsg && <p className={profileMsg.ok ? 'notice' : 'alert'} role="status">{profileMsg.text}</p>}
            <div><button className="btn" disabled={busy}>Enregistrer mon profil</button></div>
          </form>
        </div>

        <div className="shell-narrow space-side" hidden={tab !== 'cv'}>
          <div className="panel">
            {me.cv ? (
              <div className="cv-file">
                <FileText />
                <div>
                  <strong>{me.cv.filename}</strong>
                  <small>{Math.max(1, Math.round(me.cv.size / 1024))} Ko, déposé le {new Date(me.cv.uploadedAt).toLocaleDateString('fr-FR')}</small>
                </div>
              </div>
            ) : <p className="muted">PDF ou Word (.docx), 5 Mo maximum.</p>}
            <label className="btn file-btn">
              <Upload size={19} /> {me.cv ? 'Remplacer mon CV' : 'Déposer mon CV'}
              <input type="file" accept=".pdf,.docx" onChange={upload} />
            </label>
            {me.cv && (
              <>
                <a className="btn btn-outline" href="/api/me/cv" download><Download size={19} /> Télécharger</a>
                <button type="button" className="btn btn-outline" onClick={removeCv}><Trash2 size={19} /> Supprimer le CV</button>
              </>
            )}
            {cvMsg && <p className={cvMsg.ok ? 'notice' : 'alert'} role="status">{cvMsg.text}</p>}
          </div>
          <Analysis key={me.cv?.uploadedAt ?? 0} me={me} onProfileFilled={() => setFormKey((k) => k + 1)} />
        </div>

        <div className="shell-narrow space-side" hidden={tab !== 'candidatures'}>
          <Applications />
        </div>

        <div className="shell-narrow space-side" hidden={tab !== 'passeport'}>
          <PassportPanel me={me} />
        </div>

        {tab === 'parametres' && <Settings me={me} />}
      </div>
    </>
  )
}
