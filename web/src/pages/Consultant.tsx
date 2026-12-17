import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, Bot, MessageCircle, UserRound } from 'lucide-react'
import { openAssistant } from '../Assistant'
import { api, useAuth } from '../auth'
import { contact } from '../data'
import { PageHead } from '../components'
import { CompanyShortlist } from '../CompanyShortlist'

type Candidate = {
  code: string; jobTitle: string; city: string; education: string; experience: string; availability: string; skills: string
  score: number | null; test: { correct: number; total: number } | null
}
type Data = { title: string; status: string; available: boolean; candidates: Candidate[] }

export default function Consultant() {
  const { id } = useParams()
  const { me, loading } = useAuth()
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const signedIn = Boolean(me)

  useEffect(() => {
    if (signedIn) api<Data>(`/me/company/needs/${id}/consultant`).then(setData, (e: Error) => setError(e.message))
  }, [signedIn, id])

  if (loading) return <div className="section wrap" aria-busy="true">Chargement…</div>
  if (!me) return <Navigate to="/connexion" replace />
  if (!data) return <div className="section wrap">{error ? <p className="alert" role="alert">{error}</p> : <p aria-busy="true">Chargement…</p>}</div>

  const whatsapp = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(`Bonjour RH EXPERT, je souhaite parler à un consultant au sujet de mon recrutement « ${data.title} ».`)}`

  return (
    <>
      <PageHead title={data.title} lead="Vos meilleurs candidats, avec deux consultants pour vous aider à choisir." />
      <section className="section soft">
        <div className="wrap medium consult">
          <Link className="dossier-back" to="/entreprise"><ArrowLeft size={18} /> Retour à mes besoins</Link>

          {id && <CompanyShortlist needId={id} />}

          <h2>Tous les candidats</h2>
          {data.candidates.length ? (
            <div className="list">
              {data.candidates.map((c) => (
                <article key={c.code} className="item">
                  <div className="item-head">
                    <h3>{c.code}{c.jobTitle && ` · ${c.jobTitle}`}</h3>
                    <span className="badge">{c.score === null ? 'Profil incomplet' : `Compatible à ${c.score} %`}</span>
                  </div>
                  <div className="tags">
                    {[c.city, c.education, c.experience, c.availability, c.test && `Test : ${c.test.correct} / ${c.test.total}`].filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}
                  </div>
                  {c.skills && <p>{c.skills}</p>}
                </article>
              ))}
            </div>
          ) : (
            <p className="empty">{['publiee', 'fermee'].includes(data.status) ? 'Aucun candidat à vous présenter pour l’instant. Ils apparaîtront ici dès que des candidats ayant accepté d’être présentés postuleront.' : 'Notre équipe valide d’abord votre besoin. Les candidats apparaîtront ici une fois l’offre en ligne.'}</p>
          )}

          <div className="consult-grid">
            <div className="panel consult-ai">
              <h3><Bot size={22} /> Talia, consultante IA {!data.available && <span className="badge">Bientôt</span>}</h3>
              <p className="muted">Il vous présente les meilleurs profils, les compare, prépare vos entretiens et peut déposer un nouveau besoin pour vous, à toute heure.{!data.available && ' Il sera activé prochainement.'}</p>
              {data.available && <button className="btn" onClick={openAssistant}><Bot size={19} /> Parler à Talia</button>}
            </div>

            <div className="panel consult-human">
              <h3><UserRound size={22} /> Consultant RH EXPERT</h3>
              <p className="muted">Pour rencontrer un candidat, négocier ou parler d’un cas particulier, un consultant du cabinet s’occupe de vous.</p>
              <a className="btn" target="_blank" rel="noreferrer" href={whatsapp}><MessageCircle size={19} /> Parler à un consultant</a>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
