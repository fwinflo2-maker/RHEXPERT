import { Link } from 'react-router-dom'
import { PageHead } from '../components'
import { contact } from '../data'

type Doc = { title: string; lead: string; sections: [string, string[]][] }
const who = `RH EXPERT, cabinet de conseil et de recrutement, ${contact.address}, ${contact.office}, ${contact.city}. Téléphone : ${contact.phone}. E-mail : ${contact.email}.`

const docs: Record<'confidentialite' | 'conditions' | 'mentions', Doc> = {
  confidentialite: {
    title: 'Politique de confidentialité',
    lead: 'Quelles données nous conservons, pourquoi, et comment vous gardez la main.',
    sections: [
      ['Qui est responsable de vos données', [who, 'Le traitement est encadré par la loi n° 29-2019 du 10 octobre 2019 portant protection des données à caractère personnel en République du Congo.']],
      ['Les données que nous conservons', ['Compte : adresse e-mail, mot de passe (enregistré sous une forme chiffrée irréversible), photo de profil si vous en ajoutez une.', 'Candidats : profil, CV, candidatures, réponses et résultats aux tests de recrutement (y compris le nombre de sorties de la page pendant un test), entretiens, notes de suivi de nos consultants.', 'Entreprises : fiche de l’entreprise, personne à contacter, besoins de recrutement, avis sur les profils présentés.']],
      ['Pourquoi', ['Vous proposer des offres ou des candidats, évaluer une candidature, organiser les entretiens, suivre une embauche, préparer les dossiers de recrutement demandés par la réglementation, et sécuriser les comptes.', 'Nous ne vendons pas vos données.']],
      ['Qui peut les voir', ['L’équipe RH EXPERT habilitée.', 'Une entreprise ne voit le profil d’un candidat que si ce candidat a accepté d’être présenté, et alors sans son nom, ses coordonnées ni son CV. Les dossiers de préférence nationale remis aux employeurs ou à l’ACPE peuvent contenir des informations de profil sans le nom.', 'Le Passeport Emploi est une page publique : elle n’existe que si vous l’activez, et vous pouvez la désactiver à tout moment.']],
      ['Intelligence artificielle', ['Des fonctions du site (analyse de CV, recherche de profils, assistante Talia) peuvent faire appel à un modèle d’intelligence artificielle lorsqu’elles sont activées. Les contenus nécessaires à la demande lui sont alors transmis. Les décisions de recrutement restent prises par des personnes.', 'Le score de compatibilité est une aide au classement, calculée à partir de votre profil et de l’offre.']],
      ['Hébergement et cookies', ['Le site et ses données sont hébergés chez Hostinger, dont les serveurs peuvent se trouver hors du Congo.', 'Nous utilisons un seul cookie, nécessaire pour vous garder connecté. Il n’y a pas de cookie publicitaire.']],
      ['Combien de temps', ['Tant que votre compte est ouvert. Vous pouvez le supprimer vous-même dans « Paramètres » : votre profil, votre CV et vos candidatures sont alors effacés.']],
      ['Vos droits', ['Vous pouvez consulter, corriger ou faire effacer vos données, vous opposer à leur utilisation et retirer votre consentement.', `Écrivez à ${contact.email} ou appelez le ${contact.phone}. Vous pouvez aussi saisir l’autorité congolaise compétente en matière de protection des données personnelles.`]],
    ],
  },
  conditions: {
    title: 'Conditions d’utilisation',
    lead: 'Les règles d’utilisation de la plateforme RH EXPERT.',
    sections: [
      ['Objet', ['La plateforme met en relation des personnes qui cherchent un emploi et des entreprises qui recrutent, avec l’accompagnement de RH EXPERT.']],
      ['Gratuité pour les candidats', ['Créer un compte, déposer un CV, consulter les offres et postuler sont gratuits pour les candidats. Aucun membre de RH EXPERT n’est autorisé à vous demander de l’argent contre un emploi, un entretien ou un test. Signalez-nous toute demande de ce type.']],
      ['Votre compte', ['Vous fournissez des informations exactes et gardez votre mot de passe pour vous. Un compte est personnel. Nous pouvons suspendre un compte en cas de fraude, d’usurpation ou d’abus.']],
      ['Tests de recrutement', ['Les tests se passent seul, sans aide extérieure. Le temps et les sorties de la page sont enregistrés. Une tentative frauduleuse peut entraîner l’écartement de la candidature.']],
      ['Engagements des entreprises', ['Les offres déposées doivent être réelles, licites et sans discrimination. RH EXPERT les valide avant publication. Les profils présentés sont confidentiels et ne servent qu’au recrutement concerné. Les conditions financières des missions font l’objet d’un accord séparé.']],
      ['Aucune garantie d’embauche', ['RH EXPERT accompagne les candidats et les entreprises, mais ne garantit ni l’obtention d’un emploi ni le succès d’un recrutement. La décision d’embaucher appartient à l’employeur.']],
      ['Droit applicable', ['Les présentes conditions sont régies par le droit de la République du Congo.']],
    ],
  },
  mentions: {
    title: 'Mentions légales',
    lead: 'Qui édite et qui héberge ce site.',
    sections: [
      ['Éditeur du site', [who]],
      ['Hébergeur', ['Hostinger International Ltd., 61 Lordou Vironos Street, 6023 Larnaca, Chypre. www.hostinger.com']],
      ['Propriété intellectuelle', ['La marque, le logo et les contenus de ce site appartiennent à RH EXPERT ou sont utilisés avec autorisation. Les CV et contenus déposés restent la propriété de leurs auteurs.']],
      ['Contact', [`${contact.email} · ${contact.phone}`]],
    ],
  },
}

export default function Legal({ doc }: { doc: keyof typeof docs }) {
  const { title, lead, sections } = docs[doc]
  return (
    <>
      <PageHead title={title} lead={lead} />
      <section className="section">
        <div className="wrap medium legal">
          {sections.map(([h, paragraphs]) => (
            <div key={h}>
              <h2>{h}</h2>
              {paragraphs.map((p) => <p key={p}>{p}</p>)}
            </div>
          ))}
          <p className="legal-date">Dernière mise à jour : 17 décembre 2026</p>
          <p className="legal-links"><Link to="/confidentialite">Confidentialité</Link><Link to="/conditions">Conditions d’utilisation</Link><Link to="/mentions-legales">Mentions légales</Link></p>
        </div>
      </section>
    </>
  )
}
