/**
 * Health and service info.
 *
 * @status INFRA  /api/health/  — no JS caller, but render.yaml uses it as
 *                healthCheckPath. Must never be removed or throttled.
 * @status DEPRECATED /api/info/ — no consumer; retained per migration policy.
 */

import fs from "fs";
import { Router } from "express";
import { env } from "../config/env.js";
import { databaseReachable } from "../lib/prisma.js";
import { redisPing } from "../lib/redis.js";

const APP_VERSION: string = (() => {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(new URL("../../package.json", import.meta.url), "utf-8"),
    ) as { version?: string };
    return pkg.version || "2.1.0";
  } catch {
    return "2.1.0";
  }
})();

export const healthRouter: Router = Router();

healthRouter.get("/health/", async (_req, res) => {
  // Liveness probe: answers 200 while the process is alive (reporting degraded status
  // if DB or Redis is unreachable) so transient blips don't trigger restart loops.
  const [dbOk, redis] = await Promise.all([databaseReachable(2_000), redisPing(1_000)]);
  const database = dbOk ? "ok" : "unavailable";
  const healthy = dbOk && redis !== "unavailable";
  res.status(200).json({
    status: healthy ? "healthy" : "degraded",
    database,
    redis,
    timestamp: new Date().toISOString(),
    version: APP_VERSION,
  });
});

healthRouter.get("/health/ready/", async (_req, res) => {
  // Strict readiness probe: returns 503 when PostgreSQL or configured Redis is down.
  const [dbOk, redis] = await Promise.all([databaseReachable(2_000), redisPing(1_000)]);
  const database = dbOk ? "ok" : "unavailable";
  const ready = dbOk && redis !== "unavailable";
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    database,
    redis,
    timestamp: new Date().toISOString(),
    version: APP_VERSION,
  });
});

healthRouter.get("/health/mobile-release/", (_req, res) => {
  res.status(200).json({
    sphera: {
      android: {
        version: env.mobileRelease.spheraAndroidVersion || APP_VERSION,
        apk_url: env.mobileRelease.spheraAndroidApkUrl || "",
        play_store_url: env.mobileRelease.spheraAndroidPlayUrl || "",
        release_notes: env.mobileRelease.spheraAndroidNotes || "",
      },
    },
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get("/info/", (_req, res) => {
  res.status(200).json({
    name: "CampusSphere API",
    version: APP_VERSION,
    description: "API for the CampusSphere platform",
    endpoints: {
      auth: "/api/auth/",
      users: "/api/users/",
      spheres: "/api/spheres/",
      posts: "/api/posts/",
      resources: "/api/resources/",
      tasks: "/api/tasks/",
      conversations: "/api/conversations/",
      notifications: "/api/notifications/",
      sphera: "/api/sphera/",
      upload: "/api/upload/",
      search: "/api/search/",
    },
    timestamp: new Date().toISOString(),
  });
});
