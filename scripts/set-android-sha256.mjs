/**
 * Helper to inject your Android release keystore SHA-256 fingerprint into
 * `assetlinks.json` for verified Android App Links (seamless APK <-> APK SSO).
 *
 * Usage:
 *   node scripts/set-android-sha256.mjs "AA:BB:CC:..." [sphera|campus|both]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const fingerprint = (process.argv[2] || '').trim().toUpperCase();
const target = (process.argv[3] || 'both').toLowerCase();

if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fingerprint)) {
  console.error(
    'Invalid SHA-256 fingerprint. Expected 32 colon-separated hex pairs, e.g. AA:BB:CC:...',
  );
  process.exit(1);
}

const files = [];
if (target === 'sphera' || target === 'both') {
  files.push({
    file: path.join(rootDir, 'apps/sphera/public/.well-known/assetlinks.json'),
    pkg: 'app.campussphere.sphera',
  });
}
if (target === 'campus' || target === 'both') {
  files.push({
    file: path.join(rootDir, 'apps/campus/public/.well-known/assetlinks.json'),
    pkg: 'app.campussphere.campus',
  });
}

for (const item of files) {
  const payload = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: item.pkg,
        sha256_cert_fingerprints: [fingerprint],
      },
    },
  ];
  fs.mkdirSync(path.dirname(item.file), { recursive: true });
  fs.writeFileSync(item.file, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`✓ Updated ${path.relative(rootDir, item.file)} (${item.pkg})`);
}
