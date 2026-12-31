# Sphera Pro & Monétisation — Stratégie v4 (Packs Prépayés & Coûts Réels Mantle/Polly)

> **Mise à jour majeure (v4) :** remplace l'ancienne approche v3 (abonnement mensuel/annuel + pool de groupe CampusSphere sur base 5 gén/sem) par une stratégie alignée sur **Sphera v2.5 standalone**, le routing réel **AWS Bedrock Mantle** (`DeepSeek V3.2` + `MiniMax M2.5` + `Gemma 3 27B Vision` + `Amazon Polly Neural`) et la psychologie d'achat **Mobile Money** au Cameroun / Afrique francophone.

---

## 1. Principe directeur (inchangé)

Le payant ne retire **jamais** aucune fonctionnalité essentielle à l'usage gratuit. Tous les outils restent accessibles dès l'inscription (Fiches, Corrigés d'annales, Quiz, Flashcards, Schémas, Podcast Audio, Scan photo de cahier, Tuteur IA, Sphera Live, partage WhatsApp sans compte).

La monétisation repose sur le **volume en période de rush** (CC, Partiels, Concours) et le **confort avancé**, jamais sur une restriction punitive ou une urgence budgétaire visible.

---

## 2. Coûts unitaires réels en production (`env.ts`, `providers.ts`, `ttsProvider.ts`)

*Taux de référence : `1 USD = 615 FCFA`. Budget initial crédits AWS Bedrock : `90 USD` (seuil de sécurité auto-fallback à 90 %).*

| Action / Outil | Provider réel en production | Hypothèse tokens / volume | Coût USD | Coût FCFA |
| :--- | :--- | :--- | :---: | :---: |
| **Fiche / Quiz / Flashcards / Annale / Mindmap** | Bedrock Mantle — **DeepSeek V3.2** (`0,62 $/M in`, `1,85 $/M out`) | ~3 500 in / ~2 000 out | **~0,0059 $** | **3,6 FCFA** |
| *Variante optimisée (`PRIMARY_STRUCTURED=minimax`)* | Bedrock Mantle — **MiniMax M2.5** (`0,30 $/M in`, `1,20 $/M out`) | ~3 500 in / ~2 000 out | **~0,0035 $** | **2,1 FCFA** |
| **Tuteur IA / Q&A** *(1 message)* | Bedrock Mantle — **MiniMax M2.5** *(Claude retiré du Q&A)* | ~2 500 in / ~500 out | **~0,00135 $** | **0,8 FCFA** |
| **Scan photo cahier / PDF scanné** | `pdf-parse` + **Tesseract local (`0 $`)** ou Vision **Gemma 3 27B** (`0,23 $/M in`, `0,38 $/M out`) | ~1 500 in / ~600 out | **0 $ – 0,0006 $** | **< 0,4 FCFA** |
| **Podcast Audio (≤ 200/mois — Free Tier Polly)** | Script DeepSeek + **Amazon Polly Neural Free Tier** (1M chars/mois, 12 mois) | ~5 000 chars (4–6 min) | **~0,0040 $** | **2,5 FCFA** |
| **Podcast Audio (> 200/mois — Hors Free Tier Polly)** | Script DeepSeek + **Amazon Polly Neural** (`16 $/M chars`) | ~5 000 chars (4–6 min) | **~0,0840 $** | **52 FCFA** |
| *Variante Polly Standard (`4 $/M chars`)* | Script DeepSeek + **Amazon Polly Standard** | ~5 000 chars | **~0,0240 $** | **15 FCFA** |

### Coût moyen pondéré par génération *(mix 90 % outils texte + 10 % podcast audio)*
- **Sous Free Tier Polly (≤ 200 podcasts/mois) :** **`0,0057 $/gén`** *(3,5 FCFA)* — ou **`0,0035 $/gén`** *(2,2 FCFA)* avec MiniMax primaire.
- **Hors Free Tier Polly (> 200 podcasts/mois) :** **`0,0137 $/gén`** *(8,4 FCFA)*.

### Garde-fous techniques obligatoires (coût caché)
1. **Audio Podcast (Polly Neural) :** un podcast coûte **14× à 24×** plus cher qu'une fiche texte hors Free Tier. Pour protéger la marge sans retirer la feature du gratuit :
   - Dès dépassement du Free Tier Polly (ou à l'ouverture des Packs) : **soit** compter **2.0 générations** par podcast audio Neural, **soit** basculer le gratuit sur **Polly Standard (`4 $/M`)** et réserver **Polly Neural** aux acheteurs de Packs.
2. **Tuteur IA « illimité » :** appliquer un garde-fou fair-use silencieux (ex. **50 messages/jour/utilisateur**) pour empêcher un compte abusif ou un bot de drainer le crédit Mantle.

---

## 3. Architecture de l'offre v4 : Modèle « Packs Prépayés » (Sans abonnement)

### Pourquoi abandonner l'abonnement mensuel + Tier Groupe Pool (v3) ?
1. **Réalité Mobile Money (MTN MoMo / Orange Money) :** pas de prélèvement récurrent fluide → l'étudiant doit revalider par USSD chaque mois (churn naturel de 60–75 % au mois 2). En revanche, les étudiants africains sont habitués aux **forfaits / pass prépayés sans engagement**, achetés en 10 secondes la veille d'un CC ou d'un partiel.
2. **Cohérence avec l'offre gratuite actuelle (10 gén/sem + parrainage +3) :** personne ne paie 1 000 FCFA/mois pour passer de 10 à 15 gén/sem. Un **pack de crédits permanents** (qui s'ajoute à la réserve et **n'expire jamais**) répond directement au pic de besoin des examens.
3. **Simplicité technique maximale :** le backend dispose déjà de la colonne `user.bonusGenerations` ([generationQuota.ts](file:///C:/Users/lione/CampusSphere-V1-Complete-main/apps/backend/src/middleware/generationQuota.ts)). Créditer des packs permanents évite tout le code complexe d'abonnements expirants et de pools de groupe.

### Grille tarifaire — Phase 1 : Cameroun / Afrique Centrale (`XAF` · Mobile Money)

| Formule | Prix | Contenu & Avantages | Cible & Moment d'achat |
| :--- | :---: | :--- | :--- |
| **Gratuit** | **0 FCFA** | **10 gén/sem** *(bêta ouverte, renouvelées chaque lundi ; 6–8 en post-bêta si nécessaire)* · +3 gén permanentes/ami parrainé · Tous les outils inclus · PDF ≤ 15 Mo | Découverte & suivi normal des cours |
| **⚡ Pack Rush CC** | **500 FCFA** | **+20 générations permanentes** *(ne disparaissent jamais le lundi)* · Traitement prioritaire · Gros PDF jusqu'à 50 Mo | **Produit d'appel n°1** — achat impulsif 48h avant un CC ou rattrapage |
| **🔥 Pack Partiels** *(Best-seller)* | **1 500 FCFA** *(1 000 FCFA promo lancement)* | **+65 générations permanentes** · Traitement prioritaire · Gros PDF jusqu'à 50 Mo · Audio Neural HD | Couvre un mois entier de révisions intensives & anciennes épreuves |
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

### A. Marge par Pack (XAF)

| Pack | Net après frais (-2,5 %) | Coût IA réaliste *(Free Tier Polly)* | Marge nette *(Free Tier)* | Coût IA pessimiste *(100 % consommé, Hors Free Tier Polly)* | Marge min. garantie |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Pack Rush CC (20 gén · 500 FCFA)** | 487 FCFA (`0,79 $`) | 95 FCFA (`0,15 $`) | **80 %** | 194 FCFA (`0,32 $`) | **60 %** |
| **Pack Partiels (65 gén · 1 500 FCFA)** | 1 462 FCFA (`2,38 $`) | 310 FCFA (`0,50 $`) | **79 %** | 630 FCFA (`1,02 $`) | **57 %** |
| **Pack Semestre (200 gén · 4 000 FCFA)** | 3 900 FCFA (`6,34 $`) | 950 FCFA (`1,54 $`) | **76 %** | 1 935 FCFA (`3,15 $`) | **50 %** |

> **Point de vigilance critique :** sans plafond audio (ou audio = 2 générations hors Free Tier), un utilisateur qui consommerait 100 % d'un Pack 500 FCFA en podcasts Polly Neural (20 × 52 FCFA = 1 040 FCFA) générerait une perte de `-553 FCFA`. Le garde-fou audio du §2 verrouille mécaniquement une **marge ≥ 50 % dans 100 % des cas**.

### B. Durée de vie des `90 $` Bedrock & Seuil d'autofinancement (base 200 étudiants gratuits)

*Hypothèse réaliste : 40 % d'actifs/semaine (80 étudiants), consommant en moyenne 6 générations + 15 messages Tuteur IA / semaine.*

| Scénario d'usage (200 inscrits gratuits) | Coût IA mensuel | Autonomie du budget `90 $` | Ventes / mois pour **100 % autofinancement** |
| :--- | :---: | :---: | :--- |
| **Actuel (DeepSeek V3.2 + MiniMax Q&A)** | **~18,5 $/mois** (`11 400 FCFA`) | **~4,8 mois** | **10 Packs Partiels (1 500 FCFA)** *(5 % de conversion)* |
| **Optimisé (`PRIMARY_STRUCTURED=minimax`)** | **~14,0 $/mois** (`8 600 FCFA`) | **~6,4 mois** | **8 Packs Partiels (1 500 FCFA)** *(4 % de conversion)* |
| **Pessimiste (100 % actifs, 10 gén/sem)** | **~62,0 $/mois** (`38 000 FCFA`) | **~1,5 mois** | **35 Packs Partiels (1 500 FCFA)** *(17,5 % de conversion)* |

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
