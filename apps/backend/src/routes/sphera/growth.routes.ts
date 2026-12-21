/**
 * Sphera Growth, Referral Attribution & Viral Public Sharing Routes.
 *
 * Mounted on `/api/sphera/` (and `/api/study/`):
 *   Public (before requireAuth):
 *     GET  /growth/ref/:code/          — resolve ambassador or student inviter banner
 *     POST /growth/events/             — record lightweight funnel events (visit, download_click, share_view, share_click)
 *     GET  /public/sessions/:id/       — read-only shared study session (when isShared=true & sharedSphereId=null)
 *     GET  /public/annales/:id/        — read-only shared annale correction (when isShared=true & sharedSphereId=null)
 *     GET  /public/og/:kind/:id        — dynamic Open Graph HTML for WhatsApp / TikTok / IG / X preview cards
 *
 *   Authenticated (after requireAuth):
 *     GET  /growth/me/                 — student referral code, WhatsApp share link, bonus & invited stats
 *     POST /growth/claim-attribution/  — idempotently attach ref + UTM params after signup/SSO
 */

import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { ok } from "../../lib/envelope.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { encodeHashId, parseSlugId } from "../../lib/hashids.js";
import { currentUser } from "../../middleware/auth.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import {
  claimUserAttribution,
  ensureUserReferralCode,
  getUserGrowthSummary,
  lookupRefCode,
  recordAcquisitionEvent,
} from "../../services/growth.js";

export const spheraGrowthPublicRouter: Router = Router();
export const spheraGrowthAuthRouter: Router = Router();

const publicGrowthRateLimit = rateLimit({
  scope: "sphera-growth-public",
  limit: 120,
  windowSeconds: 60,
});

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function resolvePublicSessionTitle(sourceFilename: string, content: unknown): string {
  if (content && typeof content === "object") {
    const rec = content as Record<string, unknown>;
    for (const key of ["fiche", "quiz", "flashcards", "mindmap", "audio"]) {
      const tool = rec[key];
      if (tool && typeof tool === "object" && "titre" in tool) {
        const titre = (tool as { titre?: unknown }).titre;
        if (typeof titre === "string" && titre.trim()) return titre.trim();
      }
    }
    if (typeof rec.titre === "string" && rec.titre.trim()) return rec.titre.trim();
  }
  return sourceFilename.replace(/\.[^.]+$/, "").trim() || "Cours partagé sur Sphera";
}

// ── Public Ref Lookup & Event Tracking ──────────────────────────────────────

spheraGrowthPublicRouter.get("/growth/ref/:code/", publicGrowthRateLimit, async (req, res) => {
  const result = await lookupRefCode(String(req.params.code ?? ""));
  ok(res, result);
});
spheraGrowthPublicRouter.get("/growth/ref/:code", publicGrowthRateLimit, async (req, res) => {
  const result = await lookupRefCode(String(req.params.code ?? ""));
  ok(res, result);
});

const trackEventSchema = z.object({
  event_type: z.enum(["visit", "download_click", "share_view", "share_click"]),
  ref_code: z.string().trim().max(40).optional().nullable(),
  session_hash: z.string().trim().max(80).optional().nullable(),
  utm_source: z.string().trim().max(80).optional().nullable(),
  utm_medium: z.string().trim().max(80).optional().nullable(),
  utm_campaign: z.string().trim().max(120).optional().nullable(),
  platform: z.string().trim().max(40).optional().nullable(),
  path: z.string().trim().max(200).optional().nullable(),
});

const trackEventHandler = async (req: Parameters<typeof ok>[0]["req"], res: Parameters<typeof ok>[0]) => {
  const input = trackEventSchema.parse(req.body ?? {});
  const recorded = await recordAcquisitionEvent({
    eventType: input.event_type,
    refCode: input.ref_code,
    sessionHash: input.session_hash,
    utmSource: input.utm_source,
    utmMedium: input.utm_medium,
    utmCampaign: input.utm_campaign,
    platform: input.platform,
    path: input.path,
  });
  ok(res, { recorded });
};

spheraGrowthPublicRouter.post("/growth/events/", publicGrowthRateLimit, trackEventHandler);
spheraGrowthPublicRouter.post("/growth/events", publicGrowthRateLimit, trackEventHandler);

// ── Public Read-Only Shared Sessions & Annales (Zero Login Wall) ────────────

async function getPublicSessionHandler(req: Parameters<typeof ok>[0]["req"], res: Parameters<typeof ok>[0]) {
  const id = parseSlugId(req.params.id, { context: "sphera:public-session" });
  if (!id || !Number.isInteger(id) || id < 1) throw notFound("Session partagée introuvable.");

  const session = await prisma.studySession.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, firstName: true, username: true, referralCode: true } },
      artefacts: {
        where: { type: { not: "note" } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          type: true,
          title: true,
          subtitle: true,
          content: true,
          targetChapter: true,
          createdAt: true,
        },
      },
      subject: { select: { name: true, color: true } },
    },
  });

  if (!session || !session.isShared || session.sharedSphereId !== null) {
    throw notFound("Ce lien de partage est désactivé ou privé.");
  }

  let creatorRefCode = session.owner.referralCode;
  if (!creatorRefCode) {
    creatorRefCode = await ensureUserReferralCode(session.owner.id).catch(() => null);
  }

  const title = resolvePublicSessionTitle(session.sourceFilename, session.content);
  const hashId = encodeHashId(session.id);

  ok(res, {
    id: session.id,
    hash_id: hashId,
    kind: "session",
    title,
    source_filename: session.sourceFilename,
    tool_types: session.toolTypes.map((t) => t.toLowerCase()),
    content: session.content ?? {},
    fiche_content: session.ficheContent ?? null,
    artefacts: session.artefacts.map((a) => ({
      id: a.id,
      type: a.type,
      title: a.title,
      subtitle: a.subtitle,
      content: a.content,
      target_chapter: a.targetChapter,
      created_at: a.createdAt.toISOString(),
    })),
    subject: session.subject,
    shared_by: {
      name: session.owner.firstName || session.owner.username,
      referral_code: creatorRefCode,
    },
    created_at: session.createdAt.toISOString(),
  });
}

spheraGrowthPublicRouter.get("/public/sessions/:id/", publicGrowthRateLimit, getPublicSessionHandler);
spheraGrowthPublicRouter.get("/public/sessions/:id", publicGrowthRateLimit, getPublicSessionHandler);

async function getPublicAnnaleHandler(req: Parameters<typeof ok>[0]["req"], res: Parameters<typeof ok>[0]) {
  const id = parseSlugId(req.params.id, { context: "sphera:public-annale" });
  if (!id || !Number.isInteger(id) || id < 1) throw notFound("Corrigé d'annale introuvable.");

  const session = await prisma.annaleSession.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, firstName: true, username: true, referralCode: true } },
      subject: { select: { name: true, color: true } },
    },
  });

  if (!session || !session.isShared || session.sharedSphereId !== null) {
    throw notFound("Ce lien de partage est désactivé ou privé.");
  }

  let creatorRefCode = session.owner.referralCode;
  if (!creatorRefCode) {
    creatorRefCode = await ensureUserReferralCode(session.owner.id).catch(() => null);
  }

  const title = resolvePublicSessionTitle(session.sourceFilename, session.content);
  const hashId = encodeHashId(session.id);

  ok(res, {
    id: session.id,
    hash_id: hashId,
    kind: "annale",
    mode: session.mode.toLowerCase(),
    title,
    source_filename: session.sourceFilename,
    content: session.content ?? {},
    subject: session.subject,
    shared_by: {
      name: session.owner.firstName || session.owner.username,
      referral_code: creatorRefCode,
    },
    created_at: session.createdAt.toISOString(),
  });
}

spheraGrowthPublicRouter.get("/public/annales/:id/", publicGrowthRateLimit, getPublicAnnaleHandler);
spheraGrowthPublicRouter.get("/public/annales/:id", publicGrowthRateLimit, getPublicAnnaleHandler);

// ── Dynamic Open Graph Preview HTML (WhatsApp, Telegram, TikTok, X) ─────────

spheraGrowthPublicRouter.get("/public/og/:kind/:id", publicGrowthRateLimit, async (req, res) => {
  const kind = String(req.params.kind ?? "").toLowerCase();
  if (kind !== "s" && kind !== "a" && kind !== "session" && kind !== "annale") {
    throw badRequest("Type de lien invalide.");
  }

  const isAnnale = kind === "a" || kind === "annale";
  const id = parseSlugId(req.params.id, { context: `sphera:og-${kind}` });
  const spheraBase = env.spheraUrl.replace(/\/$/, "");
  const refParam = typeof req.query.ref === "string" && req.query.ref.trim() ? `?ref=${encodeURIComponent(req.query.ref.trim())}` : "";

  let title = "Sphera — Fiches, Quiz & Corrigés IA";
  let description = "Découvre cette révision générée avec Sphera : fiches, quiz interactifs, flashcards et podcasts audio gratuits.";
  let targetUrl = `${spheraBase}/${isAnnale ? "a" : "s"}/${encodeURIComponent(String(req.params.id))}${refParam}`;

  if (id && Number.isInteger(id) && id >= 1) {
    if (isAnnale) {
      const annale = await prisma.annaleSession.findUnique({
        where: { id },
        select: { isShared: true, sharedSphereId: true, sourceFilename: true, content: true, mode: true },
      });
      if (annale && annale.isShared && annale.sharedSphereId === null) {
        const cleanTitle = resolvePublicSessionTitle(annale.sourceFilename, annale.content);
        title = `Corrigé d'annale · ${cleanTitle} — Sphera`;
        description = `Corrigé détaillé (${annale.mode.toLowerCase()}) prêt à réviser gratuitement sans compte sur Sphera.`;
        targetUrl = `${spheraBase}/a/${encodeHashId(id)}${refParam}`;
      }
    } else {
      const session = await prisma.studySession.findUnique({
        where: { id },
        select: { isShared: true, sharedSphereId: true, sourceFilename: true, content: true, toolTypes: true },
      });
      if (session && session.isShared && session.sharedSphereId === null) {
        const cleanTitle = resolvePublicSessionTitle(session.sourceFilename, session.content);
        const tools = session.toolTypes.map((t) => t.toLowerCase());
        const badges: string[] = [];
        if (tools.includes("fiche")) badges.push("Fiche");
        if (tools.includes("quiz")) badges.push("Quiz");
        if (tools.includes("flashcards")) badges.push("Flashcards");
        if (tools.includes("audio")) badges.push("Podcast audio");
        const prefix = badges.length > 0 ? badges.slice(0, 3).join(" & ") : "Révision";
        title = `${prefix} · ${cleanTitle} — Sphera`;
        description = `Révise ce cours gratuitement sans créer de compte sur Sphera (${badges.join(", ") || "Fiche & Quiz IA"}).`;
        targetUrl = `${spheraBase}/s/${encodeHashId(id)}${refParam}`;
      }
    }
  }

  const ogImage = `${spheraBase}/sphera_preview.png`;
  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtmlAttr(title)}</title>
  <meta name="description" content="${escapeHtmlAttr(description)}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Sphera by CampusSphere" />
  <meta property="og:title" content="${escapeHtmlAttr(title)}" />
  <meta property="og:description" content="${escapeHtmlAttr(description)}" />
  <meta property="og:url" content="${escapeHtmlAttr(targetUrl)}" />
  <meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtmlAttr(title)}" />
  <meta name="twitter:description" content="${escapeHtmlAttr(description)}" />
  <meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />
  <meta http-equiv="refresh" content="0;url=${escapeHtmlAttr(targetUrl)}" />
</head>
<body style="background:#0D0E10;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
  <p>Redirection vers <a href="${escapeHtmlAttr(targetUrl)}" style="color:#22C55E">Sphera</a>…</p>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</body>
</html>`;

  res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(html);
});

// ── Authenticated Student Growth & Attribution Routes ───────────────────────

const getMyGrowthHandler = async (req: Parameters<typeof ok>[0]["req"], res: Parameters<typeof ok>[0]) => {
  const me = currentUser(req);
  const summary = await getUserGrowthSummary(me.id);
  ok(res, summary);
};

spheraGrowthAuthRouter.get("/growth/me/", getMyGrowthHandler);
spheraGrowthAuthRouter.get("/growth/me", getMyGrowthHandler);

const claimAttributionSchema = z.object({
  ref_code: z.string().trim().max(40).optional().nullable(),
  utm_source: z.string().trim().max(80).optional().nullable(),
  utm_medium: z.string().trim().max(80).optional().nullable(),
  utm_campaign: z.string().trim().max(120).optional().nullable(),
  platform: z.string().trim().max(40).optional().nullable(),
});

const claimAttributionHandler = async (req: Parameters<typeof ok>[0]["req"], res: Parameters<typeof ok>[0]) => {
  const me = currentUser(req);
  const input = claimAttributionSchema.parse(req.body ?? {});
  const result = await claimUserAttribution(me.id, {
    refCode: input.ref_code,
    utmSource: input.utm_source,
    utmMedium: input.utm_medium,
    utmCampaign: input.utm_campaign,
    platform: input.platform,
  });
  ok(res, result);
};

spheraGrowthAuthRouter.post("/growth/claim-attribution/", claimAttributionHandler);
spheraGrowthAuthRouter.post("/growth/claim-attribution", claimAttributionHandler);
