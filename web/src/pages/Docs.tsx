import { useSearchParams } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { PageHead } from '../components'

type Section = { title: string; steps?: string[]; text?: string; code?: string }
const guides: Record<string, { label: string; intro: string; sections: Section[] }> = {
  candidats: {
    label: 'Candidats',
    intro: 'Trouver un emploi avec RH EXPERT, de l’inscription à l’entretien.',
    sections: [
      { title: 'Créer votre compte', steps: ['Ouvrez « Se connecter » puis « Créer un compte ».', 'Choisissez « Je cherche un emploi ».', 'Indiquez votre e-mail et un mot de passe de 8 caractères minimum.'] },
      { title: 'Compléter votre profil et déposer votre CV', steps: ['Dans « Mon profil », renseignez le poste recherché, la ville, le secteur, l’expérience et vos compétences.', 'Dans « Mon CV », déposez un fichier PDF ou Word (.docx) de 5 Mo au maximum.', 'Choisissez si vous acceptez d’être présenté aux entreprises.'] },
      { title: 'Postuler', steps: ['Ouvrez « Offres d’emploi ». Chaque offre affiche votre compatibilité.', 'Appuyez sur « Postuler ». Votre CV doit être déposé.', 'Suivez l’avancée dans « Mes candidatures » : reçue, entretien, retenue ou refusée.'] },
      { title: 'Passer un test de recrutement', text: 'Certaines offres demandent un test en ligne, chronométré. Restez sur la page du test : la quitter trois fois met fin au test.' },
      { title: 'Partager votre Passeport Emploi', text: 'Le Passeport Emploi est une page publique de votre profil, avec un QR code. Vous l’activez depuis le menu « Passeport Emploi ».' },
    ],
  },
  entreprises: {
    label: 'Entreprises',
    intro: 'Confier un recrutement à RH EXPERT et suivre son avancée.',
    sections: [
      { title: 'Ouvrir un compte entreprise', steps: ['À l’inscription, choisissez « Je recrute ».', 'Renseignez l’entreprise, la personne à contacter et un téléphone.'] },
      { title: 'Déposer un besoin', steps: ['Indiquez le poste, les missions et les compétences indispensables.', 'Le besoin part en validation chez RH EXPERT.', 'Une fois validé, il est publié auprès des candidats. Vous pouvez masquer le nom de l’entreprise.'] },
      { title: 'Choisir vos candidats', text: 'RH EXPERT vous envoie une présélection de 5 candidats au plus, sans nom ni coordonnées. Pour chacun, répondez « Je veux le rencontrer » ou déclinez. Le cabinet organise ensuite l’entretien.' },
    ],
  },
  equipe: {
    label: 'Équipe et propriétaire',
    intro: 'Travailler dans le back-office du cabinet.',
    sections: [
      { title: 'Au quotidien', steps: ['« Tableau de bord » liste ce qui attend une action.', '« Offres » sert à valider, publier ou fermer une offre.', '« Pipeline » et « Candidatures » font avancer les dossiers.', '« Agenda » regroupe entretiens, tâches et relances.'] },
      { title: 'Sur le terrain', text: '« Terrain » permet de saisir une entreprise et ses postes depuis un téléphone, même sans réseau. Les fiches se synchronisent au retour de la connexion.' },
      { title: 'Données collectées (propriétaire)', steps: ['L’onglet « Agents » règle la veille : offres de l’ACPE sans configuration, LinkedIn avec une clé Apify. La veille est limitée au Congo-Brazzaville.', '« Résultats » liste ce qui a été trouvé. « Intégrer » crée une offre en brouillon, une fiche entreprise ou une tâche « Contacter ».', '« Analyse » montre qui recrute, quels postes et dans quelles villes.'] },
      { title: 'Équipe (propriétaire)', text: 'L’onglet « Équipe » permet d’inviter un membre avec une invitation personnelle et de générer un lien de réinitialisation de mot de passe.' },
    ],
  },
  compte: {
    label: 'Compte et notifications',
    intro: 'Valable pour tous les utilisateurs.',
    sections: [
      { title: 'Changer votre mot de passe', steps: ['Ouvrez « Mot de passe et compte » dans le menu de votre espace.', 'Saisissez le mot de passe actuel puis le nouveau.', 'Vos autres appareils sont déconnectés automatiquement.'] },
      { title: 'Activer la double authentification', text: 'Dans la même page, activez la 2FA avec Google Authenticator ou une application équivalente. Conservez les codes de secours affichés à l’activation.' },
      { title: 'Recevoir les notifications', steps: ['Appuyez sur la clochette, en haut à droite de votre tableau de bord.', 'Appuyez sur « Recevoir les alertes sur cet appareil » et acceptez la demande du navigateur.', 'Un candidat est prévenu quand une offre correspond à son profil, une entreprise quand un profil correspond à son recrutement.'] },
      { title: 'Talia', text: 'Talia est la consultante IA de RH EXPERT. Elle sera disponible dès que son modèle de langage sera branché.' },
    ],
  },
  api: {
    label: 'API',
    intro: 'Utiliser les solutions RH EXPERT depuis votre site, votre logiciel ou votre application.',
    sections: [
      { title: 'Obtenir une clé', steps: ['Connectez-vous puis ouvrez « API » dans le menu de votre espace.', 'Donnez un nom à la clé et appuyez sur « Créer la clé ».', 'Copiez-la tout de suite : elle ne sera plus affichée. Gardez-la côté serveur, jamais dans une page web.'] },
      { title: 'Authentification et limites', text: 'Chaque requête porte l’en-tête Authorization: Bearer suivi de la clé. Les réponses sont en JSON. Limite : 120 requêtes par minute et par compte. Les erreurs ont la forme { "erreur": "…" } avec un code 400, 401, 403, 404, 413, 429 ou 500.' },
      { title: 'GET /api/v1/offres', text: 'Les offres publiées et encore ouvertes, 200 au maximum. Le nom de l’entreprise vaut null si elle a demandé la confidentialité.', code: `curl https://VOTRE-DOMAINE/api/v1/offres \\
  -H "Authorization: Bearer rhx_..."

{
  "offres": [{
    "id": 12, "title": "Comptable", "company": "Banque X",
    "city": "Brazzaville", "contract": "CDI", "sector": "Finance",
    "experience": "3 à 5 ans", "description": "...", "deadline": "2027-01-31"
  }]
}` },
      { title: 'GET /api/v1/offres/{id}', text: 'Une offre publiée. Répond 404 si elle n’existe pas ou n’est plus ouverte.' },
      { title: 'POST /api/v1/compatibilite', text: 'Le score de compatibilité (0 à 100) entre un profil et une offre, avec le détail des critères. Rien n’est enregistré.', code: `curl -X POST https://VOTRE-DOMAINE/api/v1/compatibilite \\
  -H "Authorization: Bearer rhx_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "profil": { "poste": "Comptable", "ville": "Brazzaville", "secteur": "Finance",
                "experience": "3 à 5 ans", "competences": "Sage, fiscalité" },
    "offre":  { "titre": "Comptable", "ville": "Brazzaville", "secteur": "Finance",
                "experience": "3 à 5 ans", "description": "Sage et fiscalité" }
  }'

{ "score": 100, "criteres": [{ "rempli": true, "detail": "Même ville : Brazzaville" }] }` },
      { title: 'GET /api/v1/besoins', text: 'Comptes entreprise uniquement. Vos besoins de recrutement et leur état : a_valider, brouillon, publiee ou fermee.' },
      { title: 'POST /api/v1/besoins', text: 'Comptes entreprise uniquement. Dépose un besoin, qui part en validation chez RH EXPERT avant publication. Obligatoires : titre, missions, competences. Facultatifs : ville, contrat, secteur, experience, confidentiel.', code: `curl -X POST https://VOTRE-DOMAINE/api/v1/besoins \\
  -H "Authorization: Bearer rhx_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "titre": "Logisticien",
    "missions": "Coordonner les livraisons entre Pointe-Noire et Brazzaville",
    "competences": ["Transit", "Excel"],
    "ville": "Pointe-Noire", "contrat": "CDI"
  }'

{ "id": 42, "status": "a_valider" }` },
      { title: 'Données personnelles', text: 'L’API ne donne accès à aucun candidat, CV ou profil. Pour un accès à des données RH dans le cadre d’un partenariat, contactez RH EXPERT.' },
    ],
  },
}

export default function Docs() {
  const [params, setParams] = useSearchParams()
  const key = params.get('guide') ?? ''
  const current = Object.hasOwn(guides, key) ? key : 'candidats'
  const guide = guides[current]
  return (
    <>
      <PageHead title="Documentation" lead="Comment utiliser l’application RH EXPERT et son API." />
      <section className="section">
        <div className="wrap docs">
          <nav aria-label="Guides">
            {Object.entries(guides).map(([k, g]) => (
              <button key={k} aria-current={k === current ? 'page' : undefined} onClick={() => setParams({ guide: k }, { replace: true })}>{g.label}</button>
            ))}
          </nav>
          <article>
            <p className="muted">{guide.intro}</p>
            {guide.sections.map((s) => (
              <section key={s.title}>
                <h2>{s.title}</h2>
                {s.text && <p>{s.text}</p>}
                {s.steps && <ol>{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>}
                {s.code && <pre><code>{s.code.replaceAll('https://VOTRE-DOMAINE', location.origin)}</code></pre>}
              </section>
            ))}
            {current === 'api' && <p><Link className="btn" to="/developpeurs">Gérer mes clés API</Link></p>}
          </article>
        </div>
      </section>
    </>
  )
}
