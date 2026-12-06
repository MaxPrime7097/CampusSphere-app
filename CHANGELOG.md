# Changelog

Toutes les évolutions notables de la plateforme **CampusSphere** (Campus, Sphera et Backend API) sont documentées ici.

Ce projet suit le format [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le [Versionnement Sémantique (SemVer)](https://semver.org/lang/fr/) (`MAJEUR.MINEUR.PATCH`).

> Pour incrémenter la version dans tout le monorepo :
> - `pnpm version:patch` (correctifs)
> - `pnpm version:minor` (nouvelles fonctionnalités)
> - `pnpm version:major` (changements majeurs / breaking)

---

## [Non publié]

---

## [2.1.0] - 2026-12-06

### Ajouté
- **Modale centralisée Aide, Feedback & Avis (Campus + Sphera)** : composant partagé `@cs/ui` `HelpCenterModal` accessible depuis la barre latérale PC et le menu mobile avec contacts support (WhatsApp direct, email copiable, chaîne WhatsApp, réseaux sociaux, FAQ rapide), formulaire de feedback/bug avec contexte technique auto-joint, et notation 1–5 étoiles avec témoignage public sur consentement explicite.
- **Administration Support & Feedbacks unifiée** : fusion des messages de contact publics, feedbacks/bugs in-app et avis/témoignages dans `/admin/contact` (KPIs de note moyenne Campus/Sphera, distribution des étoiles, suivi des statuts, notes internes et mise en avant des témoignages).
- **Module Impact Partners** : modèle dédié `ImpactPartner`, authentification isolée, inscription/connexion partenaire, annuaire et profils partenaires, publication polymorphique, tâches dans les sphères détenues, modération admin et capacités déclaratives par type de compte.
- **Événements dans le fil d'actualité** : affichage des événements directement sur le feed Campus avec distinction claire entre annonceur et organisateur.
- **Versionnement unifié du monorepo** : synchronisation de `2.1.0` entre Campus, Sphera et Backend, injection automatique `__APP_VERSION__` + SHA de build dans les modales et `version.json`, et scripts `pnpm version:patch|minor|major`.

### Modifié
- **Navigation Campus (PC & mobile)** : bouton **Aide** remonté juste sous **Ouvrir Sphera** et au-dessus d'**Impact Score**, et restauration de l'icône et de l'ouverture externe sur les liens utilitaires externes.
- **Sécurité & Qualité** : authentification dual-mode HttpOnly + garde CSRF, mode `STRICT_HASHIDS_ONLY`, TypeScript strict et budgets ESLint sur les frontends, localisation i18n complétée (Campus & Sphera).

### Corrigé
- **PWA / Service Worker (Campus)** : suppression du précache massif de 236 chunks JS/HTML dans `sw.js` pour éviter les erreurs `ERR_HTTP2_PING_FAILED` et écrans blancs post-déploiement, ajout d'une récupération automatique au boot dans `index.html` et exclusion de `/assets/*` du rewrite SPA Vercel.
- **Impact Score** : correction du calcul en cas de scores négatifs.

---

## [2.0.0]

### Ajouté
- **Plateforme CampusSphere V2** : architecture monorepo (`@cs/campus`, `@cs/sphera`, `@cs/backend`, `@cs/ui`, `@cs/i18n`, `@cs/api-client`, `@cs/sso`, `@cs/types`).
- **Backend Node.js / Express + Prisma** : migration depuis Django vers PostgreSQL/Prisma avec cache Redis versionné et temps réel Socket.IO.
- **Sphera IA & Sphera Live** : génération de fiches, quiz, flashcards, cartes mentales, résolution d'annales, planificateur de révisions et quiz multijoueur en temps réel.
