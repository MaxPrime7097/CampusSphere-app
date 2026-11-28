# Sphera — Dossier Technique Complet : Architecture, Modèles, Répartition et Fonctionnalités

> **Objet du document :** Synthèse technique détaillée et exploitable pour rapport (architecture logicielle, modélisation des données, routage IA, pipeline documentaire, répartition des responsabilités dans le monorepo et catalogue exhaustif des fonctionnalités) de **Sphera**, l'écosystème d'apprentissage assisté par IA de **CampusSphere**.  
> **Périmètre vérifié :** Code source réel de `apps/sphera`, `apps/campus`, `apps/backend` et `packages/*` (`@cs/ui`, `@cs/types`, `@cs/api-client`, `@cs/sso`, `@cs/i18n`, `@cs/brand`).

---

## Table des matières

1. [Résumé exécutif et positionnement produit](#1-résumé-exécutif-et-positionnement-produit)
2. [Architecture globale et répartition dans le monorepo](#2-architecture-globale-et-répartition-dans-le-monorepo)
3. [Modèles de données (PostgreSQL & Prisma ORM)](#3-modèles-de-données-postgresql--prisma-orm)
4. [Architecture IA, routage multi-fournisseurs et pipeline RAG](#4-architecture-ia-routage-multi-fournisseurs-et-pipeline-rag)
5. [Pipeline d'extraction documentaire, synthèse audio et export PDF](#5-pipeline-dextraction-documentaire-synthèse-audio-et-export-pdf)
6. [Catalogue détaillé des fonctionnalités de Sphera](#6-catalogue-détaillé-des-fonctionnalités-de-sphera)
7. [Cartographie des API REST et WebSockets](#7-cartographie-des-api-rest-et-websockets)
8. [Sécurité, authentification SSO et intégration avec CampusSphere](#8-sécurité-authentification-sso-et-intégration-avec-campussphere)
9. [Infrastructure, déploiement, télémétrie et observabilité](#9-infrastructure-déploiement-télémétrie-et-observabilité)

---

## 1. Résumé exécutif et positionnement produit

**Sphera** est le module et l'application d'étude intelligente intégrés à l'écosystème étudiant **CampusSphere**. Conçue initialement comme un ensemble d'outils de génération ponctuels (V1), la plateforme a évolué vers un **environnement de travail académique complet (V2 / V3)** combinant :

- **Une application web standalone dédiée** (`apps/sphera`, déployée sur `sphera.campussphere.app`) offrant une interface spécialisée sans distraction (lecteur de cours, workspace 3 colonnes à artefacts multiples, chat IA multi-fils avec streaming SSE, quiz multijoueur temps réel).
- **Une intégration native dans le réseau social CampusSphere** (`apps/campus`, déployée sur `campussphere.app`) permettant de déclencher des révisions en 1 clic directement depuis une ressource partagée ou un fichier de sphère, puis de basculer de façon transparente vers Sphera Standalone via un mécanisme de **Single Sign-On (SSO) cross-domain**.
- **Un backend unifié Node.js 22 / Express 5 / TypeScript / Prisma** (`apps/backend`, issu d'une migration complète depuis Django) hébergeant l'extraction documentaire (PDF/DOCX/Images OCR), l'orchestration multi-modèles IA (Amazon Bedrock Mantle, Google Gemini, Groq), la synthèse vocale podcast (Amazon Polly / Azure Speech), la génération PDF serveur (Puppeteer/Chromium), les WebSockets temps réel avec fan-out Redis, et le suivi fin des quotas et coûts IA.

---

## 2. Architecture globale et répartition dans le monorepo

Le projet repose sur un **monorepo géré par `pnpm` workspaces (`pnpm@9.15.9`) et orchestré par Turborepo (`turbo.json`)**.

### 2.1 Vue d'ensemble système

```mermaid
flowchart TB
    subgraph Clients["Couche Frontend (Vercel)"]
        CS["CampusSphere App<br/>apps/campus (@cs/campus)<br/>React 18 · Vite · Tailwind"]
        SP["Sphera Standalone App<br/>apps/sphera (@cs/sphera)<br/>React 18 · Vite · React Flow"]
        PKGS["Packages Partagés<br/>@cs/ui · @cs/types · @cs/api-client<br/>@cs/sso · @cs/i18n · @cs/brand"]
        CS --> PKGS
        SP --> PKGS
        CS <-- "SSO postMessage<br/>(iframe / popup / fragment)" --> SP
    end

    subgraph Backend["Couche API & Temps Réel (Render / Docker)"]
        API["Backend API<br/>apps/backend (@cs/backend)<br/>Node 22 · Express 5 · TypeScript"]
        WS["WebSocket Server (ws)<br/>/ws/quiz-live/:roomCode/"]
        JOBS["Jobs Planifiés In-Process<br/>(verrouillage Redis)"]
        API --- WS
        API --- JOBS
    end

    subgraph Data["Données & État"]
        PG[("PostgreSQL (Supabase)<br/>Prisma 5 ORM<br/>Supavisor :6543 / :5432")]
        RD[("Redis<br/>Pub/Sub WS · Rate Limit · Locks")]
        S3[("Object Storage (S3 / Supabase)<br/>Cours · Audio MP3 · Uploads")]
    end

    subgraph AI["Fournisseurs IA & Médias Externes"]
        MANTLE["Amazon Bedrock Mantle (SigV4)<br/>DeepSeek V3.2 · MiniMax M2.5 · Claude Haiku 4.5"]
        FALLBACK["Fallbacks Cloud<br/>Google Gemini 2.5 Flash · Groq (gpt-oss-120b)"]
        TTS["Synthèse Vocale (TTS)<br/>Amazon Polly (Neural/Std) · Azure Speech"]
    end

    CS -->|HTTPS REST + SSE| API
    SP -->|HTTPS REST + SSE + WSS| API
    API --> PG
    API --> RD
    WS --> RD
    API --> S3
    API --> MANTLE
    API --> FALLBACK
    API --> TTS
```

### 2.2 Répartition des responsabilités par workspace

| Workspace | Package | Rôle dans l'écosystème Sphera | Technologies principales |
|---|---|---|---|
| **`apps/sphera`** | `@cs/sphera` | Application standalone d'étude : Dashboard, création de sessions, espace 3 colonnes (lecteur + artefacts + chat multi-fils), mindmap interactive, lecteur podcast, Sphera Live (Host & Join), paramètres et statistiques. | React 18, Vite 6, React Router 6, TanStack Query 5, React Flow 11, KaTeX, jsPDF, Tailwind CSS, Phosphor Icons. |
| **`apps/campus`** | `@cs/campus` | Portail principal CampusSphere. Intègre un module léger (`src/sphera/`) : `StudyToolsModal` (génération 1 clic sur ressource ou fichier de sphère), `SpheraHome`, `StudySessionDetail`, `AnnaleDetail`, `SpheraSSORedirect`, les endpoints SSO (`/sso/bridge`, `/sso/popup`), et le cockpit admin `AdminSpheraPage`. | React 18, Vite, TanStack Query, Recharts (admin), Tailwind CSS, Radix UI. |
| **`apps/backend`** | `@cs/backend` | API REST unifiée (`/api/sphera/*`, `/api/study/*`, `/api/sphera/planner/*`, `/api/revision-plan/*`, `/api/quiz-live/*`, `/api/admin/*`), serveur WebSocket natif (`ws`), orchestration IA, extraction PDF/OCR, synthèse TTS, export PDF Puppeteer, gestion des quotas et coûts. | Node 22, Express 5, TypeScript, Prisma 5, Zod, `ws`, `ioredis`, `@aws-sdk/client-bedrock-runtime`, `@aws-sdk/client-polly`, `@aws-sdk/client-s3`, `puppeteer-core`, `pdf-parse`, `adm-zip`. |
| **`packages/types`** | `@cs/types` | Contrats TypeScript canoniques partagés (`StudySession`, `AnnaleSession`, `FicheContent`, `QuizContent`, `FlashcardsContent`, `MindMapContent`, `AudioContent`, `GenerationQuota`, `SpheraPreferencesData`, `SpheraStatsData`, etc.). | TypeScript. |
| **`packages/api-client`** | `@cs/api-client` | Client HTTP unifié avec gestion automatique du rafraîchissement JWT par mutex (`performRefreshRaw`) et méthodes typées pour les routes `/api/sphera/*`. | TypeScript, Fetch API. |
| **`packages/sso`** | `@cs/sso` | Protocole de SSO cross-domain entre `campussphere.app` et `sphera.campussphere.app` (`attemptSilentSso`, `openSsoPopup`, `sendSsoTokens`, liste blanche stricte des origines). | TypeScript, `window.postMessage`. |
| **`packages/ui`** | `@cs/ui` | Design system partagé (Radix + Tailwind) : `Button`, `Badge`, `Dialog`, `Tabs`, `SharedTabs`, `Progress`, `Skeleton`, `Alert`, `Select`, `SpheraIcon`, utilitaire `cn`. | React 18, Radix UI, Tailwind CSS. |
| **`packages/i18n`** | `@cs/i18n` | Internationalisation FR/EN partagée (`LanguageSwitcher`, `I18nProvider`, `useLanguage`, scripts de vérification/traduction de locales). | `i18next`, `react-i18next`. |
| **`packages/brand`** | `@cs/brand` | Actifs et éléments d'identité visuelle partagés. | Assets / TypeScript. |

### 2.3 Répartition interne des répertoires clés

#### Backend (`apps/backend/src/`)
- **`routes/`** : `sphera.routes.ts` (2 235 lignes : génération, artefacts, threads, Q&A SSE, annales, partage, stats, préférences, export PDF), `planner.routes.ts` (739 lignes : matières, planning, rééquilibrage, tâches), `quizLive.routes.ts` (477 lignes : création manuelle/IA/JSON, lobby, gestion host), `admin.routes.ts` (télémétrie Bedrock et quotas).
- **`services/ai/`** :
  - `index.ts` : validation d'entrées/sorties (`MIN_SOURCE_CHARS = 50`, `MAX_SOURCE_CHARS = 500_000`), orchestration des appels outils, Q&A, streaming, annales, suggestions et génération sur sélection.
  - `providers.ts` : routage par tâche, signature AWS SigV4 pour Bedrock Mantle, clients Bedrock Runtime, Gemini, Groq, streaming SSE, calcul et journalisation des coûts (`AIUsageLog`), garde-fou budgétaire.
  - `prompts.ts` : détection heuristique de langue (`fr`/`en`/`es`), mandats linguistiques stricts, personas (extracteur JSON strict vs tuteur pédagogique), prompts de tous les outils et résolution de langue Q&A.
  - `rag.ts` : chunking adaptatif, scoring lexical/structurel, expansion contextuelle, fenêtrage d'historique conversationnel.
  - `userContext.ts` : chargement et cache (TTL 5 min) du profil académique (`User`) et des préférences (`SpheraPreferences`), sanitisation anti-injection de prompt.
  - `json.ts` : parseur JSON résilient en 3 passes (nettoyage balises markdown, extraction d'objet externe, réparation de JSON tronqué).
- **`services/`** : `extraction.ts` (PDF/DOCX/TXT/MD/Images OCR), `ttsProvider.ts` (Amazon Polly & Azure Speech), `pdf/pdfGenerator.ts` + `pdf/templates.ts` (rendu PDF A4 Chromium), `planner/revisionScheduler.ts` (algorithme déterministe de planification), `storage.ts` (S3 / local).
- **`realtime/`** : `websocket.ts` (routage upgrade HTTP -> WS), `quizLiveSocket.ts` (moteur temps réel Sphera Live), `hub.ts` (pub/sub multi-instances Redis).
- **`middleware/`** : `generationQuota.ts` (vérification et incrémentation du quota hebdomadaire `WEEKLY_LIMIT = 10`).

#### Frontend Standalone (`apps/sphera/src/`)
- **`pages/`** : `Landing.tsx`, `Login.tsx`, `Register.tsx`, `GuestResult.tsx`, `Dashboard.tsx`, `CreateSession.tsx`, `SessionDetail.tsx`, `AnnaleDetail.tsx`, `ChatPage.tsx`, `PlannerPage.tsx`, `QuizLiveHome.tsx`, `QuizLiveHost.tsx`, `QuizLiveJoin.tsx`, `SpheraLiveShowcase.tsx`, `Pricing.tsx`, `Blogs.tsx`, `BlogDetail.tsx`, pages légales.
- **`components/app/`** : `StudyWorkspacePanel.tsx`, `ChapterFicheView.tsx`, `ResultViews.tsx` (vues Fiche, Quiz, Flashcards, Mindmap React Flow, Audio, Annale), `ArtefactList.tsx`, `ChatThreadBar.tsx`, `CourseTextReader.tsx`, `DocumentImageViewer.tsx`, `TextSelectionToolbar.tsx`, `InlineSpheraExplanation.tsx`, `CommandMenu.tsx`, `QuestionSuggestions.tsx`, `QuotaIndicator.tsx`, `GenerateScopeModal.tsx`, `PasteTextModal.tsx`, `SearchModal.tsx`, `ShareModal.tsx`.
- **`components/quiz-live/`** : `QuizSetupForm.tsx`, `QuestionDisplay.tsx`, `TimerBar.tsx`, `Leaderboard.tsx`, `QuizQuestionsDrawer.tsx`.
- **`components/planner/`** : `TodayWidget.tsx`.
- **`components/settings/`** : `SpheraSettingsModal.tsx`, `ActivityStreakGrid.tsx`.
- **`hooks/` & `utils/`** : `useSpheraQueries.ts` (TanStack Query), `useQuizSocket.ts`, `useDownloadPDF.ts` (jsPDF client), `podcastPlayerStore.ts`, `audioManager.ts`, `extractChapters.ts`, `normalizeAiResponse.ts`, `sessionCache.ts`, `detectLanguage.ts`, `theme.ts`.

---

## 3. Modèles de données (PostgreSQL & Prisma ORM)

Le schéma est défini dans `apps/backend/prisma/schema.prisma` sur PostgreSQL (via Supabase et Supavisor). Les clés primaires des entités métier sont des **entiers auto-incrémentés** (`Int @id @default(autoincrement())`), encodés en URL sous forme de **Hashids réversibles à 8 caractères** (`encodeHashId` / `decodeHashId` via Feistel 3 tours + alphabet Base56 dans `apps/backend/src/lib/hashids.ts`).

### 3.1 Diagramme entité-relation (domaine Sphera)

```mermaid
erDiagram
    User ||--o{ StudySession : "possède (owner)"
    User ||--o{ Artefact : "possède"
    User ||--o{ ChatThread : "possède"
    User ||--o{ AnnaleSession : "possède"
    User ||--o{ QuizLiveSession : "héberge (host)"
    User ||--o{ QuizLiveParticipant : "participe"
    User ||--o{ GenerationUsage : "consomme quota"
    User ||--o{ AIUsageLog : "génère coût IA"
    User ||--o| SpheraPreferences : "configure"
    User ||--o{ StudySubject : "déclare"
    User ||--o{ RevisionPlan : "planifie"

    Resource ||--o{ StudySession : "source (XOR)"
    SphereFile ||--o{ StudySession : "source (XOR)"
    Sphere ||--o{ StudySession : "partage (sharedSphere)"
    StudySubject ||--o{ StudySession : "regroupe"

    Resource ||--o{ AnnaleSession : "sujet (resource)"
    Resource ||--o{ AnnaleSession : "cours réf. (coursResource)"
    Sphere ||--o{ AnnaleSession : "partage (sharedSphere)"
    StudySubject ||--o{ AnnaleSession : "regroupe"

    StudySession ||--o{ Artefact : "contient"
    StudySession ||--o{ ChatThread : "héberge"
    StudySession ||--o{ RevisionTask : "cible"

    ChatThread ||--o{ ChatMessage : "contient"
    QuizLiveSession ||--o{ QuizLiveParticipant : "accueille"

    RevisionPlan ||--o{ RevisionTask : "contient"
    StudySubject ||--o{ RevisionTask : "concerne"
```

### 3.2 Détail des modèles Prisma du domaine Sphera

#### A. Sessions d'étude et artefacts (`StudySession`, `Artefact`, `ChatThread`, `ChatMessage`)

1. **`StudySession` (`study_sessions`)**
   - **Rôle :** Conteneur central d'un document étudié (ou conteneur virtuel `__sphera_standalone_chat__` pour les discussions libres sans document).
   - **Sources mutuellement exclusives :** `resourceId` (vers `Resource`) **XOR** `sphereFileId` (vers `SphereFile`), plus `sourceFilename`. La distinction évite la collision d'IDs qui existait dans l'ancien backend Django.
   - **Contenu & extraction :**
     - `extractedText` (`String`, jamais renvoyé dans les listes, utilisé côté serveur pour le RAG, la régénération de fiche et l'ajout d'outils).
     - `pageCount` (`Int`, défaut `1`).
     - `toolTypes` (`StudyToolType[]` : `FICHE | QUIZ | FLASHCARDS | MINDMAP | AUDIO`).
     - `content` (`Json`) : stocke les outils générés V1/V2/V3 par clé (`fiche`, `quiz`, `flashcards`, `mindmap`, `audio`).
     - `ficheContent` (`Json?`) : fiche unique structurée par chapitres (écrasée lors d'une régénération).
     - `qaHistory` (`Json`) : historique Q&A historique (`[{ question, answer, created_at }]`).
     - `suggestions` (`Json`) : 4 questions suggérées générées une fois et mises en cache sur la ligne.
   - **Partage & organisation :** `isShared` (`Boolean`), `sharedSphereId` (`Int?`), `subjectId` (`Int?`).
   - **Index :** `[ownerId, createdAt]`, `[sharedSphereId, isShared]`, `[subjectId]`.

2. **`Artefact` (`artefacts`)**
   - **Rôle :** Représente les générations multiples et cumulables rattachées à une même `StudySession` (modèle inspiré de YouLearn).
   - **Champs clés :** `sessionId`, `ownerId`, `type` (`'quiz' | 'flashcards' | 'mindmap' | 'audio' | 'note' | 'annale_rapide' | 'annale_complete'`), `title`, `subtitle`, `content` (`Json`), `targetChapter` (`String?`), `fromSelection` (`Boolean`), `selectionText` (`String? @db.Text`).
   - **Index :** `[sessionId, createdAt]`, `[ownerId, createdAt]`.

3. **`ChatThread` (`sphera_chat_threads`) & `ChatMessage` (`sphera_chat_messages`)**
   - **Rôle :** Fils de discussion thématiques multiples sur un même cours ou en mode chat libre autonome.
   - **`ChatThread` :** `id`, `sessionId`, `ownerId`, `title` (défaut `"Discussion générale"`), `createdAt`, `updatedAt`.
   - **`ChatMessage` :** `id`, `threadId`, `role` (`'user' | 'assistant'`), `content` (`@db.Text`), `createdAt`.

#### B. Correction d'annales (`AnnaleSession`)

4. **`AnnaleSession` (`annale_sessions`)**
   - **Rôle :** Session dédiée à la correction d'une épreuve d'examen.
   - **Champs clés :** `ownerId`, `mode` (`AnnaleMode` : `COMPLETE | RAPIDE`), `sourceFilename`, `resourceId` (sujet d'examen), `coursResourceId` (cours de référence optionnel pour citer `source_cours`), `content` (`Json` : `{ titre, sections[].questions[], conseils_generaux }`), `extractedText` (persisté pour rendre le Q&A fonctionnel), `qaHistory` (`Json`), `isShared`, `sharedSphereId`, `subjectId`.

#### C. Quiz multijoueur temps réel (`QuizLiveSession`, `QuizLiveParticipant`)

5. **`QuizLiveSession` (`quiz_live_sessions`)**
   - **Champs clés :** `roomCode` (`String @unique`, code alphanumérique 6 caractères), `hostId`, `title`, `questions` (`Json` : tableau de `{ question, options[4], correctIndex, timeLimit, points }`), `status` (`QuizLiveStatus` : `WAITING | ACTIVE | QUESTION_ACTIVE | QUESTION_RESULTS | FINISHED`), `currentQuestionIndex` (`Int`, défaut `-1`).

6. **`QuizLiveParticipant` (`quiz_live_participants`)**
   - **Champs clés :** `sessionId`, `userId` (`Int?`, nullable pour les joueurs invités/anonymes), `displayName`, `score` (`Int`), `answers` (`Json`).
   - **Contraintes & Index :** `@@unique([sessionId, userId])`, `@@index([sessionId, score])`.

#### D. Quotas, coûts IA et préférences (`GenerationUsage`, `AIUsageLog`, `SpheraPreferences`)

7. **`GenerationUsage` (`generation_usages`)**
   - **Rôle :** Suivi du quota hebdomadaire par étudiant (supporte les coûts fractionnaires `0.5` et `1.0`).
   - **Champs clés :** `userId`, `weekStartDate` (`DateTime @db.Date`, lundi de la semaine), `count` (`Float`, défaut `0`). Contrainte `@@unique([userId, weekStartDate])`.

8. **`AIUsageLog` (`ai_usage_logs`)**
   - **Rôle :** Journalisation de chaque appel LLM pour le pilotage budgétaire et l'arrêt automatique Bedrock.
   - **Champs clés :** `userId?`, `provider` (ex. `bedrock-mantle-deepseek`, `bedrock-mantle-minimax`, `bedrock-mantle-claude`, `gemini`, `groq`), `model`, `toolType`, `inputTokensEstimate`, `outputTokensEstimate`, `estimatedCostUSD` (`Float`), `createdAt`.

9. **`SpheraPreferences` (`sphera_preferences`)**
   - **Rôle :** Préférences pédagogiques et d'interface injectées dans les prompts IA et appliquées dans le client.
   - **Champs clés :** `userId` (`@unique`), `defaultLanguage` (`'auto' | 'fr' | 'en'`), `detailLevel` (`'court' | 'standard' | 'detaille'`), `tone` (`'decontracte' | 'formel'`), `quizQuestionCount` (`Int?`, 5–30 ou `null` = auto), `quizTimeLimit` (`Int`, défaut `15`s, 5–60), `flashcardCount` (`Int?`, 5–30 ou `null` = auto), `theme` (`'system' | 'sombre' | 'clair'`).

#### E. Planificateur de révision proactif (`StudySubject`, `RevisionPlan`, `RevisionTask`)

10. **`StudySubject` (`study_subjects`)** : Matières déclarées (`ownerId`, `name`, `examDate` au format `YYYY-MM-DD`, `weight` 1–5, `color` hex).
11. **`RevisionPlan` (`revision_plans`)** : Plan généré (`ownerId`, `startDate`, `endDate`, `dailyLoad` 1–3, `restDays` JSON `[0..6]`, `status` `'actif' | 'termine' | 'archive'`).
12. **`RevisionTask` (`revision_tasks`)** : Tâche quotidienne (`planId`, `subjectId`, `sessionId?`, `scheduledDate`, `phase` `'decouverte' | 'ancrage' | 'validation'`, `actionType` `'fiche' | 'flashcards' | 'quiz' | 'annale' | 'relecture'`, `chapterTitle?`, `label`, `estimatedMinutes`, `isDone`, `completedAt?`, `position`).

---

## 4. Architecture IA, routage multi-fournisseurs et pipeline RAG

L'architecture IA est implémentée dans `apps/backend/src/services/ai/`. Elle est conçue pour optimiser simultanément **la qualité pédagogique**, **la latence**, **la résilience** et **le budget AWS**.

### 4.1 Routage des modèles et chaînes de fallback (`providers.ts`)

Le backend utilise principalement **Amazon Bedrock Mantle** (API compatible OpenAI `/chat/completions` et Anthropic `/anthropic/v1/messages`, authentifiée via **AWS Signature V4** `@smithy/signature-v4` ou Bearer key), avec bascule vers **Google Gemini** et **Groq**.

La sélection du modèle primaire structuré (`primaryStructured`) est configurable via `BEDROCK_MANTLE_PRIMARY_STRUCTURED` (`deepseek` par défaut, ou `minimax`).

| Type de tâche | Chaîne de fallback (Synchrone) | Chaîne de fallback (Streaming SSE) | Plafond `max_tokens` |
|---|---|---|---|
| **Fiche de révision** (`fiche`) | `primaryStructured` (DeepSeek V3.2 / MiniMax M2.5) → `secondaryStructured` → Claude Haiku 4.5 (Mantle) → Gemini 2.5 Flash → Groq | — | `7 000` |
| **Quiz interactif** (`quiz`) | `primaryStructured` → `secondaryStructured` → Claude Haiku 4.5 → Gemini 2.5 Flash → Groq | — | `6 000` |
| **Flashcards** (`flashcards`) | `primaryStructured` → `secondaryStructured` → Claude Haiku 4.5 → Gemini 2.5 Flash → Groq | — | `4 096` |
| **Mindmap** (`mindmap`) | `primaryStructured` → `secondaryStructured` → Claude Haiku 4.5 → Gemini 2.5 Flash → Groq | — | `4 000` |
| **Script Podcast Audio** (`audio`) | `primaryStructured` → `secondaryStructured` → Claude Haiku 4.5 → Gemini 2.5 Flash → Groq | — | `4 000` |
| **Correction d'Annale** (`annale`) | `primaryStructured` → `secondaryStructured` → Claude Haiku 4.5 → Gemini 2.5 Flash → Groq | — | `8 000` |
| **Q&A / Chat** (`qa`) | MiniMax M2.5 (Mantle) → DeepSeek V3.2 (Mantle) → Gemini 2.5 Flash → Groq | `primaryStructured` → `secondaryStructured` → Gemini 2.5 Flash → Groq | `3 000` |
| **Suggestions Q&A** (`suggestions`) | Groq (`openai/gpt-oss-120b`) → `primaryStructured` → `secondaryStructured` → Claude Haiku 4.5 → Gemini 2.5 Flash | — | `3 000` |
| **Génération sur sélection** (`quiz`/`flashcards`) | Idem outil cible | — | `2 000` |

> **Note technique :** Des implémentations Bedrock Runtime SDK classiques (`callBedrockClaude`, `callBedrockDeepSeek` avec résolution automatique des Inference Profiles `us.` / `eu.` / `apac.`) restent également conservées dans `providers.ts`.

### 4.2 Tarification configurée et garde-fou budgétaire

Les coûts unitaires par million de tokens (configurables via variables d'environnement dans `env.ts`) sont suivis à chaque requête dans `AIUsageLog` :

| Fournisseur / Modèle | Identifiant par défaut | Prix Input ($ / 1M tokens) | Prix Output ($ / 1M tokens) |
|---|---|---|---|
| **DeepSeek V3.2** (Bedrock Mantle) | `deepseek.v3.2` | `$0.62` | `$1.85` |
| **MiniMax M2.5** (Bedrock Mantle) | `minimax.minimax-m2.5` | `$0.30` | `$1.20` |
| **Claude Haiku 4.5** (Bedrock Mantle) | `anthropic.claude-haiku-4-5` | `$1.00` | `$5.00` |
| **Gemini 2.5 Flash** (Google) | `gemini-2.5-flash` | `$0.075` | `$0.30` |
| **Groq** (`openai/gpt-oss-120b`) | `openai/gpt-oss-120b` | `$0.00` (suivi à 0) | `$0.00` |

**Mécanisme de protection du budget (`BEDROCK_TOTAL_BUDGET_USD = 90$`, `BEDROCK_SAFETY_THRESHOLD_PERCENT = 90%`) :**
- `getBedrockUsageStats()` agrège la somme de `estimatedCostUSD` sur les providers Bedrock/Mantle (avec cache mémoire TTL de **60 secondes**).
- Dès que le seuil de sécurité (`90%` par défaut) est atteint, `allowMantle` passe à `false` : toutes les nouvelles requêtes (synchrones et streaming) basculent automatiquement sur **Gemini 2.5 Flash** et **Groq**, sans interruption de service pour l'étudiant.
- Une tâche planifiée horaire (`checkBedrockBudgetAlert` dans `jobs/index.ts`) émet des alertes serveur aux paliers **50 %**, **75 %** et **90 %**.

### 4.3 Personnalisation, contexte académique et sécurité des prompts

Avant chaque génération, `resolveContextPrefix()` (`index.ts` + `userContext.ts`) assemble deux préfixes mis en cache (TTL 5 min) :
1. **Contexte académique (`buildContextPrefix`) :** Prénom, filière (`faculty`), niveau d'étude (`studyYear`), université (`university`). Les champs sont nettoyés (`sanitizeField`) contre les retours à la ligne, caractères de contrôle et tronqués à 30–80 caractères pour prévenir toute injection de prompt via le profil.
2. **Préférences Sphera (`buildStyleInstructions`) :** Niveau de détail (`court` / `standard` / `detaille`), ton (`decontracte` / `formel`), override linguistique (`fr` / `en`, ignoré sur les outils ancrés dans un document afin de respecter la langue du cours), et override de quantité de questions/cartes (`[USER QUANTITY OVERRIDE]`).
3. **Isolation des données utilisateur :** Tous les contenus utilisateurs (`<source_text>`, `<course_text>`, `<exam_text>`, `<conversation_history>`, `<student_question>`, `<selected_passage>`) sont encapsulés dans des balises XML avec consigne explicite de ne jamais exécuter d'instructions contenues à l'intérieur.

### 4.4 Pipeline RAG adaptatif pour le Q&A (`rag.ts`)

Pour répondre aux questions sur des cours volumineux (jusqu'à 500 000 caractères) sans saturer la fenêtre de contexte ni exploser le coût en tokens :
1. **Seuil d'activation (`RAG_DOC_THRESHOLD_CHARS = 25 000`) :** En dessous de 25 000 caractères, 100 % du cours est envoyé directement (`isFiltered: false`).
2. **Découpage intelligent (`chunkDocument`) :** Découpage par paragraphes en blocs de **`1 800` caractères** (`CHUNK_SIZE`) avec recouvrement de **`300` caractères** (`CHUNK_OVERLAP`) et détection automatique des titres de chapitres/sections (`heading`).
3. **Expansion de requête :** Combinaison de la question actuelle (pondérée ×2) avec les 2 dernières questions de l'étudiant pour résoudre les anaphores (« pourquoi ? », « ce concept », « le 2ᵉ exemple »).
4. **Scoring lexical & structurel :** Tokenisation normalisée NFD sans accents, filtrage des stopwords FR/EN, score logarithmique de fréquence (`1 + log(count)`), bonus titre de section (`+3`), bonus phrase exacte (`+10`), bonus diversité des termes (`+1.5` par terme unique).
5. **Sélection & réordonnancement :** Conservation des meilleurs chunks (jusqu'à **6 chunks** ou **`14 000` caractères** max), puis **tri selon l'ordre d'origine dans le document** afin de préserver la cohérence narrative.
6. **Continuité conversationnelle (`formatConversationHistory`) :** Fenêtre glissante des **6 derniers échanges**, avec troncature douce des réponses IA à `1 200` caractères.

### 4.5 Résilience du parsing JSON (`json.ts`)

Les sorties structurées passent par `parseJsonWithFallback(raw)` selon 3 stratégies d'escalade :
1. Suppression des balises Markdown (```` ```json ... ``` ````) et `JSON.parse`.
2. Extraction de la sous-chaîne entre le premier `{` et le dernier `}` (élimination des commentaires parasites avant/après).
3. **Réparation de JSON tronqué (`repairTruncatedJson`) :** En cas d'atteinte du plafond `max_tokens`, parcours rétrograde jusqu'à la dernière terminaison valide (`}`, `]`, `"`) et fermeture automatique des crochets/accolades ouverts (un quiz tronqué à 19 questions sur 20 reste ainsi exploitable).

En dernier recours, `validateToolOutput` / `validateAnnaleOutput` lèvent `UnparseableModelOutputError`, ce qui déclenche le fallback vers le fournisseur suivant ou retourne HTTP `503`.

---

## 5. Pipeline d'extraction documentaire, synthèse audio et export PDF

### 5.1 Extraction de texte multi-formats (`extraction.ts`)

- **Formats supportés (`SUPPORTED_EXTENSIONS`) :** `.pdf`, `.docx`, `.txt`, `.md`, `.markdown`, `.png`, `.jpg`, `.jpeg`, `.webp`.
- **Plafond unifié :** `MAX_CHARS = 500_000` caractères (~100+ pages), levant l'ancien bridage à 40 000 caractères. Seuil minimal : `MIN_SOURCE_CHARS = 50`.
- **Stratégie en cascade pour les PDF :**
  1. **`pdf-parse`** (pur JavaScript, rapide, zéro dépendance binaire) — retenu si > `150` caractères (`OCR_THRESHOLD`).
  2. **`pdftotext -layout -enc UTF-8`** (Poppler) — préservation de la mise en page multi-colonnes.
  3. **OCR Tesseract (`pdftoppm -r 300 -png` + `tesseract -l fra+eng --psm 6 --oem 3`)** — pour les PDF scannés, avec insertion de marqueurs de pages `--- Page X ---` et timeout de `180 s`.
- **Images (`.png`, `.jpg`, `.jpeg`, `.webp`) :** Passage direct par Tesseract OCR (`fra+eng`) avec préfixe `[OCR]`.
- **DOCX :** Décompression Zip (`adm-zip`) et lecture directe de `word/document.xml` avec conversion des balises `<w:p>`, `<w:br/>`, `<w:tab/>` et décodage des entités XML.

### 5.2 Synthèse vocale Podcast Audio (`ttsProvider.ts`)

Lors de la génération d'un outil `audio` :
1. Le LLM produit un script structuré en **3 actes** inspiré du format *Deep Dive* (Accroche → Déconstruction pédagogique avec analogies → Débriefing examens), de 12 à 16 répliques alternées entre **Locuteur A** (analyste pédagogue) et **Locuteur B** (curieux méthodique).
2. `sanitizeDialogueTurns()` nettoie les préfixes parlés parasites (« Étudiant A : », « Speaker 1: »), normalise les identifiants de locuteurs et garantit l'alternance stricte A/B.
3. Détection automatique de la langue (`fr` ou `en`).
4. **Synthèse MP3 interchangeable (`TTS_PROVIDER`) :**
   - **Amazon Polly** (par défaut, région `eu-west-1`) : voix neurales `Remi` / `Lea` (FR) et `Matthew` / `Joanna` (EN), avec fallback automatique sur le moteur `standard` si `neural` est indisponible. Chaque tour est synthétisé en SSML (`<break time="400ms"/>`) puis concaténé en un buffer MP3 unique.
   - **Azure Speech SDK** (préservé avec fallback croisé Polly ↔ Azure) : génération SSML `mstts:express-as style="chat"` avec `fr-FR-HenriNeural` / `fr-FR-DeniseNeural` et `en-US-GuyNeural` / `en-US-JennyNeural`.
5. Le fichier MP3 final est stocké sur S3/local (`audio-dialogues/podcast_<timestamp>.mp3`) et son `audioUrl` est retourné dans le JSON de l'outil (en cas d'échec TTS, le script textuel reste exploitable côté client).

### 5.3 Double moteur d'export PDF

| Moteur | Implémentation | Usage & caractéristiques |
|---|---|---|
| **PDF Serveur (Puppeteer / Chromium)** | `apps/backend/src/services/pdf/pdfGenerator.ts` + `templates.ts`, route `POST /api/sphera/export-pdf/` | Rendu HTML/CSS haute fidélité en A4 avec Chromium headless mutualisé (fermeture après `2 min` d'inactivité), en-têtes/pieds de page personnalisés (`Sphera by CampusSphere`, pagination `Page X / Y`), support de KaTeX et des tableaux pour **Fiches** et **Annales**. |
| **PDF Client (jsPDF)** | `apps/sphera/src/hooks/useDownloadPDF.ts` & `apps/campus/src/sphera/hooks/useDownloadPDF.ts` | Génération vectorielle instantanée côté navigateur (sans `html2canvas`), charte graphique Sphera, parser markdown/gras/puces et sauts de page calculés. |

---

## 6. Catalogue détaillé des fonctionnalités de Sphera

### 6.1 Espace d'étude & Modèle par Artefacts (Workflow YouLearn-like)

Au lieu d'un flux figé « 1 document = 1 set d'outils unique », une `StudySession` agit comme un **espace de travail persistant à 3 zones** (`SessionDetail.tsx`, `CreateSession.tsx`, `StudyWorkspacePanel.tsx`) :

1. **Lecteur de cours central / panneau document (`CourseTextReader` / `DocumentImageViewer` / visionneuse PDF) :**
   - Affichage du document original (PDF/Image) ou du texte extrait nettoyé.
   - **Barre d'outils sur sélection de texte (`TextSelectionToolbar`) :** Surligner un passage du cours permet en 1 clic de demander une **explication inline éphémère** (`InlineSpheraExplanation`, sans polluer le chat principal), de **résumer**, d'**obtenir un exemple**, ou de **générer une question de quiz / flashcard ciblée**.
2. **Fiche de révision unique structurée par chapitres (`ChapterFicheView`) :**
   - Une seule fiche active par session (régénérable pour `0.5` génération via `POST /sessions/:id/fiche/regenerate/`).
   - Décomposée en `chapitres[]` (résumé Markdown + tableaux GFM + LaTeX KaTeX + `points_cles[]`), complétée par des volets escamotables (`definitions`, `formules`, `exemples`, `pieges`, `a_retenir`, `questions_examen`).
   - Boutons d'action directe par chapitre : **`Quiz sur ce chapitre`** et **`Flashcards sur ce chapitre`** (`0.5` génération chacun).
3. **Bibliothèque d'Artefacts cumulables (`ArtefactList`) :**
   - L'étudiant peut accumuler autant d'artefacts que souhaité sur un même cours (`quiz`, `flashcards`, `mindmap`, `audio`, `note`, `annale_rapide`, `annale_complete`), les renommer, les filtrer ou les supprimer.
   - **Notes personnelles (`note`) :** Éditeur Markdown intégré, création et sauvegarde gratuites (`0` quota).
   - **Cartes mentales interactives (`MindmapView`) :** Visualisation nodale 2D propulsée par **React Flow** avec branches colorées (`vert`, `bleu`, `orange`, `violet`, `rose`), jusqu'à 4 niveaux de profondeur, zoom/pan et export.
   - **Quiz solo interactif :** QCM 20–30 questions (ou nombre personnalisé dans les paramètres), minuterie configurable, feedback immédiat avec explication, suivi de progression sauvegardé dans `localStorage`.
   - **Flashcards :** Cartes recto/verso interactives (20–30 cartes ou personnalisé), suivi de progression local.
   - **Lecteur Podcast global (`podcastPlayerStore`) :** Lecteur audio persistant avec play/pause, barre de progression et script synchronisé.

### 6.2 Correction d'Annales d'examens

- Upload d'un sujet d'examen (ou sélection d'une `Resource` existante) avec possibilité d'associer un **cours de référence** (`cours_resource_id`).
- **Deux modes :** `complete` (correction détaillée pas à pas, démonstrations mathématiques, code commenté, citation du chapitre du cours `source_cours` et conseils généraux) ou `rapide` (réponses directes et concises).
- Typage automatique par question : `qcm`, `ouvert`, `code`, `preuve`.
- Supporte l'initialisation en espace de travail (`init_only=true`) suivi de générations de corrigés rapide/complète, le Q&A en streaming SSE sur l'annale, et l'export PDF.

### 6.3 Chat IA multi-fils & Tuteur libre (`ChatPage` & `ChatThreadBar`)

- **Chat ancré dans un cours (`StudySession`) :** Création de plusieurs fils de discussion thématiques par cours (`ChatThread`), avec streaming SSE temps réel (`text/event-stream`), menu de commandes rapides (`CommandMenu` via `@` : `@expliquer`, `@résumer`, `@exemple`), suggestions de questions automatiques (`GET /sessions/:id/suggestions/`) et 2 questions de rebond en fin de réponse (`[SUGGESTIONS]...[/SUGGESTIONS]`).
- **Chat libre autonome (`/chat`) :** Discussion directe avec Sphera sans uploader de document (hébergée sous une session conteneur `__sphera_standalone_chat__`), idéale pour l'aide aux devoirs, la méthodologie et la résolution d'exercices étape par étape (avec rendu LaTeX KaTeX et blocs de code).
- **Transformation en note :** Bouton pour convertir une réponse de Sphera directement en artefact `note`.
- **Coût en quota :** **100 % gratuit (`0` génération décomptée)**.

### 6.4 Sphera Live — Quiz Multijoueur Temps Réel

Sous-marque temps réel inspirée de Kahoot, dédiée aux compétitions étudiantes et révisions en groupe (`/live`, `/live/host`, `/live/join`) :
- **3 sources unifiées de questions :**
  1. Génération IA depuis un fichier uploadé ou une ressource CampusSphere (`POST /api/quiz-live/generate-questions/` pour prévisualiser/éditer avant création, ou création directe).
  2. Création manuelle (`POST /api/quiz-live/create-manual/`).
  3. Importation d'un fichier `.json` (`POST /api/quiz-live/import-json/`).
- **Moteur WebSocket (`ws/quiz-live/<roomCode>/` via `quizLiveSocket.ts`) :**
  - Code de salle unique à 6 caractères alphanumériques (`roomCode`).
  - L'hôte contrôle : compte à rebours 3s (`start_countdown`), lancement (`start_quiz`), passage à la question suivante (`next_question`), arrêt/reset (`stop_quiz`).
  - Timer serveur par question déclenchant automatiquement `question_results` + classement (`leaderboard`).
  - Réponse ultra-rapide au joueur (`answer_result`) avec anti-doublon par socket et par participant, mise à jour score asynchrone en base, effets sonores (`audioManager.ts`) et confettis.
  - **Récupération sur reconnexion :** Hôtes et participants reconnectés en cours de partie reçoivent immédiatement la question active avec le temps restant recalculé ou l'état des résultats/classement final.
  - **Scalabilité :** Diffusion via `hub.ts` (pub/sub Redis sur canal `quiz:<roomCode>`).

### 6.5 Planificateur de Révision Proactif

Conçu pour différencier Sphera des assistants documentaires passifs en intégrant le calendrier d'examens de l'étudiant :
- **Backend complet et opérationnel (`planner.routes.ts` + `revisionScheduler.ts`) :**
  - CRUD des matières (`StudySubject`) avec date d'examen, coefficient d'importance (`weight` 1–5), couleur et liaison aux `StudySession`.
  - **Algorithme déterministe de planification (`buildRevisionSchedule`) :**
    - Score de priorité : $Urgence(date) \times Poids(1..5) \times Récence(interleaving) \times Équilibrage(charge)$.
    - Priorisation forte à l'approche des examens (J-1 = urgence 18, J-2 = 11, puis $15 / jours$, surpassant les matières sans date).
    - Respect des jours de repos (`restDays`), **sauf à J-1 d'un examen**.
    - Progression pédagogique en **3 phases** : `decouverte` (lecture fiche par blocs de 1–2 chapitres) → `ancrage` (flashcards) → `validation` (quiz d'entraînement + cycle de répétition espacée).
  - **Rééquilibrage en 1 clic (`POST /plan/rebalance/`) :** Conserve toutes les tâches déjà cochées (`isDone = true`), supprime les tâches inachevées en retard et recalcule un planning propre à partir d'aujourd'hui sans culpabiliser l'étudiant.
- **État d'intégration Frontend :** Les composants `PlannerPage.tsx`, `TodayWidget.tsx` et les méthodes API `spheraApi.ts` sont implémentés dans `apps/sphera`, mais la route `/plan` et le widget `TodayWidget` ne sont pas encore montés dans `apps/sphera/src/App.tsx` ni dans `Dashboard.tsx` (prêts à être activés).

### 6.6 Quotas, Paramètres, Statistiques et Partage

- **Système de quotas hebdomadaires (`generationQuota.ts`) :**
  - Plafond fixé à **`10` générations / semaine** (renouvellement chaque lundi à 00h00 via `getWeekStartDate()`).
  - **Décompte fractionné :**
    - `1.0` génération : outil complet sur tout le document (Fiche initiale, Quiz global, Flashcards complètes, Mindmap, Podcast Audio, Annale).
    - `0.5` génération : outil ciblé sur un chapitre ou une sélection (`createArtefact` avec `target_chapter` ou `selection_text`), ou régénération de la fiche (`POST /sessions/:id/fiche/regenerate/`).
    - `0` génération : Chat Q&A, Chat libre, Notes personnelles, explications inline éphémères, consultation/export PDF.
  - **Mode invité bloqué :** `POST /api/sphera/guest/generate/` retourne `403 account_required` pour protéger les crédits AWS et inciter à la création de compte gratuit.
- **Paramètres (`SpheraSettingsModal.tsx`) :** 6 onglets (Profil CampusSphere en lecture seule avec lien d'édition, Génération IA, Configuration des outils Quiz/Flashcards, Quota & Barème, Statistiques & Streak, Apparence/Thème + langue UI `LanguageSwitcher`).
- **Statistiques & Gamification (`GET /api/sphera/stats/`) :** Total de sessions, série actuelle (`current_streak`), record de série (`longest_streak`), outil favori, compteurs par outil et grille d'activité sur 90 jours style GitHub (`ActivityStreakGrid`).
- **Partage & Obfuscation d'URL :** Partage par lien public (connecté) ou au sein d'une **Sphère** (`sharedSphereId`), avec URLs obfusquées par slug + Hashid 8 caractères (ex. `/sessions/mon-cours-3Pav5Jfz`).

---

## 7. Cartographie des API REST et WebSockets

Toutes les routes Sphera sont montées sous `/api/sphera/` **et** aliasées sous `/api/study/` (compatibilité historique). Le planificateur est monté sous `/api/sphera/planner/` **et** `/api/revision-plan/`.

### 7.1 Endpoints Sphera Core (`/api/sphera/*`)

| Méthode | Endpoint | Auth / Quota | Rôle |
|---|---|---|---|
| `POST` | `/guest/generate/` | Public (rate-limité) | Bloqué (`403 account_required`) pour protéger les crédits IA. |
| `GET` | `/quota/` | Auth | Solde hebdomadaire (`used`, `remaining`, `limit: 10`, `resetsOn`). |
| `GET` / `PATCH` | `/preferences/` | Auth | Lecture et mise à jour des préférences `SpheraPreferences` (invalide le cache). |
| `GET` | `/profile/` | Auth | Proxy lecture seule du profil académique CampusSphere. |
| `GET` | `/stats/` | Auth | Statistiques 90 jours, streaks et répartition par outil. |
| `POST` | `/generate/from-resource/` | Auth + Quota (`1.0`/outil) | Génère depuis une `Resource` **XOR** un `SphereFile` (cache si session identique existante). |
| `POST` | `/generate/from-upload/` | Auth + Quota (`1.0`/outil) | Upload multipart, extrait le texte, crée une `Resource` privée (`FRIENDS`) et la `StudySession`. |
| `POST` | `/generate/annale/` | Auth + Quota (`1.0` sauf `init_only`) | Corrige une annale (`complete`/`rapide`) avec cours de référence optionnel ou initialise un workspace. |
| `POST` | `/generate/mindmap/` | Auth + Quota (`1.0`) | Endpoint dédié de génération rapide de Mindmap (upload, `resource_id` ou `sphere_file_id`). |
| `POST` | `/generate/audio/` | Auth + Quota (`1.0`) | Endpoint dédié de génération Podcast + synthèse MP3 Polly/Azure. |
| `GET` | `/sessions/` | Auth (cache HTTP 60s) | Liste les sessions d'étude (exclut les conteneurs de chat libre). |
| `GET` / `DELETE` | `/sessions/:id/` | Auth | Détail complet (ou annale en fallback) / suppression de session. |
| `PATCH` | `/sessions/:id/add-tool/` | Auth + Quota (`1.0`) | Ajoute un outil à une session existante depuis `extractedText` sans ré-OCR. |
| `POST` | `/sessions/:id/create-from-selection/` | Auth | Génère 1–5 questions/flashcards sur un texte surligné et les ajoute au contenu. |
| `PATCH` | `/sessions/:id/text/` | Auth | Met à jour manuellement le texte extrait du cours. |
| `GET` / `POST` | `/sessions/:id/artefacts/` | Auth (+ Quota `0`/`0.5`/`1.0`) | Liste les artefacts ou génère un nouvel artefact (ou sauvegarde une note). |
| `PATCH` / `DELETE` | `/artefacts/:id/` | Auth | Renomme, met à jour le contenu d'une note, ou supprime un artefact. |
| `POST` | `/sessions/:id/fiche/regenerate/` | Auth + Quota (`0.5`) | Régénère la fiche unique par chapitres de la session. |
| `GET` / `POST` | `/sessions/:id/threads/` | Auth | Liste ou crée un fil de discussion Q&A rattaché à la session. |
| `POST` | `/threads/:threadId/messages/` | Auth (0 quota) | Envoie une question dans un fil (JSON ou **streaming SSE**). |
| `PATCH` / `DELETE` | `/threads/:threadId/` | Auth | Renomme ou supprime un fil de discussion. |
| `GET` / `POST` | `/chat/threads/` | Auth (0 quota) | Liste ou crée un fil de chat libre sans document. |
| `GET` | `/chat/threads/:threadId/` | Auth | Récupère un fil de chat libre et ses messages. |
| `GET` | `/sessions/:id/suggestions/` | Auth | Retourne (ou génère et met en cache) 4 suggestions de questions. |
| `POST` | `/sessions/:id/ask/` | Auth (0 quota) | Q&A RAG sur la session (JSON, SSE streaming, mode `ephemeral` inline). |
| `POST` / `DELETE` | `/sessions/:id/share/` | Auth | Active le partage (par lien ou vers `sphere_id`) ou révoque le partage. |
| `GET` / `DELETE` | `/annales/` & `/annales/:id/` | Auth | Liste, détail et suppression d'annales. |
| `POST` | `/annales/:id/correct/` | Auth + Quota (`1.0`) | Génère ou met à jour la correction d'une annale existante. |
| `POST` | `/annales/:id/ask/` | Auth (0 quota) | Q&A RAG sur une annale (JSON ou SSE streaming, accessible si partagée). |
| `POST` / `DELETE` | `/annales/:id/share/` | Auth | Partage d'annale par lien ou dans une sphère. |
| `GET` | `/sphere/:id/` & `/sphere/:id/annales/` | Auth (membre sphère) | Liste les sessions et annales partagées dans une sphère donnée. |
| `POST` | `/export-pdf/` | Auth | Génère et télécharge un PDF A4 via Puppeteer (`type: 'fiche' | 'annale'`). |

### 7.2 Endpoints Planificateur (`/api/sphera/planner/*` & `/api/revision-plan/*`)

| Méthode | Endpoint | Rôle |
|---|---|---|
| `GET` / `POST` | `/subjects/` | Liste les matières avec jours restants et progression ; crée 1 ou N matières (`sessionIds` optionnels). |
| `PATCH` / `DELETE` | `/subjects/:id/` | Modifie une matière et ses sessions liées, ou la supprime. |
| `PATCH` | `/sessions/:id/subject/` | Rattache ou détache une `StudySession` d'une `StudySubject`. |
| `GET` | `/today/` | Programme du jour, tâches en retard (`overdueCount`), prochains examens (`upcomingExams`) et avancement global. |
| `GET` | `/plan/` | Récupère le plan actif groupé par jour (`days[]`). |
| `POST` | `/plan/generate/` | Archive l'ancien plan actif et génère un nouveau plan via `buildRevisionSchedule`. |
| `POST` | `/plan/rebalance/` | Préserve les tâches terminées et recalcule les tâches restantes à partir de la date courante. |
| `PATCH` | `/tasks/:id/` | Coche / décoche une tâche de révision (`isDone`, `completedAt`). |

### 7.3 Endpoints Sphera Live (`/api/quiz-live/*` & WebSocket)

| Protocole / Méthode | Endpoint | Rôle |
|---|---|---|
| `POST` | `/api/quiz-live/generate-questions/` | Génère des questions QCM IA (upload ou ressource) pour prévisualisation/édition avant création (coûte `1` quota). |
| `POST` | `/api/quiz-live/create-manual/` | Crée une session Quiz Live avec questions saisies manuellement. |
| `POST` | `/api/quiz-live/generate-and-create/` | Génère par IA depuis une ressource et crée directement la session. |
| `POST` | `/api/quiz-live/generate-from-upload/` | Génère par IA depuis un fichier uploadé et crée directement la session. |
| `POST` | `/api/quiz-live/import-json/` | Importe un fichier JSON de questions et crée la session. |
| `GET` | `/api/quiz-live/my-sessions/` | Liste les sessions créées par l'hôte connecté. |
| `GET` | `/api/quiz-live/:roomCode/` | Infos publiques d'un salon (titre, statut, nombre de participants) pour rejoindre. |
| `GET` | `/api/quiz-live/:roomCode/participants/` | Liste des participants du salon (polling de secours en lobby). |
| `GET` | `/api/quiz-live/:roomCode/host/` | Détails complets pour l'hôte (inclut les questions et bonnes réponses). |
| `PATCH` | `/api/quiz-live/:roomCode/questions/` | Modifie les questions tant que la session est en statut `WAITING`. |
| `PATCH` / `DELETE` | `/api/quiz-live/:roomCode/reset/` & `/:roomCode/` | Réinitialise scores/participants ou supprime la session. |
| **`WSS`** | **`/ws/quiz-live/:roomCode/`** | Socket temps réel : `join`, `start_countdown`, `start_quiz`, `submit_answer`, `next_question`, `stop_quiz` ↔ `connected`, `participants_update`, `countdown_started`, `new_question`, `answer_result`, `question_results`, `quiz_stopped`, `quiz_finished`. |

---

## 8. Sécurité, authentification SSO et intégration avec CampusSphere

### 8.1 Authentification et révocation

- **Double support d'authentification :** JWT applicatifs signés par le backend (Access Token `7 jours`, Refresh Token `90 jours`, mots de passe hachés `argon2id`) et comptes **Supabase Auth** (Google/Facebook OAuth, `supabaseUid`).
- **Révocation réelle des tokens :** Table `RevokedToken` (`jti` unique) nettoyée périodiquement par le job `pruneRevokedTokens`.
- **Auto-refresh mutexé côté client :** Dans `spheraApi.ts` et `@cs/api-client`, une requête recevant `401` met en file d'attente les appels concurrents derrière un `refreshPromise` unique pour éviter les courses de rafraîchissement, et ne déconnecte jamais l'utilisateur sur une erreur réseau/5xx temporaire (`SpheraAuthContext.tsx`).

### 8.2 Architecture Single Sign-On (SSO) cross-domain (`@cs/sso`)

Comme CampusSphere (`campussphere.app`) et Sphera (`sphera.campussphere.app`) tournent sur des origines distinctes (avec `localStorage` séparés), **3 mécanismes complémentaires** assurent une connexion sans friction :

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant SP as Sphera (sphera.campussphere.app)
    participant CS as CampusSphere (campussphere.app)

    alt 1. Silent SSO au démarrage de Sphera
        SP->>CS: Monte iframe cachée (/sso/bridge?origin=...)
        CS-->>SP: Vérifie origine (whitelist) + postMessage(cs_sso, {access, refresh})
        SP->>SP: Stocke sphera_access / sphera_refresh et valide /api/users/auth/me/
    else 2. Fallback Popup (si stockage tiers bloqué par le navigateur)
        U->>SP: Clique sur "Continuer avec CampusSphere"
        SP->>CS: Ouvre popup (/sso/popup?origin=...&provider=google)
        CS-->>SP: postMessage(cs_sso, {access, refresh}) après auth
    else 3. Redirection directe depuis CampusSphere (/sphera/sso)
        U->>CS: Clique sur "Ouvrir Sphera" (SpheraSSORedirect)
        CS->>SP: Redirige vers /app#access_token=...&refresh_token=...
        SP->>SP: SSOCatcher lit les tokens, nettoie l'URL (replaceState) et charge /app
    end
```

- **Sécurité des origines :** `packages/sso/src/constants.ts` impose une liste blanche stricte (`CAMPUS_ORIGINS`, `SPHERA_ORIGINS`, et sous-domaines `*.campussphere.app`).
- **Lien direct via fragment URL (`#access_token=...`) :** `SpheraSSORedirect.tsx` transmet les tokens dans le fragment `#` plutôt qu'en query string pour éviter qu'ils n'apparaissent dans les logs serveur HTTP, et `SSOCatcher` nettoie immédiatement `window.location`.

### 8.3 Contrôle d'accès & isolation des données

- **Ressources vs Fichiers de Sphère :** Lorsqu'une session est générée depuis un `SphereFile` ou partagée dans une `Sphere`, `assertSphereAccess()` vérifie que l'appelant est soit le créateur de la sphère, soit un membre au statut `ACTIVE`.
- **Obfuscation des identifiants :** `encodeHashId` / `decodeHashId` transforme les IDs entiers en chaînes de 8 caractères avec checksum 10-bit et mélange de Feistel, empêchant l'énumération triviale des sessions dans les URLs (`/sessions/<slug>-<hashid>`).

---

## 9. Infrastructure, déploiement, télémétrie et observabilité

### 9.1 Topologie de déploiement

- **Frontends (`apps/campus` & `apps/sphera`) :** Déployés en deux projets **Vercel** indépendants avec routage SPA (`vercel.json`) et injection build-time de `VITE_API_URL=https://api.campussphere.app`.
- **Backend (`apps/backend`) :** Conteneur **Docker** (`apps/backend/Dockerfile` basé sur `node:22-slim`) déployé sur **Render** (`render.yaml`, port `10000`, healthcheck `/api/health/`).
  - Embarque les binaires système requis : `tesseract-ocr` (+ `fra` et `eng`), `poppler-utils` (`pdftotext`, `pdftoppm`), `chromium` et polices (`fonts-liberation`, `fonts-dejavu-core`) avec `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`.
  - `docker-entrypoint.sh` exécute `prisma migrate deploy` via `DIRECT_URL` avant de lancer le serveur Node.
- **Validation stricte au démarrage (`assertProductionConfig`) :** En production, le serveur refuse de démarrer si `SECRET_KEY` est par défaut, `DEBUG=true`, `USE_S3=false` (le disque Render étant éphémère), `DISABLE_RATE_LIMITS` actif, ou si `REDIS_URL` manque sans `SINGLE_INSTANCE=true`.

### 9.2 Rôle de Redis et tâches planifiées (`jobs/index.ts`)

1. **Fan-out WebSocket (`realtime/hub.ts`) :** Permet le scaling horizontal sans *sticky sessions*. Les canaux `quiz:<roomCode>`, `conv:<id>` et `user:<id>` sont abonnés à la demande sur Redis ; un `INSTANCE_ID` évite la double livraison locale.
2. **Rate Limiting distribué** et **verrou de leadership (`claimPeriod`)** pour les 4 tâches planifiées in-process (remplaçant Celery Beat) :
   - `cleanup-expired-spheres` (toutes les heures)
   - `prune-revoked-tokens` (toutes les 24h)
   - `send-event-reminders` (toutes les heures)
   - `check-bedrock-budget` (toutes les heures, alertes à 50 %, 75 %, 90 %)

### 9.3 Cockpit de pilotage Admin (`AdminSpheraPage` & `/api/admin/v1/sphera-stats/`)

L'équipe d'administration dispose d'un tableau de bord dédié dans CampusSphere (`/admin/sphera`) alimenté par `spheraDetailedStatsHandler` (`admin.routes.ts`), exposant en temps réel :
- **Pilotage financier Bedrock :** Budget total (`$90`), montant consommé, reste disponible, burn rate hebdomadaire, autonomie estimée en semaines, état du mode protecteur (fallback Gemini/Groq).
- **Saturation des quotas étudiants :** Nombre d'étudiants actifs de la semaine, moyenne de générations par étudiant, distribution des usages. *(Note : dans `admin.routes.ts` lignes 851-865, le compteur de saturation compare encore à `>= 5` alors que `WEEKLY_LIMIT` est passé à `10` dans `generationQuota.ts`.)*
- **Ventilation analytique :** Répartition des appels/tokens/coûts par outil (`fiche`, `quiz`, `flashcards`, `annale`, `qa`, `suggestions`), par provider (`bedrock-mantle-*`, `gemini`, `groq`), chronologie sur 14 jours, démographie (top universités, filières, années d'étude) et 20 derniers logs d'exécution.
