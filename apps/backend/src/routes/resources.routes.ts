/**
 * Resources and folders — mounted at /api/resources/. API_CONTRACT §3.5.
 *
 * Domain routes are modularized under ./resources/*.routes.ts while preserving
 * exact route registration order (static paths before `/:id/` param routes).
 *
 * @status ACTIVE  / <id>/ <id>/download/ <id>/preview/ <id>/save/ <id>/report/
 * @status ACTIVE  <id>/share/ saved/ user/<id>/ folders/ folders/<id>/ folders/<id>/download/
 * @status UNUSED  <id>/view/  sphere/<id>/
 */

import { Router } from "express";
import { autoInvalidate } from "../lib/cache.js";
import { resourceFoldersRouter } from "./resources/folders.routes.js";
import { resourceCrudRouter } from "./resources/crud.routes.js";
import { resourceDownloadsRouter } from "./resources/downloads.routes.js";
import { resourceInteractionsRouter } from "./resources/interactions.routes.js";

export const resourcesRouter: Router = Router();
resourcesRouter.use(autoInvalidate("resources"));

// Folders and static/multi-segment prefixes must mount before `/:id/` handlers.
resourcesRouter.use(resourceFoldersRouter);
resourcesRouter.use(resourceCrudRouter);
resourcesRouter.use(resourceDownloadsRouter);
resourcesRouter.use(resourceInteractionsRouter);
