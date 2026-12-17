import { Link } from 'react-router-dom'
import { ArrowRight, BadgeCheck, Check, ClipboardList, Gauge, MapPin, QrCode, ShieldCheck, Timer, UserPlus } from 'lucide-react'
import { Cta, Faq, NationalBand, Sectors } from '../components'
import { candidateFaq, companyFaq, sectors, services } from '../data'

const candidateSteps = [
  ['Créez votre compte', 'Gratuit, en quelques minutes. Remplissez votre profil et déposez votre CV.'],
  ['Découvrez votre score', 'Chaque offre affiche votre compatibilité, expliquée point par point.'],
  ['Postulez en un clic', 'Votre profil et votre CV partent directement au recruteur.'],
  ['Suivez vos candidatures', 'Reçue, entretien, retenue : vous savez toujours où vous en êtes.'],
]

const companySteps = [
  ['Décrivez votre besoin', 'En 5 minutes en ligne, ou directement avec un consultant.'],
  ['Nous cherchons', 'Les profils de notre vivier sont classés par compatibilité avec le poste.'],
  ['Nous évaluons', 'Tests en ligne chronométrés et surveillés, puis entretiens.'],
  ['Vous choisissez', 'Vous rencontrez une sélection courte de candidats vérifiés.'],
]

const platform = [
  [Gauge, 'Score de compatibilité', 'Chaque candidat voit en quoi il correspond à une offre, et ce qui lui manque.'],
  [QrCode, 'Passeport Emploi', 'Une page de profil partageable sur WhatsApp, avec QR code.'],
  [Timer, 'Tests de recrutement', 'Chronométrés, en ligne, avec un mode antifraude.'],
  [ShieldCheck, 'Données protégées', 'Le profil n’est présenté à une entreprise qu’avec l’accord du candidat.'],
] as const

export default function Home() {
  return (
    <>
      <section className="hero">
        <img src="/images/hero.webp" alt="Trois jeunes professionnels souriants en salle de réunion" fetchPriority="high" />
        <div className="wrap hero-in">
          <div className="hero-text">
            <h1>Valoriser les talents, accompagner la performance</h1>
            <p>Cabinet de recrutement, de formation et d’externalisation des ressources humaines, au service des talents et des entreprises partout au Congo. De Brazzaville à Pointe-Noire, et jusque dans chaque département.</p>
            <div className="actions">
              <Link className="btn" to="/inscription"><UserPlus size={19} /> Déposer mon CV</Link>
              <Link className="btn btn-light" to="/entreprise">Je recrute</Link>
            </div>
            <ul className="hero-trust">
              <li><Check size={17} /> Inscription gratuite</li>
              <li><Check size={17} /> Hard skills et soft skills</li>
              <li><MapPin size={17} /> Partout au Congo</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="section soft">
        <div className="wrap">
          <h2>Nos services</h2>
          <p className="section-lead">Quatre métiers complémentaires, pour couvrir toute la vie de vos ressources humaines.</p>
          <div className="grid grid-4">
            {services.map(({ id, icon: Icon, title, short }) => (
              <Link key={id} to={`/services#${id}`} className="card">
                <span className="icon"><Icon /></span>
                <h3>{title}</h3>
                <p>{short}</p>
                <span className="more">En savoir plus <ArrowRight size={16} /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div className="photo"><img src="/images/equipe.webp" alt="Une équipe réunie autour d’un ordinateur portable" loading="lazy" /></div>
          <div>
            <h2>L’humain au cœur de la performance</h2>
            <p>Nous accompagnons les entreprises dans la mise en place de stratégies RH performantes et durables, tout en aidant les talents à trouver leur juste place au sein des organisations.</p>
            <p>Au-delà des compétences techniques (<em>hard skills</em>), RH EXPERT valorise les qualités humaines et relationnelles (<em>soft skills</em>) qui garantissent l’harmonie, la productivité et la cohésion.</p>
            <blockquote>« The right man in the right place » : la bonne personne au bon poste.</blockquote>
            <Link className="btn" to="/a-propos">Découvrir le cabinet</Link>
          </div>
        </div>
      </section>

      <section className="section soft">
        <div className="wrap">
          <p className="kicker">Candidats</p>
          <h2>Trouvez votre emploi en 4 étapes</h2>
          <ol className="timeline">
            {candidateSteps.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
          <div className="actions">
            <Link className="btn" to="/inscription">Créer mon compte gratuit</Link>
            <Link className="btn btn-outline" to="/offres">Voir les offres</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <p className="kicker">Entreprises</p>
          <h2>Recrutez la bonne personne, sans perdre de temps</h2>
          <ol className="timeline">
            {companySteps.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
          <div className="actions">
            <Link className="btn" to="/entreprise"><ClipboardList size={19} /> Déposer un besoin</Link>
            <Link className="btn btn-outline" to="/services#recrutement">Notre méthode</Link>
          </div>
        </div>
      </section>

      <NationalBand />

      <section className="section">
        <div className="wrap">
          <h2>Une plateforme pensée pour le Congo</h2>
          <p className="section-lead">Le savoir-faire d’un cabinet, appuyé par des outils numériques simples, utilisables depuis un téléphone.</p>
          <div className="grid grid-4">
            {platform.map(([Icon, t, d]) => (
              <div key={t} className="feature"><Icon size={28} /><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <Sectors list={sectors} />

      <section className="section navy">
        <div className="wrap">
          <h2>À qui nous nous adressons</h2>
          <div className="grid grid-2">
            <div className="audience">
              <h3>Grandes entreprises et PME</h3>
              <p>Gestion, développement et fidélisation de vos ressources humaines.</p>
              <Link className="btn" to="/services">Voir nos solutions</Link>
            </div>
            <div className="audience">
              <h3>Jeunes diplômés et talents émergents</h3>
              <p>Orientation, insertion professionnelle et développement de carrière.</p>
              <Link className="btn" to="/inscription"><BadgeCheck size={19} /> Déposer mon CV</Link>
            </div>
          </div>
        </div>
      </section>

      <Faq items={[...candidateFaq.slice(0, 3), ...companyFaq.slice(0, 2)]} />
      <Cta />
    </>
  )
}
