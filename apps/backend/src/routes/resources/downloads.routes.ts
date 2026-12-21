import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { ok } from "../../lib/envelope.js";
import { forbidden } from "../../lib/errors.js";
import { keyFromUrl, storage } from "../../services/storage.js";
import {
  signDownloadTicket,
  verifyDownloadTicket,
  loadVisibleResource,
  resourceIdOf,
  buildDownloadFilename,
  parseByteRange,
  streamResourceDownload,
} from "./shared.js";

export const resourceDownloadsRouter: Router = Router();

/** Issue a short-lived signed download URL for direct native browser downloads (large files). */
resourceDownloadsRouter.post("/:id/download-ticket/", async (req, res) => {
  const viewerId = req.user?.id ?? null;
  const resource = await loadVisibleResource(req, viewerId);
  const { utf8Name } = buildDownloadFilename(resource.title, resource.fileUrl, resource.fileType);
  const ticket = signDownloadTicket({ kind: "resource", id: resource.id, userId: viewerId });

  ok(res, {
    download_url: `/api/resources/${resource.id}/download/?ticket=${encodeURIComponent(ticket)}`,
    filename: utf8Name,
    file_size: resource.fileSize,
    content_type: resource.fileType || "application/octet-stream",
  });
});

/** Streamed GET download (accepts short-lived signed ?ticket=... or standard auth/visibility). */
resourceDownloadsRouter.get("/:id/download/", async (req, res) => {
  let viewerId = req.user?.id ?? null;
  const ticketParam = typeof req.query.ticket === "string" ? req.query.ticket : "";
  const resolvedId = await resourceIdOf(req);

  if (ticketParam) {
    const verified = verifyDownloadTicket(ticketParam);
    if (!verified || verified.kind !== "resource" || verified.id !== resolvedId) {
      throw forbidden("Lien de téléchargement invalide ou expiré.");
    }
    viewerId = verified.userId;
  }

  const resource = await loadVisibleResource(resolvedId, viewerId);

  // Native browser download via signed ticket: redirect straight to a presigned S3 GET URL
  // so 0 bytes pass through the Node/Render proxy (faster, supports native pause/resume & avoids resets).
  const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
  if (ticketParam && !req.headers.authorization && key && storage.getPresignedDownloadUrl) {
    try {
      const { contentDisposition } = buildDownloadFilename(
        resource.title,
        resource.fileUrl,
        resource.fileType,
      );
      const presignedUrl = await storage.getPresignedDownloadUrl(key, {
        contentDisposition,
        contentType: resource.fileType || "application/octet-stream",
        expiresInSeconds: 600,
      });
      if (presignedUrl) {
        const range = parseByteRange(typeof req.headers.range === "string" ? req.headers.range : undefined);
        if (!range || range.start === 0) {
          await prisma.resource.update({ where: { id: resource.id }, data: { downloadsCount: { increment: 1 } } });
        }
        res.setHeader("Cache-Control", "private, no-store");
        res.redirect(302, presignedUrl);
        return;
      }
    } catch (err) {
      console.warn(`[resources] presigned download URL fallback to proxy for resource ${resource.id}:`, err);
    }
  }

  await streamResourceDownload(resource, req, res, false);
});

resourceDownloadsRouter.post("/:id/download/", async (req, res) => {
  const resource = await loadVisibleResource(req, req.user?.id ?? null);
  await streamResourceDownload(resource, req, res, true);
});

resourceDownloadsRouter.get("/:id/preview/", async (req, res) => {
  const resource = await loadVisibleResource(req, req.user?.id ?? null);
  ok(res, { preview_url: resource.fileUrl });
});
