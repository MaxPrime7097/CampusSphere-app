import { Router } from "express";
import { z } from "zod";
import { AnnaleMode as PrismaAnnaleMode, type Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { list, noContent, ok } from "../../lib/envelope.js";
import { badRequest } from "../../lib/errors.js";
import { resolveSphereId } from "../../lib/sphereLookup.js";
import { currentUser } from "../../middleware/auth.js";
import { extractText } from "../../services/extraction.js";
import { deliverSpheraAlert } from "../../services/push.js";
import { grantFirstGenerationReferralBonus } from "../../services/growth.js";
import { checkGenerationQuota, refundGenerationQuota } from "../../middleware/generationQuota.js";
import {
  buildSubjectReferenceCourseText,
  invalidateSubjectInsights,
} from "../../services/sphera/subjectInsights.js";
import {
  generateAnnale,
  generateQaAnswer,
  streamQaAnswer,
  MIN_SOURCE_CHARS,
  type AnnaleMode,
} from "../../services/ai/index.js";
import {
  annaleSessionInclude,
  serializeAnnaleSession,
  serializeAnnaleSessionListItem,
  serializeStudySession,
  serializeStudySessionListItem,
  studySessionListInclude,
  type SerializableAnnaleSession,
  type SerializableStudySession,
} from "../../serializers/sphera.js";
import { httpCache } from "../../lib/cache.js";
import { resourceAccessibleForStudy } from "../../lib/visibility.js";
import {
  idParam,
  readStoredFile,
  assertSphereAccess,
  readableStudySession,
  ownAnnaleSession,
  readableAnnaleSession,
  reserveQuotaOr429,
  exportPdfRateLimit,
  askSchema,
  type QaEntry,
  appendQa,
  shareSchema,
} from "./shared.js";

export const spheraAnnalesRouter: Router = Router();

// ── Annales ─────────────────────────────────────────────────────────────────

spheraAnnalesRouter.get("/annales/", httpCache({ namespace: "sphera", ttlSeconds: 60 }), async (req, res) => {
  const me = currentUser(req);
  const sessions = await prisma.annaleSession.findMany({
    where: { ownerId: me.id },
    include: annaleSessionInclude,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  list(res, sessions.map((s) => serializeAnnaleSessionListItem(s as SerializableAnnaleSession)));
});

spheraAnnalesRouter.get("/annales/:id/", httpCache({ namespace: "sphera", ttlSeconds: 60 }), async (req, res) => {
  const me = currentUser(req);
  try {
    ok(res, serializeAnnaleSession(await readableAnnaleSession(idParam(req), me.id)));
  } catch (err) {
    try {
      ok(res, serializeStudySession(await readableStudySession(idParam(req), me.id)));
    } catch {
      throw err;
    }
  }
});

spheraAnnalesRouter.delete("/annales/:id/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownAnnaleSession(idParam(req), me.id);
  await prisma.annaleSession.delete({ where: { id: session.id } });
  noContent(res);
});

/**
 * POST /annales/<id>/correct/
 * Generates or updates an annale correction on an existing annale session.
 */
spheraAnnalesRouter.post("/annales/:id/correct/", checkGenerationQuota, async (req, res) => {
  const me = currentUser(req);
  const session = await ownAnnaleSession(idParam(req), me.id);
  const { mode = "complete" } = z.object({
    mode: z.enum(["complete", "rapide"]).optional(),
  }).parse(req.body ?? {});

  const textToUse = session.extractedText;
  if (!textToUse || textToUse.length < MIN_SOURCE_CHARS) {
    throw badRequest("Le texte de cette annale est manquant ou insuffisant.");
  }

  if (!(await reserveQuotaOr429(me.id, 1, res))) return;

  try {
    let coursText = "";
    let crossedCourseCount = 0;
    if (session.coursResourceId) {
      const cours = await prisma.resource.findFirst({
        where: {
          id: session.coursResourceId,
          AND: [await resourceAccessibleForStudy(me.id)],
        },
        select: { id: true, title: true, fileUrl: true, storageKey: true },
      });
      if (cours?.fileUrl) {
        try {
          coursText = await extractText(await readStoredFile(cours), cours.title);
          if (coursText.trim().length >= 50) crossedCourseCount = 1;
        } catch (err) {
          console.warn("[sphera] could not extract reference course:", err);
        }
      }
    } else if (session.subjectId) {
      const cross = await buildSubjectReferenceCourseText(session.subjectId, me.id, textToUse);
      coursText = cross.coursText;
      crossedCourseCount = cross.courseCount;
    }

    const generated = await generateAnnale(textToUse, mode as AnnaleMode, coursText || null, me.id);
    const enrichedContent: Record<string, unknown> = {
      ...generated,
      ...(crossedCourseCount > 0
        ? { _crossedCourseCount: crossedCourseCount, _crossedAt: new Date().toISOString() }
        : {}),
    };

    const updated = await prisma.annaleSession.update({
      where: { id: session.id },
      data: {
        content: enrichedContent as Prisma.InputJsonObject,
        mode: mode.toUpperCase() as PrismaAnnaleMode,
      },
      include: annaleSessionInclude,
    });

    if (session.subjectId) {
      await invalidateSubjectInsights(session.subjectId);
    }

    void grantFirstGenerationReferralBonus(me.id).catch(() => {});
    void deliverSpheraAlert({
      userId: me.id,
      category: "generationReady",
      title: "Ton corrigé d'annale est prêt ✨",
      body: `La correction (${mode}) de ${session.sourceFilename || "ton annale"} est disponible sur Sphera.`,
      url: `/annales/${session.id}`,
      tag: `sphera-annale-${session.id}`,
      emailFallback: false,
    }).catch(() => {});

    ok(res, serializeAnnaleSession(updated as SerializableAnnaleSession));
  } catch (err) {
    await refundGenerationQuota(me.id, 1);
    throw err;
  }
});

/**
 * POST /annales/<id>/cross-with-subject/
 * Re-corrects an annale by automatically cross-referencing ALL courses in its linked Subject
 * (via multi-course RAG) to populate `source_cours` citations and feed the Exam Radar.
 */
spheraAnnalesRouter.post("/annales/:id/cross-with-subject/", checkGenerationQuota, async (req, res) => {
  const me = currentUser(req);
  const session = await ownAnnaleSession(idParam(req), me.id);
  const body = z
    .object({
      mode: z.enum(["complete", "rapide"]).optional(),
      subjectId: z.coerce.number().int().positive().optional(),
    })
    .parse(req.body ?? {});

  const targetSubjectId = body.subjectId ?? session.subjectId;
  if (!targetSubjectId) {
    throw badRequest("Associe d'abord cette annale à une matière pour la croiser avec tes cours.");
  }

  const subject = await prisma.studySubject.findFirst({
    where: { id: targetSubjectId, ownerId: me.id },
    select: { id: true, name: true },
  });
  if (!subject) throw badRequest("Matière introuvable.");

  const textToUse = session.extractedText;
  if (!textToUse || textToUse.length < MIN_SOURCE_CHARS) {
    throw badRequest("Le texte de cette annale est manquant ou insuffisant.");
  }

  const { coursText, courseCount } = await buildSubjectReferenceCourseText(
    subject.id,
    me.id,
    textToUse,
  );
  if (!coursText || courseCount === 0) {
    throw badRequest(
      `Ajoute au moins un cours dans « ${subject.name} » avant de croiser cette annale.`,
    );
  }

  if (!(await reserveQuotaOr429(me.id, 1, res))) return;

  try {
    const mode: AnnaleMode = body.mode ?? (session.mode === "RAPIDE" ? "rapide" : "complete");
    const generated = await generateAnnale(textToUse, mode, coursText, me.id);
    const enrichedContent: Record<string, unknown> = {
      ...generated,
      _crossedCourseCount: courseCount,
      _crossedAt: new Date().toISOString(),
    };

    const updated = await prisma.annaleSession.update({
      where: { id: session.id },
      data: {
        subjectId: subject.id,
        mode: mode.toUpperCase() as PrismaAnnaleMode,
        content: enrichedContent as Prisma.InputJsonObject,
      },
      include: annaleSessionInclude,
    });

    await invalidateSubjectInsights(subject.id);

    ok(res, {
      ...serializeAnnaleSession(updated as SerializableAnnaleSession),
      crossedCourseCount: courseCount,
    });
  } catch (err) {
    await refundGenerationQuota(me.id, 1);
    throw err;
  }
});

/** Readable by anyone who may read the annale, so a shared correction is askable. */
spheraAnnalesRouter.post("/annales/:id/ask/", async (req, res) => {
  const me = currentUser(req);
  const session = await readableAnnaleSession(idParam(req), me.id);
  const { question, ephemeral = false } = askSchema.parse(req.body ?? {});

  if (!session.extractedText) {
    throw badRequest("Le texte de ce document n'est pas disponible pour le Q&A.");
  }

  const rawHistory: QaEntry[] = ephemeral
    ? []
    : Array.isArray(session.qaHistory)
      ? (session.qaHistory as unknown as QaEntry[])
      : typeof session.qaHistory === "string"
        ? (() => { try { const p = JSON.parse(session.qaHistory as string); return Array.isArray(p) ? (p as unknown as QaEntry[]) : []; } catch { return []; } })()
        : [];

  const isStream =
    req.headers.accept?.includes("text/event-stream") ||
    req.query.stream === "true" ||
    (req.body && (req.body as any).stream === true);

  if (!isStream) {
    const entry: QaEntry = {
      question,
      answer: await generateQaAnswer(session.extractedText, question, me.id, rawHistory, { inlineMode: ephemeral }),
      created_at: new Date().toISOString(),
    };

    if (!ephemeral) {
      await prisma.annaleSession.update({
        where: { id: session.id },
        data: { qaHistory: appendQa(session.qaHistory, entry) as unknown as Prisma.InputJsonValue },
      });
    }

    return ok(res, entry);
  }

  // ─── SSE Streaming Mode ──────────────────────────────────────
  const abortController = new AbortController();
  req.on("close", () => {
    abortController.abort();
  });

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let fullAnswer = "";
  try {
    const stream = streamQaAnswer(
      session.extractedText,
      question,
      me.id,
      rawHistory,
      abortController.signal,
      { inlineMode: ephemeral },
    );

    for await (const token of stream) {
      fullAnswer += token;
      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    }

    const entry: QaEntry = {
      question,
      answer: fullAnswer,
      created_at: new Date().toISOString(),
    };

    if (!ephemeral) {
      await prisma.annaleSession.update({
        where: { id: session.id },
        data: { qaHistory: appendQa(session.qaHistory, entry) as unknown as Prisma.InputJsonValue },
      });
    }

    res.write(`data: ${JSON.stringify({ done: true, entry })}\n\n`);
    res.end();
  } catch (err: any) {
    if (abortController.signal.aborted) {
      if (!ephemeral && fullAnswer.trim()) {
        const entry: QaEntry = {
          question,
          answer: fullAnswer,
          created_at: new Date().toISOString(),
        };
        await prisma.annaleSession.update({
          where: { id: session.id },
          data: { qaHistory: appendQa(session.qaHistory, entry) as unknown as Prisma.InputJsonValue },
        }).catch(() => {});
      }
      res.end();
      return;
    }
    console.error("[sphera-ai] SSE annale ask error:", err);
    res.write(`data: ${JSON.stringify({ error: err?.message || "Erreur de génération" })}\n\n`);
    res.end();
  }
});

spheraAnnalesRouter.post("/annales/:id/share/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownAnnaleSession(idParam(req), me.id);
  const { sphere_id: sphereId } = shareSchema.parse(req.body ?? {});

  if (sphereId !== undefined) await assertSphereAccess(sphereId, me.id);

  const updated = await prisma.annaleSession.update({
    where: { id: session.id },
    data: { isShared: true, sharedSphereId: sphereId ?? null },
    include: annaleSessionInclude,
  });
  ok(
    res,
    serializeAnnaleSession(updated as SerializableAnnaleSession),
    sphereId === undefined ? "Partage par lien activé." : undefined,
  );
});

spheraAnnalesRouter.delete("/annales/:id/share/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownAnnaleSession(idParam(req), me.id);
  await prisma.annaleSession.update({
    where: { id: session.id },
    data: { isShared: false, sharedSphereId: null },
  });
  ok(res, null, "Partage annulé.");
});

// ── Sphere-shared listings ──────────────────────────────────────────────────
// Both routes 500'd in Django via the `sphere.memberships` typo; see
// assertSphereAccess above.

spheraAnnalesRouter.get("/sphere/:id/annales/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.id);
  await assertSphereAccess(sphereId, me.id);

  const sessions = await prisma.annaleSession.findMany({
    where: { sharedSphereId: sphereId, isShared: true },
    include: annaleSessionInclude,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  list(res, sessions.map((s) => serializeAnnaleSessionListItem(s as SerializableAnnaleSession)));
});

spheraAnnalesRouter.get("/sphere/:id/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.id);
  await assertSphereAccess(sphereId, me.id);

  const sessions = await prisma.studySession.findMany({
    where: { sharedSphereId: sphereId, isShared: true },
    include: studySessionListInclude,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  list(res, sessions.map((s) => serializeStudySessionListItem(s as SerializableStudySession)));
});

// ── Direct Server-Side PDF Export (Puppeteer) ───────────────────────────────

const exportPdfSchema = z.object({
  type: z.enum(["fiche", "annale"]),
  data: z.unknown(),
  sourceName: z.string().max(200).optional(),
});

spheraAnnalesRouter.post("/export-pdf/", exportPdfRateLimit, async (req, res) => {
  currentUser(req);
  const parsed = exportPdfSchema.parse(req.body ?? {});
  if (!parsed.data || typeof parsed.data !== "object") {
    throw badRequest("Données de document invalides pour l'export PDF.");
  }
  if (JSON.stringify(parsed.data).length > 512 * 1024) {
    throw badRequest("Document trop volumineux pour l'export PDF.");
  }

  const { generateSpheraPdf } = await import("../../services/pdf/pdfGenerator.js");
  const { buffer, filename } = await generateSpheraPdf(parsed.type, parsed.data, parsed.sourceName);

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", String(buffer.length));
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(buffer);
});
