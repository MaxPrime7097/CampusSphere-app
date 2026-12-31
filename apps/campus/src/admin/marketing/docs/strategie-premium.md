# Sphera Pro & Monétisation — Stratégie v4.2 (Sphera v3.0 · Arena v2 · Packs Prépayés)

> **Mise à jour (v4.2) :** intègre les nouveautés **Sphera v3.0** (Chat 360° multi-sources `@Matière`, Dictée Vocale Groq Whisper, Recherche Web Tavily, Insights & Radar d'Examen `0 $`, Moteur Proactif opt-in) et **Sphera Arena v2** (création 0 crédit depuis Quiz/Flashcards, Défis 48 h, prompts directs), en complément du routing **MiniMax M2.5 + Z.ai GLM-5 (Annales Complet & Rapide) + Amazon Polly Neural**.

---

## 1. Principe directeur (inchangé)

Le payant ne retire **jamais** aucune fonctionnalité essentielle à l'usage gratuit. Tous les outils restent accessibles dès l'inscription (Fiches, Corrigés d'annales, Quiz, Flashcards, Schémas, Podcast Audio, Scan photo de cahier, Tuteur IA, Sphera Live, partage WhatsApp sans compte).

La monétisation repose sur le **volume en période de rush** (CC, Partiels, Concours) et le **confort avancé**, jamais sur une restriction punitive ou une urgence budgétaire visible.

---

## 2. Coûts unitaires réels en production (`env.ts`, `providers.ts`, `ttsProvider.ts`)

*Taux de référence : `1 USD = 615 FCFA`. Budget initial crédits AWS Bedrock : `90 USD` (seuil de sécurité auto-fallback à 90 %).*

| Action / Outil | Provider réel en production | Hypothèse tokens / volume | Coût USD | Coût FCFA |
| :--- | :--- | :--- | :---: | :---: |
| **Fiche / Quiz / Flashcards / Mindmap** | Bedrock Mantle — **MiniMax M2.5** *(primaire)* (`0,30 $/M in`, `1,20 $/M out`) | ~3 500 in / ~2 000 out | **~0,0035 $** | **2,1 FCFA** |
| *Fallback structuré* | Bedrock Mantle — **DeepSeek V3.2** (`0,62 $/M in`, `1,85 $/M out`) | ~3 500 in / ~2 000 out | ~0,0059 $ | 3,6 FCFA |
| **Annales — Mode Rapide** | Bedrock Mantle — **Z.ai GLM-5** (`1,00 $/M in`, `3,20 $/M out`) | ~3 500 in / ~2 500 out *(incl. reasoning)* | **~0,0115 $** | **7,1 FCFA** |
| **Annales — Mode Complet (+ cours réf.)** | Bedrock Mantle — **Z.ai GLM-5** (`1,00 $/M in`, `3,20 $/M out`) | ~6 500 in / ~5 500 out *(incl. reasoning)* | **~0,0241 $** | **14,8 FCFA** |
| **Tuteur IA / Q&A simple** *(1 message)* | Bedrock Mantle — **MiniMax M2.5** | ~2 500 in / ~500 out | **~0,00135 $** | **0,8 FCFA** |
| **Chat 360° Multi-Sources (`@Matière`)** *(1 message)* | Bedrock Mantle — **MiniMax M2.5** *(RAG multi-cours + annales + mémoire 3 couches)* | ~6 000 in / ~650 out | **~0,00258 $** | **1,6 FCFA** |
| **Dictée Vocale Pro** *(1 min audio)* | **Groq Whisper** (`whisper-large-v3-turbo`) + fallback Web Speech API | ~1 min (45s moy.) | **~0,0006 $** *(souvent 0 $ free tier)* | **< 0,4 FCFA** |
| **Recherche Web contextuelle** *(1 requête)* | **Tavily API** *(déclenchement sélectif via `planWebSearch`, bypass produit/cours)* | 1 crédit (1 000/mois gratuits) | **0 $** *(≤ 1 000/mois)* puis `~0,008 $` | **0 à 5 FCFA** |
| **Insights Matière 360°, Radar d'Examen & Briefing** | Calcul 100 % déterministe (`subjectInsights.ts` + cache 24h) | 0 appel LLM | **0,0000 $** | **0 FCFA** |
| **Sphera Arena v2 depuis Quiz/Flashcards existants** | Pont natif v3.0 (réutilisation artefacts) | 0 appel LLM | **0,0000 $** | **0 FCFA** |
| **Scan photo cahier / PDF scanné** | `pdf-parse` + **Tesseract local (`0 $`)** ou Vision **Gemma 3 27B** (`0,23 $/M in`, `0,38 $/M out`) | ~1 500 in / ~600 out | **0 $ – 0,0006 $** | **< 0,4 FCFA** |
| **Podcast Audio (≤ 200/mois — Free Tier Polly)** | Script MiniMax + **Amazon Polly Neural Free Tier** (1M chars/mois, 12 mois) | ~5 000 chars (4–6 min) | **~0,0030 $** | **1,8 FCFA** |
| **Podcast Audio (> 200/mois — Hors Free Tier Polly)** | Script MiniMax + **Amazon Polly Neural** (`16 $/M chars`) | ~5 000 chars (4–6 min) | **~0,0830 $** | **51 FCFA** |
| *Variante Polly Standard (`4 $/M chars`)* | Script MiniMax + **Amazon Polly Standard** | ~5 000 chars | **~0,0230 $** | **14 FCFA** |

### Coût moyen pondéré par génération *(mix 70 % MiniMax texte + 20 % Annales GLM-5 [65 % Complet / 35 % Rapide ≈ 0,0197 $] + 10 % Podcast Audio)*
- **Sous Free Tier Polly (≤ 200 podcasts/mois) :** **`0,0067 $/gén`** *(4,1 FCFA)* — **`0,0087 $/gén`** *(5,4 FCFA)* en incluant ~1,5 message Q&A par génération.
- **Hors Free Tier Polly (> 200 podcasts/mois) :** **`0,0147 $/gén`** *(9,0 FCFA)* — **`0,0167 $/gén`** *(10,3 FCFA)* en incluant le Q&A.

### Garde-fous techniques obligatoires (coût caché v3.0)
1. **Audio Podcast (Polly Neural) :** un podcast coûte **14× à 24×** plus cher qu'une fiche texte hors Free Tier. Pour protéger la marge sans retirer la feature du gratuit :
   - Dès dépassement du Free Tier Polly (ou à l'ouverture des Packs) : **soit** compter **2.0 générations** par podcast audio Neural, **soit** basculer le gratuit sur **Polly Standard (`4 $/M`)** et réserver **Polly Neural** aux acheteurs de Packs.
2. **Tuteur IA & Chat 360° `@Matière` :** le contexte multi-sources passe à ~6 000 tokens en entrée (`~1,6 FCFA/msg`) — reste très économique sur MiniMax M2.5, mais impose un **fair-use silencieux (50 messages/jour/utilisateur)** contre les abus/bots.
3. **Recherche Web Tavily (1 000 recherches/mois gratuites) :** surveiller le volume mensuel dès 150+ actifs et conserver le routeur sélectif `planWebSearch` (qui évite les recherches inutiles sur les cours locaux).
4. **Moteur Proactif (Auto-préparation Mode 2) :** déjà verrouillé par conception — **opt-in explicite**, réservé aux utilisateurs actifs `< 48h`, plafonné par semaine (`proactivePrepWeeklyCap = 2`), et décompté sur le quota normal.

---

## 3. Architecture de l'offre v4 : Modèle « Packs Prépayés » (Sans abonnement)

### Pourquoi abandonner l'abonnement mensuel + Tier Groupe Pool (v3) ?
1. **Réalité Mobile Money (MTN MoMo / Orange Money) :** pas de prélèvement récurrent fluide → l'étudiant doit revalider par USSD chaque mois (churn naturel de 60–75 % au mois 2). En revanche, les étudiants africains sont habitués aux **forfaits / pass prépayés sans engagement**, achetés en 10 secondes la veille d'un CC ou d'un partiel.
2. **Cohérence avec l'offre gratuite actuelle (10 gén/sem + parrainage +3) :** personne ne paie 1 000 FCFA/mois pour passer de 10 à 15 gén/sem. Un **pack de crédits permanents** (qui s'ajoute à la réserve et **n'expire jamais**) répond directement au pic de besoin des examens.
3. **Simplicité technique maximale :** le backend dispose déjà de la colonne `user.bonusGenerations` ([generationQuota.ts](file:///C:/Users/lione/CampusSphere-V1-Complete-main/apps/backend/src/middleware/generationQuota.ts)). Créditer des packs permanents évite tout le code complexe d'abonnements expirants et de pools de groupe.

### Grille tarifaire — Phase 1 : Cameroun / Afrique Centrale (`XAF` · Mobile Money)

| Formule | Prix | Contenu & Avantages | Cible & Moment d'achat |
| :--- | :---: | :--- | :--- |
| **Gratuit** | **0 FCFA** | **10 gén/sem** *(bêta ouverte ; 6–8 en post-bêta si nécessaire)* · +3 gén permanentes/ami parrainé · Matières 360°, Radar d'Examen, Chat Vocal/Web, Arena v2 & Défis 48 h · Mode Proactif 1-clic (auto-prep cap 2/sem) · PDF ≤ 15 Mo | Découverte & suivi normal des cours |
| **⚡ Pack Rush CC** | **500 FCFA** | **+20 générations permanentes** *(ne disparaissent jamais le lundi)* · Traitement prioritaire · Croisements Annales Multi-Cours GLM-5 · Gros PDF jusqu'à 50 Mo | **Produit d'appel n°1** — achat impulsif 48h avant un CC ou rattrapage |
| **🔥 Pack Partiels** *(Best-seller)* | **1 500 FCFA** *(1 000 FCFA promo lancement)* | **+65 générations permanentes** · Auto-préparation proactive prioritaire (cap 5/sem) · Gros PDF 50 Mo · Audio Neural HD · Création illimitée de Défis Arena par prompt | Couvre un mois entier de révisions intensives & anciennes épreuves |
| **🎓 Pack Semestre** | **4 000 FCFA** | **+200 générations permanentes** · Tous avantages Pro inclus · Badge *Spherian Pro* | Étudiants sérieux préparant CC + Partiels + Concours sur 4 mois |
| **👥 Pack Promo / Délégué** *(V2 simple)* | **5 000 FCFA** | **5 codes « Pack Partiels »** remis au délégué *(1 000 FCFA/étudiant au lieu de 1 500)* | Remplace l'ancien Tier Groupe Pool par de simples codes promo à usage unique |

### Grille tarifaire — Phase 2 : International (`EUR / USD` · Carte bancaire via Stripe / LemonSqueezy)
*À activer uniquement lorsque > 15 % du trafic provient hors Afrique francophone.*
- **Pack Examens (+65 gén)** : **4,99 €**
- **Pack Semestre (+200 gén)** : **12,99 €**
- *Marge brute ~94 % : 1 seul acheteur européen/nord-américain finance le coût IA mensuel de ~25 étudiants africains gratuits.*

---

## 4. Marges nettes & Scénarios financiers

*Frais passerelle Mobile Money estimés : `2,5 %` (Campay / NotchPay). Hypothèse prudente : 10 % de podcasts audio (ou audio = 2 générations hors Free Tier) + ~1,5 message Tuteur IA par génération consommée.*

### A. Marge par Pack (XAF) — incluant GLM-5 sur les 2 modes d'Annales

| Pack | Net après frais (-2,5 %) | Coût IA réaliste *(Free Tier Polly)* | Marge nette *(Free Tier)* | Coût IA pessimiste *(Hors Free Tier Polly, 10 % audio)* | Marge min. *(mix réaliste)* | Pire cas *100 % Annales Complètes GLM-5* |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Pack Rush CC (20 gén · 500 FCFA)** | 487 FCFA (`0,79 $`) | 108 FCFA (`0,17 $`) | **78 %** | 206 FCFA (`0,33 $`) | **58 %** | 322 FCFA (**34 % de marge**) |
| **Pack Partiels (65 gén · 1 500 FCFA)** | 1 462 FCFA (`2,38 $`) | 351 FCFA (`0,57 $`) | **76 %** | 670 FCFA (`1,09 $`) | **54 %** | 1 046 FCFA (**28 % de marge**) |
| **Pack Semestre (200 gén · 4 000 FCFA)** | 3 900 FCFA (`6,34 $`) | 1 080 FCFA (`1,75 $`) | **72 %** | 2 060 FCFA (`3,35 $`) | **47 %** | 3 220 FCFA (**17 % de marge**) |

> **Point de vigilance critique :** même en **100 % Annales Complètes sur GLM-5**, tous les packs restent bénéficiaires (17–34 % de marge). Le seul poste pouvant créer une perte reste **Amazon Polly Neural** hors Free Tier si non plafonné (d'où le garde-fou Audio = 2 générations ou Polly Standard pour le gratuit).

### B. Durée de vie des `90 $` Bedrock & Seuil d'autofinancement (base 200 étudiants gratuits)

*Hypothèse réaliste : 40 % d'actifs/semaine (80 étudiants), consommant en moyenne 6 générations (dont 20 % d'annales GLM-5) + 15 messages Tuteur IA / semaine.*

| Scénario d'usage (200 inscrits gratuits) | Coût IA mensuel | Autonomie du budget `90 $` | Ventes / mois pour **100 % autofinancement** |
| :--- | :---: | :---: | :--- |
| **Réaliste (MiniMax + 20 % Annales GLM-5)** | **~20,9 $/mois** (`12 850 FCFA`) | **~4,3 mois** | **12 Packs Partiels (1 500 FCFA)** *(6 % de conversion)* |
| **Intensif Partiels (MiniMax + 40 % Annales GLM-5)** | **~27,5 $/mois** (`16 900 FCFA`) | **~3,3 mois** | **16 Packs Partiels (1 500 FCFA)** *(8 % de conversion)* |
| **Pessimiste (100 % actifs, 10 gén/sem)** | **~69,5 $/mois** (`42 700 FCFA`) | **~1,3 mois** | **40 Packs Partiels (1 500 FCFA)** *(20 % de conversion)* |

---

## 5. Stratégie de déploiement paiement : Local d'abord, Architecture agnostique

### Phase 1 — Lancement gratuit & Mesure des signaux *(Semaines 1–3)*
Ne pas coder le paiement avant de valider ces **3 signaux** dans `campussphere.app/admin` :
1. **Rétention réelle :** des étudiants reviennent d'une semaine sur l'autre (S+1).
2. **Friction naturelle :** au moins **15 % des utilisateurs actifs** atteignent `10/10` générations dans la semaine OU **20+ inscrits** sur la liste d'attente Pro (`/pricing`).
3. **Coût réel vérifié :** consulter `AIUsageLog` après 2 semaines d'usage réel pour confirmer la répartition exacte Texte / Audio / Q&A.

### Phase 2 — Intégration Mobile Money Cameroun *(2 jours de dev dès les signaux atteints)*
- **Passerelle V1 :** **Campay** (MTN MoMo + Orange Money Cameroun) ou **NotchPay** (Mobile Money Cameroun + cartes bancaires via une seule API).
- **Modèle Prisma agnostique (prêt pour CinetPay & Stripe sans refonte) :**

```prisma
model PaymentOrder {
  id                 Int      @id @default(autoincrement())
  reference          String   @unique
  userId             Int
  provider           String   // "campay" | "notchpay" | "cinetpay" | "stripe" | "lemonsqueezy"
  providerTxId       String?  @unique
  packCode           String   // "rush_20" | "partiels_65" | "semestre_200" | "promo_5x65"
  generationsGranted Int
  amount             Int      // en plus petite unité (FCFA ou centimes)
  currency           String   // "XAF" | "XOF" | "EUR" | "USD"
  status             String   // "pending" | "completed" | "failed" | "refunded"
  creditedAt         DateTime?
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
}
```

- **Logique webhook idempotente :**
  1. Vérifier signature / statut directement auprès de l'API Campay/NotchPay.
  2. Dans une transaction Prisma : passer `status = "completed"` (uniquement si `creditedAt == null`) + `user.bonusGenerations += order.generationsGranted` + envoyer notification push/email de confirmation.

### Phase 3 — Extension Afrique francophone & International *(quand > 15 % du trafic est hors Cameroun)*
- Ajouter **CinetPay / FedaPay** (Côte d'Ivoire, Sénégal, Bénin, Togo, Mali, Burkina) sur le même `PaymentOrder`.
- Ajouter **LemonSqueezy ou Stripe** (`EUR`/`USD`) pour la diaspora et les étudiants européens/canadiens.

---

## 6. Checklist avant activation du bouton « Acheter un Pack »

- [ ] Vérifier le coût moyen réel par utilisateur actif sur 14 jours via `AIUsageLog` + dashboard AWS Polly.
- [ ] Activer le garde-fou audio (2 générations hors Free Tier Polly ou Polly Standard pour le gratuit) et le fair-use Q&A (50 msg/jour).
- [ ] Choisir la passerelle V1 (**Campay** vs **NotchPay**) et valider le compte marchand + montant minimum (500 FCFA).
- [ ] Implémenter `PaymentOrder` + webhook idempotent créditant `user.bonusGenerations`.
- [ ] Mettre à jour `/pricing` (remplacer le bloc *Bientôt disponible* par les 3 Packs `500 / 1 500 / 4 000 FCFA` + promo lancement `-33 %` sur le Pack Partiels à `1 000 FCFA` pendant 7 jours).
