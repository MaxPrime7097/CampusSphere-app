# Sphera Mobile (Android Capacitor + iOS PWA) — Guide de Release

Ce guide explique comment produire un **APK signé** (pour `/download`) et un **AAB signé** (pour Google Play Console) **sans installer Android Studio**, grâce au job CircleCI `build-sphera-android`.

---

## 1. Générer le Keystore Android (1 seule fois sur Windows)

Avec Eclipse Adoptium JDK 21 déjà installé sur votre PC, créez le keystore **en dehors** du dossier git (ex. `C:\Users\lione\secrets\`) :

```powershell
mkdir C:\Users\lione\secrets -Force
& "C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot\bin\keytool.exe" `
  -genkeypair -v -keystore C:\Users\lione\secrets\sphera-release.jks `
  -keyalg RSA -keysize 2048 -validity 10000 -alias sphera
```

> ⚠️ **Sauvegardez `sphera-release.jks` et vos mots de passe dans un gestionnaire de mots de passe.** Si vous le perdez, Android empêchera les mises à jour de l'app et Google Play refusera le prochain `.aab`.

### Récupérer l'empreinte SHA-256 (pour le SSO direct APK ↔ APK)

```powershell
& "C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot\bin\keytool.exe" `
  -list -v -keystore C:\Users\lione\secrets\sphera-release.jks -alias sphera | Select-String "SHA256"
```

Injectez ensuite cette empreinte dans `assetlinks.json` (Sphera & CampusSphere) :

```powershell
node scripts/set-android-sha256.mjs "AA:BB:CC:..." both
```

### Encoder le keystore en Base64 pour CircleCI

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\Users\lione\secrets\sphera-release.jks")) | Set-Clipboard
```

---

## 2. Configurer Firebase Cloud Messaging (gratuit, sans CB)

1. Sur `https://console.firebase.google.com`, créez 1 projet (`campussphere-mobile`).
2. Ajoutez une application Android avec le package ID **`app.campussphere.sphera`**.
3. Téléchargez **`google-services.json`** et encodez-le en Base64 pour CircleCI :
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\Users\lione\secrets\google-services.json")) | Set-Clipboard
   ```
4. Dans *Paramètres du projet → Comptes de service → Générer une nouvelle clé privée*, reportez `project_id`, `client_email` et `private_key` dans les variables backend `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`.

---

## 3. Variables d'environnement dans CircleCI

Dans **CircleCI → Project Settings → Environment Variables**, ajoutez :

| Variable | Description |
| :--- | :--- |
| `SPHERA_KEYSTORE_BASE64` | Contenu Base64 de `sphera-release.jks` |
| `SPHERA_KEYSTORE_PASSWORD` | Mot de passe du keystore |
| `SPHERA_KEY_ALIAS` | `sphera` |
| `SPHERA_KEY_PASSWORD` | Mot de passe de la clé |
| `SPHERA_GOOGLE_SERVICES_JSON_BASE64` | Contenu Base64 de `google-services.json` |

---

## 4. Déclencher un build APK + AAB sur CircleCI

Le workflow `release-sphera-android` ne tourne **que sur tag** (zéro impact sur votre CI quotidienne) :

```powershell
git tag sphera-mobile-v2.4.0
git push origin sphera-mobile-v2.4.0
```

Dans CircleCI → Onglet **Artifacts** du job `build-sphera-android`, récupérez :
- `sphera-android/sphera-release.apk` → à héberger sur votre bucket public S3 / Supabase Storage puis renseigner `apkUrl` + `sizeMb` dans `apps/sphera/public/android-release.json`.
- `sphera-android/sphera-release.aab` → prêt à uploader directement dans **Google Play Console**.
