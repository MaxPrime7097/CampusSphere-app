# Guide de Déploiement & Exploitation Production

Le backend est **Node 22 / Express 5** (`@cs/backend`). Il est construit en monorepo depuis la racine (afin d'inclure `@cs/types`) via [`apps/backend/Dockerfile`](../apps/backend/Dockerfile) et déployé sur **EC2 avec Docker Compose** via [`docker-compose.yml`](../docker-compose.yml), accompagné d'un conteneur `redis:7-alpine`. Les frontends sont déployés sur **Vercel** (`apps/campus` et `apps/sphera`) et la CI tourne sur **CircleCI** ([`.circleci/config.yml`](../.circleci/config.yml)).

L'historique du déploiement Django initial est conservé uniquement en [annexe](#annexe--ancien-déploiement-django).

> **Exploitation serveur EC2 :** voir le manuel complet [`SERVER_OPERATIONS_HANDBOOK.md`](./SERVER_OPERATIONS_HANDBOOK.md) (SSH, Ubuntu ARM64, Docker, Nginx, Certbot, CloudWatch, maintenance et dépannage).

## Architecture de Production

```text
Frontend (Vercel) ──── Reverse Proxy TLS ──── Backend EC2 (Docker Compose, 900m) ──── PostgreSQL (Supabase Pooler)
      │                                              │                │
Supabase Auth                                    Redis 7          S3 / Stockage
(Email + OAuth)                          (WS fan-out, rate limit,   (USE_S3=true)
                                          Quiz Live, JTI, jobs)
```

---

## 1. Prérequis

- Compte **Vercel** (2 projets : `apps/campus` et `apps/sphera`)
- Serveur **EC2 / Docker** avec Docker Engine + Compose v2 (et reverse proxy TLS Nginx/Caddy pointant vers `127.0.0.1:10000`)
- Projet **Supabase** (PostgreSQL poolé + Auth Email/OAuth)
- **Bucket S3** (obligatoire en production : `USE_S3=true`, système de fichiers conteneur éphémère)
- **Redis** (fourni directement par le service `redis` dans [`docker-compose.yml`](../docker-compose.yml) avec limite `96m` / `allkeys-lru`)

---

## 2. Déploiement Backend (EC2 + Docker Compose)

### 2.1 Build & Conteneur

[`docker-compose.yml`](../docker-compose.yml) construit [`apps/backend/Dockerfile`](../apps/backend/Dockerfile) avec **`context: .`** (racine du monorepo) :

- Copie `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `packages/types/` et `apps/backend/`.
- Compile `@cs/types`, génère le client Prisma (`prisma generate`), compile `@cs/backend` (`dist/`), puis crée une image production minimale exécutée sous `USER app` (non-root).
- [`docker-entrypoint.sh`](../apps/backend/docker-entrypoint.sh) applique `prisma migrate deploy` (sauf `RUN_MIGRATIONS_ON_START=false`) avant de lancer `node dist/server.js`.
- Le service écoute en interne sur `PORT` (défaut Docker Compose `10000`, lié sur `127.0.0.1:10000:10000`) avec `mem_limit: 900m` et `healthcheck` sur `/api/health/`.

```bash
# Sur l'hôte EC2 (à la racine du dépôt)
docker compose up -d --build
docker compose logs -f backend
```

### 2.2 Variables obligatoires & Validation au démarrage

Le serveur exécute `assertProductionConfig()` / `validateProductionConfig()` ([`apps/backend/src/config/env.ts`](../apps/backend/src/config/env.ts)) avant d'ouvrir le port HTTP et **refuse de démarrer** si l'une des conditions suivantes échoue en `NODE_ENV=production` :

| Variable | Règle en production | Rôle |
| --- | --- | --- |
| `SECRET_KEY` | Ne doit pas commencer par `dev-` | Signature JWT HS256 |
| `DATABASE_URL` | Obligatoire, non vide (`?pgbouncer=true`) | Pooler transactionnel PostgreSQL |
| `DIRECT_URL` | Obligatoire pour `prisma migrate deploy` | Connexion session pour migrations Prisma |
| `PORT` | Entier TCP valide (`1-65535`) | Port d'écoute Express + WebSockets |
| `DEBUG` | Doit valoir `false` | Empêche l'exposition de traces et attempts IA |
| `USE_S3` | Doit valoir `true` (+ `AWS_STORAGE_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`) | Persistance médias & ressources |
| `REDIS_URL` | Obligatoire (ex. `redis://redis:6379` dans Compose) sauf `SINGLE_INSTANCE=true` | Fan-out WS, rate limits, Quiz Live, révocation JTI, verrous cron |
| `DISABLE_RATE_LIMITS` | Interdit (`rateLimitsEnabled` doit être `true`) | Protection anti-bruteforce / DoS |
| `SUPABASE_URL` | URL `https://` valide ; obligatoire si `SUPABASE_JWT_SECRET` ou `SUPABASE_SERVICE_ROLE_KEY` est défini | Validation émetteur JWT Supabase & API Admin |

### 2.3 Reverse Proxy Nginx (TLS + WebSockets)

Les endpoints WebSocket (`/ws/notifications/`, `/ws/chat/:id/`, `/ws/conversations/:id/`, `/ws/quiz-live/:roomCode/`) partagent le même port que l'API (`127.0.0.1:10000`). **Nginx doit explicitement relayer l'upgrade HTTP/1.1**, faute de quoi Express reçoit une requête HTTP classique et renvoie `426 Upgrade Required`.

Exemple de configuration `/etc/nginx/sites-available/api.campussphere.app` (avec Certbot) :

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    server_name api.campussphere.app;

    # Conserver votre client_max_body_size si configuré pour les uploads
    client_max_body_size 50M;

    location /ws/ {
        proxy_pass http://127.0.0.1:10000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_connect_timeout 10s;
        proxy_buffering off;
    }

    location / {
        proxy_pass http://127.0.0.1:10000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_read_timeout 120s;
        proxy_connect_timeout 10s;
    }

    listen 443 ssl; # managed by Certbot
    ssl_certificate /etc/letsencrypt/live/api.campussphere.app/fullchain.pem; # managed by Certbot
    ssl_certificate_key /etc/letsencrypt/live/api.campussphere.app/privkey.pem; # managed by Certbot
    include /etc/letsencrypt/options-ssl-nginx.conf; # managed by Certbot
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot
}

server {
    if ($host = api.campussphere.app) {
        return 301 https://$host$request_uri;
    } # managed by Certbot

    listen 80;
    server_name api.campussphere.app;
    return 404; # managed by Certbot
}
```

Recharger et vérifier après modification :

```bash
sudo nginx -t && sudo systemctl reload nginx

# Doit renvoyer HTTP/1.1 401 Unauthorized (et NON 426 Upgrade Required)
curl --http1.1 -i \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  -H "Sec-WebSocket-Version: 13" \
  "https://api.campussphere.app/ws/notifications/"
```

---

## 3. Déploiement Frontend (Vercel)

Le monorepo héberge deux applications frontend déployées sur **deux projets Vercel distincts** (`apps/campus` et `apps/sphera`) avec `installCommand: pnpm install` depuis le root directory respectif (configuré dans [`apps/campus/vercel.json`](../apps/campus/vercel.json) et [`apps/sphera/vercel.json`](../apps/sphera/vercel.json)).

### 3.1 Projet Vercel : CampusSphere (`campussphere.app`)

1. **Root Directory :** `apps/campus`
2. **Build Command :** `pnpm build` (exécute Vite + pré-rendu SEO + service worker PWA + `version.json` ; sourcemaps `"hidden"`, ignorés par Workbox)
3. **Output Directory :** `dist`

```env
VITE_API_URL=https://api.campussphere.app
VITE_APP_NAME=CampusSphere
VITE_APP_ENV=production
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_SPHERA_STANDALONE_URL=https://sphera.campussphere.app
```

### 3.2 Projet Vercel : Sphera (`sphera.campussphere.app`)

1. **Root Directory :** `apps/sphera`
2. **Build Command :** `pnpm build`
3. **Output Directory :** `dist`

```env
VITE_API_URL=https://api.campussphere.app
```

`VITE_*` étant injecté au moment du build Vite, tout changement d'environnement nécessite un **redéploiement Vercel**.

### 3.3 En-têtes de sécurité & CORS

- [`apps/campus/vercel.json`](../apps/campus/vercel.json) applique `X-Frame-Options: SAMEORIGIN` globalement sauf `/sso/bridge`, qui autorise spécifiquement `Content-Security-Policy: frame-ancestors 'self' https://sphera.campussphere.app` pour le SSO silencieux.
- [`apps/sphera/vercel.json`](../apps/sphera/vercel.json) applique `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` et cache immuable sur `/assets/*`.
- Côté backend, `CORS_ALLOWED_ORIGINS` autorise par défaut `http://localhost:5173, http://localhost:8080, https://campussphere.app, https://www.campussphere.app, https://sphera.campussphere.app`. La regex RFC1918/localhost n'est active qu'hors production (`!env.isProduction`).

---

## 4. Configuration Supabase

### 4.1 URL de redirection

Dans **Authentication → URL Configuration** :

```text
Site URL: https://campussphere.app

Redirect URLs:
  https://campussphere.app/register
  https://campussphere.app/auth/callback
  https://campussphere.app/reset-password
```

### 4.2 Providers & Quotas Email

- Activer Google / Facebook OAuth avec leurs identifiants respectifs.
- Pour la gestion des limites d'envoi SMTP/email, voir [`SUPABASE_EMAIL_LIMITS.md`](./SUPABASE_EMAIL_LIMITS.md).

---

## 5. Base de données PostgreSQL (Supabase Supavisor)

```env
# Pooler mode transaction (port 6543) — requêtes applicatives Prisma
DATABASE_URL=postgresql://postgres.<ref>:<pw>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true

# Pooler mode session (port 5432) — migrations Prisma uniquement
DIRECT_URL=postgresql://postgres.<ref>:<pw>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

- Conserver **`pgbouncer=true`** sur `DATABASE_URL` pour désactiver les prepared statements incompatibles avec le pooler transactionnel.
- Utiliser l'hôte pooler (`aws-0-...pooler.supabase.com`) et non l'hôte IPv6 direct.
- Ne pas fixer `connection_limit=1` : le conteneur Express est un serveur long-vivant gérant des requêtes concurrentes.

---

## 6. Checklist post-déploiement

- [ ] `GET /api/health/` répond HTTP `200` (et `503` si DB/Redis indisponibles en probe readiness)
- [ ] Les logs backend confirment `[entrypoint] applying database migrations` et aucune erreur `assertProductionConfig`
- [ ] Les uploads S3 persistent après redémarrage du conteneur (`USE_S3=true`)
- [ ] Le handshake SSO CampusSphere ↔ Sphera (`/sso/bridge`, popup et deep links `/sphera/sessions/:id`) fonctionne sans token dans l'URL finale
- [ ] Les WebSockets chat, notifications et Quiz Live utilisent les tickets éphémères (`wss://api.campussphere.app/...`)

---

## 7. Développement & CI en Monorepo (`pnpm`)

```bash
# Installation depuis la racine (Node >= 20, pnpm 9.15.9)
pnpm install

# Préparation Backend & DB
cp apps/backend/.env.example apps/backend/.env
pnpm --filter @cs/backend exec prisma generate
pnpm --filter @cs/backend exec prisma migrate deploy   # ne pas utiliser `migrate dev` sur l'historique prod

# Serveurs de développement
pnpm dev:backend   # http://127.0.0.1:3000
pnpm dev:campus    # http://localhost:8080
pnpm dev:sphera    # http://localhost:5174

# Contrôles qualité (exécutés par CircleCI dans .circleci/config.yml)
pnpm --filter @cs/backend exec prisma validate
pnpm typecheck
pnpm lint
pnpm i18n:check
pnpm --filter @cs/campus test:mobile-nav
pnpm test
pnpm build

# Suites backend étendues (voir apps/backend/README.md)
pnpm --filter @cs/backend test:contract   # contrat API (requiert serveur dev:test en parallèle)
pnpm --filter @cs/backend test:defects    # intégration / parcours utilisateurs
```

---

## 8. Rollback & Reprise d'activité (DR)

### Procédure de rollback

1. **Vercel (`apps/campus`, `apps/sphera`) :** Deployments → sélectionner le déploiement précédent sain → **Promote to Production**.
2. **Backend EC2 :** revenir sur le commit/tag Git précédent et reconstruire/redémarrer avec `docker compose up -d --build`.
3. **Migrations Prisma (important) :** `prisma migrate deploy` est **forward-only**. Un rollback applicatif ne défait pas les changements DDL déjà appliqués.
   - Privilégier les **forward-fix migrations** (migrations correctrices non destructives) plutôt que la suppression manuelle de tables/colonnes.
   - En cas d'incident critique sur les données, restaurer un snapshot **Supabase PITR / Backup** correspondant à l'état cible.

### Vérification périodique Backup / RPO / RTO

- Vérifier mensuellement sur Supabase que les sauvegardes automatiques (ou PITR selon le plan) sont actives et testables sur un projet/branche de staging.
- Documenter la fenêtre RPO/RTO attendue (dépendante de la fréquence de snapshot du plan Supabase actif et du temps de rebuild Docker Compose ~2–5 min sur EC2).

---

## Annexe — ancien déploiement Django

Conservé uniquement comme archive historique dans `legacy/django-backend/` (**n'est plus maintenu ni déployé**). Les anciennes instructions Gunicorn (`campus_sphere.wsgi:application`) et `render.yaml` ne s'appliquent plus.
