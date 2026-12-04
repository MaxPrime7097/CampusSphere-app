# Architecture Monorepo CampusSphere & Sphera

## Vue d'ensemble

CampusSphere est une plateforme collaborative étudiante full-stack et Sphera est son application d'apprentissage par IA dédiée. Le dépôt est organisé en **monorepo pnpm workspaces + Turborepo** consommant une API centrale Node/Express unique.

```text
┌────────────────────────────┐    SSO Opaque   ┌────────────────────────────┐
│    CampusSphere (Vercel)   │◄──(postMessage)─►│       Sphera (Vercel)      │
│   campussphere.app         │   / sso_code    │   sphera.campussphere.app  │
│   apps/campus (@cs/campus) │                  │   apps/sphera (@cs/sphera) │
└─────────────┬──────────────┘                  └─────────────┬──────────────┘
              │                                               │
              │             Packages Partagés (packages/)     │
              ├───────────────────────┬───────────────────────┤
              │ • @cs/ui              │ • @cs/types           │
              │ • @cs/api-client      │ • @cs/sso             │
              │ • @cs/i18n            │                       │
              └───────────────┬───────┴───────────────────────┘
                              │ HTTPS / REST + WebSockets (WSS)
                              ▼
              ┌───────────────────────────────────────────────┐
              │       BACKEND API (EC2 Docker Compose)        │
              │          apps/backend (@cs/backend)           │
              │   Node 22 + Express 5 + TypeScript + Prisma   │
              └───┬──────────────┬──────────────┬─────────────┘
                  │              │              │
              ┌───▼────────┐ ┌───▼────────┐ ┌───▼─────────┐
              │ PostgreSQL │ │   Redis    │ │  Supabase   │
              │ (Supabase, │ │ fan-out WS │ │    Auth     │
              │  Supavisor)│ │ rate limit │ │ email+OAuth │
              │            │ │ Quiz Live  │ │   (JWKS)    │
              └────────────┘ └────────────┘ └─────────────┘
```

**Rôle de Redis :**
Tout état devant être partagé entre instances backend vit dans Redis (conteneur `redis:7-alpine` dans `docker-compose.yml` ou service Redis externe) : diffusion WebSocket, compteurs de rate limiting, verrous de tâches planifiées, révocation JTI de session, tickets éphémères SSO/WS et état distribué Quiz Live / présence TTL.

---

## Structure du Monorepo

```text
campussphere-monorepo/
├── apps/
│   ├── campus/               # @cs/campus — Réseau social étudiant & hub de cours (Vite 7, port 8080)
│   ├── sphera/               # @cs/sphera — Application d'étude interactive (Vite 6, port 5174)
│   └── backend/              # @cs/backend — API Node 22 / Express 5 + Prisma 5 (port 3000)
├── packages/
│   ├── ui/                   # @cs/ui — Design system partagé (Radix UI, cn, SpheraIcon, GoogleIcon)
│   ├── types/                # @cs/types — Modèles canoniques + hashids unifié (ESM dist/ + src/)
│   ├── api-client/           # @cs/api-client — getApiBase, createSingleFlightRefresh, helpers Sphera
│   ├── sso/                  # @cs/sso — Handshake cross-domain postMessage & whitelist HTTPS
│   └── i18n/                 # @cs/i18n — setupI18n(), LanguageSwitcher, common fr/en, check-locales
├── .circleci/config.yml      # CI principal (prisma validate, typecheck, lint, i18n:check, tests, build)
├── .github/workflows/ci.yml  # Workflow GitHub Actions manuel (workflow_dispatch)
├── docker-compose.yml        # Déploiement EC2 (backend + redis:7-alpine, context: .)
├── documentation/            # Spécifications techniques, contrat API et guides
├── turbo.json                # Pipeline builds, lints, typechecks et tests (env/inputs explicites)
├── pnpm-workspace.yaml       # Workspaces pnpm
└── package.json              # Scripts racine
```

---

## 1. Application CampusSphere (`apps/campus`)

Application principale sous React 18, TypeScript, Tailwind CSS et Vite 7 :

```text
apps/campus/src/
├── admin/                    # Panel d'administration (/admin/*)
├── components/
│   ├── auth/                 # Formulaires et gardes (RequireAdminRole, Protected)
│   ├── chat/                 # MiniChat & sous-composants modulaires (mini-chat/*)
│   ├── feed/                 # Posts, commentaires, cartes ressources
│   ├── forms/                # Combobox (université, filière, niveau)
│   ├── kanban/               # Gestionnaire de tâches Kanban
│   ├── layout/               # AppLayout, Sidebar, MobileNavigation, OfflineBanner, CookieBanner
│   ├── modals/               # Modales de création, édition, upload
│   ├── shared/               # AppUpdatePrompt, UniversalShareModal
│   └── ui/                   # Re-exports @cs/ui + composants spécifiques
├── pages/
│   ├── messages/             # Mappers & hooks domaine messagerie (useMessagesRealtime, useMessageCrud...)
│   ├── public/               # Landing, Login, Register, ForgotPassword, ResetPassword, Onboarding
│   ├── sso/                  # SSOBridge (CSP frame-ancestors) & SSOPopup (codes SSO opaques)
│   ├── Home.tsx              # Fil d'actualité
│   ├── Messages.tsx          # Messagerie privée et groupes
│   ├── SearchResults.tsx     # Recherche unifiée multi-entités
│   └── ...
├── services/                 # api/client.ts (délègue à @cs/api-client), resources.api.ts, eventService.ts...
└── sphera/                   # Intégration allégée + pont SSO vers Sphera Standalone
    ├── components/study/     # StudyToolsModal & aperçus légers (Fiche, Quiz, Flashcards, Audio, Arbre)
    └── pages/                # SpheraSSORedirect (préservation des deep links + protection open-redirect)
```

### Rôle de CampusSphere vis-à-vis de Sphera
- **Génération rapide 1-clic :** `StudyToolsModal` permet de générer et consulter des révisions directement depuis une ressource CampusSphere sans charger `reactflow`.
- **Redirection SSO sécurisée :** Toutes les routes `/sphera*` et `/study-sessions*` passent par `SpheraSSORedirect`, qui génère un code SSO opaque (`createSsoCode()`), valide l'origine cible et transfère le deep link (`/sessions/:id`, `/annales/:id`, etc.) vers `sphera.campussphere.app`.

---

## 2. Application Sphera (`apps/sphera`)

Application d'étude interactive dédiée sous React 18, TypeScript, Tailwind CSS et Vite 6 :

```text
apps/sphera/src/
├── components/
│   ├── app/
│   │   ├── result-views/     # Vues spécialisées (MindmapView, AudioSummaryView, FicheView, QuizView, AnnaleView...)
│   │   ├── workspace/        # Panneaux d'espace d'étude décomposés (StudyWorkspacePanel + slots)
│   │   ├── MarkdownRenderer.tsx # Rendu sécurisé (sanitizeHref) + KaTeX mémorisé
│   │   └── ...
│   ├── landing/              # Pages vitrine et blogs pré-rendus
│   ├── quiz-live/            # Quiz multijoueur temps réel (Host, Join, QuestionsDrawer)
│   └── shared/               # SpheraDrawerModal, DownloadPDFButton (cn @cs/ui)
├── contexts/
│   └── SpheraAuthContext.tsx # Silent SSO (@cs/sso), échange sso_code et gestion session
├── pages/
│   ├── Dashboard.tsx         # Tableau de bord & sessions récentes
│   ├── CreateSession.tsx     # Création guidée annales/cours avec SSE abortable
│   ├── SessionDetail.tsx     # Espace de travail interactif
│   ├── ChatPage.tsx          # Chat tuteur multi-fils
│   ├── PlannerPage.tsx       # Planificateur d'examens
│   └── QuizLive*.tsx         # Mode Quiz Live temps réel
└── services/
    └── spheraApi.ts          # Service API utilisant @cs/types et @cs/api-client (base URL + refresh mutex)
```

---

## 3. Packages Partagés (`packages/`)

- **`@cs/ui`** : Primitives Radix/Tailwind + `cn`, `SpheraIcon`, `GoogleIcon`. Adopté par `@cs/campus` et `@cs/sphera`.
- **`@cs/types`** : Contrats canoniques (`StudySession`, `AnnaleSession`, `SpheraPreferencesData`, `GenerationQuota`, `ApiResponse<T>`) + utilitaires `hashids` partagés. Compilé en ESM (`dist/`) pour `@cs/backend` tout en exposant `src/` aux apps Vite.
- **`@cs/api-client`** : Résolution centralisée d'URL API (`getApiBase`), traducteur d'erreurs HTTP et factory `createSingleFlightRefresh` garantissant un seul appel `/api/auth/refresh/` en vol lors de `401` concurrents.
- **`@cs/sso`** : Handshake `postMessage` durci (validation d'origines HTTPS exactes et de `event.source`, échange par `sso_code` opaque sans fuite JWT en URL).
- **`@cs/i18n`** : `setupI18n()` partagé (sync `<html lang>`, ressources `common` fusionnées sans écrasement), `LanguageSwitcher` adaptable clair/sombre et script `check-locales.ts`.

---

## 4. API Backend (`apps/backend`)

API centrale Node 22 / Express 5 avec ORM Prisma et WebSockets `ws` :

```text
apps/backend/
├── prisma/
│   ├── schema.prisma         # Modèles relationnels PostgreSQL + index de performance
│   └── migrations/           # Migrations de production
├── src/
│   ├── app.ts                # Helmet, CORS, rate limits, limites payload, montage des routeurs
│   ├── server.ts             # Serveur HTTP, graceful shutdown, WebSockets, cron jobs
│   ├── config/env.ts         # Validation env & validateProductionConfig() / assertProductionConfig()
│   ├── lib/                  # logger JSON structuré, jwt, sessionRevocation, hashids (@cs/types), cache Redis, urlSafety
│   ├── middleware/           # auth, upload (MIME + magic bytes), generationQuota (réservation atomique), trailingSlash
│   ├── routes/
│   │   ├── sphera/           # Sous-routeurs domaine (generation, sessions, annales, chat, account)
│   │   ├── resources/        # Sous-routeurs domaine (crud, folders, downloads, interactions)
│   │   └── ...               # users, auth, spheres, posts, events, messaging, quizLive, partners, admin, health
│   ├── services/
│   │   ├── ai/               # Chaîne de fallback IA (DeepSeek V3.2, Claude Haiku, Groq) avec timeouts
│   │   ├── pdf/              # Rendu PDF Chromium borné + CSS/polices KaTeX embarqués offline
│   │   └── extraction.ts     # Extraction texte PDF/DOCX/ZIP bornée anti-OOM/Zip-bomb
│   └── realtime/             # Hub Redis pub/sub, présence TTL, Quiz Live Redis + tickets WS éphémères
└── tests/                    # unit/, contract/, integration/ (Vitest)
```
