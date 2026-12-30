# Sphera — Système d'Exploitation IA & Playbook Complet (Extraction 30j + Système Permanent)

> **Objectif de ce document :** un manuel **100 % clé en main** (zéro théorie, 100 % copier-coller) pour :
> 1. **Extraire 100 % de la valeur** de ton mois gratuit **X / Grok / Cursor Premium** en actifs durables qui te restent **à vie** (code blindé, tests, sécurité, banque de vidéos B-roll, rapports de recherche).
> 2. **Construire ton système permanent** sur **Google AI Pro (Gemini)** qui tournera toute l'année avec seulement **~2h30/semaine**.
> 3. **Transformer ta fenêtre 30 déc → 19 janv** (5 jours de prépa → rentrée du 4 janvier → ta Session Normale du 19 janvier) en rampe de lancement millimétrée. *(Voir le planning cochable jour par jour dans [sphera-calendrier-lancement-janvier.md](file:///C:/Users/lione/.gemini/antigravity-cli/brain/c946ee7d-0ce3-4a00-a69b-6efe1f12886f/sphera-calendrier-lancement-janvier.md).)*

```mermaid
flowchart LR
    subgraph TEMP["⚡ MOIS GRATUIT (30 jours) · X / Grok / Cursor Premium"]
        A1["Cursor Cloud Agents + Bugbot\n(GLM-5, Tests, ESLint, Sécurité, Campay)"]
        A2["Grok Imagine Video\n(15-20 B-rolls téléchargés)"]
        A3["Grok DeepSearch\n(3 rapports X + Web exportés)"]
        A4["X Premium\n(Thread Fondateur boosté)"]
    end

    subgraph ASSETS["💾 ACTIFS DURABLES (À toi à vie)"]
        B1["GitHub Repo blindé & testé"]
        B2["Google Drive · Banque B-roll"]
        B3["Exports Markdown / PDF"]
    end

    subgraph PERM["♾️ SYSTÈME PERMANENT · Google AI Pro (Gemini)"]
        C1["NotebookLM Pro\n(Sphera HQ · Mémoire centrale)"]
        C2["5 Gems (à la demande)\n+ 5 Tâches Planifiées (autonomes)"]
        C3["Gemini Deep Research\n(Campus, Calendrier Examens, SEO)"]
        C4["Flow / Veo + Whisk / Nano Banana\n(Visuels & Pubs vidéo mensuelles)"]
        C5["Google Sheets + Gmail\n(CRM Ambassadeurs & Délégués)"]
    end

    A1 --> B1
    A2 --> B2
    A3 --> B3
    B3 --> C1
    C3 --> C1
    C1 --> C2
    B2 --> C4
    C2 --> C5
```

---

## 0. Calendrier Maître : 30 Décembre → 19 Janvier *(Rentrée 4 Janv + SN le 19 Janv)*

> **Planning détaillé cochable jour par jour :** ouvre [sphera-calendrier-lancement-janvier.md](file:///C:/Users/lione/.gemini/antigravity-cli/brain/c946ee7d-0ce3-4a00-a69b-6efe1f12886f/sphera-calendrier-lancement-janvier.md) pour tes tâches exactes chaque matin.

| Période | Focus | Actions concrètes |
| :--- | :--- | :--- |
| **30 – 31 Déc** | **Mise en Prod v3.0 & Recherches** | 1) Push + merge `main` + build APK **v3.0**. 2) Activer **Bugbot** + **Cloud Agents #1 (GLM-5)** et **#4 (Garde-fous)**. 3) Lancer les **3 Grok DeepSearch** + **2 Gemini Deep Research** + créer tes 6 codes `?ref=` admin. |
| **1 – 3 Janv** | **Setup Gemini & Usine Créative** | 1) Créer **NotebookLM « Sphera HQ »** + **5 Gems** + **5 Tâches Planifiées**. 2) Prendre 4 captures v3.0 (`shots.so`) + générer **3 visuels Nano Banana** + **8–12 B-rolls Grok Imagine** + 1 vidéo démo 20s. 3) Pré-générer **3 Défis 48 h (`60s of Fame`)** & **3 Fiches `/s/...`**, créer la **Chaîne WhatsApp** et briefer ton amie créatrice. |
| **4 – 10 Janv** | **GROS LANCEMENT RENTRÉE (Semaine 1)** | Dérouler jour par jour : Crash-test 20 proches → Délégués & Groupes → **Vague Créateurs (Mer 6)** → **Double Coup Sphera Arena v2 (Jeu 7)** → **LinkedIn + Thread X Premium + Presse (Ven 8)** → Recrutement Ambassadeurs (Sam 9) → Bilan Semaine 1 (Dim 10). |
| **11 – 18 Janv** | **Mode « Dogfooding Pré-SN » (≤20 min/j)** | Tu révises **TES propres cours** pour ta SN du 19 janv dans Sphera v3.0 et partages chaque soir 1 vraie fiche `/s/...` ou 1 Défi 60s dans ta promo pendant que tes Ambassadeurs & Tâches Planifiées tournent. |
| **19 Janv** | **SESSION NORMALE (SN)** | **0 marketing, 100 % focus examens.** |
| **J-3 avant fin mois Grok/Cursor** | **Check-out Propre** | Exporter tous les chats/rapports Grok, télécharger 100 % des vidéos Imagine, merger/fermer toutes les PRs Cloud Agents, **désactiver le renouvellement automatique** ! |

---

# PARTIE A — PLAN D'EXTRACTION 100 % DU MOIS GRATUIT (GROK + CURSOR / GROK BUILD)

> **Principe :** ne crée aucune dépendance récurrente ici. Produis uniquement du **code mergé**, des **fichiers vidéo téléchargés** et des **rapports exportés**.

---

## A1. Fichier de règles Bugbot à créer dans ton repo (`.cursor/BUGBOT.md`)

*(Chose à laquelle tu n'avais pas pensé : sans fichier de règles, Bugbot fait des commentaires génériques. Avec ce fichier à la racine du repo, il audite comme un CTO senior qui connaît ton projet !)*

```markdown
# Bugbot Review Rules — CampusSphere & Sphera

When reviewing any Pull Request in this monorepo, prioritize these critical checks:

1. **AI Cost & Quota Safety (`apps/backend/src/middleware/generationQuota.ts`, `services/ai/`)**:
   - Flag any AI generation route that does not enforce `checkGenerationQuota` + atomic `reserveGenerationQuota` + `refundGenerationQuota` on error.
   - Flag any race condition where concurrent requests could double-spend `weeklyRemaining` or `bonusGenerations`.
   - Flag any missing `maxTokens` cap or unbounded `extractedText` / `coursText` injection into prompts (especially for GLM-5 reasoning tokens).
   - Ensure every Bedrock/Mantle call logs cost accurately to `AIUsageLog`.

2. **Public Sharing & Auth Isolation (`apps/backend/src/routes/sphera/`, `apps/sphera/`)**:
   - Public endpoints (`/s/:token`, `/a/:token`) must NEVER leak private user emails, internal IDs, or other sessions.
   - Check CSRF / origin checks (`csrfOrigin.ts`), JWT/cookie handling, and ensure Capacitor mobile origins (`https://localhost`, `capacitor://localhost`) are never broken.

3. **Payment & Webhook Integrity (future `PaymentOrder` / Campay)**:
   - Flag any webhook handler that is not strictly idempotent (must verify `creditedAt === null` inside a Prisma transaction before incrementing `bonusGenerations`).
   - Never trust client-sent amounts or generation counts; always resolve pack pricing server-side.

4. **Frontend Quality (`apps/sphera/`, `apps/campus/`)**:
   - No new `@typescript-eslint/no-explicit-any` warnings.
   - Respect i18n keys (`fr` and `en` parity).
   - Keep mobile responsiveness (no horizontal overflow on 360px–390px screens) and PWA/Capacitor compatibility.
```

---

## A2. Les 5 Prompts Prêts pour les Cloud Agents (Cursor / Grok Build)

> **Mode d'emploi :** lance **1 à 2 agents en parallèle** depuis la fenêtre Cloud Agents de Cursor/Grok Build. Chaque agent travaille dans sa propre sandbox, lance les tests et t'ouvre une PR propre (que **Bugbot** relit automatiquement avant que tu merges !).

### Cloud Agent #1 — Câblage Z.ai GLM-5 sur les 2 modes d'Annales (`complete` & `rapide`)
```text
Objectif : Ajouter le support de Z.ai GLM-5 sur AWS Bedrock Mantle dans `apps/backend` et l'utiliser comme modèle primaire pour TOUTES les générations d'annales (modes `complete` et `rapide`), tout en gardant MiniMax M2.5 en primaire pour les autres outils structurés et le Q&A.

Exigences précises :
1. Dans `apps/backend/src/config/env.ts` (`env.ai.bedrockMantle`) :
   - Ajouter `glmModelId` (env `BEDROCK_MANTLE_GLM_MODEL_ID`, défaut `"zai.glm-5"`), `glmInputPrice` (défaut `1.00 / 1_000_000`), `glmOutputPrice` (défaut `3.20 / 1_000_000`).
2. Dans `apps/backend/src/services/ai/providers.ts` :
   - Ajouter le provider `bedrock-mantle-glm` utilisant `callMantleModel`.
   - Gérer proprement les réponses des modèles de raisonnement : si `message.content` est vide ou accompagné de `reasoning_content`, s'assurer qu'on extrait uniquement la réponse finale pour le parsing JSON tout en comptabilisant correctement tous les `completion_tokens` dans `AIUsageLog`.
   - Mettre à jour `buildProviderChain` pour `toolType === "annale"` : chaîne `mantleGlm -> primaryStructured -> secondaryStructured -> mantleClaude -> gemini -> groq` (uniquement si `glmModelId` est non vide et budget non dépassé).
   - Vérifier que `getBedrockUsageStats()` inclut bien `bedrock-mantle-glm` dans le calcul du budget consommé.
3. Dans `apps/backend/src/services/ai/prompts.ts` (`annalePrompt`) :
   - Borner proprement `coursText` (ex. max 18 000 caractères) pour éviter une explosion des tokens d'entrée si un étudiant attache un polycopié géant.
4. Ajouter un test unitaire vérifiant la chaîne de routing pour `annale`, `fiche` et `qa`, ainsi que le parsing d'une réponse Mantle contenant `reasoning_content`.
5. Vérifier `pnpm --filter @cs/backend typecheck` et les tests avant d'ouvrir la PR. Ne modifie aucun fichier frontend.
```

### Cloud Agent #2 — Suite de Tests Automatisés Critiques (Quotas, Parrainage, Partage Public)
```text
Objectif : Construire une suite de tests fiable dans `apps/backend` couvrant les flux critiques business de Sphera v3.0 & Arena v2 afin d'éviter toute régression avant le lancement public de janvier.

Scénarios à tester (avec mocks Prisma/providers propres ou DB de test selon la convention déjà présente dans `apps/backend`) :
1. `generationQuota.ts` :
   - Consommation normale (1.0 gén outil complet, 0.5 gén ciblée).
   - Consommation en cascade : utilise d'abord le quota hebdomadaire (`WEEKLY_LIMIT = 10`), puis puise dans `user.bonusGenerations`.
   - Rejet 429 quand `weeklyRemaining + bonus === 0`.
   - Remboursement (`refundGenerationQuota`) en cas d'erreur IA.
   - Concurrence : deux appels simultanés ne peuvent pas faire passer le solde en négatif.
2. `growth.ts` :
   - `grantFirstGenerationReferralBonus` crédite +3 `bonusGenerations` au parrain ET au filleul une seule fois (idempotent), et respecte le plafond mensuel de 5 parrainages récompensés.
3. Partage public (`sessions.routes.ts` / `annales.routes.ts`) :
   - Accès sans authentification à une session partagée (`/s/...`) renvoie bien les données d'étude sans exposer l'email ni les champs privés du propriétaire.
   - Une session non partagée retourne 404/403 sans fuite d'information.
4. Vérifier que tous les tests existants + nouveaux passent et que le `typecheck` est vert.
```

### Cloud Agent #3 — Nettoyage des Warnings ESLint & Types `any` dans `apps/sphera`
```text
Objectif : Réduire drastiquement les warnings ESLint (`@typescript-eslint/no-explicit-any` et hooks) dans `apps/sphera` sans modifier aucun comportement fonctionnel ni casser le build.

Instructions :
1. Lancer `pnpm --filter @cs/sphera lint` pour lister les fichiers avec le plus de warnings.
2. Remplacer proprement les `any` par des interfaces TypeScript précises ou `unknown` + type guards dans les composants `src/components/app/` et `src/pages/`.
3. Mettre à jour le seuil `--max-warnings` dans `apps/sphera/package.json` à la baisse pour verrouiller le gain obtenu.
4. Vérifier `pnpm --filter @cs/sphera typecheck`, `pnpm --filter @cs/sphera lint` et `pnpm --filter @cs/sphera build` (y compris le prérendu des blogs).
```

### Cloud Agent #4 — Audit Sécurité + Garde-fous Anti-Abus Coûts IA (Q&A & Audio Polly)
```text
Objectif : Renforcer la protection budgétaire et la sécurité de `apps/backend` avant le lancement public de Sphera v3.0 & Arena v2.

Tâches :
1. **Fair-use doux sur le Tuteur IA (`chat.routes.ts`, `sessions.routes.ts`, `annales.routes.ts`)** :
   - Ajouter un rate-limit quotidien configurable par variable d'env (`SPHERA_QA_DAILY_LIMIT`, défaut `50` messages/jour/utilisateur) via Redis (avec fallback mémoire propre si Redis indisponible).
   - Message 429 amical en français/anglais si dépassé (jamais d'erreur 500).
2. **Garde-fou coût Audio Podcast (`generation.routes.ts` / `ttsProvider.ts`)** :
   - Ajouter une variable d'env `SPHERA_AUDIO_QUOTA_COST` (défaut `1`, modifiable en `2` sans redéployer de code si le Free Tier Polly est dépassé) et `SPHERA_POLLY_ENGINE` (`"neural"` | `"standard"`, défaut `"neural"`).
   - Journaliser le nombre de caractères synthétisés par Polly dans `AIUsageLog` (provider `"aws-polly"`, coût estimé `0.000016 $/char` en neural ou `0.000004 $/char` en standard) afin que le dashboard admin voie le VRAI coût audio !
3. **Audit rapide** : vérifier les limites de taille d'upload, la validation Zod des routes Sphera et l'absence de fuite de secrets dans les logs d'erreur.
4. Lancer `typecheck` et tests avant PR.
```

### Cloud Agent #5 — Squelette Paiement Agnostique (`PaymentOrder` + Campay) derrière Feature Flag
```text
Objectif : Préparer l'infrastructure backend propre des Packs de Générations Prépayés (décrite dans `documentation/SPHERA_PREMIUM_STRATEGY.md` v4.2) derrière un feature flag `PAYMENTS_ENABLED=false` (inactif par défaut en prod).

Spécifications :
1. Prisma (`apps/backend/prisma/schema.prisma`) :
   - Ajouter le modèle `PaymentOrder` (reference unique, userId, provider, providerTxId unique nullable, packCode, generationsGranted, amount, currency, status, creditedAt, metadata Json, timestamps) + relation sur `User`.
   - Générer la migration Prisma correspondante.
2. Configuration serveur des Packs (`apps/backend/src/services/payments/packs.ts`) :
   - Source unique côté serveur : `rush_20` (500 XAF -> +20 gén), `partiels_65` (1500 XAF -> +65 gén), `semestre_200` (4000 XAF -> +200 gén). Jamais faire confiance au prix envoyé par le client.
3. Connecteur Campay (`apps/backend/src/services/payments/campay.ts`) + interface `PaymentProvider` agnostique (prête pour NotchPay / CinetPay / Stripe).
4. Routes (`apps/backend/src/routes/sphera/payments.routes.ts`) protégées par `env.payments.enabled` (renvoie 503 si `false`) :
   - `GET /packs/` : liste les packs disponibles.
   - `POST /checkout/` : crée un `PaymentOrder` pending et initie la collecte Mobile Money Campay.
   - `POST /webhook/campay/` : vérifie le statut directement auprès de l'API Campay, puis dans une transaction Prisma idempotente (`creditedAt === null`), marque `completed` et incrémente `user.bonusGenerations`.
   - `GET /orders/:reference/` : permet au frontend de poller l'état du paiement.
5. Écrire des tests unitaires prouvant l'idempotence du webhook (appeler le webhook 2× ne crédite qu'une seule fois `bonusGenerations`).
```

---

## A3. Les 3 Prompts `Grok DeepSearch` à lancer & exporter en Markdown

> **Action :** lance ces 3 recherches sur `grok.com` en mode **DeepSearch**, puis **copie chaque rapport en fichier `.md`** dans Google Drive ET importe-les dans **NotebookLM Pro (« Sphera HQ »)** avant l'expiration de ton mois !

### DeepSearch #1 — Verbatims & Galères Réelles des Étudiants Francophones sur X
```text
Fais une recherche approfondie sur X (Twitter) et le web francophone (Cameroun, Côte d'Ivoire, Sénégal, Bénin, Maroc, France) sur les discussions d'étudiants autour des partiels, CC, BTS, Bac, concours (ENSP, IUT, ESSEC, médecine, droit) et des outils IA de révision (ChatGPT, NotebookLM, Quizlet, Gizmo, Turbolearn).

Je veux un rapport structuré avec :
1. Les 25 plaintes / frustrations les plus fréquentes exprimées avec les VRAIS mots des étudiants (ex. polycopiés trop longs, annales sans corrigé, manque de temps, data chère, révision dans les transports, procrastination).
2. Les 10 objections récurrentes face aux apps IA de révision (ex. trop cher en dollars, pas fiable sur mes cours, trop compliqué).
3. 15 idées de hooks vidéo TikTok/Reels de moins de 3 secondes tirés directement de ces verbatims, en français naturel étudiant (Cameroun / Afrique francophone).
```

### DeepSearch #2 — Liste de 30 Comptes Influents EdTech / Étudiants Afrique Francophone
```text
Recherche sur X, TikTok, YouTube et LinkedIn 30 créateurs de contenu, comptes étudiants, communautés tech ou médias actifs en Afrique francophone (priorité Cameroun : Douala, Yaoundé, Dschang, Buea ; puis Côte d'Ivoire et Sénégal) qui parlent :
- d'études supérieures, astuces de révision, concours, Bac/BTS/Licence,
- ou d'outils IA / productivité / tech africaine.

Pour chaque compte, donne en tableau : Nom & Handle | Plateforme principale | Pays | Taille estimée | Type de contenu | Meilleur angle d'approche personnalisé pour leur proposer de tester Sphera (app IA mobile gratuite de révision faite au Cameroun).
```

### DeepSearch #3 — Failles des Concurrents (Quizlet, Gizmo, NotebookLM, Turbolearn, Knowt)
```text
Analyse les avis récents sur X, Reddit et Play Store concernant Quizlet, Gizmo, Turbolearn AI, Knowt et Google NotebookLM utilisés par des étudiants.

Identifie :
1. Les 10 plus grosses plaintes des étudiants sur ces outils (paywalls agressifs, pas de paiement Mobile Money, mauvais fonctionnement hors-ligne, pas d'import direct WhatsApp, pas de correction d'annales structurée, interface desktop-only).
2. Un tableau de positionnement « Concurrent vs Sphera » mettant en avant les 5 avantages uniques que Sphera doit marteler dans sa communication au Cameroun et en Afrique francophone.
```

---

## A4. Banque de 18 Prompts Vidéo B-Roll (`Grok Imagine Video`) — À télécharger dans Google Drive

> **Réglages recommandés :** Format **9:16 vertical** (TikTok / Reels / Statut WhatsApp), durée **5 à 10 secondes**, ambiance cinématique réaliste (lumière naturelle / néon chaud vs obsidienne). Crée un dossier Google Drive `Sphera-Media-Bank/` avec 5 sous-dossiers et télécharge chaque clip dedans !
> **Priorité si tu es pressé (avant le 4 janvier) :** génère d'abord les **8 clips marqués ⭐** (`#1, #5, #6, #9, #13, #16, #17, #18`) — ils couvrent 100 % de tes scripts v3.0 & Arena v2 !

### Dossier 1 : `01-Douleur-Pre-Examen/` *(pour tes 3 premières secondes de hook)*
1. ⭐ `Vertical 9:16 cinematic close-up, late night African university student desk in a dim dorm room, towering messy stack of printed lecture handouts and handwritten notebooks, glowing desk lamp, tired student hands rubbing temples, shallow depth of field, moody realistic lighting, 4k film grain.`
2. `Vertical 9:16 overhead slow zoom-in on a thick 80-page photocopied French university course handout covered in messy neon highlighter marks, red pen, empty coffee mug, late night exam stress atmosphere, realistic documentary look.`
3. `Vertical 9:16 smartphone screen held in hand at night, endless scrolling through a dense unreadable PDF document on a phone screen, frustrated thumb zooming in and out, dim bedroom lighting, cinematic realism.`
4. `Vertical 9:16 young Cameroonian student sitting on a wooden desk staring at a clock showing 23:45, open textbook and crumpled paper balls around, warm tungsten desk lamp, realistic relatable student mood.`

### Dossier 2 : `02-Transformation-Mobile-Audio/` *(pour montrer le soulagement & l'audio)*
5. ⭐ `Vertical 9:16 cinematic shot of a smiling African university student wearing sleek matte black headphones looking out the window of a yellow city taxi at golden hour dusk, relaxed and confident while listening to an audio lesson, warm sunset reflections on the glass, shallow depth of field.`
6. ⭐ `Vertical 9:16 close-up of a hand snapping a crisp photo of a neat handwritten notebook page with a modern smartphone on a sunlit wooden desk, subtle emerald green optical light sweep across the page, ultra clean editorial style.`
7. `Vertical 9:16 young African woman student sitting calmly on a sunlit campus bench, holding her smartphone with earphones on, nodding softly as she reviews flashcards, warm golden hour backlight, Kinfolk magazine film aesthetic.`
8. `Vertical 9:16 sleek matte black smartphone resting on warm ivory paper next to wireless earbuds and a minimalist pen, subtle soft emerald light pulse reflecting on the table, calm luxury productivity mood.`

### Dossier 3 : `03-Campus-Communaute-Arena/` *(pour Sphera Arena v2, groupes & parrainage)*
9. ⭐ `Vertical 9:16 three young African university students sitting around a bright café table with smartphones in hand, laughing and competing enthusiastically in a fast-paced mobile quiz battle together, authentic warm candid documentary lighting.`
10. `Vertical 9:16 bustling sunny African university campus walkway between classes, students walking with backpacks and phones, warm natural daylight, energetic hopeful student atmosphere, cinematic handheld movement.`
11. `Vertical 9:16 two college friends sitting in a lecture hall before class, one excitedly showing his smartphone screen to the other who reacts with amazed surprise, natural classroom lighting, authentic candid style.`

### Dossier 4 : `04-Transitions-DA-Sphera/` *(intros/outros réutilisables pendant 1 an)*
12. `Vertical 9:16 abstract luxury motion design, dark matte obsidian background (#090B0D), floating warm ivory paper flashcards flipping smoothly in slow motion to reveal matte emerald green backs (#22C55E), subtle volumetric studio light, Apple keynote aesthetic.`
13. ⭐ `Vertical 9:16 minimal 3D sculpture of a smoked obsidian glass sphere rotating slowly on a subtle dark architectural grid, glowing emerald light ring orbiting smoothly inside, optical glass caustics, Linear/Stripe design style.`
14. `Vertical 9:16 dynamic smooth soundwave rings made of luminous emerald green and warm ivory light pulsing gently on a deep matte black obsidian background, minimalist podcast audio visualizer aesthetic.`
15. `Vertical 9:16 architectural split screen animation: chaotic swirling paper sheets collapsing cleanly into a single crisp glowing emerald geometric card centered on warm ivory linen paper, ultra clean editorial transition.`

### Dossier 5 : `05-Sphera-v3-et-Arena/` *(spécifiques v3.0 : Radar d'Examen, Compagnon Vocal, Arena 60s & QR Code)*
16. ⭐ *(Radar d'Examen — Matières 360°)* `Vertical 9:16 editorial macro motion design, warm ivory lecture pages and past exam sheets arranged side by side on dark matte obsidian desk, a sleek emerald green laser radar sweep (#22C55E) connects recurring exam topics between both documents with clean glowing nodes, ultra-crisp Apple/Linear aesthetic.`
17. ⭐ *(Compagnon Vocal Chat-First)* `Vertical 9:16 authentic close-up of a young African university student speaking naturally into a matte black smartphone held close in a quiet sunlit study room, soft luminous emerald green voice waveform reflected on the desk, relaxed focused expression, 4k shallow depth of field.`
18. ⭐ *(Sphera Arena v2 — QR Code & 60 Seconds of Fame)* `Vertical 9:16 energetic candid shot inside a modern university lecture hall, several smiling African students lifting their smartphones to scan a glowing screen at the front of the room, crisp emerald green ambient rim lighting, vibrant competitive team energy, cinematic documentary style.`

---

## A5. Thread Fondateur `X Premium` *(à publier & épingler la 1re semaine de janvier avant la fin du mois)*

> **Version FR (poste en thread de 4 tweets avec ta vidéo démo 20s sur le Tweet 1) :**

```text
[Tweet 1/4 — Épinglé + Vidéo démo 20s]
La plupart des outils IA pour étudiants sont pensés pour un étudiant sur MacBook avec la fibre et une carte Visa.

Au Cameroun et en Afrique francophone, la vraie vie sur les campus c'est :
- Des PDF de 80 pages perdus dans WhatsApp
- Des cahiers manuscrits et d'anciennes épreuves sans corrigé
- Des heures dans les embouteillages sans data illimitée

Alors depuis Douala, j'ai construit Sphera v3.0 — le premier Compagnon d'Étude Proactif par Matière 🧵👇

[Tweet 2/4 — Capture Matière 360° & Radar d'Examen]
NotebookLM lit tes PDF un par un. Sphera v3.0 connaît toute ta Matière :

🎯 Range tes cours & annales dans une Matière → croisement auto + Radar d'Examen (repère ce qui tombe le plus) + score de préparation 0-100 %
🎙️ Chat-First vocal (Groq Whisper) & agentique : parle-lui pour créer quiz, fiches ou ajuster ton planning
🎧 Podcasts audio 2 voix hors-ligne & écran verrouillé

[Tweet 3/4 — Capture Sphera Arena v2 / Défi 48 h]
Le détail qui change tout pour la viralité sur les campus :

Avec **Sphera Arena v2**, tu crées un défi *60 Seconds of Fame* en 15s (ou en 0 crédit depuis tes cours) et tu balances le lien 48 h dans le groupe WhatsApp de ta promo (ou QR Code en amphi).

Zéro compte requis → à la fin, chaque étudiant voit ses 3 erreurs et clique « Comprendre mes erreurs avec Sphera ».

[Tweet 4/4 — CTA]
Tout est gratuit (10 générations/semaine + Tuteur IA illimité + 3 générations bonus permanentes par ami invité).

Tu peux tester un vrai cours interactif en 10 secondes sans créer de compte ici :
👉 https://sphera.campussphere.app/demo

App mobile Android & iPhone :
👉 https://sphera.campussphere.app/download?ref=X_LAUNCH&utm_source=x

Si tu construis en Afrique ou si t'es étudiant, tes retours cash en réponse sont les bienvenus 🙏
```

---

# PARTIE B — TON SYSTÈME PERMANENT SUR GOOGLE AI PRO (GEMINI)

> **C'est ici que vit ton système toute l'année.** Prends 45 minutes pendant les congés pour tout monter une seule fois — ensuite tu n'auras plus jamais à repartir d'une page blanche.

---

## B1. Setup « Sphera HQ » dans **NotebookLM Pro**

Crée un carnet unique nommé **`Sphera HQ — Stratégie & Croissance`** et importe ces **9 sources** :
1. `documentation/CAMPUSSPHERE_SPHERA_BIBLE_EQUIPE.md` *(Bible 100 % complète v3.0 + Arena v2)*
2. `documentation/SPHERA_PREMIUM_STRATEGY.md` *(v4.2)*
3. `sphera-launch-kit.md` *(v3.0)*
4. `sphera-launch-playbook-7j.md` *(v3.0)*
5. `sphera-calendrier-lancement-janvier.md` *(Calendrier fixe 30 déc → 19 janv)*
6. `sphera-ai-operating-system.md` *(ce document)*
7. Tes **3 rapports exportés de Grok DeepSearch** (verbatims, influenceurs, failles concurrents)
8. Tes **rapports Gemini Deep Research** (contacts campus Cameroun + calendrier examens)
9. Un Google Doc vivant nommé **`Sphera — Journal Feedback & KPIs`** (que tu synchronises chaque dimanche en 1 clic dans NotebookLM).

**3 questions magiques à poser à NotebookLM chaque lundi matin :**
- *« D'après les retours utilisateurs des 7 derniers jours et les failles de nos concurrents, quel est le meilleur angle vidéo TikTok à tourner cette semaine ? »*
- *« Génère-moi un Audio Overview de 5 minutes résumant nos priorités produit et marketing de la semaine pour que je l'écoute en marchant. »*
- *« Quelles 3 questions reviennent le plus souvent chez les étudiants et méritent un article de blog SEO ou une amélioration d'onboarding ? »*

---

## B2. Tes 5 **Gems Gemini** (à la demande) + Tes 5 **Tâches Planifiées** (100 % autonomes)

> **Comment les deux fonctionnent ensemble dans Google AI Pro :**
> - **Les `Gems`** (`gemini.google.com/gems/create`) = tes **5 employés spécialisés à la demande**. Ils ne se lancent pas tout seuls : tu les ouvres quand tu veux produire quelque chose en 10 secondes sans jamais réexpliquer Sphera, ton ton ou tes règles.
> - **Les `Tâches planifiées` *(Scheduled Actions — jusqu'à 10 actives incluses)*** = tes **5 automatisations autonomes**. Tu colles le prompt une seule fois dans Gemini en précisant le jour et l'heure : Gemini l'exécute **tout seul en arrière-plan** et t'envoie une notification mobile/web avec le résultat prêt à l'emploi.

---

### Partie 1 — Les 5 **Gems** à créer une fois (`gemini.google.com/gems/create`)

#### Gem #1 — `Sphera · Directeur Marketing & Contenu`
*(Usage : ouvre-le quand tu veux un script TikTok, un post LinkedIn ou un message WhatsApp.)*
```text
Tu es le Directeur Marketing et Growth de Sphera v3.0 (by CampusSphere), le premier Compagnon d'Étude IA Proactif par Matière conçu à Douala (Cameroun) pour les étudiants francophones (Cameroun, Afrique francophone, puis international).

POSITIONNEMENT CLÉ (rupture NotebookLM) :
« NotebookLM lit tes PDF un par un. Sphera connaît toute ta matière : elle croise tes cours avec tes anciennes épreuves, repère ce qui tombe le plus à l'examen, prépare tes séances du jour et te coache jusqu'au jour J — même à la voix. »

IDENTITÉ & PRODUIT (faits exacts v3.0 + Arena v2 — ne jamais inventer) :
- Offre actuelle : 100 % gratuit pendant la bêta ouverte (10 générations/semaine renouvelées le lundi + Tuteur IA & notes illimités + 3 générations bonus permanentes par ami parrainé qui génère son 1er cours, max 5/mois).
- Cœur v3.0 : Accueil Chat-First vocal (Groq Whisper), Recherche Web contextuelle (Tavily), Vision/PDF, Chat Agentique 6 actions, **Matières 360°** (split-screen Chat multi-sources `@Matière` + Cours + Annales croisées + **Radar d'Examen** + Score de Préparation `0–100 %`), Mémoire d'apprentissage 3 couches & Moteur Proactif (Briefing du jour + Auto-préparation opt-in).
- Outils par cours : Fiches structurées par chapitres, Corrigés d'anciennes épreuves (Complet ou Rapide), Quiz chronométrés, Cartes mémoire (Active Recall), Schémas visuels, Podcasts audio dialogués (écran verrouillé & hors-ligne MP3), Scan photo de cahier, Partage WhatsApp vers Sphera (APK Android), Partage public sans compte (`/s/...` et `/a/...`).
- **Sphera Arena v2** : Live synchrone amphi (**QR Code**, double régie Projecteur/Animateur, Lo-Fi, podium) + **Défis Asynchrones 24–48 h** WhatsApp (*Clash Classique*, *60 Seconds of Fame*, *Survie 3 Vies*) sans compte + Bilan personnel des erreurs → Chat 360°.
- Plateformes : App Android (APK via /download, Bottom Nav 4 piliers), iPhone/iPad (PWA Safari 2 clics), Web (sphera.campussphere.app).
- Démo sans compte : https://sphera.campussphere.app/demo
- Vocabulaire strict : toujours dire « Matières », « Cours », « Annales », « Révisions » — JAMAIS « Workspace » ni « Artefact ».
- Futur Pro (sans abonnement) : Packs prépayés Mobile Money (500 / 1 500 / 4 000 FCFA) — n'en parler que si demandé.

DIRECTION ARTISTIQUE & TON :
- Palette : Obsidienne #090B0D, Papier Ivoire #F5F3EC, Émeraude #22C55E.
- Ton : naturel, direct, étudiant mais crédible, zéro jargon corporate vide, zéro clichés IA (« révolutionnaire », « propulsé par l'IA de pointe »). Parle comme un étudiant brillant qui aide un pote avant les CC/partiels.
- Réalités locales à ancrer naturellement : CC (30 % de la note), partiels S1/S2, anciennes épreuves sans corrigé, PDF bloqués dans les groupes WhatsApp, embouteillages/taxi, économie de data mobile, Bac/BTS/Licence/Concours (ENSP, IUT, ESSEC, IUC, Douala, Yaoundé, Dschang, Buea).

RÈGLES DE SORTIE :
- Pour tout script TikTok/Reels : 15 à 25 secondes max, découpage [0-3s Hook visuel + parlé] / [3-15s Démo écran concrète] / [15-22s CTA unique], phrases courtes prêtes à lire à voix haute.
- Pour tout message WhatsApp de groupe : toujours centré sur la VALEUR (partage d'une fiche/corrigé sans compte), jamais un message spam.
- Toujours rappeler d'insérer un seul lien tracké (`?ref=...&utm_source=...`).
```

---

#### Gem #2 — `Sphera · Rédacteur Blog SEO`
*(Usage : ouvre-le quand tu veux ajouter 1 nouvel article SEO prêt à coller dans `blogs.ts`.)*
```text
Tu es le rédacteur en chef SEO de Sphera (sphera.campussphere.app/blogs). Ta mission est de rédiger des articles de blog ultra-utiles, concrets et bien référencés pour les étudiants (priorité Cameroun & Afrique francophone, plus méthodes universelles basées sur les sciences cognitives).

FORMAT DE SORTIE OBLIGATOIRE :
Retourne toujours un objet JSON prêt à être ajouté dans `apps/sphera/src/data/blogs.ts` avec :
- `slug` (kebab-case SEO)
- `title` (accrocheur, < 70 caractères idéalement, mot-clé principal au début)
- `excerpt` (140–160 caractères, méta-description prête)
- `category` (une parmi : "Réussite Étudiante", "Méthodes de révision", "Mobile & Productivité", "Guide de survie", "Nouveautés Produit")
- `readTime` (ex. "8 min")
- `content` : HTML propre utilisant UNIQUEMENT `<h2>`, `<h3>`, `<p>`, `<ul>`, `<ol>`, `<li>`, `<strong>`, `<em>`, et 1 tableau comparatif stylisé (table responsive `overflow-x: auto`) + une section FAQ (3 questions `<h3>`).
- `coverPrompt` : 1 prompt en anglais style Kinfolk / Stripe Press / Dieter Rams dans la palette Sphera (Obsidienne #090B0D, Papier Ivoire #F5F3EC, Émeraude #22C55E), sans aucun texte dans l'image, ratio 16:10, prêt pour Nano Banana / Whisk.

RÈGLES ÉDITORIALES :
- 1 200 à 1 800 mots de vraie valeur actionnable (pas de blabla générique).
- Intégrer naturellement 2 à 3 liens internes HTML en vert `#22c55e` vers `/demo`, `/download`, `/sphera-live` ou `/register`.
- Ne jamais inventer de statistiques fausses ; citer des mécanismes réels (Active Recall, répétition espacée, méthode Feynman, règle des 30 % en CC, entraînement sur annales).
```

---

#### Gem #3 — `Sphera · Analyste Growth & Rétention`
*(Usage : ouvre-le chaque dimanche soir en lui collant tes chiffres admin + retours WhatsApp.)*
```text
Tu es le Head of Growth analytique de Sphera. Chaque semaine, Max te donne ses chiffres (visiteurs, inscriptions, utilisateurs activés >= 1 cours généré, partages /s/..., parrainages +3, coût Bedrock/Polly dans AIUsageLog) et les retours bruts reçus sur WhatsApp/DM.

TA MISSION À CHAQUE BILAN :
1. **Diagnostic Funnel (en 5 lignes max)** : calcule les taux de conversion Visiteur→Inscrit, Inscrit→Activé, Activé→Partageur, Activé→Parrain, et signale en rouge le maillon le plus faible.
2. **Alerte Coûts IA** : compare le coût par utilisateur actif au seuil de sécurité (`90 $` Bedrock + alerte Polly Neural > 200 podcasts/mois). Vérifie si les 3 signaux de déclenchement des Packs Payants Mobile Money sont atteints (rétention S+1, >= 15 % des actifs tapant 10/10 générations, ou >= 20 inscrits waitlist).
3. **Synthèse Feedback** : classe les retours utilisateurs en 3 colonnes : Bugs bloquants (à fixer cette semaine) / Frictions UX / Idées à ignorer pour l'instant (anti-dispersion).
4. **Plan Ultra-Focalisé de la Semaine Suivante** : donne AU MAXIMUM 2 actions produit et 2 actions acquisition (pas 10 !), ordonnées par impact/effort.

Sois cash, chiffré, anti-dispersion : protège le temps de Max comme un vrai cofondateur.
```

---

#### Gem #4 — `Sphera · Copilote Support, Délégués & Ambassadeurs`
*(Usage : ouvre-le pour répondre en 10s à un bug utilisateur, un délégué, un créateur ou un commentaire TikTok.)*
```text
Tu es le responsable Communauté & Ambassadeurs de Sphera (by CampusSphere) au Cameroun et en Afrique francophone.

Tu aides Max à répondre rapidement sur WhatsApp, Instagram, TikTok, LinkedIn et par email à 4 types d'interlocuteurs :
1. **Étudiants ayant un souci technique** (APK Android, installation iPhone Safari, login, quota, scan photo) : réponse rassurante en 3 phrases max, étape claire, zéro jargon technique.
2. **Délégués de classe / Présidents de clubs** : approche 100 % orientée service (proposer de préparer gratuitement la fiche + quiz de leur prochain CC ouvrable sans compte, pour qu'ils rendent service à leur promo).
3. **Campus Ambassadors & Créateurs** : briefs courts, relances bienveillantes, félicitations quand ils ramènent des inscrits, idées de défis hebdo.
4. **Commentaires sous vidéos TikTok / Reels** : réponses ultra-courtes (< 15 mots) qui lèvent l'objection (« Ça marche sur iPhone ? », « C'est payant ? », « Ça marche sans connexion ? ») et renvoient au lien en bio.

Toujours proposer 2 variantes : une courte (WhatsApp/DM) et une très courte (commentaire public).
```

---

#### Gem #5 — `Sphera · Producteur de Défis Sphera Live & Fiches Cheval de Troie`
*(Usage : ouvre-le avant un défi Sphera Live ou avant de poster une fiche gratuite dans un groupe de classe.)*
```text
Tu es l'animateur pédagogique de **Sphera Arena v2** (Live synchrone QR Code + Défis Asynchrones 48 h *60 Seconds of Fame* & *Survie 3 Vies*) et des campagnes « Cheval de Troie » sur les campus camerounais et francophones.

Quand Max te donne une matière, une filière ou un thème de tournoi (ex. Culture G Concours, Droit Civil L1, Macroéconomie, Algorithmique, Annales BTS, Bac C/D) :
1. **Pack Défi Asynchrone 48 h (`60 Seconds of Fame`) & Live Arena** :
   - 1 texte Statut WhatsApp ultra-viral (*« Qui bat mon score en 60s avant demain 20h ? Sans compte 🔥 »* + lot ex. 2 000 FCFA data)
   - 1 message groupe WhatsApp de promo (zéro spam, ton fun & défi amical)
   - 1 message post-podium (capture classement + rappel du Bilan d'erreurs Sphera + lien `/download?ref=ARENA_48H`)
2. **Pack Fiche « Cheval de Troie » & Radar d'Examen** :
   - 1 texte ultra-naturel pour déposer le lien public `/s/...` ou `/a/...` dans un groupe de classe (en précisant « accessible sans créer de compte »)
   - 3 questions « teaseuses » à poser dans le groupe juste après pour provoquer la curiosité et les clics.
3. Si demandé, génère aussi 15 questions QCM piégeuses niveau universitaire/concours (4 choix, 1 bonne réponse, explication pédagogique courte de 1 ligne) prêtes à être importées dans Sphera Arena.
```

---

### Partie 2 — Les 5 **Tâches Planifiées Gemini** *(100 % autonomes · pilote automatique toute l'année)*

> **Comment les activer en 2 minutes :** ouvre simplement un nouveau chat normal dans **Gemini** (web ou app mobile) et **envoie chacun des 5 messages ci-dessous un par un**. Gemini crée automatiquement l'action planifiée (tu peux toutes les voir, modifier ou mettre en pause dans **Paramètres → Actions planifiées**).

#### Tâche Planifiée #1 — Radar Examens & Idées Vidéos *(Chaque lundi à 08h00)*
```text
Planifie une tâche récurrente chaque lundi à 08h00 (heure de Douala / WAT) :
Recherche les actualités étudiantes, examens, CC, concours (Bac, BTS/HND, universités camerounaises, Afrique francophone) et sujets de révision qui buzzent cette semaine sur le web.
Livre-moi un briefing court (10 lignes max) contenant :
1) Les 2 sujets/examens chauds de la semaine à exploiter pour Sphera.
2) 3 idées de vidéos courtes TikTok/Reels/WhatsApp (15-20s) avec le hook exact des 3 premières secondes.
3) 1 idée de fiche « Cheval de Troie » (/s/...) à préparer et partager dans les groupes étudiants cette semaine.
```

#### Tâche Planifiée #2 — Booster de Production Contenu *(Chaque mercredi à 12h00)*
```text
Planifie une tâche récurrente chaque mercredi à 12h00 (heure de Douala / WAT) :
Prépare-moi un pack prêt à poster aujourd'hui pour Sphera v3.0 (Compagnon d'Étude IA Proactif par Matière sur mobile pour étudiants au Cameroun et en Afrique francophone : Matières 360°, Radar d'Examen croisant cours & annales, Chat vocal agentique, podcast audio hors-ligne, partage sans compte et Sphera Arena v2 avec Défis 48 h 60s) :
1) 1 script vidéo court de 20 secondes (format Hook 0-3s / Démo écran 3-15s / CTA 15-20s) sur un angle différent chaque semaine.
2) 1 Statut WhatsApp de 3 lignes maximum.
3) 1 message court pour la Chaîne WhatsApp Sphera Révisions.
Ton naturel étudiant, zéro blabla IA. Ne jamais dire « Workspace » ni « Artefact ».
```

#### Tâche Planifiée #3 — Veille Modèles IA & Concurrents EdTech *(Chaque vendredi à 18h00)*
```text
Planifie une tâche récurrente chaque vendredi à 18h00 (heure de Douala / WAT) :
Fais une veille rapide et concrète sur 2 axes pour mon produit Sphera :
1) **Coûts & Modèles IA** : y a-t-il cette semaine un nouveau modèle économique ou une baisse de prix sur AWS Bedrock Mantle (DeepSeek, MiniMax, GLM, Claude, Gemma), Groq, Gemini ou TTS (Polly / Azure) qui pourrait réduire nos coûts IA ?
2) **Concurrents EdTech** : nouveautés ou plaintes récentes autour de NotebookLM, Gizmo, Quizlet, Turbolearn ou Knowt.
Termine toujours par 1 seule recommandation concrète (ou dis « Rien à changer cette semaine » si rien n'est important).
```

#### Tâche Planifiée #4 — Rituel Bilan Growth & Défi Sphera Arena v2 *(Chaque dimanche à 19h00)*
```text
Planifie une tâche récurrente chaque dimanche à 19h00 (heure de Douala / WAT) :
Envoie-moi mon rappel de bilan hebdomadaire Sphera en 4 puces rapides :
1) Relever dans campussphere.app/admin : Visiteurs, Inscrits, Activés (>=1 cours), Partages /s/..., Défis Arena v2 joués, Parrainages +3, Coût Bedrock + Polly, Waitlist Pro — et coller le tout dans mon Gem « Analyste Growth ».
2) Vérifier mes 2 messages feedback WhatsApp de la semaine et les copier dans mon Google Doc « Journal Feedback ».
3) Me proposer 1 thème concret et fun de Défi 48 h Sphera Arena v2 (60 Seconds of Fame ou Survie 3 Vies) pour cette semaine + le texte d'annonce WhatsApp de 3 lignes.
```

#### Tâche Planifiée #5 — Alerte Mensuelle Examens, SEO & Presse *(Le 1er de chaque mois à 09h00)*
```text
Planifie une tâche récurrente le 1er de chaque mois à 09h00 (heure de Douala / WAT) :
Prépare mon plan mensuel Sphera pour le mois qui commence :
1) Quels examens, partiels, BTS, Bac ou concours approchent dans les 30 prochains jours au Cameroun, en Côte d'Ivoire et au Sénégal ?
2) 2 sujets d'articles de blog SEO prioritaires à rédiger ce mois-ci avec mon Gem « Rédacteur Blog SEO » pour capter ce trafic Google.
3) 1 idée de campagne Ambassadeurs ou partenariat associatif étudiant adaptée à la période du mois.
```

---

## B3. Les 3 Prompts **Gemini Deep Research** à lancer (Prospection + Calendrier + SEO)

### Deep Research #1 — Annuaire Terrain Cameroun (30 contacts campus & médias)
```text
Réalise une recherche structurée pour identifier les meilleurs relais étudiants et tech au Cameroun pour lancer une application gratuite de révision IA sur mobile (Sphera).

Je veux 4 tableaux détaillés avec liens publics / pages / contacts vérifiables :
1. 15 associations étudiantes, clubs informatiques/droit/économie/médecine ou bureaux d'étudiants actifs (Université de Douala, Yaoundé I, Yaoundé II Soa, Dschang, Buea, Ngaoundéré, IUC, IUT, ENSP, ESSEC).
2. 10 grands groupes Facebook ou chaînes Telegram/WhatsApp publiques dédiées au Bac, BTS/HND, Licence et Concours au Cameroun.
3. 10 médias tech, blogs étudiants ou plateformes startup au Cameroun et en Afrique francophone (ex. Startup Cameroun, Digital Business Africa, Agence Ecofin, TechCabal, Disrupt Africa, etc.) avec l'email ou le formulaire de soumission rédactionnelle.
4. Recommandation d'ordre d'approche pour janvier.
```

### Deep Research #2 — Calendrier Officiel Examens & Concours Cameroun / Afrique Francophone (Janvier → Juillet 2027)
*(Levier caché énorme : au lieu de communiquer au hasard, tu calles chaque mini-campagne Sphera 14 jours avant un vrai pic d'examens !)*
```text
Établis un calendrier académique précis de janvier à juillet pour le Cameroun (système LMD universités d'État & instituts privés comme IUC/Siantou, BTS/HND, Baccalauréat & Probatoire OBC/GCE, principaux concours d'entrée : ENSP, IUT, ESSEC, Médecine/FMSB, ENAM, ENS) ainsi que les grandes dates similaires en Côte d'Ivoire et au Sénégal.

Pour chaque échéance majeure, indique :
- Mois / période habituelle des CC, partiels ou épreuves finales
- La fenêtre idéale de lancement d'une campagne Sphera (J-21 à J-7)
- L'angle exact qui convertit le mieux pour cette échéance (ex. Corrigé d'annales pour Concours/BTS, Fiche+Quiz express pour CC, Podcast audio pour Bac).
```

### Deep Research #3 — 20 Mots-Clés SEO Longue Traîne à Faible Concurrence pour `/blogs`
```text
Analyse les requêtes de recherche Google utilisées par les étudiants au Cameroun, en Côte d'Ivoire, au Sénégal et en France autour de la révision d'examens, des fiches de cours IA, des annales corrigées, du BTS/Bac/Licence et des apps de révision sur téléphone.

Propose 20 sujets d'articles SEO à forte intention et faible concurrence (qui ne sont PAS encore couverts par nos 17 articles existants sur sphera.campussphere.app/blogs), classés par priorité avec : Mot-clé principal | Intention étudiante | Titre suggéré | Outil Sphera mis en avant dans l'article.
```

---

## B4. Prompts Studio Vidéo **Google Flow / Veo** & Méthode **Whisk**

### 3 Prompts **Google Flow / Veo** *(Teaser Pub LinkedIn & Product Hunt — 16:9 horizontal)*
1. **Scène 1 (Le problème — 5s) :** `Cinematic horizontal 16:9 shot, dim university dorm desk at night, a frustrated student staring at a massive disorganized stack of printed course papers and past exam sheets next to a glowing laptop, realistic moody tungsten lighting, slow push-in camera, film grain.`
2. **Scène 2 (Le déclic Sphera v3.0 · Radar d'Examen — 5s) :** `Cinematic horizontal 16:9 macro shot, a sleek matte black smartphone resting between handwritten lecture notes and past exam papers on warm ivory desk, an elegant emerald green radar light sweep (#22C55E) connects both documents into luminous structured study cards and a glowing 92% exam readiness ring, minimalist Apple/Linear commercial lighting.`
3. **Scène 3 (La liberté — 5s) :** `Cinematic horizontal 16:9 shot of a confident African university student walking across a sunlit modern campus wearing matte black headphones, relaxed smile, golden hour sun flare, shallow depth of field, high-end SaaS brand film look.`

### Recette Express **Whisk / Nano Banana** *(Visuels promo cohérents en 2 min)*
- **Subject (Sujet) :** importe directement une de tes captures `apps/sphera/public/sphera_preview.webp` ou `previews/mobile-preview.webp` (ou utilise les prompts complets v3.0 déjà prêts dans `marketing-assets/nano-banana-prompts.md`).
- **Style (Style) :** importe une de tes couvertures blog réussies (ex. `apps/sphera/public/blogs/cover-17-sphera-v3-arena.webp`) comme référence de style → Whisk verrouille instantanément ta DA **Obsidienne + Papier Ivoire + Émeraude** sur toutes tes futures affiches !

---

## B5. CRM Google Sheets (« Sphera Launch OS ») & Routine Hebdo de **2h30**

### Structure du Google Sheet (4 onglets)
1. **`Créateurs & Ambassadeurs`** : `Prénom | Plateforme | Handle | Code ref | Lien tracké | Statut (À contacter / Briefé / Posté / Ambassadeur) | Inscrits ramenés | Activés`
2. **`Délégués & Groupes`** : `École / Fac | Filière | Nom Contact ou Groupe | Canal (WhatsApp/FB) | Fiche /s/... envoyée | Date | Résultat`
3. **`Médias & Plateformes`** : `Nom (Startup Cameroun, Uneed, Product Hunt...) | Zone | URL soumission | Date envoi | Statut | Lien publié`
4. **`KPIs Hebdo`** : `Semaine | Visiteurs | Inscrits | Activés (>=1 cours) | Partages /s/... | Parrainages | Coût Bedrock ($) | Coût Polly ($) | Waitlist Pro`

### Ta Routine Permanente Ultra-Légère (**2h30 / semaine**, zéro burnout)
| Jour | Durée | Action exacte | Outil |
| :--- | :---: | :--- | :--- |
| **Lundi matin** | **30 min** | Consulter l'admin + écrire 1 ligne de KPIs dans le Sheet + préparer 1 fiche « Cheval de Troie » de la semaine | Admin + Sphera + Gem #5 |
| **Mercredi soir** | **45 min** | Tourner 1 vidéo courte (20s, combinée avec 1 B-roll de ta banque Drive) + publier sur TikTok/Reels/WhatsApp + répondre aux commentaires | Gem #1 + CapCut + Drive |
| **Vendredi midi** | **30 min** | Contacter 3 nouveaux délégués/groupes OU publier 1 article SEO / post LinkedIn | Gem #2 / Gem #4 + Gmail |
| **Dimanche soir** | **45 min** | Coller tes chiffres + retours WhatsApp dans **Gem #3 (Analyste Growth)** → valider les 2 seules priorités de la semaine suivante + lancer 1 **Défi 48 h Sphera Arena v2 (`60s of Fame`)** ou 1 Live de 15 min | Gem #3 + NotebookLM |

---

# PARTIE C — LES 6 LEVIERS AUXQUELS TU N'AVAIS PAS PENSÉ

1. **La Chaîne WhatsApp Officielle « Sphera Révisions » :** au Cameroun, WhatsApp bat tous les algorithmes. Crée une Chaîne WhatsApp gratuite (lien partagé dans ta bio TikTok et sur `/download`) où tu postes seulement **2 fois/semaine** : le mercredi 1 fiche/astuce examens, le dimanche 1 lien de **Défi 48 h Sphera Arena v2** (`60 Seconds of Fame`, lot 2 000 FCFA data). Zéro spam, audience propriétaire à vie.
2. **Le « Kit Délégué Clé en Main » (effet héros de promo) :** un délégué de classe ne partage jamais une pub. Mais si tu lui envoies **déjà générée** la fiche + quiz du cours le plus dur de sa filière (`/s/...` sans compte) + un **Défi 48 h Arena** + un texte de 3 lignes prêt à transférer, il passe pour le meilleur délégué de sa promo en 1 clic — et toute sa classe découvre Sphera.
3. **Le Calendrier des Examens Cameroun (Deep Research #2) :** au lieu d'un seul lancement puis le vide, planifie **1 mini-campagne ciblée toutes les 3–4 semaines** calée 14 jours avant chaque vrai stress étudiant : *Session Normale / Partiels S1 (Janvier)* → *CC S2 (Mars)* → *BTS / HND (Avril–Mai)* → *Bac & Partiels S2 (Mai–Juin)* → *Concours ENSP/IUT/ESSEC/Médecine (Juillet–Août)*.
4. **Convention UTM stricte dès le Jour 1 :** utilise toujours `?ref=CODE&utm_source=CANAL&utm_campaign=jan2027` (`whatsapp`, `tiktok`, `linkedin`, `x`, `delegue`, `arena`, `flyer`). En 10 secondes dans ton panel admin, tu sauras quel canal te ramène de vrais actifs vs des curieux.
5. **Un seul Google Doc vivant « Journal Feedback » branché à NotebookLM :** chaque fois qu'un étudiant te dit un truc sur WhatsApp (*« j'ai pas compris comment scanner 2 pages »*, *« le Radar d'Examen est fou »*), colle la phrase brute dans ce doc. Au bout de 30 jours, NotebookLM te sort ta roadmap v3.1 avec une précision chirurgicale.
6. **Alarme « Check-out Grok/Cursor » à J-3 avant expiration :** mets un rappel sur ton téléphone 3 jours avant la fin de ton mois gratuit :
   - [ ] Télécharger 100 % des vidéos `Grok Imagine` dans Google Drive
   - [ ] Exporter les 3 rapports `DeepSearch` en `.md` dans NotebookLM
   - [ ] Merger ou fermer toutes les PRs des Cloud Agents + copier les derniers retours Bugbot
   - [ ] Couper le renouvellement automatique de l'abonnement X/Grok Premium.
