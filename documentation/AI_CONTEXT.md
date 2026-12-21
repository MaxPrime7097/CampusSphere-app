# 🧠 AI Context & Project Status — CampusSphere & Sphera Monorepo

> **Dernière mise à jour :** 30 Novembre 2026  
> **Statut global :** ✅ Monorepo pnpm workspaces + Turborepo opérationnel (post-P0/P1/P2).  
> **Qualité & Vérifications observées :** `9/9` tâches `turbo typecheck` | `0` erreur ESLint (warnings suivis pour le ratchet P3-C : `758` dans `@cs/campus`, `291` dans `@cs/sphera`) | `pnpm i18n:check` valide | `test:mobile-nav` valide | `132` tests unitaires Vitest passés sur 6 workspaces | Builds de production Vite + Backend réussis | Pipeline CI principal sur CircleCI ([`.circleci/config.yml`](../.circleci/config.yml)).

Ce fichier sert de **référence technique rapide pour les agents IA** et les mainteneurs. Les informations ci-dessous reflètent l'état réel vérifié du dépôt.

---

## 📌 1. Vue d'ensemble & Architecture Monorepo

```text
campussphere-monorepo/
├── apps/
│   ├── campus/               # @cs/campus (Vite 7 + React 18) — Port 8080
│   │                         # Réseau social académique, sphères, événements, messagerie, outils d'étude.
│   ├── sphera/               # @cs/sphera (Vite 6 + React 18) — Port 5174
│   │                         # Application d'étude IA dédiée (mindmaps React Flow, audio TTS, live quiz).
│   └── backend/              # @cs/backend (Node 22 + Express 5 + Prisma 5) — Port 3000 (Docker: 10000)
│                             # API REST unique, WebSockets natifs, Redis multi-instances.
├── packages/
│   ├── ui/                   # @cs/ui — Primitives Radix/Tailwind, cn, SpheraIcon, GoogleIcon
│   ├── types/                # @cs/types — Hashids unifié + contrats TypeScript (build ESM dist/ pour Node)
│   ├── api-client/           # @cs/api-client — getApiBase, createSingleFlightRefresh, helpers HTTP Sphera
│   ├── sso/                  # @cs/sso — Pont postMessage sécurisé (iframe + popup) & origines autorisées
│   └── i18n/                 # @cs/i18n — setupI18n() partagé, LanguageSwitcher, locales fr/en + i18n:check
├── .circleci/config.yml      # Pipeline CI principal (validate: prisma, typecheck, lint, i18n, tests, build)
├── .github/workflows/ci.yml  # Workflow GitHub Actions manuel (workflow_dispatch)
├── docker-compose.yml        # Déploiement EC2 Backend + Redis 7 Alpine (context: .)
├── documentation/            # ARCHITECTURE.md, DEPLOYMENT.md, API_CONTRACT.md, CACHE_POLICY.md, etc.
├── turbo.json                # Pipeline build / typecheck / lint / test avec globalEnv & inputs
├── pnpm-workspace.yaml       # Workspaces pnpm (apps/*, packages/*)
└── package.json              # Scripts racine (pnpm >= 9.15.9, Node >= 20 / 22 backend)
```

---

## ⚖️ 2. Rôles Produit & Frontières Claires

| Dimension | CampusSphere (`apps/campus`) | Sphera (`apps/sphera`) |
|---|---|---|
| **Rôle principal** | Réseau social académique, sphères, événements et documents. | Espace d'étude interactive assisté par IA & Sphera Live. |
| **Fonctionnalités clés** | Posts, sphères de travail, messagerie temps réel, tâches Kanban, fiches via `StudyToolsModal`. | Mindmaps React Flow mémorisées, lecteurs audio TTS, annales, chat tuteur, quiz live multijoueur. |
| **Bundle & Redirection** | N'embarque pas `reactflow` ; redirige `/sphera*` et `/study-sessions*` via `SpheraSSORedirect` avec SSO opaque + deep links. | Reçoit les deep links via `SSOCatcher` après échange de code `sso_code`. |
| **URL de production** | `https://campussphere.app` | `https://sphera.campussphere.app` |

---

## 🔌 3. Guide des Packages Partagés (`packages/`)

1. **`@cs/types`** ([`packages/types`](../packages/types/package.json)):
   - Exporte les modèles Sphera/API alignés (`StudySession`, `AnnaleSession`, `SpheraPreferencesData`, `GenerationQuota`, etc.) et les helpers `hashids` unifiés (`encodeId`, `decodeId`, etc.).
   - Exporte conditionnellement `./dist/index.js` sous `"node"` (consommé par `@cs/backend`) et `./src/index.ts` par défaut (builds Vite/Vercel sans pré-build requis).
2. **`@cs/ui`** ([`packages/ui`](../packages/ui/src/index.ts)):
   - Primitives UI partagées (`Button`, `Badge`, `Dialog`, `Tabs`, `SharedTabs`, `Progress`, `Skeleton`, `Alert`, `Select`), utilitaire `cn`, `SpheraIcon`, `GoogleIcon`.
   - Utilisé par `@cs/campus` (via re-exports `@/components/ui/*`) et `@cs/sphera` (`cn`, etc.).
3. **`@cs/api-client`** ([`packages/api-client`](../packages/api-client/src/client.ts)):
   - Unifie `getApiBase(envApiUrl?)` et `createSingleFlightRefresh(...)` (mutex single-flight sur les rafraîchissements `401` avec gestion `TEMPORARY_ERROR`).
   - Utilisé par `apps/campus/src/services/api/client.ts`, `apps/sphera/src/services/spheraApi.ts`, et les helpers Sphera du package.
4. **`@cs/sso`** ([`packages/sso`](../packages/sso/src/bridge.ts)):
   - Validation stricte d'origines HTTPS (`CAMPUS_ORIGINS`, `SPHERA_ORIGINS`) et vérification `e.source` sur `postMessage`.
   - Échange cross-domain basé sur des **codes SSO opaques à usage unique** (`POST`), remplaçant les tokens JWT dans les URL.
5. **`@cs/i18n`** ([`packages/i18n`](../packages/i18n/src/instance.ts)):
   - Exporte `setupI18n()`, `LanguageSwitcher`, `I18nProvider` et le namespace `common` (`fr`/`en`), en synchronisant `<html lang>`.
   - Fournit `pnpm i18n:check` (`tsx scripts/check-locales.ts`) pour vérifier la parité stricte `fr` ↔ `en`.

---

## 🚀 4. Commandes de Développement & Qualité

```bash
# Développement
pnpm dev                                      # Lance campus, sphera et backend via Turborepo
pnpm dev:campus                               # @cs/campus  -> http://localhost:8080
pnpm dev:sphera                               # @cs/sphera  -> http://localhost:5174
pnpm dev:backend                              # @cs/backend -> http://127.0.0.1:3000

# Vérifications qualité (alignées sur .circleci/config.yml)
pnpm --filter @cs/backend exec prisma validate
pnpm typecheck                                # 9/9 tâches TypeScript (inclut @cs/types:build)
pnpm lint                                     # ESLint sur le monorepo
pnpm i18n:check                               # Parité stricte fr <-> en
pnpm --filter @cs/campus test:mobile-nav      # Vérification navigation mobile Campus
pnpm test                                     # Suite Vitest monorepo (132 tests répartis sur 6 workspaces)
pnpm build                                    # Builds de production (types, backend, campus, sphera)
```

---

## 🎯 5. État des Chantiers (Post-P0 / P1 / P2) & Roadmap P3

### Ce qui a été livré (P0 → P2-C)
- **Sécurité & Auth (P0/P1) :** Durcissement Quiz Live WS + tickets éphémères, validation URL (`sanitizeHref`), checks `resourcesVisibleTo` contre BOLA/IDOR, CSS/fonts KaTeX offline dans les PDF, `CSP frame-ancestors` pour `/sso/bridge`, codes SSO opaques à usage unique, révocation JTI/`tokensValidAfter` + rotation refresh, atomicité quota IA, Helmet/CORS/upload magic-bytes.
- **Modularité & Refactoring (P2-A/B/C) :** Décomposition des God files (`ResultViews`, `StudyWorkspacePanel`, `MiniChat`, `Messages`, `sphera.routes`, `resources.routes`), adoption unifiée `@cs/types` / `@cs/i18n` / `@cs/api-client`, suppression des 12 anciennes pages mortes `apps/campus/src/sphera/`, retrait de `react-icons`, sourcemaps `"hidden"`, accessibilité clavier/mobile et validation config prod pure (`validateProductionConfig`).
- **Infra & CI :** Migration pipeline CI vers CircleCI + `docker-compose.yml` EC2 avec Redis 7 Alpine.

### Chantiers restants (Wave P3)
- **P3-B (Tests) :** Étendre les tests unitaires/composants sur `@cs/api-client`, les flux critiques `@cs/campus` / `@cs/sphera`, et les helpers backend.
- **P3-C (Strictness & Lint Ratchet) :** Résorber les warnings ESLint existants (`no-explicit-any`, `exhaustive-deps`, `only-export-components`) et activer progressivement `strict: true` dans `apps/campus` et `apps/sphera`.
- **P3-D (i18n & Durcissement opt-in) :** Extraire les chaînes françaises restantes vers les fichiers `fr`/`en`, et préparer la migration JWT `localStorage` → cookies `HttpOnly` + suppression du fallback ID entier sur routes publiques en environnement de staging.
