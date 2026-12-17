import { Link } from 'react-router-dom'
import { Check, FileCheck2, Gauge, Timer, Users } from 'lucide-react'
import { Cta, Faq, NationalBand, PageHead, Sectors } from '../components'
import { companyFaq, sectors, services } from '../data'

const process = [
  ['Prise de besoin', 'Un échange pour cadrer le poste, séparer les indispensables des atouts et fixer le calendrier.'],
  ['Recherche', 'Diffusion de l’offre et recherche dans notre vivier de candidats, classés par compatibilité.'],
  ['Évaluation', 'Tests en ligne surveillés, entretiens structurés, même grille pour tous les candidats.'],
  ['Présentation et suivi', 'Une sélection courte et argumentée, puis un suivi pendant la période d’essai.'],
]

const tools = [
  [Gauge, 'Classement par compatibilité', 'Les profils sont comparés à votre besoin, critère par critère.'],
  [Timer, 'Tests en ligne', 'Chronométrés et surveillés, pour des résultats fiables.'],
  [Users, 'Consentement des candidats', 'Seuls les candidats qui l’acceptent vous sont présentés.'],
  [FileCheck2, 'Dossier imprimable', 'Toutes les étapes du recrutement réunies dans un rapport PDF.'],
] as const

export default function Services() {
  return (
    <>
      <PageHead title="Nos services" lead="Des solutions sur mesure qui allient expertise, technologie et accompagnement humain." />
      <section className="section">
        <div className="wrap grid grid-2">
          {services.map(({ id, icon: Icon, title, short, points }) => (
            <article key={id} id={id} className="card service">
              <span className="icon"><Icon /></span>
              <h2>{title}</h2>
              <p>{short}</p>
              <ul>
                {points.map((p) => <li key={p}><Check size={18} /> {p}</li>)}
              </ul>
              <Link className="more" to="/contact">Demander un devis</Link>
            </article>
          ))}
        </div>
      </section>
      <section className="section soft">
        <div className="wrap">
          <p className="kicker">Recrutement</p>
          <h2>Comment nous menons un recrutement</h2>
          <ol className="timeline">
            {process.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
          <div className="actions">
            <Link className="btn" to="/entreprise">Déposer un besoin en ligne</Link>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <h2>Des outils au service de nos consultants</h2>
          <div className="grid grid-4">
            {tools.map(([Icon, t, d]) => <div key={t} className="feature"><Icon size={28} /><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </div>
      </section>
      <NationalBand />
      <Sectors list={sectors} />
      <Faq title="Questions des entreprises" items={companyFaq} />
      <Cta />
    </>
  )
}
