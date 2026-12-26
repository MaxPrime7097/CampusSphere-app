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
import { spheraGrowthAuthRouter, spheraGrowthPublicRouter } from "./sphera/growth.routes.js";
import { spheraCompanionRouter } from "./sphera/companion.routes.js";

export const spheraRouter: Router = Router();
spheraRouter.use(autoInvalidate("sphera"));

// Public guest generation gate + public viral sharing & growth telemetry (must remain before requireAuth)
spheraRouter.use(spheraGuestRouter);
spheraRouter.use(spheraGrowthPublicRouter);

// Everything below requires a token.
spheraRouter.use(requireAuth);

spheraRouter.use(spheraGrowthAuthRouter);
spheraRouter.use(spheraAccountRouter);
spheraRouter.use(spheraGenerationRouter);
spheraRouter.use(spheraSessionsRouter);
spheraRouter.use(spheraChatRouter);
spheraRouter.use(spheraAnnalesRouter);
spheraRouter.use(spheraProjectCopilotRouter);
spheraRouter.use(spheraCompanionRouter);
