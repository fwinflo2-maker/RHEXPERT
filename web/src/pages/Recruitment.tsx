import { Link } from 'react-router-dom'
import { Bell, Check, Gauge, Mail, MessageCircle, QrCode, Timer } from 'lucide-react'
import { Faq, PageHead } from '../components'
import { candidateFaq, contact } from '../data'

const steps = [
  ['Créez votre compte', 'Remplissez votre profil et déposez votre CV.'],
  ['Échange avec un consultant', 'Nous faisons le point sur votre parcours, vos compétences et votre projet.'],
  ['Évaluation', 'Nous regardons vos hard skills autant que vos soft skills.'],
  ['Mise en relation', 'Nous vous présentons aux entreprises dont le besoin correspond à votre profil.'],
]

const perks = [
  [Gauge, 'Votre score sur chaque offre', 'Vous savez tout de suite si le poste vous correspond, et pourquoi.'],
  [QrCode, 'Votre Passeport Emploi', 'Une page de profil avec QR code, à partager sur WhatsApp.'],
  [Timer, 'Des tests pour vous démarquer', 'Montrez vos compétences, pas seulement votre diplôme.'],
  [Bell, 'Un suivi transparent', 'Reçue, entretien, retenue ou refusée : vous êtes informé.'],
] as const

const tips = [
  'Un titre clair en haut du CV : le poste que vous visez',
  'Vos expériences les plus récentes d’abord, avec des résultats concrets',
  'Vos stages, projets et engagements associatifs si vous débutez',
  'Un numéro de téléphone et un e-mail que vous consultez tous les jours',
  'Deux pages au maximum, en PDF ou Word',
]

const message = encodeURIComponent('Bonjour RH EXPERT, je souhaite déposer ma candidature. Je vous joins mon CV.')

export default function Recruitment() {
  return (
    <>
      <PageHead title="Recrutement" lead="Nous aidons les talents à trouver leur juste place au sein des organisations." />
      <section className="section">
        <div className="wrap split">
          <div>
            <h2>Vous cherchez un emploi ?</h2>
            <ol className="steps">
              {steps.map(([t, d]) => (
                <li key={t}><div><h3>{t}</h3><p>{d}</p></div></li>
              ))}
            </ol>
            <div className="actions">
              <Link className="btn" to="/inscription">Créer mon compte</Link>
              <a className="btn btn-outline" href={`https://wa.me/${contact.whatsapp}?text=${message}`} target="_blank" rel="noreferrer"><MessageCircle size={20} /> Postuler par WhatsApp</a>
              <a className="btn btn-outline" href={`mailto:${contact.email}?subject=Candidature&body=${message}`}><Mail size={20} /> Postuler par e-mail</a>
            </div>
          </div>
          <div className="photo"><img src="/images/recrutement.webp" alt="Des professionnels travaillant ensemble sur un ordinateur portable" /></div>
        </div>
      </section>
      <section className="section soft">
        <div className="wrap">
          <h2>Ce que votre compte vous apporte</h2>
          <p className="section-lead">Gratuit pour les candidats, utilisable depuis un téléphone.</p>
          <div className="grid grid-4">
            {perks.map(([Icon, t, d]) => <div key={t} className="feature"><Icon size={28} /><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap medium">
          <h2>Nos conseils pour un CV qui retient l’attention</h2>
          <ul className="checks">{tips.map((t) => <li key={t}><Check size={18} /> {t}</li>)}</ul>
          <blockquote>Les recruteurs regardent aussi votre attitude : ponctualité, écoute, esprit d’équipe. Préparez des exemples concrets pour l’entretien.</blockquote>
        </div>
      </section>
      <Faq title="Questions des candidats" items={candidateFaq} />
      <section className="section">
        <div className="wrap">
          <div className="cta">
            <div>
              <h2>Vous recrutez ?</h2>
              <p>Décrivez-nous le poste, nous trouvons la bonne personne.</p>
            </div>
            <Link className="btn btn-light" to="/entreprise">Confier un recrutement</Link>
          </div>
        </div>
      </section>
    </>
  )
}
