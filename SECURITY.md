# Security Policy

## Supported Versions & Production Deployments

Security fixes are maintained for the active monorepo mainline (`main`) and the live CampusSphere & Sphera production services:

| Surface | URL / Scope | Status |
| --- | --- | --- |
| `@cs/campus` (`apps/campus`) | `https://campussphere.app` | Supported |
| `@cs/sphera` (`apps/sphera`) | `https://sphera.campussphere.app` | Supported |
| `@cs/backend` (`apps/backend`) | `https://api.campussphere.app` | Supported |
| Shared packages (`packages/*`) | `@cs/ui`, `@cs/types`, `@cs/api-client`, `@cs/sso`, `@cs/i18n` | Supported |
| Legacy archive (`legacy/django-backend/`) | Historical Django snapshot (unmaintained) | Unsupported |

## Enforced Security Controls

- **Authentication & Sessions:** Pinned `HS256` JWT signing, `Argon2` (`@node-rs/argon2`) password hashing, rotating refresh tokens, JTI + `tokensValidAfter` revocation on logout / password changes / account deletion, dual-mode HttpOnly auth cookies with Origin/Referer/`Sec-Fetch-Site` CSRF protection on cookie-authenticated mutations (`csrfOriginGuard`), and strict Supabase issuer/verification checks.
- **Cross-App SSO & Realtime:** Single-use opaque SSO auth codes (`POST` exchange, zero JWTs in URL fragments or query params), strict origin and `e.source` verification in [`packages/sso`](./packages/sso/src/bridge.ts), `CSP frame-ancestors` on `/sso/bridge`, and ephemeral single-use tickets for WebSocket upgrades.
- **API & Input Protection:** Helmet security headers + HSTS in production, strict production CORS allowlist, Redis-backed rate limiting, Zod request validation, configurable `STRICT_HASHIDS_ONLY` URL identifier enforcement with legacy numeric deprecation telemetry, safe HTTP/HTTPS URL allowlists (`sanitizeHref`), HTML escaping + offline KaTeX CSS/fonts for server/client PDF exports, and server-side resource visibility enforcement (`resourcesVisibleTo`).
- **Uploads & Resource Limits:** Strict MIME + magic-byte validation, `X-Content-Type-Options: nosniff` + `Content-Disposition: attachment` on uploads, bounded request/upload limits, atomic weekly AI quota reservations, and fail-fast startup checks (`assertProductionConfig` in [`apps/backend/src/config/env.ts`](./apps/backend/src/config/env.ts)).

## Reporting a Vulnerability

**Please do not open public GitHub issues for suspected security vulnerabilities.**

Report vulnerabilities privately through one of these channels:

1. **GitHub Security Advisories:** Use the repository's **Security → Advisories → Report a vulnerability** workflow on GitHub.
2. **Email:** Contact the maintainers at **`contact@campussphere.app`** (or **`support@campussphere.app`**) with the subject prefix `[SECURITY]`.

Please include as much of the following as possible so we can reproduce and remediate quickly:

- Affected service, endpoint, or package (`@cs/campus`, `@cs/sphera`, `@cs/backend`, `packages/*`)
- Step-by-step reproduction instructions, proof-of-concept request/payload, or screenshots
- Assessed security impact (authentication bypass, IDOR, XSS, privilege escalation, secret exposure, etc.)

### Disclosure Expectations

- **Initial acknowledgment:** Target within **72 hours** of report receipt.
- **Triage & fix coordination:** We confirm severity, prepare and verify a patch, and notify you before public release.
- **Coordinated disclosure:** Please allow reasonable time to deploy fixes to production before publishing vulnerability details.
