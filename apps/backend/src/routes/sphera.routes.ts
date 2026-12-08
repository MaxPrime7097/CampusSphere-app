/**
 * Sphera (AI study tools) — mounted at /api/sphera/ and /api/study/. API_CONTRACT §3.9.
 *
 * Domain routes are modularized under ./sphera/*.routes.ts while preserving
 * exact middleware ordering (`autoInvalidate` -> guest route -> `requireAuth` -> authenticated sub-routers).
 */

import { Router } from "express";
import { autoInvalidate } from "../lib/cache.js";
import { requireAuth } from "../middleware/auth.js";
import { spheraAccountRouter } from "./sphera/account.routes.js";
import { spheraGuestRouter, spheraGenerationRouter } from "./sphera/generation.routes.js";
import { spheraSessionsRouter } from "./sphera/sessions.routes.js";
import { spheraChatRouter } from "./sphera/chat.routes.js";
import { spheraAnnalesRouter } from "./sphera/annales.routes.js";
import { spheraProjectCopilotRouter } from "./sphera/projectCopilot.routes.js";

export const spheraRouter: Router = Router();
spheraRouter.use(autoInvalidate("sphera"));

// Public guest generation gate (must remain mounted before requireAuth)
spheraRouter.use(spheraGuestRouter);

// Everything below requires a token.
spheraRouter.use(requireAuth);

spheraRouter.use(spheraAccountRouter);
spheraRouter.use(spheraGenerationRouter);
spheraRouter.use(spheraSessionsRouter);
spheraRouter.use(spheraChatRouter);
spheraRouter.use(spheraAnnalesRouter);
spheraRouter.use(spheraProjectCopilotRouter);
