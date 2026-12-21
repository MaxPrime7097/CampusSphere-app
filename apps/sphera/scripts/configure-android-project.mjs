/**
 * Post-`cap add android` configuration patcher for Sphera Android.
 *
 * Keeps the git repository clean (no 500+ generated Gradle boilerplate files committed)
 * while making every CircleCI / local APK & AAB build 100% reproducible with:
 *   1. Android App Links (`https://sphera.campussphere.app`) + custom scheme (`sphera://`)
 *   2. Android Share Target (`ACTION_SEND` for PDF, images, Word docs — WhatsApp → Sphera)
 *   3. Native `MainActivity.java` bridge forwarding shared files to the WebView (`sphera:shared-file`)
 *   4. Release keystore signing + dynamic `versionName` & `versionCode` in `app/build.gradle`
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const androidDir = path.join(appRoot, 'android');

if (!fs.existsSync(androidDir)) {
  console.error('[configure-android] android/ directory not found. Run `npx cap add android` first.');
  process.exit(1);
}

// 0. Generate real Sphera launcher icons & dark splash screen (replaces default Capacitor icon)
// Android Adaptive Icons mask down to a ~66dp circle inside a 108dp canvas (~61% diameter).
// Sizing a transparent foreground logo to 560x560 inside 1024x1024 (~55%) fills the icon
// nicely without clipping inside circular/squircle launchers.
const transparentIcon = path.join(appRoot, 'public', 'sphera-app-icon.png');
const fallbackIcon = path.join(appRoot, 'public', 'web-app-manifest-512x512.png');
const rasterIcon = fs.existsSync(transparentIcon) ? transparentIcon : fallbackIcon;
const assetsDir = path.join(appRoot, 'assets');
if (fs.existsSync(rasterIcon)) {
  fs.mkdirSync(assetsDir, { recursive: true });

  const fgPath = path.join(assetsDir, 'icon-foreground.png');
  const bgPath = path.join(assetsDir, 'icon-background.png');
  const legacyPath = path.join(assetsDir, 'icon-only.png');

  let paddedWithSharp = false;
  try {
    const sharpMod = await import('sharp');
    const sharp = sharpMod.default || sharpMod;

    // Adaptive foreground: 560x560 transparent logo centered on 1024x1024 transparent canvas
    const fgLogo = await sharp(rasterIcon)
      .resize(560, 560, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    await sharp({
      create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([{ input: fgLogo, gravity: 'center' }])
      .png()
      .toFile(fgPath);

    // Adaptive background: solid dark Sphera studio surface (#0D0E10)
    await sharp({
      create: { width: 1024, height: 1024, channels: 4, background: { r: 13, g: 14, b: 16, alpha: 1 } },
    })
      .png()
      .toFile(bgPath);

    // Legacy / icon-only: 700x700 logo centered on 1024x1024 dark canvas
    const legacyLogo = await sharp(rasterIcon)
      .resize(700, 700, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    await sharp({
      create: { width: 1024, height: 1024, channels: 4, background: { r: 13, g: 14, b: 16, alpha: 1 } },
    })
      .composite([{ input: legacyLogo, gravity: 'center' }])
      .png()
      .toFile(legacyPath);

    // Splash screens: 460x460 logo centered on 2732x2732 dark canvas
    const splashLogo = await sharp(rasterIcon)
      .resize(460, 460, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    for (const splashName of ['splash.png', 'splash-dark.png']) {
      await sharp({
        create: { width: 2732, height: 2732, channels: 4, background: { r: 13, g: 14, b: 16, alpha: 1 } },
      })
        .composite([{ input: splashLogo, gravity: 'center' }])
        .png()
        .toFile(path.join(assetsDir, splashName));
    }
    paddedWithSharp = true;
    console.log(`✓ Prepared 560px safe-zone padded Sphera adaptive icons & splash assets from ${path.basename(rasterIcon)}`);
  } catch (err) {
    console.warn('[configure-android] sharp unavailable for padding, copying raw PNG icon:', err?.message || err);
  }

  if (!paddedWithSharp) {
    fs.copyFileSync(rasterIcon, legacyPath);
    fs.copyFileSync(rasterIcon, fgPath);
    fs.copyFileSync(rasterIcon, path.join(assetsDir, 'splash.png'));
    fs.copyFileSync(rasterIcon, path.join(assetsDir, 'splash-dark.png'));
  }

  let generatedWithTool = false;
  try {
    execSync(
      'pnpm exec capacitor-assets generate --android --iconBackgroundColor #0D0E10 --iconBackgroundColorDark #0D0E10 --splashBackgroundColor #0D0E10 --splashBackgroundColorDark #0D0E10',
      { cwd: appRoot, stdio: 'inherit' },
    );
    generatedWithTool = true;
    console.log('✓ Generated Sphera adaptive icons & splash screens via @capacitor/assets');
  } catch (err) {
    console.warn('[configure-android] @capacitor/assets unavailable, applying direct PNG fallback:', err?.message || err);
  }

  // Guaranteed PNG fallback: never leave default Capacitor blue icons in mipmap-*
  if (!generatedWithTool) {
    const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
    const densities = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
    for (const dir of densities) {
      const fullDir = path.join(resDir, dir);
      if (!fs.existsSync(fullDir)) continue;
      fs.copyFileSync(legacyPath, path.join(fullDir, 'ic_launcher.png'));
      fs.copyFileSync(legacyPath, path.join(fullDir, 'ic_launcher_round.png'));
      fs.copyFileSync(fgPath, path.join(fullDir, 'ic_launcher_foreground.png'));
    }
    const bgXml = path.join(resDir, 'values', 'ic_launcher_background.xml');
    if (fs.existsSync(bgXml)) {
      fs.writeFileSync(
        bgXml,
        `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0D0E10</color>\n</resources>\n`,
        'utf8',
      );
    }
    console.log('✓ Applied padded Sphera PNG launcher icons across all Android mipmap densities');
  }

  // Ensure dark Sphera status/splash colors in values/colors.xml
  const colorsXmlPath = path.join(androidDir, 'app', 'src', 'main', 'res', 'values', 'colors.xml');
  if (fs.existsSync(colorsXmlPath)) {
    fs.writeFileSync(
      colorsXmlPath,
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="colorPrimary">#0D0E10</color>\n    <color name="colorPrimaryDark">#0D0E10</color>\n    <color name="colorAccent">#22C55E</color>\n</resources>\n`,
      'utf8',
    );
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
const versionName = pkg.version || '2.4.0';
const versionCode = Number(process.env.ANDROID_VERSION_CODE || process.env.CIRCLE_BUILD_NUM || 100);

// 1. Patch AndroidManifest.xml (Permissions, App Links, Custom Scheme, Share Target)
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const extraPermissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.CAMERA',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.WAKE_LOCK',
];
for (const perm of extraPermissions) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace(
      '<application',
      `    <uses-permission android:name="${perm}" />\n\n    <application`,
    );
  }
}

const intentFiltersBlock = `
            <!-- Verified Android App Links (Sphera SSO & Deep Links) -->
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/app" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/s/" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/a/" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/demo" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/login" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/sessions" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/annales" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/plan" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/create" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/open-resource" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/live" />
                <data android:scheme="https" android:host="sphera.campussphere.app" android:pathPrefix="/chat" />
            </intent-filter>

            <!-- Custom URL Scheme (OAuth & SSO callback) -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="sphera" />
            </intent-filter>

            <!-- Android Share Target: "Partager vers Sphera" depuis WhatsApp / Fichiers -->
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
            </intent-filter>
`;

if (!manifest.includes('android:host="sphera.campussphere.app"')) {
  manifest = manifest.replace('</activity>', `${intentFiltersBlock}        </activity>`);
}

fs.writeFileSync(manifestPath, manifest, 'utf8');
console.log('✓ Patched AndroidManifest.xml (App Links, sphera://, Share Target, permissions)');

// 2. Patch MainActivity.java to forward incoming ACTION_SEND files to the WebView
const mainActivityPath = path.join(
  androidDir,
  'app',
  'src',
  'main',
  'java',
  'app',
  'campussphere',
  'sphera',
  'MainActivity.java',
);

const mainActivityCode = `package app.campussphere.sphera;

import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int MAX_SHARED_BYTES = 18 * 1024 * 1024; // 18 MB guard
    private String pendingSharedJson = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        dispatchPendingShare();
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) {
            return;
        }
        Uri streamUri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (streamUri == null) {
            return;
        }
        try {
            ContentResolver resolver = getContentResolver();
            String mimeType = intent.getType() != null ? intent.getType() : resolver.getType(streamUri);
            if (mimeType == null) mimeType = "application/pdf";
            String fileName = resolveDisplayName(resolver, streamUri, mimeType);

            InputStream in = resolver.openInputStream(streamUri);
            if (in == null) return;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(buf)) != -1) {
                total += read;
                if (total > MAX_SHARED_BYTES) {
                    in.close();
                    return;
                }
                out.write(buf, 0, read);
            }
            in.close();

            JSONObject payload = new JSONObject();
            payload.put("name", fileName);
            payload.put("mimeType", mimeType);
            payload.put("base64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            pendingSharedJson = payload.toString();
            dispatchPendingShare();
        } catch (Exception ignored) {
            // Best-effort share forwarding
        }
    }

    private void dispatchPendingShare() {
        if (pendingSharedJson == null || getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        final String jsPayload = pendingSharedJson;
        pendingSharedJson = null;
        getBridge().getWebView().postDelayed(() -> {
            String js = "window.dispatchEvent(new CustomEvent('sphera:shared-file', { detail: " + jsPayload + " }));";
            getBridge().getWebView().evaluateJavascript(js, null);
        }, 650);
    }

    private String resolveDisplayName(ContentResolver resolver, Uri uri, String mimeType) {
        try (Cursor cursor = resolver.query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.trim().isEmpty()) return name;
                }
            }
        } catch (Exception ignored) {}
        String ext = mimeType.contains("png") ? "png" : mimeType.contains("jpeg") || mimeType.contains("jpg") ? "jpg" : "pdf";
        return "cours_partage." + ext;
    }
}
`;

fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
fs.writeFileSync(mainActivityPath, mainActivityCode, 'utf8');
console.log('✓ Wrote MainActivity.java with ACTION_SEND Share Target bridge');

// 3. Patch app/build.gradle (versionCode, versionName, and optional release signing)
const gradlePath = path.join(androidDir, 'app', 'build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');

gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);

const signingSnippet = `
    signingConfigs {
        release {
            if (System.getenv("SPHERA_KEYSTORE_PATH")) {
                storeFile file(System.getenv("SPHERA_KEYSTORE_PATH"))
                storePassword System.getenv("SPHERA_KEYSTORE_PASSWORD")
                keyAlias System.getenv("SPHERA_KEY_ALIAS")
                keyPassword System.getenv("SPHERA_KEY_PASSWORD")
            }
        }
    }
`;

if (!gradle.includes('SPHERA_KEYSTORE_PATH')) {
  // 1. Attach signingConfig to buildTypes.release BEFORE inserting signingConfigs.release
  gradle = gradle.replace(
    /(buildTypes\s*\{\s*[\r\n]+\s*release\s*\{)/,
    `$1\n            if (System.getenv("SPHERA_KEYSTORE_PATH")) {\n                signingConfig signingConfigs.release\n            }`,
  );
  // 2. Insert signingConfigs block right above buildTypes
  gradle = gradle.replace('buildTypes {', `${signingSnippet}\n    buildTypes {`);
}

fs.writeFileSync(gradlePath, gradle, 'utf8');
console.log(`✓ Patched app/build.gradle (v${versionName} / code ${versionCode} + release signing config)`);
