#!/usr/bin/env node
/**
 * Unified SemVer version bumper for the CampusSphere monorepo.
 *
 * Usage:
 *   pnpm version:patch   -> 2.1.0 -> 2.1.1
 *   pnpm version:minor   -> 2.1.0 -> 2.2.0
 *   pnpm version:major   -> 2.1.0 -> 3.0.0
 *   node scripts/bump-version.mjs 2.3.0
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const TARGET_FILES = [
  "package.json",
  "apps/campus/package.json",
  "apps/sphera/package.json",
  "apps/backend/package.json",
];

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function readJson(relPath) {
  const fullPath = path.join(rootDir, relPath);
  return JSON.parse(fs.readFileSync(fullPath, "utf-8"));
}

function writeVersion(relPath, nextVersion) {
  const fullPath = path.join(rootDir, relPath);
  const raw = fs.readFileSync(fullPath, "utf-8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const parsed = JSON.parse(raw);
  parsed.version = nextVersion;
  fs.writeFileSync(fullPath, JSON.stringify(parsed, null, 2).replace(/\n/g, eol) + eol, "utf-8");
}

const arg = process.argv[2];
if (!arg) {
  console.error("Usage: node scripts/bump-version.mjs <patch|minor|major|X.Y.Z>");
  process.exit(1);
}

const rootPkg = readJson("package.json");
const current = String(rootPkg.version || "0.0.0");
const match = SEMVER_RE.exec(current);

if (!match) {
  console.error(`Invalid current version in root package.json: "${current}"`);
  process.exit(1);
}

let [, major, minor, patch] = match.map(Number);
let nextVersion;

if (arg === "patch") {
  nextVersion = `${major}.${minor}.${patch + 1}`;
} else if (arg === "minor") {
  nextVersion = `${major}.${minor + 1}.0`;
} else if (arg === "major") {
  nextVersion = `${major + 1}.0.0`;
} else if (SEMVER_RE.test(arg)) {
  nextVersion = arg;
} else {
  console.error(`Invalid bump argument "${arg}". Expected patch, minor, major, or X.Y.Z.`);
  process.exit(1);
}

for (const relPath of TARGET_FILES) {
  writeVersion(relPath, nextVersion);
  console.log(`  updated ${relPath} -> ${nextVersion}`);
}

console.log(`\nVersion bumped: ${current} -> ${nextVersion}`);
console.log("\nNext steps (when ready to release on main):");
console.log(`  git add ${TARGET_FILES.join(" ")}`);
console.log(`  git commit -m "chore(release): bump version to v${nextVersion}"`);
console.log(`  git tag v${nextVersion}`);
console.log("  git push && git push --tags");
