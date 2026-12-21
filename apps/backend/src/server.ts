/**
 * Process entrypoint.
 *
 * Migrations are applied by docker-entrypoint.sh before this runs, so the schema
 * is already current by the time the listener binds.
 */

import { createApp } from "./app.js";
import { assertProductionConfig, env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { closeRedis, redisEnabled } from "./lib/redis.js";
import { startJobs, stopJobs } from "./jobs/index.js";
import { attachWebSockets } from "./realtime/websocket.js";
import { logger } from "./lib/logger.js";

assertProductionConfig();

const app = createApp();
const server = app.listen(env.port, () => {
  logger.info("server_listening", {
    port: env.port,
    mode: env.isProduction ? "production" : "development",
  });
  if (!redisEnabled) {
    // Loud, and repeated on every boot: this is correct on one instance and silently
    // broken on two, and nothing in the running system can tell the difference.
    logger.warn("redis_unset_process_local_mode", {
      singleInstance: env.singleInstance,
      isProduction: env.isProduction,
    });
    if (env.isProduction && env.singleInstance) {
      logger.warn("single_instance_flag_active");
    }
  } else if (env.singleInstance) {
    logger.warn("single_instance_flag_redundant");
  }
});

// Tune HTTP timeouts for EC2 reverse proxies (Nginx/ALB/Cloudflare) and long-running file transfers.
// Node's default keepAliveTimeout (5s) is shorter than upstream proxy keep-alive (60s),
// which causes sporadic net::ERR_CONNECTION_RESET / 502 errors under load or slow networks.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
// Bound HTTP request duration (5 minutes) so slow-loris or stuck AI/upload sockets
// cannot pin Node resources indefinitely while still covering long PDF/OCR + LLM requests.
server.requestTimeout = 300_000;

// Realtime chat shares the HTTP listener, so Render needs no extra port or service.
attachWebSockets(server);

// Replaces Celery beat. One instance runs each occurrence; see jobs/lock.ts.
startJobs();

/**
 * Render sends SIGTERM on deploy and waits before SIGKILL. Draining in-flight
 * requests and closing the pool avoids dropped responses and leaked connections
 * mid-deploy.
 */
let shuttingDown = false;

function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("server_shutdown_started", { signal });
  stopJobs();
  server.close(() => {
    void Promise.allSettled([prisma.$disconnect(), closeRedis()]).finally(() => {
      logger.info("server_shutdown_complete");
      process.exit(0);
    });
  });

  setTimeout(() => {
    logger.error("server_drain_timeout_forcing_exit");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  logger.error("process_unhandled_rejection", {
    reason: reason instanceof Error ? reason.message : String(reason),
  });
});
process.on("uncaughtException", (error) => {
  logger.error("process_uncaught_exception", {
    error: error.message,
    stack: error.stack,
  });
  shutdown("uncaughtException");
});
