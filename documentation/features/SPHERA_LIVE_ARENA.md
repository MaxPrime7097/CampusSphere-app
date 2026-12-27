# Sphera Live v2 — Sphera Arena (Épreuves Multijoueur, Défis 48 h & Moteur d'Adoption)

> **Statut :** Document de référence Produit & Architecture (prêt pour planification incrémentale)
> **Base technique réelle :** `campussphere-monorepo` **`v3.0.0`** (Prisma / PostgreSQL, Express 5, WebSocket `ws` + Redis Pub/Sub `hub.ts`, React 18, `katex`, `qrcode` déjà présent dans le monorepo)
> **Dépendances livrées en `v3.0.0` :** Accueil Chat-First, Matières 360° (`StudySubject`), Chat 360° multi-sources, Mémoire d'apprentissage 3 couches, Moteur Proactif.

---

## 1. Contexte, Audit de l'Existant (`v3.0.0`) & Nouvelle Ambition

### 1.1 Ce qui fonctionne déjà très bien aujourd'hui
L'architecture initiale de Sphera Live ([quizLiveSocket.ts](../../apps/backend/src/realtime/quizLiveSocket.ts), [quizLive.routes.ts](../../apps/backend/src/routes/quizLive.routes.ts), [useQuizSocket.ts](../../apps/sphera/src/hooks/useQuizSocket.ts)) repose sur des fondations saines :
- **Sécurité temps réel propre** : tickets WS éphémères (`consumeWsTicket`), vérification stricte du rôle `host` côté serveur (`isHostAuthorized`), anti-double soumission par socket et par participant, rate-limiting sur le lookup des salles.
- **Reconnexion résiliente** : récupération d'état sur `QUESTION_ACTIVE`, `QUESTION_RESULTS` et `FINISHED`, polling de secours dans le lobby (`2.5 s` / `3 s`) et bouton manuel *Reconnecter*.
- **Jeu sans compte + CTA de conversion** : les invités jouent sans friction et découvrent une carte d'inscription Sphera sur le podium final ([QuizLiveJoin.tsx](../../apps/sphera/src/pages/QuizLiveJoin.tsx)).
- **Éditeur complet** : génération IA (PDF ou ressource Campus), prévisualisation/modification dans `QuizQuestionsDrawer`, import JSON, effets sonores et confettis.

### 1.2 Les 6 failles techniques & UX identifiées à corriger en priorité
1. **Heartbeat WebSocket inactif** (`quizLiveSocket.ts`) : `ws.isAlive` et `ws.on("pong")` sont initialisés, mais aucun `setInterval` n'émet de `ws.ping()`. Sur 4G ou derrière des proxies cloud, les sockets inactives dans le lobby peuvent être coupées silencieusement après 45–60 s.
2. **Scoring plat sans tension** (`quizLiveSocket.ts`) : le client calcule et transmet `timeToAnswer`, mais le serveur l'ignore et attribue un montant fixe (`1000` pts), générant de nombreux ex æquo.
3. **Temps mort systématique entre questions** : l'hôte ne voit aucun compteur de progression (`X / Y réponses`), la question ne se clôt pas automatiquement à 100 % de réponses et l'hôte n'a aucun bouton *Révéler maintenant*.
4. **Lobby sans QR Code ni lien de partage direct** (`QuizLiveHost.tsx`) : alors que `QuizLiveJoin` lit déjà `?code=` dans l'URL, le lobby n'affiche ni QR Code scannable en amphi, ni bouton *Copier le lien*, ni partage WhatsApp en 1 clic.
5. **Trois bugs discrets d'état** :
   - Deux invités anonymes tapant le même pseudo (ex. *« Alex »*) fusionnent sur le même enregistrement `QuizLiveParticipant` et partagent le même score.
   - `PATCH /:roomCode/reset/` remet à zéro la base PostgreSQL sans purger `roomStates` en RAM.
   - Dans `QuizLiveHost.tsx`, la suppression du paramètre `?reset=1` via `setSearchParams` déclenche un second chargement complet de la session.
6. **Déficit pédagogique à l'affichage** :
   - L'`explication` générée par Sphera pour chaque question est ignorée par `mapAiQuizQuestions` (`quizLive.routes.ts`).
   - `QuestionDisplay.tsx` affiche le texte brut sans rendu KaTeX pour les formules mathématiques/scientifiques.

### 1.3 Le changement de paradigme : de « Clone de Kahoot » à « Sphera Arena »

| Dimension | **Sphera Live v1 (actuel)** | **Sphera Arena v2 (vision cible)** |
| :--- | :--- | :--- |
| **Positionnement** | Quiz QCM isolé du reste de l'app | **Arène de révision sociale** connectée nativement aux **Matières 360°** |
| **Création** | Upload PDF ou ID numérique Campus | **Prompt direct** (15 s) · **Mes Cours / Matières 360°** (0 crédit si quiz/flashcards existants) · PDF |
| **Rythme** | Uniquement live synchrone | **Live Synchrone** (amphi/groupe) **+** **Défi Asynchrone 24–48 h** (viralité WhatsApp) |
| **Formats** | 1 seul format (QCM 4 boutons) | **Épreuves variées** : vitesse, non-QCM pédagogiques, bluff/social, Medley 5 min |
| **Post-partie** | Podium simple | **Bilan des erreurs** + 1 clic *« Réviser mes lacunes avec Sphera »* |

> **Boussole produit non négociable :**
> Sphera Arena n'a pas vocation à devenir un jeu de culture générale. Chaque épreuve doit être **rapide (2 à 6 min)**, **légère sur mobile**, **mémorable socialement**, et servir directement l'objectif principal : **réussir ses examens ensemble et convertir naturellement vers le Workspace Matière 360°**.

---

## 2. Création Sans Friction & Pont Natif Sphera v3.0

### 2.1 Les 3 entrées rapides de création (`QuizSetupForm` refondu)
1. **✨ Par Prompt direct (zéro fichier, 15 secondes)**
   - L'étudiant ou l'enseignant tape simplement : *« Défi piège niveau L2 sur les pointeurs en C »* ou *« Les grands arrêts du droit administratif »*.
   - Paramètres rapides : **Niveau** (*Lycée/Bac*, *Licence*, *Master/Concours*), **Format d'épreuve**, **Nombre d'items / Durée**.
   - Réutilise la logique de synthèse pédagogique déjà éprouvée dans le Chat Agentique (`synthesizeTopicCourseMaterial`).
2. **📚 Depuis mes Cours & Matières 360° (0 crédit IA si artefacts déjà prêts)**
   - Sélecteur visuel listant les **Matières 360°** et les **Cours** de l'utilisateur (remplace le champ texte cryptique d'ID numérique).
   - **Bouton 1-clic « Lancer en Sphera Live / Défi »** directement intégré dans :
     - `QuizView` (réutilise le Quiz déjà généré → **0 crédit consommé**, salon prêt en 1 seconde) ;
     - `FlashcardsView` (alimente directement *Match Sprint* / *60 Seconds of Fame* → **0 crédit consommé**) ;
     - `SubjectDetailPage` (compile un défi multi-chapitres sur toute la Matière).
3. **📄 Import PDF / Ressource Campus / JSON**
   - Conservé avec prévisualisation/édition dans le tiroir `QuizQuestionsDrawer`.

---

## 3. Expérience Lobby, QR Code, Poste Hôte & Double Rythme

### 3.1 Lobby ultra-fluide avec QR Code & Partage Amphi / WhatsApp
Rejoindre une salle doit prendre **moins de 5 secondes** en amphi ou depuis un groupe de promo :
- **QR Code scannable intégré dans le lobby hôte** :
  - Encode directement l'URL canonique `https://<domaine-sphera>/live/join?code=XXXXXX` (ou `/live/challenge/XXXXXX` en mode asynchrone).
  - Affichage adaptatif : carte latérale sur desktop + bouton **« Agrandir le QR Code (Plein écran amphi) »** pour une lisibilité parfaite du fond de la salle.
  - Implémentation ISO-conforme via `qrcode` (en mutualisant le composant `QRCodeSVG` déjà présent dans [apps/campus/src/components/events/QRCodeSVG.tsx](../../apps/campus/src/components/events/QRCodeSVG.tsx) vers `@cs/ui` ou un composant dédié dans `@cs/sphera`).
- **Actions d'invitation en 1 clic** à côté du code `XXXXXX` :
  - **Copier le lien direct** (toast de confirmation) ;
  - **Partager sur WhatsApp** (message pré-rempli dynamique : *« 🔥 Rejoins mon défi Sphera sur [Titre] ! Code : XXXXXX — [Lien] »*).

### 3.2 Double Poste de Contrôle Hôte : Projecteur ↔ Animateur
Un switch permanent en haut de `QuizLiveHost` résout les deux usages réels des profs et délégués :
- **📽️ Vue Projecteur (écran partagé / amphi)** :
  - **Zéro spoiler** pendant la question ;
  - Question grand format (avec rendu KaTeX), barre de temps fluide, compteur live **`14 / 25 ont répondu`** ;
  - Aux résultats : bonne réponse mise en valeur + **graphique de répartition A/B/C/D** + encart court d'**explication pédagogique**.
- **🎛️ Vue Animateur (régie privée — PC/téléphone du prof ou délégué)** :
  - Affiche en discret la **bonne réponse + l'explication à l'avance** ;
  - Aperçu de la **question suivante** ;
  - Liste des joueurs connectés avec indicateur visuel de qui a déjà répondu ;
  - Contrôles directs : **« Révéler maintenant »**, **Pause**, **Passer**, et **clôture automatique anticipée** dès que 100 % des joueurs actifs ont répondu (avec délai tampon de `1,2 s`).

### 3.3 Les deux rythmes de jeu
1. **🔴 Live Synchrone** : tout le monde joue ensemble en direct (amphi, TD, session de groupe vocal/visio, Sphère).
2. **⚡ Défi Asynchrone 24–48 h (*Challenge Link* — Levier d'adoption WhatsApp n°1)** :
   - L'étudiant crée un défi et balance le lien dans le groupe WhatsApp de la classe : *« Qui bat mon score en 60 s sur le Chapitre 3 avant demain 20 h ? 🔥 »*.
   - Zéro contrainte d'être connecté à la même seconde : chacun joue à son rythme (1 seule tentative officielle par joueur, anti-triche via chrono serveur) et retrouve le **classement live de la promo** qui évolue pendant 24–48 h.
   - Compatible nativement avec *Clash Classique*, *60 Seconds of Fame*, *Chasse à l'Erreur*, *Match Sprint*, *Ordre Logique*, *Réponse Éclair* et *Medley 5 min*.

---

## 4. Catalogue Complet des Formats de Jeu (Sphera Arena)

Tous les formats partagent le même socle (session, code/QR, participants, classement, bilan d'erreurs), avec des règles adaptées à chaque mécanique cognitive.

### Catégorie A — Vitesse & Adrénaline

#### 1. ⚡ Clash Classique (QCM survitaminé)
- **Mécanique** : QCM synchrone ou asynchrone avec **scoring vitesse** (`500` à `1000` pts selon la rapidité de réponse) + **bonus série / streak 🔥** (`+100` pts à partir de 3 bonnes réponses d'affilée).
- **Pédagogie** : rendu **KaTeX** natif, **barres de répartition des votes**, et affichage de l'**explication pédagogique** à chaque résultat.

#### 2. ⏱️ 60 Seconds of Fame (Sprint individuel en direct)
- **Mécanique** : chaque joueur dispose de **60 secondes chrono** pour enchaîner un **maximum de questions** à son propre rythme (aucune attente des autres participants !).
- **Dramaturgie** :
  - En **Live** : tous les joueurs démarrent ensemble pendant 60 s ; l'écran de l'hôte affiche une **course en temps réel** (barres de progression et dépassements live).
  - En **Défi 48 h** : engagement ultra-court (format *TikTok*), taux de clic maximal sur WhatsApp.
- **Variante** : bonus `+3 s` sur série de 3 bonnes réponses / pénalité `-2 s` sur erreur pour décourager le clic au hasard.

#### 3. 🔥 Survie 3 Vies (*Battle Royale d'Examen*)
- **Mécanique** : chaque joueur commence avec **3 vies ❤️❤️❤️**. Une mauvaise réponse coûte 1 vie. Difficulté croissante (*Définition → Application → Piège d'annale*).
- **Rétention pédagogique** : les joueurs éliminés basculent en **mode fantôme 👻** (ils continuent à répondre et voir les explications pour apprendre, sans scorer) jusqu'au couronnement du dernier survivant 👑.

---

### Catégorie B — Mécaniques Non-QCM (Rupture & Rigueur Pédagogique)

#### 4. 🕵️ Chasse à l'Erreur (*Spot the Trap*)
- **Mécanique** : au lieu d'un QCM, Sphera affiche un court raisonnement, une démonstration, un extrait de code ou un paragraphe de copie d'examen (4 à 6 lignes) contenant **1 erreur subtile** (typique des pièges de partiels).
- **Interaction** : le joueur **touche directement la ligne ou le segment faux** (puis choisit/valide la correction courte).
- **Disciplines** : universel — Maths, Programmation, Droit (faute de qualification), Médecine, Économie.

#### 5. 🔗 Match Sprint (*Connexions & Paires Chrono*)
- **Mécanique** : tableau tactile de **6 notions à gauche et 6 définitions / formules / dates / auteurs à droite** à associer le plus vite possible (ou variante *Familles* façon NYT Connections : regrouper 12 notions en 3 familles de 4).
- **Synergie 0 $** : générable instantanément sans crédit IA depuis les **Flashcards** ou **Fiches** d'une Matière 360°.

#### 6. 🧩 Ordre Logique (*Sequence*)
- **Mécanique** : 4 à 5 étapes mélangées (processus biologique, handshake réseau, démonstration, chronologie historique, procédure juridique) à remettre dans le **bon ordre** le plus rapidement possible (glisser-déposer ou tap séquentiel mobile).
- **Valeur pédagogique** : évalue la compréhension réelle d'un enchaînement causal, impossible à réussir par simple reconnaissance visuelle.

#### 7. ✍️ Réponse Éclair (*Active Recall Pur*)
- **Mécanique** : aucune option affichée — une définition, une formule à trou ou une question directe, et le joueur saisit le **mot-clé ou la valeur exacte**.
- **Validation intelligente** : normalisation (accents, casse, ponctuation) + distance de Levenshtein (tolérance aux fautes de frappe mineures) + liste d'alias acceptés pré-générés par Sphera (`<5 ms`).

---

### Catégorie C — Social, Bluff & Ambiance de Promo

#### 8. 🎭 L'Imposteur du Cours (*Undercover Académique*)
- **Mécanique** : tous les joueurs reçoivent un même concept clé du cours (ex. *« Mitose »*), sauf **1 Imposteur** qui reçoit un concept très proche (*« Méiose »*).
- **Déroulement (2 min / manche)** :
  1. Phase Indices (`25 s`) : chaque joueur envoie un indice court (2–4 mots) qui prouve qu'il maîtrise son concept sans le nommer explicitement.
  2. Phase Vote (`20 s`) : tous les indices s'affichent, la salle vote pour démasquer l'Imposteur.
  3. Phase Révélation : Sphera révèle les deux concepts + un **mini-tableau comparatif en 2 lignes** des vraies différences (pour ancrer la distinction !).
- **Valeur unique** : fous rires garantis en groupe d'étude ou en Sphère, et pour ne pas se faire démasquer chacun est *obligé* de connaître la nuance fine entre les deux notions.

#### 9. 🃏 Le Bluff de Copie (*Fibbage d'Examen*)
- **Mécanique** : Sphera pose une question ouverte courte du cours.
- **Déroulement** :
  1. Phase Piège (`20 s`) : chaque joueur rédige une **fausse réponse plausible** dans un style académique crédible.
  2. Phase Vote (`15 s`) : Sphera mélange les pièges des joueurs avec **la vraie réponse officielle du cours** (anonyme).
  3. Scoring : `+500 pts` pour qui trouve la vraie réponse, **`+300 pts` par camarade piégé** par ta fausse définition !
- **Valeur pédagogique** : oblige à manipuler activement le vocabulaire du cours et à développer son esprit critique face aux distracteurs d'examens.

#### 10. 💣 La Bombe (*Chain Recall*)
- **Mécanique** : Sphera affiche une catégorie du cours (*« Cite un acide aminé essentiel »*, *« Cite une commande réseau Linux »*, *« Cite une source du droit »*).
- Une bombe à mèche aléatoire (`8 à 20 s`) passe de joueur en joueur. Chacun tape une réponse valide **non encore citée** pour passer la bombe avant l'explosion (`💥 -1 vie`).
- **Zéro latence** : banque de 30–50 réponses valides + alias pré-générée avant la manche, validation instantanée côté serveur.

#### 11. 🚫 Taboo Feynman (*Explique sans jargon*)
- **Mécanique** : Sphera tire une notion complexe + **3 mots interdits** (ex. *Entropie* — interdits : *désordre, énergie, thermodynamique*).
- Chacun dispose de **25 s** pour résumer la notion en **1 phrase claire (≤ 15 mots)** sans les mots bannis, puis la promo vote pour l'explication la plus limpide.
- **Pont Workspace 360°** : la meilleure explication de la classe peut être **sauvegardée en 1 clic dans les Notes du cours**.

#### 12. 🤝 Raid Promo (*Coop contre le Boss Partiel*)
- **Mécanique** : la salle entière (ou 2–4 équipes : *Amphi A vs Amphi B*, *Sphère 1 vs Sphère 2*) cumule des points pour vaincre un **« Boss Partiel »** (seuil collectif ex. 75 % de maîtrise).
- **Sortie pédagogique** : à la fin du raid, Sphera affiche le **Top 3 des notions où la classe entière a échoué** — feuille de route immédiate pour le prof ou le groupe de révision.

---

### Catégorie D — Format Signature

#### 13. 🎰 Mode Medley 5 min (*Mix Révision*)
En 1 clic sur un cours, une Matière 360° ou un prompt, Sphera assemble une **playlist dynamique de 4 mini-épreuves** (env. 5 min au total) :
1. **Échauffement** : *60 Seconds of Fame* (ou *Clash Rapide*)
2. **Pièges d'exam** : *Chasse à l'Erreur*
3. **Compréhension** : *Ordre Logique* ou *Match Sprint*
4. **Final social** : *Le Bluff de Copie* ou *L'Imposteur du Cours*

---

## 5. Boucle d'Acquisition Virale & Intégration Workspace 360°

```text
[Étudiant / Délégué / Prof]
   │  Crée une épreuve en 15 s (Prompt OU 1-clic depuis Matière 360° = 0 crédit IA)
   ▼
[Lobby QR Code Amphi  /  Lien Défi 48 h WhatsApp]
   │  10 à 60 camarades rejoignent SANS COMPTE en 5 secondes
   ▼
[Épreuve courte 2–5 min : 60s of Fame, Chasse à l'Erreur, Ordre Logique, Imposteur...]
   │  Adrénaline + rires + explications pédagogiques immédiates
   ▼
[Écran Fin de Partie — Bilan Personnel des Erreurs]
   │  "Tu as raté 3 notions : OSPF, Masques CIDR, Handshake TCP"
   │  [Comprendre mes erreurs avec Sphera (Gratuit) →]
   ▼
[Conversion / Rétention]
   ├── Invité → Inscription 1-clic → Chat/Workspace pré-chargé sur ses 3 lacunes
   └── Inscrit → Mise à jour automatique de sa Mémoire d'apprentissage & Planning
```

### Horizon V3 (quand la traction atteint la masse critique) : Arènes Publiques Campus
Une fois une base solide d'Ambassadeurs et de ressources vérifiées en place, ouverture d'**Arènes Publiques par filière / concours** (inspiration *CodinGame*) : défis hebdomadaires publics (ex. *Défi Prépa Polytechnique*, *L1 Droit Constitutionnel*, *UE Biologie Cellulaire*) avec classement inter-campus et badges. *(Volontairement différé après V2.x pour éviter tout effet « salle vide » au lancement.)*

---

## 6. Architecture Technique & Modèle de Données (Base `v3.0.0`)

### 6.1 Évolutions Prisma non-cassantes (`QuizLiveSession` & `QuizLiveParticipant`)
Extension progressive des modèles existants (100 % rétrocompatible avec les sessions v1) :

- **`QuizLiveSession`** :
  - `mode`: `String @default("CLASSIC")` (`"CLASSIC" | "SPRINT_60S" | "SURVIVAL" | "SPOT_ERROR" | "MATCH_SPRINT" | "SEQUENCE" | "FAST_RECALL" | "IMPOSTOR" | "BLUFF" | "BOMB" | "TABOO_FEYNMAN" | "RAID" | "MEDLEY"`)
  - `deliveryMode`: `String @default("LIVE")` (`"LIVE" | "ASYNC_CHALLENGE"`)
  - `expiresAt`: `DateTime?` (pour les défis 24–48 h)
  - `sourceSessionId`: `Int?` / `sourceSubjectId`: `Int?` (lien optionnel vers le Cours ou la Matière 360° source)
  - `config`: `Json?` (vitesse, vies initiales, auto-advance, durée 60 s, etc.)
  - `questions`: `Json` (conserve les QCM existants enrichis de `explanation?: string`, et accueille les payloads typés par format)
- **`QuizLiveParticipant`** :
  - `guestToken`: `String?` (UUID généré côté client en `localStorage` pour distinguer deux invités anonymes homonymes tout en permettant la reconnexion propre)
  - `streak`: `Int @default(0)`
  - `lives`: `Int?` (Survie / Bombe)
  - `answersLog`: `Json?` (historique `{ itemIndex, correct, topicTag, elapsedMs }` servant au **Bilan des erreurs** de fin de partie et à la mémoire Sphera)
  - `completedAt`: `DateTime?` (pour les défis asynchrones)

### 6.2 Exemples de payloads légers par format (stockés dans `questions` JSON)
- **Clash / 60s / Survie** : `{ kind: "mcq", question, options: [4], correctIndex, explanation, topicTag, timeLimit, points }`
- **Chasse à l'Erreur** : `{ kind: "spot_error", prompt, lines: string[], errorLineIndex, correctionOptions?: string[], correctFixIndex?: number, explanation, topicTag }`
- **Ordre Logique** : `{ kind: "sequence", prompt, steps: string[], correctOrder: number[], explanation, topicTag }`
- **Match Sprint** : `{ kind: "match_pairs", prompt, pairs: Array<{ left: string, right: string }>, timeLimit: 45, topicTag }`
- **L'Imposteur** : `{ kind: "impostor", mainConcept, impostorConcept, diffSummary, hintKeywords }`
- **La Bombe** : `{ kind: "bomb", categoryPrompt, validAnswers: string[], aliasesMap?: Record<string, string[]> }`

### 6.3 Durcissement WebSocket (`quizLiveSocket.ts`)
- **Heartbeat actif (30 s)** : `setInterval` sur `quizLiveWss.clients` appelant `ws.ping()` et terminant uniquement les sockets mortes (`isAlive === false`), avec nettoyage propre sur `close`.
- **Purge RAM synchronisée** : exporter `resetRoomRuntimeState(roomCode)` appelé par `PATCH /:roomCode/reset/`.
- **Nouveaux événements temps réel** :
  - `answer_progress` (`{ answeredCount, totalActive }`) envoyé en direct à l'hôte (et clôture anticipée auto à 100 %) ;
  - `reveal_now` (action hôte pour révéler immédiatement sans attendre la fin du timer) ;
  - `question_results` enrichi de `distribution: [nA, nB, nC, nD]`, `explanation`, et `streak` ;
  - `race_progress` (mise à jour throttled toutes les 500 ms du classement en direct pour *60 Seconds of Fame*) ;
  - Événements de phase pour les modes sociaux (`impostor_clue`, `impostor_vote`, `bluff_submit`, `bluff_vote`, `bomb_pass`).

### 6.4 Composants Frontend clés
- **QR Code** : mutualiser `QRCodeSVG` (`qrcode`) dans un composant partagé pour le lobby hôte (`QuizLiveHost`) + modal plein écran amphi.
- **Formules Math/Sciences** : réutiliser `katex` (déjà installé dans `@cs/sphera`) via un helper léger `<MathText text={...} />` dans `QuestionDisplay` et les cartes de formats non-QCM.
- **Écran Bilan d'Erreurs (`QuizPostGameRecap.tsx`)** : affiche le top des notions ratées + bouton d'action vers Sphera (création de compte pré-remplie pour invités, ou ouverture directe du chat/matière pour connectés).

---

## 7. Feuille de Route Incrémentale (Sans Usine à Gaz)

### Phase V2.0 — Fondations Béton, QR Code, 60s of Fame & Défi 48 h *(Priorité maximale)*
- **Stabilité** : Heartbeat WS 30 s, purge `roomStates` sur `reset`, fix double-fetch `QuizLiveHost`, `guestToken` anti-collision d'invités.
- **Amphi & Viralité** : **QR Code** (lobby + mode plein écran), bouton *Copier le lien*, *Partage WhatsApp*, switch **Vue Projecteur / Vue Animateur**, compteur `X/Y réponses`, clôture auto 100 % et bouton *Révéler maintenant*.
- **Gameplay & Pédagogie** : scoring vitesse + streak 🔥, répartition A/B/C/D, affichage de l'`explication`, rendu **KaTeX**.
- **Création & Pont v3.0** : création par **Prompt direct**, sélecteur **Mes Cours / Matières 360°**, bouton 1-clic *« Lancer en Sphera Live »* depuis `QuizView` (0 crédit).
- **Nouveaux modes inclus** : **⏱️ 60 Seconds of Fame**, **🔥 Survie 3 Vies** et **⚡ Défi Asynchrone 24–48 h** + **Bilan personnel des erreurs**.

### Phase V2.1 — Rupture Non-QCM (3 formats phares)
- **🕵️ Chasse à l'Erreur (*Spot the Trap*)**
- **🧩 Ordre Logique (*Sequence*)**
- **🔗 Match Sprint (*Connexions*)** (générable en 0 crédit depuis `FlashcardsView`)
- *(Optionnel léger)* **✍️ Réponse Éclair** avec tolérance orthographique.

### Phase V2.2 — Social, Bluff & Signature Medley
- **🎭 L'Imposteur du Cours** (*Undercover académique*)
- **🃏 Le Bluff de Copie** (*Fibbage d'examen*)
- **💣 La Bombe** (*Chain Recall*)
- **🎰 Mode Medley 5 min** (playlist automatique de 4 mini-épreuves)

### Phase V3.0 — Échelle Campus & Communauté
- **🚫 Taboo Feynman** (avec sauvegarde de la meilleure explication dans les Notes du Workspace 360°)
- **🤝 Raid Promo** (connecté aux **Sphères CampusSphere**)
- **🏟️ Arènes Publiques de Filières & Concours** (alimentation Ambassadeurs + ressources publiques vérifiées)

---

## 8. Métriques de Succès Produit
1. **Taux d'entrée lobby** : > 85 % des participants qui scannent le QR Code / cliquent le lien WhatsApp rejoignent en `< 10 s`.
2. **Viralité organique** : nombre moyen de joueurs invités (non inscrits) par défi partagé (objectif : ≥ 5 joueurs / Défi 48 h).
3. **Conversion post-partie** : % d'invités cliquant sur *« Comprendre mes erreurs avec Sphera »* puis créant un compte (objectif : ≥ 15 %).
4. **Rétention multi-formats** : part des parties lancées hors QCM classique (*60s of Fame*, *Chasse à l'Erreur*, *Ordre Logique*, *Imposteur*, *Medley*).
