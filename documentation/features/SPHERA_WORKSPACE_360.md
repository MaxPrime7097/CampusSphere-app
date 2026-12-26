# Sphera v3.0 — Compagnon Proactif, Accueil Chat-First & Matières 360°

> **Statut :** Spécification Produit & Plan d'Architecture (prêt pour implémentation incrémentale)
> **Base technique réelle :** `campussphere-monorepo` **`v2.6.0`** (Prisma / PostgreSQL, Express 5, React 18 / TanStack Query, Capacitor Android + PWA iOS)
> **Prérequis déjà livrés en `v2.6.0` :** Planificateur proactif (`StudySubject`, `RevisionPlan`, `RevisionTask`, `StudyProgress`), Chat 2.0 (Recherche Web Tavily, Vision/PDF, Mémoire d'apprentissage, Dictée Vocale Pro Groq Whisper, Chat Agentique Hybride 6 actions + Option A, Connaissance de soi 2 couches).

---

## 1. Contexte, Constat & Changement de Paradigme

### 1.1 Le constat produit (pourquoi `v2.6.0` ne suffit pas encore à casser l'effet "NotebookLM")
Deux retours convergents (utilisateurs testeurs + mentor produit) ont révélé le vrai plafond de verre actuel :

1. **Comparaison récurrente avec NotebookLM (silos de documents)** :
   Même avec un Planificateur, des Annales, des Podcasts et un Chat puissant, l'interface actuelle fait vivre chaque brique dans son tiroir séparé (Cours d'un côté, Annales d'un autre, Planificateur dans un onglet, Chat dans un autre). Le visiteur perçoit donc Sphera comme *"un outil où tu déposes un PDF pour générer des fiches/quiz"* — le territoire mental de NotebookLM.
2. **Friction cognitive à l'arrivée (retour mentor — pattern *Chat-First*)** :
   Les étudiants sont aujourd'hui conditionnés par **ChatGPT, Claude et Notion AI**. Quand ils ouvrent Sphera actuellement (`Dashboard.tsx`), ils tombent sur **3 grosses cartes d'import** (*Télécharger*, *Scanner*, *Coller*), puis une barre de chat en dessous, et leurs sessions récentes enterrées tout en bas (hors écran sur mobile), avec une navigation cachée dans un menu hamburger.
3. **La carrosserie doit évoluer avec le moteur** :
   Le moteur de Sphera est déjà devenu **multimodal, vocal et agentique** en `v2.6.0`, mais l'interface (la carrosserie) reste celle d'un générateur de fichiers réactif.

### 1.2 Le nouveau positionnement (un changement de catégorie)

| Dimension | **NotebookLM / Outils PDF classiques** | **Sphera v3.0 (Compagnon par Matière)** |
| :--- | :--- | :--- |
| **Objet central** | Un fichier PDF isolé | **Ta Matière** (du Jour 1 au Jour de l'examen) |
| **Porte d'entrée** | Liste de notebooks / upload froid | **Accueil Chat-First** (familier en 0,5 s) + amorces visuelles |
| **Intelligence** | Passive et amnésique entre sessions | **Proactive** : relie Cours ↔ Annales ↔ Scores ↔ Planning |
| **Promesse** | *« Résume ce PDF »* | *« Je t'amène de 0 % à prêt pour ton examen dans chaque matière »* |

> **Phrase de positionnement à tester auprès des utilisateurs :**
> *« NotebookLM lit tes PDF un par un. Sphera connaît toute ta matière : elle croise tes cours avec tes anciennes épreuves, repère ce qui tombe le plus à l'examen, prépare tes séances du jour et te coache jusqu'au jour J. »*

---

## 2. La Nouvelle Expérience Utilisateur (Carrosserie & Simplicité)

### 2.1 Vocabulaire 100 % étudiant (zéro jargon)
- En interne/code on parle de *Workspace 360°* et d'*Artefacts*, mais **dans l'interface utilisateur, on n'affiche JAMAIS « Workspace » ni « Artefact »**.
- L'étudiant ne manipule qu'un seul concept naturel de son quotidien : **ses Matières** (*Réseaux*, *Droit*, *Thermodynamique*), contenant ses **Cours**, ses **Annales** et ses **Révisions** (*Fiches*, *Quiz*, *Flashcards*, *Mindmaps*, *Podcasts*, *Notes*).
- **Distinction étanche avec CampusSphere** : une **Matière Sphera** est strictement **privée** (organisation personnelle de l'étudiant), à ne jamais confondre avec une **Sphère CampusSphere** (espace collaboratif de classe/projet/club).

### 2.2 Navigation unifiée à 4 piliers (style Claude / Notion)
Suppression de la dépendance au menu hamburger caché sur mobile et des sessions introuvables en bas de l'accueil :

- **Mobile (Bottom Nav fixe en bas, atteignable au pouce)** + **Desktop (Sidebar épurée à 4 entrées + Récents)** :
  1. **`Chat` (Accueil par défaut)** — Le Compagnon Sphera au centre, prêt à parler/écrire.
  2. **`Matières`** — Tous les espaces 360° actifs + tiroir *En vrac / Hors matière* + *Archivées*.
  3. **`Planning`** — Vue agenda globale du Planificateur proactif sur toutes les matières.
  4. **`Live`** — Sphera Live (quiz multijoueur temps réel).
- **Avatar en haut à droite (mobile) / bas de sidebar (desktop)** : Paramètres, Mémoire d'apprentissage, Quotas/Parrainage, Retour CampusSphere (SSO).

### 2.3 Résoudre le « syndrome de la page blanche » sur l'Accueil Chat-First
Mettre le Chat en premier ne veut PAS dire laisser une boîte vide intimidante où un nouvel étudiant ne sait pas qu'il peut importer un PDF ou scanner son cahier :

1. **Au-dessus du composer (1 seul bloc compact, divulgation progressive)** :
   - *Nouvel utilisateur (0 matière)* : salutation chaleureuse (*« Bonjour Max, sur quoi on bosse aujourd'hui ? »*).
   - *Utilisateur actif* : **Carte Briefing Compagnon** (1 à 2 lignes max, calculée en 0 $ IA) :
     > *« Partiel de **Réseaux** dans 8 jours (42 % prêt) · Le Ch. 3 tombe dans 2 annales et tes flashcards du jour sont prêtes. »* → **`[Lancer la séance (10 min) →]`**
2. **Au centre** : le `ChatComposer` unifié (`v2.6.0` : micro vocal avec `Entrée`/`Échap`, menu `+`, contexte `@`, modes) avec un **placeholder vivant rotatif** qui montre des exemples réels (*« Pose une question, glisse un PDF, ou dis « Crée-moi un quiz sur la mitose »… »*).
3. **Juste sous le composer (4 amorces visuelles compactes — 1 ligne desktop / grille 2×2 mobile, zéro scroll)** :
   - **`📄 Importer un cours`** (PDF, DOCX, TXT, MD → ouvre `/create` ou flux d'import direct)
   - **`📷 Scanner un cahier`** (Caméra / Photo manuscrite OCR)
   - **`📝 Corriger une annale`** (Flux annale avec sélection automatique de la matière)
   - **`📋 Coller un texte`** (`PasteTextModal`)
4. **Sous les amorces (si l'utilisateur a des matières actives)** : une rangée horizontale compacte de **2–3 pastilles de reprise rapide** (*Réseaux · 42 %*, *Droit · 71 %*, *Dernier chat*) — plus jamais une grille interminable enterrée en bas de page.

### 2.4 L'Espace Matière 360° (`/subjects/:id`) — Adaptatif & Progressif
Chaque Matière active possède sa page dédiée réunissant tout ce qui s'y rapporte, **conçue dès le départ pour la réalité d'un semestre** (aucune date d'examen requise au début, et cours qui arrivent un à un semaine après semaine) :

#### Adaptation automatique selon la date d'examen (`examDate` 100 % optionnelle)
- **Mode « Semestre continu » (`examDate = null`)** :
  - Aucun compte à rebours anxiogène : l'en-tête affiche **`En cours`** + un raccourci discret **`+ Fixer la date d'examen`** (aussi faisable à la voix dans le Chat plus tard).
  - La jauge s'intitule **« Maîtrise »** (ex. *« 72 % sur tes 3 cours actuels »*) et évalue uniquement les chapitres déjà ajoutés.
  - La proactivité fonctionne en mode **consolidation douce / anti-oubli** (*« Tu as ajouté le Ch. 2 il y a 4 jours sans faire le quiz — on verrouille ça en 5 min ? »*).
- **Mode « Préparation Examen » (dès qu'une date est renseignée)** :
  - Compte à rebours **`J-X`** activé, la jauge devient **« Préparation examen »**, le Planificateur répartit les révisions jusqu'au jour J et le Coach priorise les chapitres chauds du **Radar d'Examen**.

#### Adaptation incrémentale quand les cours arrivent un par un
- **Nouveau cours ajouté → recalcul instantané (`0 $` IA)** : le cache `insightsCache` est invalidé immédiatement ; le score de maîtrise se recalibre honnêtement (ex. `80 %` sur 3 chapitres → `60 %` sur 4 chapitres : *« 3/4 maîtrisés · Ch. 4 à démarrer »*).
- **Synchronisation douce avec le Planning** : si un plan actif existe déjà, la carte Coach propose en 1 clic *« Nouveau cours Ch. 4 ajouté — l'intégrer à ton planning ? »* sans réécrire le calendrier sans accord.
- **Annale corrigée avant l'arrivée de nouveaux cours** : badge discret sur l'annale **`N nouveaux cours ajoutés · Recroiser ?`** (action volontaire 1 clic, jamais facturée en cachette).
- **Chat 360° toujours à jour** : le contexte `@Matière` lit dynamiquement les cours et annales à chaque question.

#### Structure visuelle de l'écran `/subjects/:id`
```text
┌──────────────────────────────────────────────────────────┐
│ ← Matières                                           ⋯   │
│ ● Réseaux Informatiques                                  │
│   En cours · + Date d'examen   (ou  J-12 · 14 fév.)      │
│                                                          │
│   Maîtrise : 62 %  ████████████░░░░░░░  (3 cours · 1 ann.)│
│                                                          │
│   [ ✨ Chat de la matière ]       [ + Ajouter ▾ ]        │
├──────────────────────────────────────────────────────────┤
│ ✨ COACH SPHERA (1 seule action prioritaire)             │
│ Le Ch. 3 (Routage OSPF) tombe dans 2 annales et ton      │
│ dernier quiz dessus est à 45 %.                          │
│ [ Faire un quiz ciblé → ]                  [ Plus tard ] │
├──────────────────────────────────────────────────────────┤
│ [ Cours (3) ] [ Annales (2) ] [ Radar ] [ Outils ] [Chat]│
├──────────────────────────────────────────────────────────┤
│  📘 Chapitre 1 — Modèle OSI                 88 % ✓       │
│     Fiche · Quiz · Flashcards                            │
│  📘 Chapitre 2 — Adressage IP & Sous-réseaux  65 %       │
│     Fiche · Flashcards                                   │
│  📘 Chapitre 3 — Routage OSPF               45 % 🔥      │
│     Fiche · Quiz   · Tombé 2× aux annales                │
└──────────────────────────────────────────────────────────┘
```

- **En-tête vivant** : Couleur + Nom de la matière, statut (`En cours` ou `J-X`), **jauge Maîtrise / Préparation (`0–100 %`)**, et 2 actions clés :
  - **`Parler à Sphera sur [Matière]`** (ouvre le Chat pré-branché en mode **360° multi-cours + annales**),
  - **`+ Ajouter`** (Cours PDF/Photo, Annale, ou génération depuis un sujet directement rattachés à la matière).
- **Carte Coach Sphera (1 seule action prioritaire, jamais un mur d'alertes)** :
  - *0 cours* → invite douce à déposer le 1er chapitre ou scanner un cahier.
  - *Cours sans quiz/flashcards* → `[Générer & lancer (1 crédit)]` (ou `[Ouvrir]` si auto-préparé).
  - *Annale non croisée* → `[Corriger / Croiser avec mes cours]`.
  - *Point chaud du Radar* → `[Quiz ciblé sur le Ch. X]`.
- **4 onglets limpides (avec états vides pédagogiques)** :
  1. **Cours** : chapitres / `StudySession` rattachés, badges d'outils déjà générés, score personnel et indicateur `🔥` si tombé aux annales.
  2. **Annales** : `AnnaleSession` rattachées, badge *« Croisée avec N cours ✓ »* ou *« Recroiser »* si de nouveaux cours ont été ajoutés.
  3. **Radar** *(la vue impossible dans NotebookLM)* : si 0 annale, courte carte pédagogique avec `+ Ajouter une annale` ; dès ≥ 1 annale croisée, classement par priorité (`Fréquence aux annales × ton score actuel`) avec CTA `Réviser →`.
  4. **Outils** : accès transversal direct à toutes les Fiches, Quiz, Flashcards, Mindmaps, Podcasts audio et Notes de la matière (idéal dans les transports).
  5. **Chat (intégré et persistant dans la matière)** : l'historique de conversation dédié à **cette matière** reste directement dans `/subjects/:id` (plus besoin de quitter l'espace ni de perdre/re-sélectionner le contexte `@Matière`). Chaque question croise automatiquement tous les cours, toutes les annales corrigées et le Radar d'Examen de la matière.
- **Cycle de vie manuel (menu `⋯`)** : *Modifier / date d'examen*, *Actualiser les insights*, *Clôturer / Archiver cette matière*. Une matière archivée reste **100 % consultable en lecture** (jamais supprimée), seule la proactivité s'arrête dessus. Réouvrable en 1 clic.

### 2.5 La boucle complète qui rend Sphera vivant
```mermaid
flowchart LR
    CHAT["✨ Chat-First (Accueil)\nVocal · Vision/PDF · Agentique"]
    MAT["📚 Matière 360° (StudySubject)\nCours + Annales + Radar + Score %"]
    PLAN["📅 Planificateur\nTâches du jour + Examens"]
    AGENT["🤖 Moteur Proactif\nMémoire 3 couches + Préparation J-0"]

    CHAT -->|"Crée un cours / quiz / examen\net range dans la bonne Matière"| MAT
    MAT -->|"Ouvre le Chat 360°\n(tous cours + annales)"| CHAT
    MAT -->|"Score % + Radar Examens\nalimentent les priorités"| PLAN
    PLAN -->|"Tâche du jour sans outil\ndéclenche préparation"| AGENT
    AGENT -->|"Prépare l'outil / Notifie\net affiche le Briefing"| CHAT
```

---

## 3. Architecture Données (Prisma / PostgreSQL — Zéro Doublon)

### 3.1 Décision structurante : `StudySubject` EST le Workspace 360°
Dans [schema.prisma](../../apps/backend/prisma/schema.prisma), `StudySubject` possède **déjà** `name`, `color`, `examDate`, `weight`, `studySessions[]`, `annaleSessions[]` et `tasks[]`.
Créer un modèle `Workspace` parallèle créerait une double gestion catastrophique pour l'étudiant et la base de données. On étend donc directement `StudySubject` et `SpheraPreferences`, et on ajoute un unique petit modèle `AgentInitiative` pour la mémoire d'initiatives.

### 3.2 Migration Prisma minimale envisagée

```prisma
// 1. Extension de StudySubject (apps/backend/prisma/schema.prisma)
model StudySubject {
  // ... champs existants (id, ownerId, name, examDate, weight, color, createdAt, updatedAt)
  status             String    @default("actif") // 'actif' | 'archive'
  archivedAt         DateTime? @map("archived_at")
  /// Cache JSON déterministe des insights 360° (readinessScore, examRadar, uncoveredSessions, nextAction)
  insightsCache      Json?     @map("insights_cache")
  insightsComputedAt DateTime? @map("insights_computed_at")

  initiatives        AgentInitiative[]
  // ... relations existantes (studySessions, annaleSessions, tasks)
}

// 1b. Extension de ChatThread (Chat persistant directement rattaché à une Matière)
model ChatThread {
  // ... champs existants (id, sessionId, ownerId, title, messages)
  subjectId Int?          @map("subject_id")
  subject   StudySubject? @relation(fields: [subjectId], references: [id], onDelete: SetNull)
  @@index([subjectId])
}

// 2. Extension de SpheraPreferences (consentement transparent pour l'auto-préparation)
model SpheraPreferences {
  // ... champs existants (dont memoryEnabled, learningNotes)
  /// Opt-in : autorise Sphera à pré-générer les outils manquants des tâches du jour
  proactivePrepEnabled   Boolean @default(false) @map("proactive_prep_enabled")
  /// Garde-fou budget : max d'auto-préparations par semaine (consommées sur le quota normal)
  proactivePrepWeeklyCap Int     @default(2)     @map("proactive_prep_weekly_cap")
}

// 3. Nouveau modèle : Mémoire d'initiatives & journal d'actions proactives
model AgentInitiative {
  id          Int          @id @default(autoincrement())
  userId      Int          @map("user_id")
  subjectId   Int?         @map("subject_id")
  sessionId   Int?         @map("session_id")
  taskId      Int?         @map("task_id")
  /// 'auto_prepared_tool' | 'suggest_cross_annale' | 'suggest_weak_chapter' | 'suggest_missing_tool'
  kind        String
  /// 'ready' | 'pending' | 'accepted' | 'dismissed' | 'expired'
  status      String       @default("pending")
  title       String
  message     String       @db.Text
  /// Payload JSON (toolType, artefactId, linkUrl, quotaUsed, dedupKey)
  payload     Json         @default("{}")
  dedupKey    String       @map("dedup_key")
  createdAt   DateTime     @default(now()) @map("created_at")
  resolvedAt  DateTime?    @map("resolved_at")
  expiresAt   DateTime?    @map("expires_at")

  user    User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  subject StudySubject? @relation(fields: [subjectId], references: [id], onDelete: SetNull)

  @@index([userId, status, createdAt])
  @@index([userId, dedupKey])
  @@map("agent_initiatives")
}
```

> **Note sur les `StudySession` et `AnnaleSession` existantes :** aucune colonne obligatoire ajoutée. Une session avec `subjectId = null` continue de fonctionner librement (*En vrac / Hors matière*).

---

## 4. Les 4 Moteurs du Passage de Réactif à Proactif

### Moteur 1 — Insights Matière 360°, Score de Préparation & Radar d'Examen (`0 $` d'IA)
Nouveau service : `apps/backend/src/services/sphera/subjectInsights.ts`
Calculé **100 % en déterministe** (0 appel LLM !), mis en cache sur `StudySubject.insightsCache` (TTL 24h + invalidation automatique dès qu'une session, annale, artefact ou `StudyProgress` de la matière change) :

1. **Score de Préparation à l'examen (`readinessScore`: `0–100`)** — formule transparente pondérée :
   - **Couverture outils (30 %)** : % des cours de la matière ayant au moins une fiche + un outil de rappel actif (quiz ou flashcards).
   - **Maîtrise active (40 %)** : moyenne pondérée des `lastQuizScore` et `flashcardsMastered / flashcardsTotal` issus de `StudyProgress`.
   - **Entraînement annales (15 %)** : présence d'au moins 1 annale corrigée dans la matière (bonus si croisée avec les cours).
   - **Régularité planning (15 %)** : % des `RevisionTask` passées/du jour cochées sur cette matière.
2. **Radar d'Examen (`examRadar`)** :
   - Parcourt `content.sections[].questions[].source_cours` de toutes les `AnnaleSession` corrigées de la matière.
   - Normalise et regroupe par chapitre/notion + croise avec le score `StudyProgress` du cours correspondant.
   - Produit des items triés par priorité d'examen :
     `{ label: "Chapitre 3 — Routage OSPF", annaleCount: 3, annaleTitles: [...], linkedSessionId, masteryScore: 45, priority: "high" }`.
3. **Prochaine Meilleure Action (`recommendedAction`)** :
   - Règle d'arbitrage claire (par priorité décroissante) :
     1. Tâche du jour due sur cette matière (avec outil déjà prêt ou 1-clic pour le générer).
     2. Annale présente dans la matière non encore croisée avec les cours.
     3. Chapitre *high-priority* du Radar d'Examen avec score < 65 % (ou sans quiz/flashcards).
     4. Cours récemment ajouté sans aucun outil de rappel actif.
     5. Bravo / entretien léger si score ≥ 85 %.

### Moteur 2 — Croisement Automatique Cours ↔ Annales (RAG Multi-Cours)
Mise à jour de `apps/backend/src/routes/sphera/annales.routes.ts` et `apps/backend/src/services/ai/prompts.ts` :
- Réutilise `annalePrompt(annaleText, mode, coursText)` déjà existant (`annaleWithCourseComplete` / `annaleWithCourseRapide`), qui génère déjà `source_cours`.
- **Amélioration clé par rapport au brouillon initial** : au lieu d'un `.slice(0, 15000)` aveugle qui tronque les derniers chapitres quand une matière a 3–5 cours, on utilise `extractRelevantPassages()` (`apps/backend/src/services/ai/rag.ts`) en concaténant chaque cours avec son en-tête `[COURS: <titre>]` pour sélectionner les passages les plus pertinents face aux questions de l'annale (plafonné à ~20 000 chars pour maîtriser le coût tokens).
- **Flux UX simplifié** : quand l'étudiant importe ou corrige une annale depuis une Matière (ou en choisissant une Matière), le croisement avec les cours de cette Matière est **activé automatiquement par défaut** (avec un petit résumé : *« Croisé automatiquement avec tes 3 cours de Réseaux »*), et la correction alimente immédiatement le **Radar d'Examen**.

### Moteur 3 — Chat 360° Multi-Sources (`@Matière`) & Connexion Agentique
Mise à jour de `apps/backend/src/routes/sphera/chat.routes.ts` et `apps/backend/src/services/ai/chatActions.ts` :
- Quand un thread ou un message a un contexte **`@Matière`** (`subjectId`) :
  - On assemble non seulement les `StudySession.extractedText` de la matière, mais aussi un résumé structuré des **`AnnaleSession` corrigées** (énoncés + `source_cours`) et le résumé du **Radar d'Examen** !
  - L'étudiant peut demander à la voix : *« Qu'est-ce qui tombe le plus souvent aux annales de Réseaux et fais-moi un quiz piège dessus ? »* → Sphera cite précisément les cours et annales de la matière.
- Dans `chatActions.ts` :
  - `create_course_session` et `generate_artefact` acceptent un champ optionnel `subjectName` / `subjectId` : si l'étudiant dit *« Crée-moi une fiche sur OSPF dans Réseaux »*, Sphera rattache directement la session créée à la `StudySubject` **Réseaux** (ou la crée si elle n'existe pas) et invalide ses insights !

### Moteur 4 — Mémoire Vivante à 3 Couches & Préparation Proactive (Réactif → Proactif)
C'est ici que Sphera franchit le cap d'un **vrai compagnon proactif** tout en restant **100 % économique et respectueux des quotas** :

#### A. La Mémoire Vivante à 3 Couches (`apps/backend/src/services/ai/userContext.ts`)
1. **Couche 1 — Mémoire Déclarative** *(existante)* : préférences, style, filière, consignes `learningNotes`.
2. **Couche 2 — Mémoire Académique par Matière** *(nouvelle)* : injection compacte dans le Chat du `readinessScore` et du top 2 du *Radar d'Examen* des matières actives (pour que Sphera sache spontanément où tu es fort ou en danger).
3. **Couche 3 — Mémoire d'Initiatives (`AgentInitiative`)** *(nouvelle)* : garde la trace des propositions déjà faites, acceptées ou ignorées (`dedupKey` + `expiresAt` 72h), afin que Sphera ne répète jamais une suggestion refusée et se souvienne des outils qu'elle a déjà préparés pour toi.

#### B. Préparation Proactive des Tâches du Jour (ex. Flashcards prêtes avant que tu ouvres l'app)
Nouveau service : `apps/backend/src/services/planner/proactiveAgent.ts` (branché sur le scheduler léger existant dans `revisionReminders.ts` + endpoint `GET /api/sphera/companion/briefing/`).

Deux modes propres, avec **garde-fous anti-gaspillage stricts** :

| Mode | Comportement | Qui & Coût |
| :--- | :--- | :--- |
| **Mode 1 — « Prêt en 1 clic »** *(actif par défaut pour 100 % des utilisateurs)* | À l'ouverture du Briefing / de la Matière, si une `RevisionTask` du jour demande `flashcards` ou `quiz` sur une session qui ne l'a pas encore, Sphera crée une `AgentInitiative` (`status: 'pending'`) : *« Ta séance du jour est Flashcards sur Ch. 2 — je les génère maintenant ? »* → **1 clic génère + ouvre directement**. | **0 $ IA gaspillé** si l'étudiant n'ouvre pas la tâche. |
| **Mode 2 — « Auto-préparation proactive »** *(opt-in dans Paramètres › Mémoire & Compagnon)* | Un job périodique inspecte les tâches dues dans les prochaines **12h** uniquement pour les étudiants **actifs dans les 48 dernières heures** ayant `proactivePrepEnabled = true`, quota restant ≥ 2, et compteur auto-prep de la semaine < `proactivePrepWeeklyCap` (défaut 2). Sphera **pré-génère l'artefact manquant** (`flashcards` ou `quiz`), enregistre `AgentInitiative` (`status: 'ready'`), et envoie une push via `deliverSpheraAlert` (*« ✨ Tes flashcards de Réseaux Ch. 2 sont prêtes pour ta séance du jour ! »*). | **Zéro attente** à l'ouverture, zéro gaspillage sur comptes inactifs, consentement explicite + bouton *Désactiver* à tout moment. |

---

## 5. Plan d'Implémentation Concret (4 Phases Incrémentales sur le Codebase)

Chaque phase est **livrable, testable et utilisable en production indépendamment** (aucun big-bang risqué, zéro rupture de l'existant).

### Phase 1 — Refonte Navigation 4 Piliers & Accueil Chat-First *(Carrosserie)*
- **Objectif :** L'utilisateur ouvre Sphera → pattern Chat-First limpide + amorces anti-page-blanche + Bottom Nav mobile 4 onglets (`Chat`, `Matières`, `Planning`, `Live`).
- **Fichiers principaux :**
  - `apps/sphera/src/components/layout/SidebarLayout.tsx` : ajout de la **Bottom Navigation mobile** 4 onglets (`Chat`, `Matières`, `Planning`, `Live`) + sidebar desktop alignée sur les mêmes 4 piliers.
  - `apps/sphera/src/pages/Dashboard.tsx` : transformation en **Accueil Chat-First** (Briefing Compagnon compact en haut si actif, `ChatComposer` au centre avec placeholder rotatif, 4 amorces visuelles compactes sous le composer `Importer PDF` / `Scanner cahier` / `Corriger annale` / `Coller texte`, et pastilles de reprise rapide).
  - `apps/sphera/src/pages/SubjectsHubPage.tsx` *(nouveau, route `/subjects`)* : hub dédié **Mes Matières** (cartes Matières actives + section *En vrac / Hors matière* pour les anciennes sessions libres + tiroir *Archivées*).
  - `apps/sphera/src/App.tsx` : déclaration des routes `/subjects` et `/subjects/:id`.
- **Critère de succès :** Sur mobile et desktop, zéro scroll caché pour trouver ses cours/matières, zéro menu hamburger indispensable, et un nouvel utilisateur comprend en < 5 s qu'il peut chatter OU importer/scanner.

### Phase 2 — Matière 360°, Croisement Cours↔Annales & Radar d'Examen *(Différenciateur NotebookLM)*
- **Objectif :** Faire de chaque `StudySubject` un vrai QG vivant de réussite à l'examen.
- **Fichiers principaux :**
  - `apps/backend/prisma/schema.prisma` + migration : `status`, `archivedAt`, `insightsCache`, `insightsComputedAt` sur `StudySubject`.
  - `apps/backend/src/services/sphera/subjectInsights.ts` *(nouveau)* : calcul déterministe du **Score de Préparation (`0–100 %`)**, couverture des cours, **Radar d'Examen** (agrégation `source_cours` des annales + croisement `StudyProgress`), et `recommendedAction`.
  - `apps/backend/src/routes/sphera/subjects.routes.ts` *(nouveau, ou extension du routeur planner)* :
    - `GET /api/sphera/subjects/` (avec résumé 360° léger : score %, nb cours, nb annales, statut),
    - `GET /api/sphera/subjects/:id/workspace/` (vue complète + insights cachés 24h),
    - `POST /api/sphera/subjects/:id/insights/refresh/`,
    - `PATCH /api/sphera/subjects/:id/archive/` (`actif` ↔ `archive`).
  - `apps/backend/src/routes/sphera/annales.routes.ts` : croisement **automatique** avec les cours de la matière via `extractRelevantPassages()` (RAG multi-cours) quand `subjectId` est fourni + endpoint `POST /api/sphera/annales/:id/cross-with-subject/` pour recroiser une annale existante.
  - `apps/sphera/src/pages/SubjectDetailPage.tsx` *(nouveau, `/subjects/:id`)* : En-tête Score % + J-X + bouton Chat 360°, Carte Coach 1-clic, onglets **Cours / Annales / Radar d'Examen / Révisions**, et bouton Archiver.
  - `apps/sphera/src/pages/CreateSession.tsx` : suggestion rapide de rattachement à une Matière en 1 tap à l'import (jamais obligatoire).
- **Critère de succès :** Importer 2 cours + 1 annale dans *Réseaux* → l'annale cite automatiquement les chapitres des 2 cours → le **Radar d'Examen** affiche les chapitres tombés croisés avec les scores de quiz → le Score de Préparation évolue en direct.

### Phase 3 — Chat 360° Multi-Sources & Boucle Chat ↔ Matières
- **Objectif :** Le Chat connaît toute la Matière (cours + annales + Radar) et sait ranger ce qu'il crée dans la bonne Matière.
- **Fichiers principaux :**
  - `apps/backend/src/routes/sphera/chat.routes.ts` : quand `@Matière` (`subjectId`) est actif, injecter les passages RAG des cours **ET** les annales corrigées + le top du Radar d'Examen.
  - `apps/backend/src/services/ai/chatActions.ts` + `prompts.ts` : ajouter `subjectId` / `subjectName` optionnel sur `create_course_session` et `generate_artefact` pour classer automatiquement les sessions créées depuis le Chat dans la bonne Matière, et ajouter l'action rapide `cross_annale_with_subject` si pertinent.
  - `apps/backend/src/services/ai/userContext.ts` : enrichir la Mémoire d'apprentissage (Couche 2) avec les scores de préparation et chapitres chauds du Radar des matières actives.
- **Critère de succès :** Depuis *Réseaux*, cliquer *Parler à Sphera* → poser à la voix *« Qu'est-ce qui tombe le plus aux annales et fais-moi un quiz piège dessus ? »* → Sphera cite les vraies annales + cours et génère le quiz directement dans *Réseaux*.

### Phase 4 — Moteur Proactif, Mémoire d'Initiatives & Auto-Préparation J-0
- **Objectif :** Sphera passe officiellement de réactif à proactif (Briefing vivant + préparation automatique des outils de la séance du jour avec consentement et maîtrise totale des coûts).
- **Fichiers principaux :**
  - `apps/backend/prisma/schema.prisma` + migration : `AgentInitiative` + `proactivePrepEnabled` / `proactivePrepWeeklyCap` sur `SpheraPreferences`.
  - `apps/backend/src/services/planner/proactiveAgent.ts` *(nouveau)* :
    - `getCompanionBriefing(userId)` (`GET /api/sphera/companion/briefing/`) : retourne le message personnalisé du jour + l'initiative prioritaire + actions 1-clic (`accept` / `dismiss`).
    - `runProactivePrepTick()` (branché sur l'intervalle existant de `revisionReminders.ts`) : pré-génère en arrière-plan l'outil manquant (`flashcards` ou `quiz`) d'une tâche due dans les 12h pour les utilisateurs actifs (< 48h) ayant activé l'opt-in + envoie la notification push (`deliverSpheraAlert`).
  - `apps/sphera/src/components/companion/CompanionBriefingCard.tsx` *(nouveau)* : carte vivante affichée sur l'Accueil Chat-First (avec bouton direct *Lancer*, *Générer & lancer*, ou *Plus tard* qui enregistre le `dismiss` en mémoire).
  - `apps/sphera/src/components/settings/SpheraSettingsModal.tsx` : toggle transparent **« Préparation proactive Sphera »** dans l'onglet Mémoire & IA (avec choix du plafond hebdo 1–3 et historique récent des initiatives).
- **Critère de succès :** Planifier une révision `flashcards` aujourd'hui sur un cours qui n'a qu'une fiche → soit le Briefing propose *Générer & lancer* en 1 clic, soit (avec opt-in actif) Sphera pré-génère les flashcards en amont et notifie l'étudiant qui démarre sa séance avec 0 s d'attente.

---

## 6. Garde-fous Produit, Coûts IA & Validation Utilisateur

1. **Maîtrise stricte des coûts IA** :
   - `subjectInsights.ts` (Score %, Radar d'Examen, Briefing) = **0 appel LLM** (pur calcul sur la BD + cache 24h).
   - Croisement Cours ↔ Annales = RAG multi-cours plafonné à ~20 000 caractères (pas de concaténation illimitée).
   - Auto-préparation proactive = **opt-in**, strictement réservée aux utilisateurs actifs (< 48h), plafonnée par semaine, et décomptée sur le quota normal (avec remboursement auto en cas d'échec).
2. **Zéro harcèlement (Anti-fatigue)** :
   - Chaque `AgentInitiative` a un `dedupKey` et un cooldown de 72h après `dismiss`. Si l'étudiant ignore une suggestion, Sphera passe à autre chose.
3. **Validation terrain après Phase 1 & Phase 2** :
   - Re-tester auprès des mêmes contacts qui avaient dit *« c'est pareil que NotebookLM »* et du mentor :
     1. *Sans explication, un nouvel étudiant comprend-il l'Accueil Chat-First + la Bottom Nav en moins de 10 secondes ?*
     2. *Après avoir mis 2 cours + 1 annale dans une Matière et vu le Radar d'Examen + Score %, fait-il encore le rapprochement avec NotebookLM ?*
