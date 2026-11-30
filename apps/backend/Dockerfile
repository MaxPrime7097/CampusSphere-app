FROM node:22-slim AS base

ENV NODE_ENV=production
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    openssl \
    tesseract-ocr \
    tesseract-ocr-fra \
    tesseract-ocr-eng \
    poppler-utils \
    chromium \
    fonts-liberation \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

RUN corepack enable && \
    corepack prepare pnpm@9.15.9 --activate


# ─────────────────────────────
# Dependencies
# ─────────────────────────────
FROM base AS deps

# Prisma + TypeScript + autres devDependencies nécessaires au build
ENV NODE_ENV=development

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/types/package.json packages/types/package.json
COPY apps/backend/package.json apps/backend/package.json

RUN pnpm install \
    --frozen-lockfile \
    --filter @cs/backend...


# ─────────────────────────────
# Build
# ─────────────────────────────
FROM deps AS build

COPY packages/types ./packages/types
COPY apps/backend/tsconfig.json apps/backend/tsconfig.build.json apps/backend/docker-entrypoint.sh ./apps/backend/
COPY apps/backend/prisma ./apps/backend/prisma
COPY apps/backend/src ./apps/backend/src

RUN pnpm --filter @cs/types build

WORKDIR /app/apps/backend

RUN pnpm prisma generate
RUN pnpm build


# ─────────────────────────────
# Production
# ─────────────────────────────
FROM base AS production

ENV NODE_ENV=production

WORKDIR /app

# Workspace manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/types/package.json packages/types/package.json
COPY apps/backend/package.json apps/backend/package.json
COPY apps/backend/prisma apps/backend/prisma

# Install only runtime dependencies for backend and prune store cache
RUN pnpm install \
    --frozen-lockfile \
    --prod \
    --filter @cs/backend... \
    && rm -rf /root/.local/share/pnpm/store

WORKDIR /app/apps/backend

# Generate Prisma client in the final image
RUN pnpm prisma generate

WORKDIR /app

COPY --from=build /app/packages/types/dist \
    ./packages/types/dist

COPY --from=build /app/apps/backend/dist \
    ./apps/backend/dist

COPY --from=build /app/apps/backend/docker-entrypoint.sh \
    ./apps/backend/docker-entrypoint.sh

RUN chmod +x ./apps/backend/docker-entrypoint.sh

RUN useradd --create-home --shell /bin/bash app \
    && chown -R app:app /app

USER app

ENV PORT=3000

EXPOSE 3000

HEALTHCHECK \
    --interval=30s \
    --timeout=10s \
    --start-period=30s \
    --retries=3 \
    CMD curl -fsS "http://localhost:${PORT}/api/health/" || exit 1

WORKDIR /app/apps/backend

ENTRYPOINT ["./docker-entrypoint.sh"]

CMD ["node", "dist/server.js"]