# Bible Officielle Équipe — CampusSphere & Sphera (v3.0 + Arena v2)

> **À qui s'adresse ce document ?** À **100 % de l'équipe** (fondateur, développeurs, designers, marketing, community managers, Campus Ambassadors, partenaires).
> **Objectif :** après lecture de ce dossier, n'importe quel membre de l'équipe doit connaître **de A à Z** ce qu'est **CampusSphere**, ce qu'est **Sphera**, comment les deux fonctionnent (produit, tech, IA, mobile, sécurité, business, lancement) et savoir en parler clairement à **un étudiant, un délégué, un directeur d'école, un média ou un investisseur**.
> **Source de vérité :** vérifié directement sur le code réel du monorepo `campussphere-monorepo` (**`v3.0.0`** + **Sphera Live Arena v2**).

---

## Table des matières

1. [Vision, Écosystème & Guide pour en Parler (Pitchs + FAQ)](#1-vision-écosystème--guide-pour-en-parler)
2. [CampusSphere (`campussphere.app`) — Catalogue Produit Complet](#2-campussphere--catalogue-produit-complet)
3. [Sphera (`sphera.campussphere.app`) — Catalogue Produit Complet](#3-sphera--catalogue-produit-complet)
4. [Architecture Technique de A à Z (Monorepo, Backend, IA, Mobile, Infra)](#4-architecture-technique-de-a-à-z)
5. [Modèle Économique, Quotas, Coûts IA & Stratégie de Lancement](#5-modèle-économique-quotas-coûts-ia--stratégie-de-lancement)
6. [Identité Visuelle, Glossaire Officiel & Guide d'Onboarding Dev](#6-identité-visuelle-glossaire-officiel--guide-donboarding-dev)

---

## 1. Vision, Écosystème & Guide pour en Parler

### 1.1 Le Constat de Départ
Les plateformes étudiantes et outils d'étude IA actuels (Notion, Quizlet, NotebookLM, ChatGPT) sont conçus pour des étudiants équipés d'un ordinateur portable, de la fibre optique et d'une carte bancaire internationale.

Dans la réalité des campus — particulièrement au **Cameroun et en Afrique francophone** — le quotidien étudiant est radicalement différent :
- Les supports de cours arrivent en **PDF de 80 pages dans des groupes WhatsApp** où ils se perdent en 48 heures.
- Beaucoup de cours sont sur **cahiers manuscrits ou polycopiés papier**.
- Les **anciennes épreuves (annales)** circulent en photo… presque toujours **sans corrigé fiable**.
- Les étudiants passent **45 à 90 minutes par jour dans les transports** avec une connexion mobile limitée ou coûteuse.
- L'entraide de promo, la gestion des projets de groupe et l'information académique restent éparpillées entre des dizaines de groupes WhatsApp bruyants.

### 1.2 Deux Produits Complémentaires, Un Seul Compte (SSO)

```mermaid
flowchart LR
    SP["🟢 SPHERA v3.0 (Porte d'entrée)\nsphera.campussphere.app\nCompagnon Proactif par Matière (Chat-First, Voix, Matières 360°,\nRadar d'Examen, Annales croisées, Audio, Sphera Arena v2)"]
    CS["🟠 CAMPUSSPHERE (Écosystème social & académique)\ncampussphere.app\nRéseau étudiant, Bibliothèque de cours,\nSphères (Cours/Projets/Clubs), Messagerie, Événements"]

    SP <-->|"1 seul compte · Connexion SSO 1 clic\n(OAuth / Email / Deep Links)"| CS
```

| Dimension | **Sphera** *(App d'étude IA)* | **CampusSphere** *(Réseau & Hub étudiant)* |
| :--- | :--- | :--- |
| **Rôle stratégique** | **Porte d'entrée n°1 (acquisition rapide)** : apporte une valeur immédiate en 30 secondes, même seul, sur n'importe quel campus. | **Écosystème & rétention communautaire** : connecte les étudiants, centralise les cours, projets, clubs, événements et opportunités. |
| **URL Web** | `https://sphera.campussphere.app` | `https://campussphere.app` |
| **Mobile** | **App Android native (APK Capacitor)** + **PWA iPhone/iPad** + Web | **Web & PWA** *(version mobile Capacitor prévue dans un second temps)* |
| **Cible initiale** | Cameroun & Afrique francophone (Bac, BTS/HND, Licence, Master, Concours) → puis international. | Universités & grandes écoles (Douala, Yaoundé I/II, Dschang, Buea, Ngaoundéré, IUC, IUT, ENSP, ESSEC…). |
| **Couleur signature** | **Émeraude `#22C55E`** *(+ Obsidienne `#090B0D` & Papier Ivoire `#F5F3EC`)* | **Orange `#FF9800`** |

> **Règle d'or stratégique :** on lance **Sphera en premier** (valeur individuelle immédiate, zéro besoin d'effet de réseau pour être utile dès la première minute). Une fois l'étudiant conquis par Sphera, il bascule en **1 clic (SSO)** vers **CampusSphere** pour accéder aux ressources de sa promo, aux Sphères de projets et à la communauté.

---

### 1.3 Les 3 Pitchs Prêts à Réciter (Positionnement v3.0 — Rupture NotebookLM)

> **Phrase de positionnement phare :**
> *« NotebookLM lit tes PDF un par un. Sphera connaît toute ta matière : elle croise tes cours avec tes anciennes épreuves, repère ce qui tombe le plus à l'examen, prépare tes séances du jour et te coache jusqu'au jour J — même à la voix. »*

- **Pitch 10 secondes (à un étudiant dans le couloir) :**
  > *« Sphera, c'est ton compagnon de révision gratuit : tu mets tes cours et tes anciennes épreuves dans une Matière, il te montre exactement ce qui tombe le plus à l'examen (Radar d'Examen), prépare tes fiches/quiz/podcasts audio et te permet de défier ta promo en 60 secondes sur WhatsApp. »*

- **Pitch 30 secondes (à un délégué / association / créateur) :**
  > *« On construit CampusSphere et Sphera depuis Douala. Contrairement aux outils qui résument juste un PDF isolé, Sphera v3.0 organise toutes tes Matières en 360° : tu parles à ton compagnon à la voix ou par photo de cahier, il croise tes cours avec tes anciennes épreuves, suit ton niveau de préparation de 0 à 100 % et prépare tes séances du jour. Et avec **Sphera Arena**, tu lances un défi de 60 secondes dans le groupe WhatsApp de ta promo (ou par QR Code en amphi) — tout le monde joue sans créer de compte ! »*

- **Pitch 1 minute (à un directeur d'école, média ou partenaire) :**
  > *« CampusSphere est un écosystème numérique étudiant conçu pour les réalités africaines francophones. Il réunit deux briques interconnectées par un compte unique (SSO) : **Sphera v3.0**, un compagnon d'étude IA **proactif et orienté Matière** (accueil Chat-First vocal/multimodal, Matières 360° croisant cours et annales, Radar d'Examen, podcasts audio hors-ligne et **Sphera Arena** pour les défis multijoueurs live ou asynchrones 48 h) ; et **CampusSphere**, la plateforme collaborative des campus (ressources partagées, Sphères de cours et de projets Kanban, messagerie, événements et partenaires impact). Notre ambition : amener chaque étudiant de 0 % à prêt pour son examen grâce aux sciences cognitives, sur smartphone et adapté au Mobile Money. »*

---

### 1.4 Réponses Officielles aux 10 Questions les Plus Fréquentes

| Question qu'on vous pose | Réponse officielle exacte |
| :--- | :--- |
| **« C'est payant ? »** | **Non, c'est 100 % gratuit pendant la bêta ouverte.** Chaque étudiant a **10 générations par semaine** (rechargées chaque lundi), le **Tuteur IA et les notes en illimité**, plus **+3 générations bonus permanentes** par ami invité qui génère son premier cours (jusqu'à 5/mois). Plus tard, des **Packs prépayés Mobile Money** (dès 500 FCFA, sans abonnement) seront proposés en option pour les semaines de gros partiels. |
| **« Ça marche sur iPhone ? »** | **Oui.** Sur Android, on a une application dédiée téléchargeable sur `/download` (APK signé, avec partage direct depuis WhatsApp). Sur iPhone/iPad, on installe Sphera en 2 clics depuis Safari (*Partager → Sur l'écran d'accueil*) : même interface plein écran, mêmes notifications et lecture audio. |
| **« Quelle différence avec ChatGPT ? »** | ChatGPT est une page blanche généraliste amnésique qui exige des prompts complexes. **Sphera v3.0** est un compagnon académique complet : il connaît toutes tes **Matières 360°**, croise automatiquement tes cours avec tes annales (**Radar d'Examen**), garde une **mémoire d'apprentissage à 3 couches**, agit directement sur ton planning et tes révisions (actions agentiques à la voix), génère fiches/quiz/flashcards/mindmaps/podcasts audio hors-ligne et lance des défis multijoueurs **Sphera Arena** avec ta promo. |
| **« Quelle différence avec NotebookLM ou Quizlet ? »** | **NotebookLM** traite tes PDF un par un dans des silos passifs sur desktop : il n'a ni **Matière 360°**, ni **Radar d'Examen** (croisement cours ↔ annales + score de préparation 0–100 %), ni **compagnon proactif**, ni **défis 60s sur WhatsApp (Sphera Arena)**. **Quizlet** verrouille ses outils derrière des abonnements en dollars par carte bancaire. Sphera est mobile-first, vocal, proactif, hors-ligne et pensé pour le Mobile Money. |
| **« Est-ce que ça marche sans connexion Internet ? »** | La **génération IA** nécessite une connexion (30 secondes), puis **tes fiches, quiz, flashcards et podcasts MP3 téléchargés restent consultables hors-ligne** dans les transports ou lors d'une coupure. |
| **« Mes amis doivent-ils créer un compte pour lire ma fiche ? »** | **Non !** Chaque lien partagé (`/s/...` pour un cours, `/a/...` pour une annale) s'ouvre instantanément sans connexion. Idem pour participer à un quiz **Sphera Live**. |
| **« Comment ça marche avec les cahiers écrits à la main ? »** | Le bouton **« Scanner un cahier »** prend une photo (ou importe une image) : notre pipeline OCR + IA Vision lit le texte manuscrit ou imprimé et génère directement la fiche, le quiz ou le corrigé. |
| **« Est-ce que c'est fiable pour les examens ? »** | Sphera s'appuie directement sur **ton propre document de cours** (via un pipeline RAG dédié) et utilise un moteur IA haute précision pour les corrigés d'annales. On encourage toujours l'étudiant à croiser avec son cours et à utiliser le Tuteur IA pour comprendre le raisonnement plutôt que recopier bêtement. |
| **« Qui est derrière le projet ? »** | Fondé par **Max Nlend** et l'équipe **CampusSphere** à **Douala (Cameroun)**, avec un programme **Campus Ambassadors** déployé dans les universités et grandes écoles d'Afrique francophone. |
| **« Quel est le lien entre Sphera et CampusSphere ? »** | Sphera est l'application d'étude IA de l'écosystème CampusSphere. Un seul compte donne accès aux deux plateformes sans jamais ressaisir son mot de passe (SSO 1 clic). |

---

## 2. CampusSphere (`campussphere.app`) — Catalogue Produit Complet

CampusSphere est structuré autour d'une philosophie claire : **l'Agora** (l'espace public de découverte, d'entraide et de partage sur le campus) vs **le Sanctuaire** (les *Sphères*, micro-espaces clos et sans distraction pour travailler efficacement).

### 2.1 L'Agora — Vie Sociale & Entraide Académique
- **Fil d'actualité (`Home.tsx`)** : publications étudiantes filtrables par catégories (`PostCategory`), visibilité (`PostVisibility`), types de posts (`PostType`), médias/pièces jointes, likes, commentaires (avec likes de commentaires), sauvegardes (`SavedItems.tsx`), partage universel et signalements de modération.
- **Notation & Score d'Impact (`IMPACT_POLICY.md`)** : système anti-vanité qui récompense la vraie valeur utile à la communauté et non le spam :
  - Upload d'une ressource académique : **+5 points d'Impact**.
  - Notation d'impact d'un post par les pairs : **1 à 5 points** (recalculé par agrégation serveur sans dérive).
  - Affiché sur le profil étudiant et dans `/impact-score-info`.
- **Profils, Connexions & Recherche Unifiée** :
  - Profil académique détaillé (université, filière, niveau, bio, score d'impact, ressources publiées, visibilité paramétrable).
  - Réseau de connexions étudiantes (`Connections.tsx`), blocage d'utilisateurs (`UserBlock`).
  - Recherche globale multi-entités (`SearchResults.tsx`) : utilisateurs, posts, ressources, sphères, événements.

### 2.2 Bibliothèque de Ressources Académiques (`Resources.tsx`, `ResourceDetail.tsx`)
- Dépôt et organisation de **cours, TD, TP, annales, résumés, mémoires** classés par filière, niveau, type (`ResourceType`) et visibilité.
- **Dossiers de ressources (`ResourceFolder`)** pour organiser des collections complètes par UE ou semestre.
- Suivi des vues (`ResourceView`), téléchargements, sauvegardes, partages (`ResourceShareEvent`), notation d'impact et signalements.
- **Pont direct vers Sphera (1 clic)** : sur n'importe quelle ressource, un étudiant peut ouvrir **`StudyToolsModal`** pour lancer immédiatement une fiche, un quiz ou des flashcards, ou basculer en SSO dans **Sphera Standalone**.

### 2.3 Les Sphères — Le Sanctuaire de Travail (`Spheres.tsx`, `SphereDetail.tsx`)
Les Sphères sont des espaces clos regroupés en **3 types canoniques** (`SPHERE_POLICY.md`), chacun ayant un tableau de bord (*Overview*) sur-mesure :
1. **Sphère de Cours (l'Unité d'Enseignement)** : prochaine échéance/CC, dernière annonce officielle épinglée, supports récents, widget *Sphera Quick-Study*, contacts enseignant/délégué. Peut fonctionner **avec un Enseignant** ou **en mode autonome entre étudiants**.
2. **Sphère de Projet (le Groupe de Travail — Project Hub)** :
   - **Tableau Kanban complet** (`Task` : priorités, statuts, assignations, progression globale %).
   - **Jalons & Deadlines** (`SphereMilestone`), **Checklists** (`SphereChecklistItem`), **Comptes-rendus de réunion** (`SphereMeetingNote`), **Liens clés** (`SphereLink`), **Fichiers de travail** (`SphereFile`), **Artefacts de projet** (`SphereProjectArtifact`).
   - **Copilote Projet IA** (`projectCopilot.routes.ts`) pour aider le groupe à structurer ses livrables et son avancement.
   - **Rappels automatiques de projet** (`projectReminders.ts`).
3. **Sphère de Communauté (Promo / Club / Association)** : prochain événement, annonces officielles du BDE/bureau, fichiers indispensables (emploi du temps, calendrier), membres et rôles (`SphereRole`).

**Caractéristiques transverses des Sphères :**
- **Chat de Sphère temps réel style WhatsApp** (WebSockets, réponses citées, médias/fichiers, badges de rôle dont surlignage *Professeur*).
- **Compte Enseignant scellé** : l'enseignant accède exclusivement à ses Sphères de Cours (pas au fil social ni aux DM sociaux) pour publier supports, annonces et valider les corrigés.
- **Frontière étanche Sanctuaire → Agora** : tout reste strictement privé dans la Sphère, sauf action volontaire d'export/publication vers l'Agora.

### 2.4 Messagerie Temps Réel, Événements & Partenaires Impact
- **Messagerie Privée & Groupes (`Messages.tsx` + `MiniChat`)** : conversations 1-to-1 et groupes en temps réel via WebSockets + Redis fan-out, réactions emoji (`MessageReaction`), accusés de lecture (`MessageRead`, `ConversationReadReceipt`), statut de présence en ligne (TTL Redis), extraction d'aperçus de liens (`linkPreview.ts`).
- **Événements Campus (`Events.tsx`, `EventDetail.tsx`, `EventCreate.tsx`)** : création et gestion d'événements présentiels ou en ligne (`EventMode`, `EventCategory`), inscriptions/RSVP (`EventAttendee`), notifications automatiques (`eventNotifications.ts`).
- **Partenaires Impact (`PartnersDirectory.tsx`, `PartnerProfile.tsx`, `BecomePartner.tsx`)** : espace dédié aux entreprises, incubateurs, ONG, écoles et sponsors souhaitant interagir avec les étudiants (comptes partenaires `PartnerLogin`/`PartnerRegister`, suivi `PartnerFollow`, messagerie dédiée).
- **Notifications Multi-Canaux (`Notifications.tsx`)** : temps réel WebSocket, Web Push, emails transactionnels (Resend) et préférences granulaires (`NotificationSettings`).

### 2.5 Cockpit Administration & Modération (`apps/campus/src/pages/admin/`)
Interface réservée aux administrateurs (`RequireAdminRole`) centralisant le pilotage de **tout** l'écosystème :
- **Dashboard v2 (`AdminDashboardV2.tsx`)** : KPIs globaux CampusSphere & Sphera.
- **Modération & Sécurité (`AdminModerationQueue.tsx`)** : traitement des signalements posts/ressources, gestion utilisateurs, journal d'audit (`AdminAuditLog`), retours & avis (`AppFeedback`, `AppReview`).
- **Télémétrie IA Sphera (`AdminSpheraPage`)** : consommation tokens, coûts par provider (`AIUsageLog`), jauge du budget Bedrock (`90 $`) et quotas hebdomadaires.
- **Panel Acquisition & Campus Ambassadors** : création et gestion des codes ambassadeurs (`Ambassador`), suivi du funnel d'acquisition (`AcquisitionEvent`), tracking des parrainages (`ReferralReward`) et performances par canal/UTM.

---

## 3. Sphera v3.0 (`sphera.campussphere.app`) — Catalogue Produit Complet

Sphera **v3.0** (+ **Sphera Arena v2**) est passé d'un générateur de fiches isolé à un **Compagnon d'Étude Proactif par Matière** (Web, Android APK, iPhone PWA), articulé autour d'une navigation unifiée à **4 piliers** (*Chat*, *Matières*, *Planning*, *Live* — avec Bottom Nav flottante sur mobile).

### 3.1 Accueil Chat-First, Chat 2.0 Agentique & Compagnon Proactif (`/app`)
- **Accueil Chat-First sans « page blanche »** :
  - **Carte Briefing Compagnon (`CompanionBriefingCard`)** : 1 à 2 lignes vivantes calculées en `0 $` IA dès l'ouverture (*ex. « Partiel de Réseaux dans 8 jours (42 % prêt) · Le Ch. 3 tombe dans 2 annales » → `[Lancer la séance]`*).
  - **4 amorces rapides sous le composer** : *Importer un cours (PDF/DOCX)* · *Scanner un cahier (photo OCR)* · *Corriger une annale* · *Coller un texte* (+ pastilles de reprise rapide des Matières actives).
- **Les 5 Superpouvoirs du Chat 2.0 (`v2.6` + `v3.0`)** :
  1. **Dictée Vocale Pro (Groq Whisper `whisper-large-v3-turbo`)** : barre audio avec waveform temps réel 14 barres + fallback navigateur Web Speech API.
  2. **Recherche Web contextuelle auto-déclenchée (Tavily)** : routeur intelligent `planWebSearch` qui interroge le web en direct uniquement quand c'est utile (avec sources sauvegardées et bypass sur les questions de cours/produit).
  3. **Vision Multimodale & PDF dans le Chat** : photos d'exercices/schémas (`Ctrl+V`, drag & drop, lightbox) + PDFs.
  4. **Chat Agentique Hybride (6 actions)** : peut agir en 1 clic ou automatiquement (avec bouton *Annuler*) : mémoriser une note (`remember_note`), ajouter une date d'examen (`add_subject_exam`), rééquilibrer le planning (`rebalance_plan`), sauver une note (`save_note`), générer quiz/flashcards (`generate_artefact`), créer une session de cours complète (`create_course_session`) et croiser une annale (`cross_annale_with_subject`).
  5. **4 Modes Pédagogiques** (*Tuteur*, *Socrate*, *Examen express*, *Synthèse express*) + **Connaissance de soi 2 couches** (`spheraKnowledge.ts`).
- **Mémoire Vivante à 3 Couches & Moteur Proactif (`proactiveAgent.ts`, `AgentInitiative`)** :
  - *Couche 1 (Déclarative)* : profil académique, préférences, `learningNotes` injectées dans le chat et les outils.
  - *Couche 2 (Académique par Matière)* : scores de maîtrise et chapitres chauds du Radar injectés automatiquement.
  - *Couche 3 (Mémoire d'Initiatives)* : évite toute répétition (cooldown 72 h après refus) et pilote 2 modes : **Mode 1 « Prêt en 1 clic »** (défaut, `0 $` gaspillé) et **Mode 2 « Auto-préparation proactive »** (opt-in dans Paramètres, pré-génère flashcards/quiz avant la séance du jour pour les actifs `< 48h` avec plafond hebdo).

### 3.2 Mes Matières 360° (`/subjects` & `/subjects/:id`) — Le Différenciateur Clé
*(Vocabulaire 100 % étudiant : on dit **Matières**, **Cours**, **Annales**, **Révisions** — jamais « Workspace » ni « Artefact » dans l'UI. Strictement privé à l'étudiant, distinct des Sphères CampusSphere.)*
- **Vue split-screen façon Claude Projects** : **Chat persistant multi-fils contextuel `@Matière`** à gauche (qui croise simultanément TOUS les cours + TOUTES les annales + le Radar) ; **Radar d'Examen dépliable + Cours + Annales + Outils** à droite (bascule 2 vues sur mobile).
- **Mode adaptatif** : fonctionne sans date d'examen (*Mode Semestre continu : Maîtrise %*) comme avec date (*Mode Préparation Examen : J-X + Planning*). Archivage en lecture seule à la fin du semestre.
- **Radar d'Examen & Score de Préparation (`subjectInsights.ts`, `0 $` IA)** : croise automatiquement les chapitres tombés aux annales (`source_cours`) avec les scores réels de quiz/flashcards (`StudyProgress`) pour classer exactement quoi réviser en priorité.
- **Croisement Automatique Cours ↔ Annales (RAG multi-cours)** : corrige une annale en citant précisément les chapitres de tous les cours de la Matière (et propose de recroiser si de nouveaux cours arrivent).

### 3.3 Les 8 Outils Pédagogiques IA par Cours (`SessionDetail.tsx`)
Import depuis **5 sources** : Upload PDF/DOCX/TXT/MD/Image (jusqu'à 500 000 chars), **Scanner un cahier (photo)**, Coller du texte, **WhatsApp → Sphera (Android Share Target)**, ou **1 clic depuis CampusSphere** (`OpenResourceHandoff.tsx`).

| Outil | Description exacte | Coût quota |
| :--- | :--- | :---: |
| **1. Fiche de révision structurée** | Synthèse claire découpée **par chapitres**, définitions clés, formules mathématiques rendues en **KaTeX**, schémas textuels et pièges d'examen. Régénérable et exportable en PDF A4. | `1.0 gén` *(ou `0.5` sur chapitre/régén)* |
| **2. Corrigé d'Annales (`AnnaleDetail.tsx`)** | Import d'une ancienne épreuve (+ croisement automatique multi-cours de la Matière). Deux modes : **Correction Complète pas-à-pas** (méthodologie + barème indicatif) ou **Correction Rapide**. Alimente le **Radar d'Examen**. | `1.0 gén` |
| **3. Quiz d'entraînement chronométré** | QCM interactifs sur tout le cours, un chapitre précis ou une notion libre (`GenerateScopeModal`), minuteur réglable (5–60s), score instantané et explications détaillées. Lançaable en **Sphera Arena (0 crédit)**. | `1.0` (complet) / `0.5` (ciblé) |
| **4. Cartes mémoire (Flashcards)** | Cartes recto/verso (Active Recall) avec retournement tactile et auto-évaluation (*Je savais* / *À revoir*). Alimentent le Score de Préparation de la Matière. | `1.0` (complet) / `0.5` (ciblé) |
| **5. Podcast Audio Dialogué (MP3)** | Script conversationnel de 4–6 minutes (2 voix étudiantes qui expliquent le cours et les pièges d'examen), synthétisé en MP3 (Amazon Polly / Azure), **lecture écran verrouillé** (contrôles Play/Pause/±15s via MediaSession + audio background), **téléchargement MP3 hors-ligne**. | `1.0 gén` *(configurable)* |
| **6. Schéma / Mindmap Interactive** | Carte mentale visuelle des chapitres et concepts générée sous **React Flow 11** (zoom, exploration interactive) + vue plan structuré exportable en image. | `1.0 gén` |
| **7. Tuteur IA Multi-Fils, Vocal, Web & Vision** | Chat contextuel ancré dans 1 cours OU dans toute une **Matière 360°** (`@Matière`) OU chat libre, streaming SSE, **dictée vocale Groq Whisper**, **recherche web Tavily**, photos d'exercices et **surlignage IA dans le lecteur** (`TextSelectionToolbar`). | **Gratuit / Illimité** *(fair-use)* |
| **8. Notes Personnelles & Export PDF** | Notes personnelles cumulables + export PDF propre côté serveur (Puppeteer/Chromium avec polices KaTeX offline) et côté client (`jsPDF`). | **Gratuit** |

### 3.4 Sphera Live v2 — Sphera Arena (`QuizLive*.tsx`, `/sphera-live`)
Bien plus qu'un QCM en direct : **Sphera Arena v2** est l'arène de révision sociale et le **moteur de viralité WhatsApp/Amphi** connecté nativement aux Matières 360° :
- **3 entrées de création ultra-rapides** : **Prompt direct en 15s** (zéro fichier requis), **1 clic depuis mes Cours / Matières 360° (`0 crédit IA` si Quiz déjà généré !)**, ou import PDF / JSON.
- **Double rythme de jeu** :
  1. **🔴 Live Synchrone (Amphi / Groupe)** : **QR Code scannable** (dont mode plein écran amphi), copie lien & partage WhatsApp 1 clic, **double régie Hôte (`Vue Projecteur` sans spoiler ↔ `Vue Animateur`)**, compteur live `X/Y réponses`, clôture anticipée à 100 %, scoring vitesse + streak 🔥, répartition A/B/C/D, rendu **KaTeX**, explications pédagogiques, bande-son **Chill Lo-Fi + effets Web Audio SFX**, réactions lobby et podium théâtral.
  2. **⚡ Défi Asynchrone 24–48 h (*Challenge Link*)** : l'étudiant balance 1 lien dans le groupe WhatsApp de sa classe (*« Qui bat mon score en 60s avant demain 20h ? »*), chacun joue à son rythme **sans créer de compte** sur un classement live de 48 h !
- **Formats livrés & feuille de route Arena** :
  - *Disponibles en v2.0* : **⚡ Clash Classique**, **⏱️ 60 Seconds of Fame** (sprint individuel 60s), **🔥 Survie 3 Vies** (avec mode fantôme pédagogique), **⚡ Défis Asynchrones 48 h** + **Bilan personnel des erreurs** avec bouton 1 clic *« Comprendre mes erreurs avec Sphera »* qui convertit les invités directement vers le Chat/Matière 360°.
  - *Feuille de route v2.1–v3.0* : formats non-QCM (*Chasse à l'Erreur*, *Match Sprint*, *Ordre Logique*, *Réponse Éclair*), modes sociaux (*L'Imposteur du Cours*, *Le Bluff de Copie*, *La Bombe*, *Taboo Feynman*, *Medley 5 min*) puis *Raid Promo* & *Arènes Publiques Campus*.

### 3.5 Planificateur de Révisions Proactif (`PlannerPage.tsx`)
- L'étudiant déclare ses **matières** (`StudySubject`), leurs **dates d'examens** (100 % optionnelles en semestre continu) et leurs **coefficients/poids** (1 à 5), ainsi que son rythme quotidien (`dailyLoad` 1–3) et ses jours de repos.
- L'algorithme déterministe (`revisionScheduler.ts`) génère un planning équilibré découpé en **3 phases cognitives** (*Découverte → Ancrage → Validation*), rééquilibrable en 1 clic (ou à la voix dans le Chat !).
- Alimente directement le **Briefing Compagnon** à l'accueil, le **Moteur Proactif** et les **rappels automatiques** (push mobile / web / email Resend : matin, J-3, J-1, récap hebdo, alerte fin de streak).

### 3.6 Personnalisation, Suivi & App Mobile v3.0
- **Préférences pédagogiques (`SpheraPreferences`)** : langue (`auto`/`fr`/`en`), niveau de détail (`court`/`standard`/`detaille`), ton (`decontracte`/`formel`), nombre de questions/flashcards, chrono par défaut, thème (`Sombre` / `Clair` / `Système`), **Mémoire d'apprentissage** (`memoryEnabled`, `learningNotes`) et **Auto-préparation proactive** (`proactivePrepEnabled`, `proactivePrepWeeklyCap`).
- **Suivi de régularité** : grille d'activité façon GitHub sur 14 semaines (`ActivityStreakGrid`), séries (*streaks*) et progression (`StudyProgress`).
- **App Mobile Android (Capacitor) & iPhone (PWA)** :
  - Package Android : `app.campussphere.sphera` (APK signé généré automatiquement par **CircleCI** sans Android Studio, distribué via Supabase Storage + `/download` + `android-release.json`), chrome mobile flottant & Bottom Nav 4 piliers.
  - Plugins natifs intégrés : `App`, `Browser` (OAuth Chrome Custom Tabs + retour App Links `assetlinks.json`), `Camera`, `Filesystem`, `Share`, `Haptics`, `Keyboard`, `Network`, `Preferences`, `PushNotifications` (FCM HTTP v1), `SplashScreen`, `StatusBar`.
  - Détection de nouvelles versions (Web & APK) + cache hors-ligne.

### 3.7 Moteur de Croissance & Site Vitrine Public (v3.0)
- **Direction Artistique Éditoriale** : alternance **Obsidienne `#090B0D` ↔ Papier Ivoire `#F5F3EC`** + accent **Émeraude `#22C55E`**, animations fluides `motion` sur `/`, `/sphera-live`, `/download`, `/pricing`, `/blogs` et `/blogs/:slug`.
- **Démo interactive sans compte (`/demo`)** : permet à tout visiteur de tester immédiatement une vraie fiche, un quiz, des flashcards et un audio sans s'inscrire.
- **Partage public sans mur de connexion (`/s/:token` et `/a/:token`)** : un lien envoyé dans WhatsApp affiche le vrai titre du cours en aperçu enrichi (OG tags) et laisse les camarades réviser librement avant un CTA doux d'inscription.
- **Parrainage étudiant (`growth.routes.ts`)** : lien perso `?ref=CODE` (accessible depuis le menu profil *Inviter un ami +3* et *Paramètres → Utilisation*). Dès que l'ami génère son **1er vrai cours**, **les deux reçoivent +3 générations bonus permanentes** (qui n'expirent pas le lundi ; plafond 5 parrainages récompensés/mois).
- **Programme Campus Ambassadors** : codes nominatifs créés dans l'admin, attribution automatique à l'inscription et suivi complet du funnel.
- **Blog SEO prérendu (16 articles)** : 16 guides complets (dont Cameroun Bac/BTS/Licence, Réviser hors-ligne, Sphera v2.5, Méthode 7 étapes, Annales 70/30, Active Recall, Anti-procrastination, IA & réflexion, Synergie CampusSphere × Sphera) avec **16 couvertures WebP sur-mesure** et prérendu HTML statique + JSON-LD + `og:image` absolus à chaque build Vite.

---

## 4. Architecture Technique de A à Z

### 4.1 Monorepo & Packages Partagés (`pnpm@9.15.9` + `Turborepo`)

```mermaid
flowchart TB
    subgraph Clients["Couche Frontend (Vercel + Mobile Capacitor)"]
        CS["apps/campus (@cs/campus)\nReact 18 · Vite 7 · Tailwind · Radix UI\nPort dev : 8080"]
        SP["apps/sphera (@cs/sphera)\nReact 18 · Vite 6 · Motion · React Flow · Capacitor\nPort dev : 5174"]
        PKGS["packages/*\n@cs/ui · @cs/types · @cs/api-client\n@cs/sso · @cs/i18n · @cs/brand"]
        CS --> PKGS
        SP --> PKGS
        CS <-->|"SSO Opaque postMessage / sso_code"| SP
    end

    subgraph Backend["Couche API & Temps Réel (AWS EC2 · Docker Compose · Nginx TLS)"]
        API["apps/backend (@cs/backend)\nNode 22 · Express 5 · TypeScript · Prisma 5\nPort prod : 10000 (dev : 3000)"]
        WS["WebSockets natifs (ws)\n/ws/notifications · /ws/chat · /ws/conversations · /ws/quiz-live"]
        CRON["Cron Jobs In-Process\n(Verrous distribués Redis)"]
        API --- WS
        API --- CRON
    end

    subgraph Data["Persistance & Services"]
        PG[("PostgreSQL (Supabase)\nSupavisor :6543 (app) / :5432 (migrations)")]
        RD[("Redis 7 Alpine\nPub/Sub WS · Rate Limit · Quiz Live · JTI · Locks")]
        S3[("Object Storage S3 / Supabase\nPDFs · Médias · Podcasts MP3 · APK Android")]
        AUTH["Supabase Auth (JWKS)\nEmail + Google OAuth"]
        COM["Notifications Externes\nResend (Email) · Firebase FCM · Web Push VAPID"]
    end

    subgraph AI["Orchestration IA & Médias"]
        MANTLE["AWS Bedrock Mantle (SigV4)\nMiniMax M2.5 · DeepSeek V3.2 · Z.ai GLM-5\nGemma 3 27B Vision · Claude Haiku 4.5"]
        FB["Fallbacks Cloud\nGoogle Gemini 2.5 Flash · Groq (gpt-oss-120b / Llama 4 Vision)"]
        TTS["TTS & Rendu\nAmazon Polly (Neural/Std) · Azure Speech\nTesseract OCR · Puppeteer Chromium PDF"]
    end

    CS -->|HTTPS REST + WSS| API
    SP -->|HTTPS REST + SSE + WSS| API
    API --> PG
    API --> RD
    WS --> RD
    API --> S3
    API --> AUTH
    API --> COM
    API --> MANTLE
    API --> FB
    API --> TTS
```

| Package partagé | Responsabilité exacte |
| :--- | :--- |
| **`@cs/ui`** | Primitives UI (Radix + Tailwind), utilitaire `cn`, icônes de marque (`SpheraIcon`, `GoogleIcon`). |
| **`@cs/types`** | Contrats TypeScript canoniques partagés front/back + encodage/décodage **Hashids 8 caractères** (Feistel 3 tours Base56, évitant d'exposer les IDs SQL bruts dans les URLs). |
| **`@cs/api-client`** | Résolution centralisée d'URL API (`getApiBase`), gestion d'erreurs HTTP et **`createSingleFlightRefresh`** (mutex empêchant plusieurs appels `/api/auth/refresh/` simultanés en cas de 401). |
| **`@cs/sso`** | Handshake cross-domain sécurisé `postMessage` (vérification stricte des origines HTTPS et `event.source`, échange par `sso_code` opaque sans jamais exposer de JWT en URL). |
| **`@cs/i18n`** | Internationalisation FR/EN unifiée (`setupI18n()`, `LanguageSwitcher`, vérification automatisée de parité des clés `pnpm i18n:check`). |
| **`@cs/brand`** | Actifs et constantes d'identité visuelle partagés. |

---

### 4.2 Architecture IA, RAG, Extraction & Résilience (`apps/backend/src/services/`)

1. **Routage IA Multi-Modèles (`services/ai/providers.ts` & `config/env.ts`) :**
   - **Fiches / Quiz / Flashcards / Mindmap / Script Audio :** **MiniMax M2.5** (`0,30 $/M in · 1,20 $/M out`) → fallback **DeepSeek V3.2** (`0,62 $ · 1,85 $`) → **Claude Haiku 4.5** (`1,00 $ · 5,00 $`) → **Gemini 2.5 Flash** → **Groq**.
   - **Annales (modes Complet & Rapide) :** **Z.ai GLM-5** (`1,00 $/M in · 3,20 $/M out`, haute précision raisonnement) → fallback **MiniMax M2.5 / DeepSeek V3.2** → **Claude Haiku 4.5** → **Gemini 2.5 Flash** → **Groq**.
   - **Tuteur IA / Q&A (synchrone & streaming SSE) :** **MiniMax M2.5** → **DeepSeek V3.2** → **Gemini 2.5 Flash** → **Groq**.
   - **Suggestions de questions :** **Groq (`openai/gpt-oss-120b`)** (ultra-rapide, gratuit) → Mantle → Gemini.
   - **Vision (photos dans le chat) :** **Bedrock Mantle Vision (`google.gemma-3-27b-it`, `0,23 $ · 0,38 $`)** → **Groq Vision (`llama-4-scout-17b`)** → **Gemini 2.5 Flash**.
   - **Garde-fou budgétaire automatique :** chaque appel est journalisé dans `AIUsageLog`. Dès que **90 %** du budget Bedrock (`BEDROCK_TOTAL_BUDGET_USD = 90 $`) est atteint, le trafic bascule **automatiquement sans coupure** vers Gemini 2.5 Flash et Groq.

2. **Pipeline RAG Adaptatif (`services/ai/rag.ts`) :**
   - Sous `25 000` caractères : document envoyé intégralement.
   - Au-delà (jusqu'à `500 000` chars) : découpage en chunks de `1 800` chars (overlap `300`), détection de titres de chapitres, expansion de la requête avec les 2 questions précédentes, scoring lexical/structurel, sélection des **6 meilleurs chunks** (`14 000` chars max) **réordonnés dans l'ordre original du cours**.

3. **Extraction Documentaire (`services/extraction.ts`) :**
   - PDF : `pdf-parse` (JS pur rapide) → `pdftotext` (Poppler) → **OCR `pdftoppm` + `tesseract -l fra+eng`** (jusqu'à 30 pages si PDF scanné).
   - Images (`.png`, `.jpg`, `.webp`) : **Tesseract OCR `fra+eng`**.
   - DOCX : extraction sécurisée XML (`adm-zip`, bornée anti-Zip-bomb à 25 Mo).

4. **Synthèse Audio (`ttsProvider.ts`) & Export PDF (`services/pdf/`) :**
   - TTS interchangeable : **Amazon Polly** (voix `Remi`/`Lea` FR, `Matthew`/`Joanna` EN, moteurs Neural/Standard) ou **Azure Speech** (`HenriNeural`/`DeniseNeural`). Les MP3 sont persistés sur S3/Supabase Storage.
   - Export PDF A4 : rendu HTML→PDF serveur via `puppeteer-core` / Chromium borné avec polices & CSS KaTeX embarqués offline.

5. **Résilience JSON (`services/ai/json.ts`) :**
   - Nettoyage balises markdown → extraction objet `{...}` → réparation automatique de JSON tronqué (`repairTruncatedJson`) pour ne jamais perdre une génération quasi complète.

---

### 4.3 Cartographie Complète de la Base de Données (~65 Modèles Prisma)

Base **PostgreSQL** hébergée sur **Supabase** (pooler transactionnel Supavisor `:6543` en runtime, session `:5432` pour `prisma migrate deploy`).

| Domaine | Modèles Prisma principaux |
| :--- | :--- |
| **Identité, Auth & Réseau** | `User`, `Connection`, `UserBlock`, `RevokedToken` |
| **Sphères & Project Hub** | `Sphere`, `SphereMember`, `SphereFile`, `SphereAnnouncement`, `SphereMilestone`, `SphereLink`, `SphereMeetingNote`, `SphereChecklistItem`, `SphereProjectArtifact`, `Task` |
| **Agora (Social & Ressources)** | `Post`, `PostLike`, `PostSave`, `PostImpactRating`, `Comment`, `CommentLike`, `PostReport`, `Resource`, `ResourceFolder`, `ResourceFolderItem`, `ResourceSave`, `ResourceView`, `ResourceImpactRating`, `ResourceReport`, `ResourceShareEvent` |
| **Messagerie & Notifications** | `Conversation`, `ConversationMember`, `Message`, `MessageReaction`, `MessageRead`, `ConversationReadReceipt`, `Notification`, `NotificationSettings`, `PushDevice` |
| **Événements & Partenaires** | `Event`, `EventAttendee`, `ImpactPartner`, `PartnerFollow`, `PartnerConversationMember`, `PartnerConversationReceipt` |
| **Sphera (Étude IA, 360° & Arena v2)** | `StudySession`, `Artefact`, `ChatThread` *(avec `subjectId`)*, `ChatMessage` *(avec `sources`, `attachments`)*, `AnnaleSession`, `QuizLiveSession` *(modes Arena + Défis 48 h)*, `QuizLiveParticipant` *(`guestToken`, `streak`, `lives`, `answersLog`)*, `StudySubject` *(`status`, `insightsCache`)*, `AgentInitiative`, `RevisionPlan`, `RevisionTask`, `StudyProgress`, `SpheraPreferences`, `UploadedFile` |
| **Quotas, Coûts & Growth** | `GenerationUsage`, `AIUsageLog`, `Ambassador`, `ReferralReward`, `AcquisitionEvent` |
| **Admin, Support & Qualité** | `AdminAuditLog`, `AppFeedback`, `AppReview`, `ContactMessage` |

---

### 4.4 Sécurité, Authentification & Infrastructure de Production

- **Auth & Sessions :** Supabase Auth (Email/Mot de passe + Google OAuth) validé par JWKS côté backend + JWT applicatifs (access/refresh), révocation JTI dans Redis + DB (`RevokedToken`), cookies sécurisés et support natif Capacitor.
- **Sécurité applicative :** `Helmet`, CORS par liste blanche stricte, vérification `csrfOrigin.ts`, rate-limiting distribué Redis (impossible à désactiver en prod via `assertProductionConfig()`), validation Zod sur toutes les routes, vérification MIME + **magic bytes** à l'upload, sanitisation anti-injection de prompts (balises XML + `sanitizeField`), sanitisation XSS sur le rendu Markdown (`sanitizeHref`), protection anti-open-redirect sur le SSO.
- **Hébergement & CI/CD :**
  - **Frontends :** **Vercel** (2 projets : `apps/campus` → `campussphere.app`, `apps/sphera` → `sphera.campussphere.app`).
  - **Backend + Redis :** **AWS EC2 (Ubuntu ARM64)** via **Docker Compose** (`mem_limit: 900m` backend + `redis:7-alpine` `96m`) derrière **Nginx + Certbot TLS** (`api.campussphere.app`) avec relais HTTP/1.1 Upgrade pour les 4 endpoints WebSocket (`/ws/notifications/`, `/ws/chat/:id/`, `/ws/conversations/:id/`, `/ws/quiz-live/:roomCode/`).
  - **Stockage & Base :** **Supabase** (PostgreSQL + Auth + Object Storage S3-compatible pour cours, MP3 et APK).
  - **CI/CD :** **CircleCI** (`.circleci/config.yml`) : `prisma validate`, `typecheck`, `lint`, `i18n:check`, tests Vitest, builds, et **build Android Release APK signé** (sans Android Studio local).

---

## 5. Modèle Économique, Quotas, Coûts IA & Stratégie de Lancement

*(Détail complet dans [`SPHERA_PREMIUM_STRATEGY.md`](./SPHERA_PREMIUM_STRATEGY.md) v4.2)*

### 5.1 Règles Actuelles (Bêta Ouverte Gratuite)
- **Quota hebdomadaire :** **10 générations / semaine** par étudiant (réinitialisé chaque lundi, réservation atomique transactionnelle dans `generationQuota.ts` avec remboursement automatique en cas d'erreur IA).
  - Outil complet (Fiche, Annale, Quiz complet, Audio, Schéma) = **`1.0 gén`**.
  - Génération ciblée (par chapitre, surlignage, régénération) = **`0.5 gén`**.
  - Tuteur IA & Notes personnelles = **Gratuit** *(fair-use doux)*.
- **Bonus permanent par parrainage :** **+3 générations** dans `user.bonusGenerations` (n'expirent jamais) pour le parrain ET le filleul dès le 1er cours généré (max 5/mois).

### 5.2 Futur Modèle Monétisation (Packs Prépayés Mobile Money — Sans Abonnement)
Conçu sur le modèle des **forfaits télécom africains** (MTN MoMo / Orange Money via **Campay / NotchPay**, puis **CinetPay** Afrique francophone et **Stripe/LemonSqueezy** International) :

| Pack *(crédits permanents)* | Prix Cameroun (XAF) | Prix International *(Phase 2)* | Marge nette estimée *(Free Tier → Hors Free Tier Polly)* |
| :--- | :---: | :---: | :---: |
| **⚡ Pack Rush CC (+20 gén)** | **500 FCFA** | — | **78 % → 58 %** *(34 % même en 100 % Annales GLM-5)* |
| **🔥 Pack Partiels (+65 gén)** | **1 500 FCFA** *(1 000 FCFA lancement)* | **4,99 €** *(~94 % marge)* | **76 % → 54 %** |
| **🎓 Pack Semestre (+200 gén)** | **4 000 FCFA** | **12,99 €** *(~94 % marge)* | **72 % → 47 %** |
| **👥 Pack Promo / Délégué (5 codes × 65 gén)** | **5 000 FCFA** | — | Remplace les pools complexes par 5 codes prépayés |

- **Coût moyen pondéré IA réel** (`70 % MiniMax` + `20 % Annales GLM-5` + `10 % Audio` + `Q&A`) : **5,4 FCFA / génération** (sous Free Tier Polly ≤ 200 podcasts/mois) · **10,3 FCFA / génération** (hors Free Tier Polly).
- **Point de vigilance coûts :** Amazon Polly Neural coûte ~`51 FCFA/podcast` au-delà des 200 podcasts/mois gratuits → garde-fou prévu (Audio = 2 générations ou bascule Polly Standard pour le gratuit).
- **Seuil d'autofinancement :** pour **200 étudiants gratuits** (40 % actifs/sem ≈ `20,9 $/mois`), il suffit de **12 Packs Partiels (1 500 FCFA) / mois** (6 % de conversion) pour financer 100 % de l'IA.
- **Critère de déclenchement du payant :** uniquement après validation de la rétention S+1 et dès que ≥ 15 % des actifs tapent 10/10 générations ou ≥ 20 inscrits sur la liste d'attente Pro.

### 5.3 Stratégie de Distribution & Croissance (v3.0 + Arena v2)
1. **Phase 1 — Lancement Cameroun & Afrique francophone (Rentrée Janvier / Partiels S1) :**
   - **Arme virale n°1 — Défis Asynchrones 48 h (`60 Seconds of Fame`) :** balancer 1 lien **Sphera Arena** dans un groupe WhatsApp de promo (*« Qui bat mon score en 60s avant demain 20h ? »*, zéro compte) → les joueurs arrivent sur le **Bilan personnel des erreurs** et cliquent sur *« Comprendre mes erreurs avec Sphera »*.
   - **Arme virale n°2 — Fiches & Annales « Cheval de Troie » (`/s/...`, `/a/...`) + Radar d'Examen :** montrer concrètement comment Sphera croise cours et anciennes épreuves pour révéler les chapitres les plus probables.
   - **Réseau Créateurs & Délégués :** liens nominatifs trackés (`?ref=CODE&utm_source=...`), vidéos courtes 20s (Radar d'Examen, Dictée vocale agentique, Défi 60s WhatsApp), défis Live amphi par **QR Code plein écran**.
   - **Programme Campus Ambassadors :** convertir les top utilisateurs/parrains en ambassadeurs officiels de leur université/école.
2. **Phase 2 — Médias Tech Africains & Plateformes de Lancement :**
   - Médias locaux/africains : *Startup Cameroun, Digital Business Africa, Agence Ecofin, TechCabal, Disrupt Africa*.
   - Annuaires & Launchpads : *Uneed, Fazier, There's An AI For That, Futurepedia, BetaList*, puis **Product Hunt**.
3. **Phase 3 — Conversion vers CampusSphere & Expansion :**
   - Activer les Sphères de Cours/Projets dans les facultés où Sphera a déjà conquis les promos, puis lancer **CampusSphere Mobile (Capacitor)** et l'ouverture **Internationale**.

---

## 6. Identité Visuelle, Glossaire Officiel & Guide d'Onboarding Dev

### 6.1 Identité Visuelle & Voix de Marque
- **Sphera (DA Éditoriale) :**
  - Surfaces principales : **Obsidienne `#090B0D`** ↔ **Papier Ivoire `#F5F3EC`**
  - Couleur d'accent unique : **Émeraude `#22C55E`**
  - Esthétique : éditoriale, tactile, minimaliste (références *Linear, Stripe Press, Kinfolk*), zéro look « template IA néon violet ».
- **CampusSphere :**
  - Couleur signature : **Orange `#FF9800`**, synergie visuelle avec le vert Sphera sur le pont SSO.
- **Ton de voix :** direct, clair, étudiant mais exigeant, ancré dans le réel. On bannit les mots creux (*« révolutionnaire », « propulsé par une IA de pointe »*) au profit de bénéfices concrets (*« photo de cahier → fiche + quiz en 30s »*).

### 6.2 Glossaire Interne (Même Langage pour Toute l'Équipe)
- **Agora :** partie publique de CampusSphere (fil social, bibliothèque de cours, événements, partenaires).
- **Sanctuaire / Sphère :** espace privé dédié à un **Cours**, un **Projet** ou une **Communauté** dans CampusSphere.
- **Session (`StudySession`) :** espace d'étude créé dans Sphera à partir d'un cours (PDF, photo, texte).
- **Artefact :** outil généré et cumulable dans une session (Fiche, Quiz, Flashcards, Mindmap, Podcast Audio, Note, Annale).
- **Génération (`1.0` ou `0.5`) :** unité de quota IA consommée pour produire un artefact.
- **Matière 360° (`StudySubject`) :** QG privé d'une discipline dans Sphera v3.0 réunissant ses Cours, ses Annales croisées, son **Radar d'Examen**, son Score de Préparation (`0–100 %`) et son Chat persistant multi-sources. *(Ne jamais dire « Workspace » ni « Artefact » à un étudiant.)*
- **Radar d'Examen :** classement déterministe (`0 $` IA) des chapitres d'une Matière selon leur fréquence aux anciennes épreuves croisée avec le score actuel de l'étudiant.
- **Sphera Live / Sphera Arena v2 :** arène de révision sociale (Live synchrone avec QR Code amphi + **Défis Asynchrones 48 h** pour WhatsApp : *Clash Classique*, *60 Seconds of Fame*, *Survie 3 Vies*, etc., accessibles sans compte).
- **Score d'Impact :** indicateur de contribution utile d'un étudiant sur CampusSphere (ressources partagées et qualité des posts).
- **SSO Opaque :** connexion transparente 1 clic entre CampusSphere et Sphera sans jamais faire transiter de mot de passe ni de JWT dans l'URL.
- **Campus Ambassador :** étudiant relais officiel disposant de son code `?ref=`, de statistiques suivies en admin et d'avantages dédiés.

### 6.3 Guide Express pour Tout Nouveau Développeur

**Prérequis :** Node.js `>= 20` (recommandé Node 22), `pnpm@9.15.9`, PostgreSQL (ou URL Supabase), Redis (optionnel en local avec `SINGLE_INSTANCE=true`).

```bash
# 1. Installation à la racine du monorepo
pnpm install

# 2. Configuration backend & Prisma
cp apps/backend/.env.example apps/backend/.env
pnpm --filter @cs/backend exec prisma generate
pnpm --filter @cs/backend exec prisma migrate deploy

# 3. Lancer les 3 serveurs en développement
pnpm dev:backend   # API + WebSockets -> http://127.0.0.1:3000
pnpm dev:campus    # CampusSphere     -> http://localhost:8080
pnpm dev:sphera    # Sphera           -> http://localhost:5174

# 4. Vérifications obligatoires avant toute Pull Request
pnpm --filter @cs/backend exec prisma validate
pnpm typecheck
pnpm lint
pnpm i18n:check
pnpm test
pnpm build
```

**5 Règles d'or du repo :**
1. **Ne jamais utiliser `prisma migrate dev`** sur la base de production (toujours `prisma migrate deploy`).
2. **Toute nouvelle route IA** doit passer par `checkGenerationQuota` + `reserveGenerationQuota` + `refundGenerationQuota` en cas d'erreur, et loguer son coût dans `AIUsageLog`.
3. **Toute clé texte visible côté frontend** doit exister en **FR et EN** (vérifié par `pnpm i18n:check`).
4. **Ne jamais casser le mobile Capacitor** : préserver les origines `https://localhost` / `capacitor://localhost`, éviter les APIs browser-only non gardées, et tester en largeur `360px`.
5. **Toujours consulter la doc technique détaillée** selon son domaine : [`ARCHITECTURE.md`](./ARCHITECTURE.md), [`API_CONTRACT.md`](./API_CONTRACT.md), [`DEPLOYMENT.md`](./DEPLOYMENT.md), [`SERVER_OPERATIONS_HANDBOOK.md`](./SERVER_OPERATIONS_HANDBOOK.md), [`MOBILE_ANDROID_RELEASE.md`](./MOBILE_ANDROID_RELEASE.md), [`SPHERA_PREMIUM_STRATEGY.md`](./SPHERA_PREMIUM_STRATEGY.md).
