# RH EXPERT

Plateforme de recrutement et de conseil RH pour le Congo-Brazzaville : un site vitrine, un espace candidat, un espace entreprise et un back-office pour le cabinet, dans une seule application.

**Démo en ligne :** https://relevant-rosybrown-finch-15.hostingersite.com

## Fonctionnalités

### Candidats
- Compte, profil et dépôt de CV (PDF ou Word)
- Offres d'emploi avec score de compatibilité
- Candidature et suivi : reçue, entretien, retenue, refusée
- Tests de recrutement en ligne, chronométrés
- Passeport Emploi : profil partageable par lien et QR code

### Entreprises
- Dépôt de besoins de recrutement, validés par le cabinet avant publication
- Offres confidentielles (nom de l'entreprise masqué)
- Présélection de candidats anonymisés

### Cabinet (back-office)
- Tableau de bord, pipeline, candidatures, agenda, CRM
- Saisie terrain depuis un téléphone, y compris hors ligne
- Gestion de l'équipe, facturation, pilotage
- **Données collectées** (propriétaire) : veille du marché de l'emploi au Congo-Brazzaville, via l'ACPE et, avec une clé Apify, LinkedIn

### Pour tous
- Notifications de correspondance (cloche du tableau de bord) et Web Push
- Changement de mot de passe et double authentification (2FA)
- Documentation intégrée sur `/documentation`
- **Talia**, consultante IA, activée dès qu'un modèle de langage est configuré

Un compte administrateur n'est pas un utilisateur : il n'a ni profil candidat, ni CV, ni candidature, ni Passeport Emploi.

## Stack

| Couche | Technologies |
| --- | --- |
| Interface | React 19, TypeScript, Vite, React Router, Motion |
| Serveur | Node.js 22, Express 5 (ESM) |
| Base de données | MySQL (`mysql2`) |
| Documents | `unpdf` (PDF), `mammoth` (Word) |
| IA | Toute API compatible OpenAI (`/chat/completions`) |

## Structure

```
web/
├── public/              fichiers statiques, service worker
├── server/              API Express
│   ├── index.js         point d'entrée, sert aussi l'interface compilée
│   ├── db.js            connexion MySQL et schéma
│   ├── assistant.js     Talia
│   ├── match.js         score de compatibilité
│   ├── veille.js        agents de collecte
│   ├── acpe.js          lecture des offres de l'ACPE
│   ├── notifications.js notifications et Web Push
│   └── publicapi.js     API publique v1
└── src/                 interface React
    ├── pages/           écrans
    └── App.tsx          routes
```

## Démarrage

Prérequis : Node.js 22 et une base MySQL.

```bash
git clone https://github.com/fwinflo2-maker/RHEXPERT.git
cd RHEXPERT/web
npm install
npm run build
```

Définissez les variables d'environnement (voir ci-dessous), puis lancez :

```bash
node server/index.js
```

Le serveur expose l'API sous `/api` et sert l'interface compilée. `npm run dev` lance uniquement l'interface avec Vite.

## Variables d'environnement

Elles sont lues dans l'environnement du processus. Ne les committez jamais.

| Variable | Requise | Rôle |
| --- | --- | --- |
| `DB_HOST` | non (`127.0.0.1`) | Hôte MySQL |
| `DB_PORT` | non (`3306`) | Port MySQL |
| `DB_USER` | oui | Utilisateur MySQL |
| `DB_PASSWORD` | oui | Mot de passe MySQL |
| `DB_NAME` | oui | Nom de la base |
| `ADMIN_CODE` | pour le back-office | Code d'équipe, à choisir long et aléatoire |
| `PORT` | non (`3000`) | Port HTTP |
| `PUBLIC_HOST` | non | Nom de domaine public, utilisé par les notifications |
| `AI_URL`, `AI_MODEL`, `AI_KEY` | non | Modèle de langage pour Talia et les fonctions IA |
| `AI_DAILY_LIMIT` | non (`100`) | Plafond quotidien des fonctions IA |
| `AI_CHAT_DAILY_LIMIT` | non (`500`) | Plafond quotidien global du chat Talia |
| `AI_CHAT_USER_LIMIT` | non (`60`) | Plafond quotidien du chat par utilisateur |
| `APIFY_TOKEN` | non | Clé Apify pour la veille LinkedIn (peut aussi être saisie dans le back-office) |
| `VEILLE_MONTHLY_MAX` | non (`3000`) | Plafond mensuel de la collecte |

## API publique

Créez une clé depuis l'entrée **API** du tableau de bord, puis envoyez-la dans l'en-tête `Authorization`.

```bash
curl https://relevant-rosybrown-finch-15.hostingersite.com/api/v1/offres \
  -H "Authorization: Bearer rhx_..."
```

| Méthode | Route | Description |
| --- | --- | --- |
| `GET` | `/api/v1/offres` | Offres publiées et ouvertes |
| `GET` | `/api/v1/offres/{id}` | Détail d'une offre |
| `POST` | `/api/v1/compatibilite` | Score de compatibilité entre un profil et une offre |
| `GET` | `/api/v1/besoins` | Besoins de l'entreprise (compte entreprise) |
| `POST` | `/api/v1/besoins` | Déposer un besoin, soumis à validation (compte entreprise) |

Limite : 120 requêtes par minute et par compte. L'API ne donne accès à aucun candidat ni CV. Exemples complets sur [`/documentation?guide=api`](https://relevant-rosybrown-finch-15.hostingersite.com/documentation?guide=api).

## Veille et données personnelles

- La collecte est limitée au Congo-Brazzaville.
- Rien n'est publié automatiquement : le propriétaire choisit ce qu'il intègre.
- Les profils collectés sont des données personnelles (loi n° 29-2019) et expirent au bout de 180 jours s'ils ne sont pas intégrés.
- Les conditions d'utilisation de LinkedIn interdisent le scraping. Activer cette source relève de la responsabilité de l'exploitant.

## Feuille de route

Voir [web/FEUILLE-DE-ROUTE.md](web/FEUILLE-DE-ROUTE.md). Une version Android est prévue.

## Licence

[MIT](LICENSE)
