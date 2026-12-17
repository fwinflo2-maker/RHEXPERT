import { GraduationCap, Handshake, Lightbulb, UserSearch } from 'lucide-react'

export const contact = {
  phone: '+242 06 620 9277',
  tel: 'tel:+242066209277',
  whatsapp: '242066209277',
  email: 'office@rhexpert.com',
  address: '35 av. des Trois Martyrs, Plateau des 15 ans',
  office: 'Bureau 1, 1er étage',
  city: 'Brazzaville, République du Congo',
}

export const services = [
  {
    id: 'recrutement',
    icon: UserSearch,
    title: 'Recrutement',
    short: 'Nous trouvons les meilleurs talents pour votre entreprise.',
    points: ['Définition du poste et du profil', 'Sourcing et présélection', 'Évaluation des hard skills et des soft skills', 'Accompagnement à l’intégration'],
  },
  {
    id: 'conseil',
    icon: Lightbulb,
    title: 'Conseil RH',
    short: 'Optimisez votre stratégie de ressources humaines.',
    points: ['Diagnostic de votre organisation RH', 'Stratégies RH performantes et durables', 'Gestion conforme aux normes', 'Fidélisation des collaborateurs'],
  },
  {
    id: 'formation',
    icon: GraduationCap,
    title: 'Formation',
    short: 'Développez les compétences de vos équipes.',
    points: ['Identification des besoins', 'Compétences techniques', 'Qualités humaines et relationnelles', 'Développement de carrière'],
  },
  {
    id: 'externalisation',
    icon: Handshake,
    title: 'Externalisation RH',
    short: 'Confiez-nous la gestion de vos ressources humaines.',
    points: ['Administration du personnel', 'Suivi des processus RH', 'Outils digitaux', 'Interlocuteur dédié'],
  },
]

export const sectors = ['Pétrole et gaz', 'Mines', 'BTP', 'Banque et assurance', 'Télécoms et numérique', 'Commerce et distribution', 'Transport et logistique', 'Agro-industrie et bois', 'Santé', 'Éducation et formation', 'Hôtellerie et restauration', 'ONG et organisations']

export const candidateFaq = [
  ['L’inscription est-elle payante ?', 'Non. Créer un compte, déposer son CV, consulter les offres et postuler sont gratuits pour les candidats.'],
  ['Qui voit mon CV ?', 'L’équipe RH EXPERT. Votre profil n’est présenté à une entreprise que si vous l’acceptez dans votre espace. Vos données sont traitées selon la loi congolaise n° 29-2019 sur la protection des données personnelles.'],
  ['Qu’est-ce que le score de compatibilité ?', 'Pour chaque offre, nous comparons votre profil aux attentes du poste : expérience, diplôme, compétences, ville. Le score est expliqué point par point, pour savoir où vous êtes fort et ce qui vous manque.'],
  ['Qu’est-ce que le Passeport Emploi ?', 'Une page publique qui résume votre profil, avec un QR code. Vous la partagez sur WhatsApp ou l’imprimez sur votre CV.'],
  ['Je n’ai pas encore d’expérience, puis-je m’inscrire ?', 'Oui. Les jeunes diplômés font partie de notre public prioritaire : nous les aidons à valoriser leurs stages, leurs projets et leurs qualités humaines.'],
] as const

export const companyFaq = [
  ['Combien de temps faut-il pour décrire un besoin ?', 'Environ 5 minutes, en ligne et étape par étape. Un consultant vous rappelle ensuite pour préciser le poste.'],
  ['Pouvons-nous recruter de façon confidentielle ?', 'Oui. Cochez « recrutement confidentiel » : le nom de votre entreprise n’est pas montré aux candidats.'],
  ['Comment les candidats sont-ils évalués ?', 'Nous classons les profils par compatibilité avec votre besoin, puis nous leur faisons passer des tests en ligne chronométrés et surveillés, avant les entretiens.'],
  ['Pouvez-vous nous aider pour la préférence nationale ?', 'Oui. Pour chaque recrutement, nous préparons un dossier qui retrace l’annonce, les candidats congolais évalués et leurs résultats. C’est la pièce qui vous aide à démontrer vos démarches.'],
  ['Travaillez-vous hors de Brazzaville ?', 'Oui. Nos services s’adressent aux entreprises de tout le Congo, à Pointe-Noire comme dans les autres villes.'],
] as const
