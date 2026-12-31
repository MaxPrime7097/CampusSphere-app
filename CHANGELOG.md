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

## [3.0.0] - 2026-12-26

### Ajouté
- **Sphera v3.0 — Workspace Matière 360° & Compagnon Proactif** :
  - **Architecture Chat-First & Navigation 4 piliers** : refonte de `/app` autour du compositeur unifié (affordances anti-page-blanche, carte de parrainage compacte « Inviter · +3 » en modal) et barre de navigation mobile 4 piliers (*Chat*, *Matières*, *Planning*, *Live*).
  - **Hub « Mes Matières » (`/subjects`) & Espace Matière 360° (`/subjects/:id`)** :
    - Disposition split-screen épurée façon *Claude Projects* (Chat persistant multi-fils contextuel à la matière à gauche ; Radar d'examen dépliable, Cours avec pastilles d'outils cliquables et Annales à droite ; bascule mobile 2 vues *Chat* | *Cours & Radar*).
    - Support des matières sans date d'examen, des cours ajoutés au fil du semestre, de l'archivage en lecture seule et des URL canoniques en Hashids 8 caractères.
    - **Radar d'examen & Croisement Cours ↔ Annales** : lien structurel `StudySession` / `AnnaleCorrection` → `StudySubject`, synthèse dynamique des chapitres couverts/manquants et action 1-clic « Croiser avec les cours ».
  - **Chat 360° Multi-Sources & Mémoire académique 3 couches** :
    - Sélecteur `@` unifié (cours individuels + Matières 360°), RAG multi-cours par matière (`subject_courses`) et action agentique `cross_annale_with_subject`.
    - Injection automatique de la mémoire matières (couche 2) dans le chat et des notes d'apprentissage personnalisées (`learningNotes`) dans les outils générés (*Fiches*, *Quiz*, *Flashcards*, *Mindmaps*, *Annales*).
  - **Moteur Compagnon Proactif (`proactiveAgent.ts`) & Briefing vivant** :
    - Nouveau modèle `AgentInitiative`, cron toutes les 2 heures, détection des examens urgents, retards de révision et croisements cours/annales.
    - **Mode 1 (Propositions en 1 clic)** sur `CompanionBriefingCard` dès l'accueil (`/app`) + **Mode 2 (Auto-préparation opt-in)** configurable dans `SpheraSettingsModal` avec plafond hebdomadaire et respect strict du quota.

### Modifié
- **Nettoyage du Chat unifié** : suppression de l'ancien écran vide `/chat` (redirection directe vers l'accueil Chat-First `/app`), suppression du popover mémoire redondant dans l'en-tête du chat et uniformisation du fil d'Ariane.

---

## [2.6.0] - 2026-12-23

### Ajouté
- **Sphera Chat 2.0 — 5 Superpouvoirs & Connaissance de soi** :
  - **Recherche Web contextuelle auto-déclenchée (Tavily)** : routeur rapide (`planWebSearch`) qui décide automatiquement si une recherche en direct est nécessaire, réécrit la requête avec le contexte de la discussion, affiche un état de recherche 2 phases en SSE et sauvegarde les sources (`ChatMessage.sources`).
  - **Vision Multimodale & PDF dans le Chat** : import d'images (photos d'exercices, schémas, `Ctrl+V`, glisser-déposer, compression client, lightbox plein écran) et de PDF via une chaîne dédiée (`Bedrock Mantle Vision → Groq Vision → Gemini 2.5 Flash`) et persistance organisée (`ChatMessage.attachments`).
  - **Mémoire d'apprentissage adaptative** : injection automatique des matières/examens à venir, points faibles et consignes personnalisées (`SpheraPreferences.learningNotes`), gérables depuis `LearningMemoryPopover` et synchronisées dans `SpheraSettingsModal`.
  - **Dictée Vocale Pro (Groq Whisper + fallback navigateur)** : transcription `whisper-large-v3-turbo` (`POST /api/sphera/chat/transcribe/`), barre d'enregistrement avec waveform audio 14 barres en temps réel, chrono `MM:SS`, curseur replacé en fin de phrase et raccourcis clavier (`Entrée` pour valider/transcrire, `Échap` pour annuler), actif sur le Chat et la barre d'Accueil.
  - **Chat Agentique Hybride (6 actions Sphera)** :
    - Auto-exécution instantanée avec bouton **Annuler** (`remember_note`, `add_subject_exam`, jusqu'à 5 actions légères par tour).
    - Cartes interactives en 1 clic (`rebalance_plan`, `save_note` avec sélecteur de cours inline, `generate_artefact` flashcards/quiz, `create_course_session` avec pastilles cochables `Fiche`, `Quiz`, `Flashcards`, `Mindmap` et compteur de crédits en direct).
    - **Résolution de source à 3 niveaux (Option A)** : PDF(s) de tout le thread → cours `@` lié (respectant `useAttachedCourse`) ou discussion de fond → synthèse automatique d'un vrai support de cours universitaire calibré sur la mémoire d'apprentissage quand on part d'un sujet libre.
    - Fusion automatique des actions d'étude multiples dans un même tour et filtrage tolérant des outils non supportés.
  - **Connaissance de soi Sphera & CampusSphere (2 couches)** : carte d'identité officielle (Max Nlend & équipe CampusSphere, Douala, garde-fou anti-fuite de modèle) + base produit thématique (`spheraKnowledge.ts`) injectée à la demande sans coût sur les questions de cours, avec bypass Tavily sur les requêtes produit.

### Modifié
- **Refonte UX du Chat (`ChatComposer` unifié)** : barre de saisie harmonisée sur `ChatPage` et `Dashboard` avec menu `+` unique (pièces jointes, contexte `@`, recherche Web), sélecteur déroulant des 4 modes pédagogiques (*Tuteur*, *Socrate*, *Examen express*, *Synthèse express*), messages longs repliables, suggestions de rebond formulées côté étudiant et état de réflexion modernisé.

---

## [2.4.0] - 2026-12-09

### Ajouté
- **Nouvelle intégration Sphera ↔ Ressources & Sphères (`SpheraResourceLauncher`)** :
  - Nouvel endpoint `GET /api/sphera/resource-context/` détectant en 1 requête la compatibilité du document, le type d'épreuve (`EXAMS`), le quota hebdomadaire et les sessions/annales déjà créées par l'utilisateur sur ce fichier.
  - **Ouverture d'un Workspace gratuit (`0 génération`)** depuis une ressource Campus ou un fichier de sphère (`tool_types: []` sur `/api/sphera/generate/from-resource/` et réutilisation automatique des sessions/annales existantes).
  - **Handoff natif côté Sphera (`/open-resource`)** : chargement natif sans blocage sur Campus pour l'espace d'étude gratuit, la génération directe d'un outil (*Fiche*, *Quiz*, *Flashcards*, *Mindmap*, *Audio*), la correction d'annale (*Complète* / *Rapide*) et le lancement d'un **Sphera Live** multijoueur.
  - **Bouton principal « Étudier / Corriger avec Sphera » sur `ResourceDetail`** (avec invite douce de connexion pour les visiteurs) et intégration filtrée par rôle & format sur `ResourceCard`, `ResourceTile`, `ResourceFeedCard` et `SphereSpheraTab`.

### Corrigé
- **Extraction de documents Campus dans Sphera** : résolution systématique de l'extension réelle depuis `storageKey` / `fileUrl` / `fileType` (`resolveExtractableFilename`) dans `/from-resource/`, `/annale/`, `/mindmap/`, `/audio/` et Quiz Live, évitant la lecture en texte brut des PDF dont le titre ne se termine pas par `.pdf`.
- **Sessions partagées en Sphère** : ajout de `owner_info` (`id`, `username`, `name`, `avatar`) dans les serializers Sphera pour afficher correctement l'auteur dans `SphereSpheraTab`.
- **SSO, tokens & version** : nettoyage des clés `sphera_access` / `sphera_refresh` lors du changement de session/logout Campus, conservation de `?next=` et `?tool=` côté Sphera, garde anti-flash `/login` pendant l'échange `?sso_code=`, et priorité donnée à `__APP_VERSION__` (issu de `package.json`) sur `VITE_APP_VERSION`.
- **Nettoyage** : suppression de 11 fichiers legacy morts dans `apps/campus/src/sphera/` (`StudyToolsModal` et anciens viewers inline).

---

## [2.3.0] - 2026-12-09

### Ajouté
- **Hub de Livrables & Versions empilées dans les Sphères Projet** :
  - Regroupement automatique des fichiers partageant un même `version_group_id` en **une seule carte** affichant la dernière version (`v1 → v3`) avec tiroir déroulant pour l'historique des versions précédentes.
  - Filtres par rôle projet (*Sujet & Consignes*, *Livrables*, *Sources*) et pastille cliquable **Brouillon → En relecture → Validé final ✓** (Optimistic UI 0 ms, persistée sans migration BD).
  - Raccourci **Auditer avec Sphera** (vert malachite) directement sur chaque livrable ouvrant *Sphera › Audit livrable* avec le fichier pré-sélectionné.
- **Assignation 1-clic Kanban & pré-assignation Sphera** :
  - Menu rapide sur chaque carte du Kanban (*« Je prends cette tâche »*, choix d'un membre avec son rôle projet, ou retrait d'assignation) avec mise à jour Optimistic UI 0 ms et auto-assignation autorisée pour les membres actifs côté API.
  - Sélecteur d'assignation par tâche dans l'aperçu d'Auto-cadrage Sphera (pré-rempli automatiquement selon le rôle projet des membres) envoyé via `task_assignments`.
- **Aperçus de liens OpenGraph style WhatsApp & vrai titre de page** :
  - Service backend anti-SSRF (`linkPreview.ts`, timeout 2,5 s, cap 64 Ko, cache Redis 24h) + endpoint `GET /api/conversations/link-preview/?url=...`.
  - Aperçu live discret dans la barre de saisie du chat dès qu'une URL est tapée/collée + carte compacte (`og:title`, domaine, vignette `og:image`) sous les messages contenant un lien, et capture du vrai titre de page dans *Espaces de travail & Liens*.

### Modifié
- **Onglet Fichiers épuré** : suppression des 4 modèles `.md` statiques et affichage direct du bandeau **Espaces de travail & Liens** (Google Docs, Figma, GitHub, Overleaf et liens capturés depuis le chat) en haut de l'onglet.
- **Zéro double saisie Cadrage → Sphera** : pré-remplissage automatique des consignes et de la date limite dans l'Auto-cadrage Sphera depuis le cadrage existant de la sphère, et suppression du dernier bloc violet dans `CreateSphereModal`.
- **Chat des Sphères** : badges de rôle (`Créateur`, `Enseignant`, `Admin`) réduits à leur icône seule avec tooltip au survol.

---

## [2.2.2] - 2026-12-08

### Corrigé
- **Messages vocaux (`400 Bad Request`)** : ajout des formats audio (`audio/webm`, `audio/ogg`, `audio/mp4`, `audio/m4a`, `audio/mpeg`, `audio/wav`, `audio/aac`, `audio/opus`) et pièces jointes chat dans `CHAT_MIME_TYPES` ([upload.ts](apps/backend/src/middleware/upload.ts)), normalisation des paramètres de codec (`audio/webm;codecs=opus` → `audio/webm`) côté backend et frontend (`useMiniChatAudio.ts`, `ChatMessageInput.tsx`), et détection fiable `type = "AUDIO"` dans `POST /api/conversations/:id/messages/`.

---

## [2.2.1] - 2026-12-08

### Ajouté
- **Auto-détection et capture des liens dans le chat des Sphères** : chaque URL HTTP(S) partagée dans une conversation de sphère est détectée, dédupliquée et ajoutée automatiquement dans *Fichiers › Liens & Modèles* avec fournisseur (*Google Docs, Figma, GitHub, Overleaf, Notion, Canva, Miro...*), catégorie et titre lisible (`chatLinkExtractor.ts`).

### Modifié
- **Identité visuelle Sphera (Vert Malachite)** : harmonisation de tous les composants Sphera dans les Sphères (onglet Sphera, Copilote Projet, widget de révision, bouton *Auto-cadrer avec Sphera* et *Synthèse Sphera*) en vert malachite (`emerald`) et épuration des accents violets décoratifs vers des surfaces neutres.
- **Guidage léger par section** : ajout d'un sous-titre discret en une ligne sous chaque section des Sphères (*Jalons*, *Kanban*, *Suivi & Oral*, *Liens & Modèles*, *Copilote Sphera*, *Membres*, *Annonces*) et d'états vides actionnables en un clic.

### Corrigé
- **Réactivité instantanée (Optimistic UI)** : mise à jour immédiate (0 ms) avec rollback en cas d'erreur sur les coches/ajouts/suppressions de checklist, jalons, cadrage, comptes-rendus, liens partagés, épinglages de fichiers et d'annonces, rôles projet, tâches correctives Sphera et suppressions de tâches/fichiers.
- **Sphera Auto-cadrage & Audit — Anti-doublons** : verrouillage persistant des plans déjà appliqués (`_applied_at`) + déduplication serveur des jalons et tâches par titre normalisé, et détection automatique des tâches correctives déjà présentes sur le Kanban.
- **Chat mobile & liens cliquables** : la barre d'actions flottante n'est plus affichée en permanence sur mobile (ouverture propre au tap sous le message, un seul message à la fois) et correction de la détection d'URLs dans `renderMentionText` pour les liens contenant `?`, `=`, `&`, `_`, `%` ou `#`.

---

## [2.2.0] - 2026-12-08

### Ajouté
- **Espace Projet Étudiant complet dans les Sphères (`PROJET`)** :
  - **Cadrage Jour 1 épinglé** (`ProjectBriefCard`) : consignes, format attendu, date limite officielle et fichier de grille d'évaluation épinglé accessibles en un clic dans l'aperçu.
  - **Découpage en jalons (Milestones)** (`ProjectMilestonesCard` + API `/api/spheres/:id/milestones/`) : étapes chronologiques avec échéances internes, avancement par statut (`TODO`, `IN_PROGRESS`, `DONE`) et liaison aux tâches Kanban.
  - **Rôles projet par membre** : attribution et édition du rôle de chaque membre (`project_role`) directement dans l'onglet *Membres*.
  - **Indicateur de blocage Kanban** : marquage rapide d'une tâche comme *Bloquée* avec motif (`POST /api/tasks/:id/toggle-block/`), filtres rapides sur le tableau et notification dédiée (`TASK_BLOCKED`).
- **Hub unifié Fichiers, Liens externes & Modèles** :
  - Versioning de fichiers (`v1`, `v2`, `v3` via `version_group_id` / `version_number`) et épinglage de consigne/grille d'évaluation.
  - Boîte à liens partagés (`SphereLinksAndTemplatesSection`) avec détection automatique du fournisseur (Google Docs, Figma, GitHub, Overleaf, Notion, Canva, Miro) et validation stricte des URLs HTTP(S).
  - Bibliothèque de modèles Markdown prêts à l'emploi (rapport, compte-rendu, plan de soutenance).
- **Onglet Suivi & Oral (`ProjectHubExtras`)** :
  - Mini comptes-rendus de réunion (3 lignes : décisions, actions, prochaine date) avec conversion des actions en tâches Kanban en 1 clic (`POST /api/spheres/:id/meeting-notes/:noteId/create-tasks/`) et synthèse IA.
  - Checklist de fin de projet & soutenance (auto-initialisée avec 8 points pour les sphères `PROJET`) et minuteur de répétition orale intégré.
- **Chat structuré (`MiniChat`)** : tags de sujet (`#decision`, `#recherche`, `#design`, `#dev`, `#soutenance`), barre de filtrage rapide et épinglage de messages clés (`POST /api/conversations/:id/messages/:messageId/pin/`).
- **Rappels automatiques doux 24h / 48h** : job planifié `send-project-reminders` avec déduplication Redis + base de données pour les tâches et jalons approchant de leur échéance (`TASK_DEADLINE_REMINDER`, `MILESTONE_REMINDER`).
- **Copilote Projet Sphera (`ProjectCopilotWorkspace` + `/api/sphera/spheres/:sphereId/...`)** :
  - **Auto-Kickoff Jour 1** (`/kickoff/` + `/kickoff/apply/` en transaction) générant brief, jalons, tâches Kanban et rôles à partir du sujet.
  - **Audit de livrable face à la grille** (`/audit/`), **Coach de soutenance** (`/defense/`), **Synthèse de réunion** (`/meeting-summary/`) et historique partagé des artefacts IA (`/artifacts/`).
- **Annonces persistées & Événements de Communauté** : API persistée `/api/spheres/:id/announcements/` avec notifications (`SPHERE_ANNOUNCEMENT`), onglet dédié `SphereEventsTab` pour les sphères Communauté, toggle **Publique / Privée** à la création et dans les paramètres, et bouton **Quitter la sphère**.
- **Migration Prisma consolidée** : `20261208185500_sphere_project_workspace_and_copilot` (nouvelles tables `sphere_announcements`, `sphere_milestones`, `sphere_links`, `sphere_meeting_notes`, `sphere_checklist_items`, `sphere_project_artifacts`, enums et colonnes associées).

### Modifié
- **Vue principale des Sphères (`Spheres.tsx`)** : chargement complet (`all=true`) avec organisation en 3 lignes canoniques et synchronisation de la matrice des fonctionnalités entre backend (`sphereConfig.ts`) et frontend.
- **Métriques d'aperçu des Sphères (`GET /api/spheres/:id/overview/`)** : remplacement des compteurs statiques par les métriques réelles (ressources, annonces récentes, sessions d'étude, événements à venir, messages non lus, tâches bloquées, jalons et avancement checklist).

### Corrigé
- **Expiration des sphères** : calcul dynamique `notExpiredWhere()` et prise en charge des durées `"short"`, `"medium"` et `"long"` dans `computeExpiry()`.
- **Notifications** : ajout des libellés d'affichage pour les 4 nouveaux types de notifications projet et correction du comptage des sessions d'étude partagées (`sharedSphereId`).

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

## [2.0.0] - 2026-05-26 *(tag `v2.0.0` et cycle d'évolution V2 mai–octobre 2026)*

### Ajouté
- **Sphera IA (application dédiée)** : lancement du module d'assistance aux révisions par IA — sessions d'étude, génération progressive de fiches, quiz, flashcards, cartes mentales, résolution d'annales avec correction structurée, OCR des PDF scannés, chat contextuel avec commandes `@`, planificateur de révisions et export PDF.
- **Sphera Live** : module de quiz multijoueur en temps réel (Socket.IO) avec salle d'attente, QR code et synchronisation live.
- **Architecture Monorepo V2** : structuration pnpm + Turborepo (`@cs/campus`, `@cs/sphera`, `@cs/backend`, `@cs/ui`, `@cs/i18n`, `@cs/api-client`, `@cs/sso`, `@cs/types`) et SSO fluide entre Campus et Sphera.
- **Migration Backend Node.js / Express + Prisma** : remplacement complet du backend Django par Node/Express/TypeScript, Prisma/PostgreSQL, cache Redis versionné, infrastructure IA AWS Bedrock et déploiement Docker.
- **Dossiers multi-ressources & Upload avancé** : dossiers de cours multi-fichiers, dock d'upload en arrière-plan, compression et téléchargement ZIP en streaming (limite portée à 250 Mo).
- **Croissance & Campus** : Campus Unlock avec liste d'attente virale, billetterie événements, onboarding repensé, CreateHubModal et liens canoniques hashés (Hashids).

### Modifié
- **Performances & SEO** : migration vers TanStack Query, code splitting des bundles, pré-rendu statique des pages publiques et articles de blog Sphera.

---

## [1.1.0] - 2026-04-27 *(jalon historique reconstitué)*

### Ajouté
- **Authentification Supabase** : intégration complète de Supabase Auth avec parcours de complétion de profil et synchronisation des comptes.
- **Panneau Admin V2** : nouvelle interface d'administration routée avec journaux d'audit.
- **Partage de fichiers dans les sphères** et système de tâches optionnellement assignables.
- **Optimisation médias** : composant `OptimizedImage` avec lazy loading, placeholders et conversion WebP automatique.
- **Pages publiques & conformité** : landing page enrichie et localisation des pages légales.

### Modifié
- **Politique Impact Score** : centralisation et ajustement des règles de points d'impact côté backend et frontend.

---

## [1.0.0] - 2026-03-29 *(jalon historique reconstitué — CampusSphere V1)*

### Ajouté
- **Plateforme sociale étudiante V1 (API complète)** : remplacement de toutes les données mockées par des API persistées pour le fil d'actualité, les profils étudiants, les sphères collaboratives, la messagerie, les notifications et le tableau de bord admin.
- **Interactions & Modération** : système de notation Impact Score sur les publications, commentaires et réponses imbriquées, signalements persistés et suggestions d'amis basées sur l'API de recommandations.
