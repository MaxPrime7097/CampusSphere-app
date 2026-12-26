/**
 * Sphera Proactive Companion Routes
 * Mounted under /api/sphera/ (and /api/study/).
 *
 *   GET  /companion/briefing/                → Living companion briefing + top initiative + proactive settings
 *   POST /companion/initiatives/:id/accept/  → Accept & optionally 1-click generate/cross an initiative
 *   POST /companion/initiatives/:id/dismiss/ → Dismiss with 72h anti-nag cooldown & return next briefing
 */

import { Router, type Request, type Response } from "express";
import { ok } from "../../lib/envelope.js";
import { badRequest } from "../../lib/errors.js";
import { parseSlugId } from "../../lib/hashids.js";
import { currentUser } from "../../middleware/auth.js";
import {
  acceptCompanionInitiative,
  dismissCompanionInitiative,
  getCompanionBriefing,
} from "../../services/planner/proactiveAgent.js";
import { todayIsoDate } from "../../services/planner/revisionScheduler.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function resolveDate(raw?: unknown): string {
  if (typeof raw === "string" && ISO_DATE_RE.test(raw.trim())) {
    return raw.trim();
  }
  return todayIsoDate();
}

function parseInitiativeId(req: Request): number {
  const parsed = parseSlugId(req.params.id, { context: "companion:initiative" });
  if (!parsed || parsed < 1) throw badRequest("Identifiant d'initiative invalide.");
  return parsed;
}

export const spheraCompanionRouter: Router = Router();

const getBriefingHandler = async (req: Request, res: Response) => {
  const me = currentUser(req);
  const date = resolveDate(req.query.date);
  const briefing = await getCompanionBriefing(me.id, date);
  ok(res, briefing);
};

const acceptInitiativeHandler = async (req: Request, res: Response) => {
  const me = currentUser(req);
  const id = parseInitiativeId(req);
  const result = await acceptCompanionInitiative(me.id, id);
  ok(res, result);
};

const dismissInitiativeHandler = async (req: Request, res: Response) => {
  const me = currentUser(req);
  const id = parseInitiativeId(req);
  const date = resolveDate((req.body as { date?: unknown } | undefined)?.date ?? req.query.date);
  const nextBriefing = await dismissCompanionInitiative(me.id, id, date);
  ok(res, nextBriefing);
};

spheraCompanionRouter.get("/companion/briefing", getBriefingHandler);
spheraCompanionRouter.get("/companion/briefing/", getBriefingHandler);
spheraCompanionRouter.post("/companion/initiatives/:id/accept", acceptInitiativeHandler);
spheraCompanionRouter.post("/companion/initiatives/:id/accept/", acceptInitiativeHandler);
spheraCompanionRouter.post("/companion/initiatives/:id/dismiss", dismissInitiativeHandler);
spheraCompanionRouter.post("/companion/initiatives/:id/dismiss/", dismissInitiativeHandler);
