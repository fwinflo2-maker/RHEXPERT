import { Award, Check, Cpu, Eye, Flag, Scale, Star, Target, Users } from 'lucide-react'
import { Cta, PageHead, Sectors } from '../components'
import { sectors } from '../data'

const values = [
  [Award, 'Compétence', 'Garantir un haut niveau d’expertise à chaque étape du processus RH.'],
  [Scale, 'Respect des normes', 'Assurer une gestion conforme, transparente et responsable.'],
  [Star, 'Excellence', 'Placer la qualité au cœur de chaque prestation.'],
  [Cpu, 'Innovation', 'Intégrer les outils technologiques les plus récents pour une meilleure efficacité.'],
  [Users, 'Harmonie humaine', 'Mettre la bonne personne au bon poste.'],
] as const

const pillars = [
  [Flag, 'Mission', 'Développer et piloter la stratégie ressources humaines de nos clients, en leur offrant des solutions sur mesure qui allient expertise, technologie et accompagnement humain.'],
  [Eye, 'Vision et positionnement', 'Un partenaire stratégique des entreprises et un accélérateur d’employabilité pour les jeunes talents. Par une approche moderne, digitale et orientée résultats, nous faisons du capital humain le premier moteur de croissance des organisations.'],
  [Target, 'Cibles principales', 'Les grandes entreprises et PME, ainsi que les jeunes diplômés et talents émergents.'],
] as const

const approach = [
  ['Écouter', 'Comprendre votre organisation, votre culture et le poste réel, au-delà de la fiche de poste.'],
  ['Évaluer', 'Mesurer les compétences techniques et les qualités humaines avec les mêmes critères pour tous.'],
  ['Présenter', 'Vous soumettre une sélection courte et argumentée, avec les résultats de chaque candidat.'],
  ['Accompagner', 'Suivre l’intégration et rester votre interlocuteur après l’embauche.'],
]

const reasons = [
  'Une connaissance fine du marché de l’emploi congolais',
  'Une évaluation qui compte autant le savoir-être que le savoir-faire',
  'Des outils numériques utilisables depuis un simple téléphone',
  'Un dossier de préférence nationale pour chaque recrutement',
  'Des données de candidats protégées, partagées uniquement avec leur accord',
]

export default function About() {
  return (
    <>
      <PageHead title="À propos" lead="L’humain au cœur de la performance." />
      <section className="section">
        <div className="wrap split">
          <div>
            <h2>Qui sommes-nous ?</h2>
            <p>Créé en 2025, <strong>RH EXPERT est un cabinet de recrutement, de formation et d’externalisation des ressources humaines.</strong> Nous accompagnons les entreprises dans la mise en place de stratégies RH performantes et durables, tout en aidant les talents à trouver leur juste place au sein des organisations.</p>
            <p>Au-delà des compétences techniques (hard skills), RH EXPERT valorise les <strong className="blue">qualités humaines et relationnelles (soft skills)</strong> qui garantissent l’harmonie, la productivité et la cohésion dans le milieu professionnel.</p>
            <blockquote>« Valoriser les talents, accompagner la performance. »</blockquote>
          </div>
          <div className="photo"><img src="/images/equipe.webp" alt="Une équipe réunie autour d’un ordinateur portable" /></div>
        </div>
      </section>
      <section className="section soft">
        <div className="wrap">
          <h2>Vision de marque</h2>
          <div className="grid grid-3">
            {pillars.map(([Icon, title, text]) => (
              <div key={title} className="pillar">
                <span className="pillar-icon"><Icon /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <h2>Nos valeurs fondamentales</h2>
          <div className="grid grid-3">
            {values.map(([Icon, title, text]) => (
              <div key={title} className="card">
                <span className="icon"><Icon /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section navy">
        <div className="wrap">
          <h2>Notre approche</h2>
          <ol className="timeline">
            {approach.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </div>
      </section>
      <section className="section">
        <div className="wrap split">
          <div className="photo"><img src="/images/recrutement.webp" alt="Des professionnels travaillant ensemble sur un ordinateur portable" loading="lazy" /></div>
          <div>
            <h2>Pourquoi choisir RH EXPERT ?</h2>
            <ul className="checks">{reasons.map((r) => <li key={r}><Check size={18} /> {r}</li>)}</ul>
          </div>
        </div>
      </section>
      <Sectors list={sectors} />
      <Cta />
    </>
  )
}
