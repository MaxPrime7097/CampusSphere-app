/**
 * One-shot generator for Web Push VAPID keys (RFC 8292).
 *
 * Usage:
 *   pnpm --filter @cs/backend exec tsx scripts/gen-vapid-keys.ts
 */

import { generateVapidKeyPair } from "../src/services/push.js";

const { publicKey, privateKey } = generateVapidKeyPair();

console.log("# Add these to apps/backend/.env (and your Render/production environment):");
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log("VAPID_SUBJECT=mailto:contact@campussphere.app");
