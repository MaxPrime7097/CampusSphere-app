# Prompts Motion Design en Code (Gemini Canvas) — Sphera v3.0 & Arena v2

> **Pourquoi cette méthode est redoutable :**
> - Gemini Canvas génère une **animation HTML5 Canvas + JS à 60 fps** avec ta **DA exacte** (Obsidienne `#090B0D`, Papier Ivoire `#F5F3EC`, Émeraude `#22C55E`), **zéro faute d'orthographe** et un **bouton d'export vidéo 1 clic** (`canvas.captureStream(60)` + `MediaRecorder`).
> - **Zéro filigrane « Activer Windows »** : tu n'as plus besoin de filmer ton écran, tu télécharges directement le fichier vidéo `.mp4`/`.webm` en `1080×1920` (ou `1920×1080`) !
> - **Astuce :** tu as déjà les **6 premières animations codées et prêtes à exporter** dans ton studio local [marketing-assets/motion-studio/index.html](file:///C:/Users/lione/CampusSphere-V1-Complete-main/marketing-assets/motion-studio/index.html). Utilise les prompts ci-dessous dans **Gemini (mode Canvas)** dès que tu veux inventer de nouvelles animations sur mesure !

---

## Mode d'emploi en 30 secondes (Gemini Canvas)

1. Ouvre [gemini.google.com](https://gemini.google.com), active **Canvas** dans la barre d'outils.
2. Colle le **Bloc Système (DA + Export)** + le **Prompt de la capsule voulue**.
3. Clique sur **Aperçu** dans Gemini Canvas → clique sur **« Exporter Vidéo »** → importe le fichier dans **CapCut** uniquement pour poser une musique tendance si tu veux.
4. *(Si le fichier téléchargé est en `.webm` et que TikTok demande du `.mp4`, CapCut l'accepte directement en `.webm` et l'exporte en `.mp4`, ou Chrome récent exporte déjà en `.mp4` nativement.)*

---

## BLOC SOCLE — À copier au début de CHAQUE prompt Gemini Canvas

```text
Tu es un directeur artistique Motion Design senior (style Linear, Vercel, Apple Keynote).
Crée un fichier HTML autonome (HTML5 Canvas 2D + Vanilla JS, 60 fps, zéro dépendance externe sauf Google Fonts Plus Jakarta Sans & Inter) qui joue une animation motion design ultra-fluide pour **Sphera v3.0 (by CampusSphere)**.

DIRECTION ARTISTIQUE STRICTE (ne jamais dévier) :
- Fond principal : Obsidienne profond #090B0D avec fine grille architecturale rgba(255,255,255,0.035) et halo radial subtil émeraude.
- Cartes / Surfaces : Gris carbone #14171C avec bordure 1px rgba(255,255,255,0.09) et cartes éditoriales Papier Ivoire #F5F3EC (texte #090B0D).
- Couleur d'accent unique : Vert Émeraude #22C55E (lueur douce, barres de progression, mots-clés, CTA).
- Typographie : 'Plus Jakarta Sans' (ExtraBold 800 pour titres, SemiBold 600 pour sous-titres) et 'Inter' pour le corps.
- Logo Sphera : ajoute un bouton discret « Importer mon logo PNG » (`<input type="file" accept="image/*">` lu via `FileReader.readAsDataURL` pour ne JAMAIS bloquer l'export Canvas CORS) qui affiche mon vrai logo PNG transparent (avec légère rotation d'entrée et halo émeraude) dans la barre haute et l'outro — avec un anneau vert émeraude vectoriel en fallback tant qu'aucun fichier n'est importé.
- Vocabulaire : toujours dire « Matières », « Cours », « Annales », « Révisions ». JAMAIS « Workspace » ni « Artefact ».

CONTRAINTES TECHNIQUES & EXPORT VIDÉO 1 CLIC (OBLIGATOIRES) :
1. Résolution interne du Canvas : 1080×1920 (portrait 9:16) [ou 1920×1080 si format 16:9 précisé], affiché à l'écran à l'échelle pour tenir sans scroller.
2. Courbes d'animation professionnelles : easeOutExpo, easeInOutQuart, entrées de texte avec masque de découpe (clip-rect slide-up), jamais d'animations linéaires robotiques.
3. Interface de contrôle compacte à côté du Canvas :
   - Boutons : Lecture / Pause / Rejouer
   - Un panneau « Modifier les textes » (inputs éditables en temps réel qui mettent à jour le Canvas sans modifier le code)
   - Bouton vert « Exporter Vidéo (1 clic) » qui remet la timeline à 0, lance canvas.captureStream(60) + MediaRecorder (privilégier video/mp4 si supporté, sinon video/webm;codecs=vp9 à 10 Mbps), joue l'animation jusqu'à la fin exacte et télécharge automatiquement le fichier vidéo.
```

---

## VAGUE 1 — Les 5 Capsules de Lancement (Avant le 4 Janvier)

### Prompt 1 — Launch Film Sphera v3.0 (`22s` · `16:9` LinkedIn/X & `9:16` TikTok)
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Précise 1920×1080 pour LinkedIn/X ou 1080×1920 pour TikTok]

SCÉNARIO MOTION DESIGN (22 secondes, 5 scènes enchaînées par transitions fluides) :
- Scène 1 (0s → 4s · Le contraste) : Fond obsidienne. Texte cinétique centré qui apparaît ligne par ligne : « NotebookLM lit tes PDF un par un. » (gris clair) puis flash émeraude → « Sphera connaît toute ta matière. » (blanc + « toute ta matière » en #22C55E).
- Scène 2 (4s → 9.5s · Matière 360° & Radar d'Examen) : Une carte UI sombre élégante glisse au centre : « Droit Constitutionnel · L1 ». À gauche 3 badges « Cours », à droite 2 badges « Annales 2024–2025 ». Des faisceaux émeraude relient les deux colonnes et font monter une jauge circulaire de 0 % à 87 % (« Prêt pour la SN ») + 3 thèmes chauds (« Contrôle de constitutionnalité · 3× », « Séparation des pouvoirs · 2× »).
- Scène 3 (9.5s → 14s · Chat-First Vocal Agentique) : Une onde sonore émeraude vibrante au centre avec la bulle dictée : « Prépare ma séance de 25 min sur les arrêts clés ». L'onde se transforme en 3 cartes nettes qui poppent : « Fiche prête », « Quiz 10 QCM », « Podcast taxi (6 min) ».
- Scène 4 (14s → 18.5s · Sphera Arena v2) : Ambiance dynamique. Badge « SPHERA ARENA v2 · DÉFI 48H ». Chrono « 60.0s » qui décompte avec 3 barres de podium animées (1. Amina · 940 pts, 2. Kevin · 880 pts, 3. Toi ?) + petit bloc QR Code stylisé « Sans compte ».
- Scène 5 (18.5s → 22s · Outro CTA) : Logo anneau Sphera animé qui se trace au centre, titre « Sphera v3.0 », sous-titre « 10 générations gratuites / semaine • Android, iPhone & Web », pilule CTA émeraude « sphera.campussphere.app ».
```

---

### Prompt 2 — Capsule « Radar d'Examen » (`12s` · `9:16` Vertical)
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Format 1080×1920 vertical]

SCÉNARIO MOTION DESIGN (12 secondes, ultra-nerveux pour TikTok / Reels / Statut WhatsApp) :
- 0s → 2.5s (Hook choc) : Texte géant centré : « ARRÊTE DE RÉVISER AU HASARD. » avec un coup de surlignage émeraude sous « AU HASARD ».
- 2.5s → 7s (Mécanique visuelle) : Un vrai radar circulaire émeraude balaie une carte « Matière 360° ». Deux piles de documents (« 6 Cours » + « 4 Annales SN ») convergent vers le radar. Des points lumineux s'allument et sortent 3 cartes classées :
  1. « Sujet #1 : 85 % de probabilité » (badge vert)
  2. « Sujet #2 : Tombé 3 ans de suite »
  3. « Sujet #3 : Point faible détecté »
- 7s → 10s (Score) : Jauge animée « Score de préparation : 42 % → 89 % » qui se remplit avec effet de lueur émeraude.
- 10s → 12s (CTA) : Logo Sphera + « Teste le Radar d'Examen gratuitement » + pilule verte « sphera.campussphere.app ».
```

---

### Prompt 3 — Capsule « Sphera Arena v2 · 60 Seconds of Fame » (`12s` · `9:16` Vertical)
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Format 1080×1920 vertical]

SCÉNARIO MOTION DESIGN (12 secondes, énergie e-sport / quiz campus — réutilisable chaque jeudi) :
- 0s → 2.5s (Hook) : Badge « DÉFI 48H · SANS COMPTE » + Titre massif « 60 SECONDES POUR BATTRE TA PROMO. »
- 2.5s → 7.5s (Action) : Grand chronomètre numérique monospace qui descend rapidement (« 60.0s → 42.3s → 00.0s ») entouré d'un anneau circulaire qui se vide en vert puis ambre. En dessous, 3 barres de classement se dépassent en temps réel avec des scores qui montent.
- 7.5s → 10s (Conversion intelligente) : Carte « Bilan d'erreurs » qui s'affiche : « 2 erreurs détectées → Comprendre avec Sphera en 1 clic ».
- 10s → 12s (CTA éditable) : Champ éditable pour le lot (« Lot : 2 000 FCFA de data ») + « Lien en bio / Statut » + Logo Sphera Arena v2.
```

---

### Prompt 4 — Capsule « Chat-First Vocal Agentique » (`12s` · `9:16` Vertical)
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Format 1080×1920 vertical]

SCÉNARIO MOTION DESIGN (12 secondes — montrer que Sphera agit quand tu lui parles) :
- 0s → 2.5s (Hook) : « TROP FATIGUÉ POUR TAPER ? PARLE À TON COURS. »
- 2.5s → 7s (Dictée vocale) : Bouton micro émeraude pulsant + 24 barres d'onde vocale fluides. Le texte s'écrit mot à mot comme une vraie dictée Groq Whisper : « @Macroéconomie crée-moi un quiz piège sur le modèle IS-LM et ajoute 20 min demain à 19h. »
- 7s → 10s (Actions agentiques) : 3 cartes de confirmation glissent une par une avec coche verte animée :
  ✓ « Quiz 10 questions créé »
  ✓ « Séance planifiée · Demain 19h00 »
  ✓ « Mémoire de matière mise à jour »
- 10s → 12s (CTA) : Logo Sphera v3.0 + « Ton compagnon d'étude vocal · Gratuit » + « sphera.campussphere.app ».
```

---

### Prompt 5 — Capsule « Parrainage +3 Générations Bonus » (`10s` · `9:16` ou `1:1`)
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Format 1080×1920 ou 1080×1080]

SCÉNARIO MOTION DESIGN (10 secondes — pour Statuts WhatsApp & Ambassadeurs) :
- 0s → 3s : Compteur géant « 10 générations / semaine » en blanc + badge « GRATUIT ».
- 3s → 7s : Une carte « +1 ami invité » glisse du bas, un éclair émeraude traverse le compteur qui passe à « +3 BONUS CHACUN » puis montre la jauge mensuelle grimper jusqu'à « +15 GÉNÉRATIONS BONUS / MOIS » (permanentes).
- 7s → 10s : « Partage ton lien depuis ton profil Sphera » + Logo Sphera + « sphera.campussphere.app ».
```

---

## VAGUE 2 — Les 3 Templates « Séries » (pour sortir 10 à 15 vidéos faciles pour animer tes pages)

> **Stratégie :** tu ne recodes JAMAIS ces animations. Tu gardes le fichier HTML ouvert, tu changes les 4 champs dans la barre latérale, et tu cliques sur **« Exporter Vidéo »** !

### Template Série A — « 1 Question Piège SN en 10s » *(Le format #1 pour exploser les commentaires TikTok/WhatsApp)*
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Format 1080×1920 vertical]

Crée un template paramétrable « Question Piège SN / Partiels » de 11 secondes :
Champs éditables dans le panneau latéral :
- Matière / Badge (ex. « DROIT CIVIL · L1 » ou « ALGORITHMIQUE · L2 » ou « ÉCONOMIE · BAC/L1 »)
- Question piège (2 lignes max)
- Choix A, Choix B, Choix C
- Index de la bonne réponse (A, B ou C)
- Explication courte (1 phrase)

TIMELINE (11 secondes) :
- 0s → 1.5s : Badge matière + Titre « 80 % DES ÉTUDIANTS SE TROMPENT 👇 »
- 1.5s → 6.5s : La question et les 3 cartes A / B / C apparaissent. Une barre chrono de 5 secondes défile en haut (« 5... 4... 3... 2... 1... ») pendant que le spectateur réfléchit.
- 6.5s → 9.5s : Les 2 mauvaises réponses s'assombrissent, la bonne réponse s'illumine en vert émeraude #22C55E avec coche animée + carte « Explication » qui monte en dessous.
- 9.5s → 11s : Bandeau CTA « Dis ton score en commentaire 👇 · Entraîne-toi sur Sphera Arena (gratuit) ».
```

---

### Template Série B — « Courbe de l'Oubli & Sciences Cognitives » *(Crédibilité + partages en Story)*
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Format 1080×1920 vertical]

Crée un template d'animation de graphe éditorial (12 secondes) avec champs éditables (Titre hook, Courbe rouge « Sans Sphera », Courbe verte « Avec Sphera », Stat clé finale) :
- 0s → 2.5s : Titre cinétique « POURQUOI TU OUBLIES 70 % DE TON COURS EN 24H. »
- 2.5s → 7.5s : Un graphique minimaliste (grille obsidienne) trace d'abord en rouge corail une courbe qui s'effondre (« Relecture passive : 20 % retenu à J+7 »), puis trace par-dessus une courbe en dents de scie vert émeraude qui reste au-dessus de 85 % (« Active Recall + Quiz + Podcast Sphera ») avec des points lumineux à J+1, J+3, J+7.
- 7.5s → 10s : Carte Papier Ivoire #F5F3EC contrastée : « 15 min/jour > 1 nuit blanche. »
- 10s → 12s : Logo Sphera v3.0 + « sphera.campussphere.app ».
```

---

### Template Série C — « Avant / Après Sphera » *(Split-Screen Morphing · 10s)*
```text
[COLLE LE BLOC SOCLE CI-DESSUS — Format 1080×1920 vertical]

Crée un template « Avant / Après » de 10 secondes avec champs éditables (Texte Avant, Texte Après, 3 bénéfices) :
- 0s → 3.5s (AVANT · Stress) : Pile chaotique de 12 rectangles de pages PDF grisées qui tremblent légèrement avec badges rouges « 84 pages », « WhatsApp », « Zéro corrigé », « 23h45 ».
- 3.5s → 5s (TRANSITION LASER) : Une ligne horizontale lumineuse vert émeraude #22C55E balaie l'écran de haut en bas, aspirant et rangeant les pages chaotiques.
- 5s → 8.5s (APRÈS · Matière 360°) : 3 cartes propres alignées s'ouvrent : « Fiche structurée », « Radar d'Examen 89 % », « Podcast audio hors-ligne ».
- 8.5s → 10s : Logo Sphera v3.0 + « Gratuit sur Android, iPhone & Web · sphera.campussphere.app ».
```

---

## BONUS — Prompts Motion Design Code pour **CampusSphere** (`campussphere.app`)

> **DA CampusSphere (à remplacer dans le Bloc Socle ci-dessus) :**
> - Accent principal : **Orange CampusSphere `#FF9800`** (et ambre lumineux `#FFB74D`), sur fond **Obsidienne `#090B0D`** + cartes **Papier Ivoire `#F5F3EC`**.
> - Logo : importe `apps/campus/public/cs-app-icon.png` via le bouton « Importer mon logo PNG ».
> - Rappel stratégique : les **4 capsules CampusSphere** (`CS 01` à `CS 04`) sont déjà codées et prêtes à exporter dans l'onglet **🟠 CampusSphere** de [motion-studio/index.html](file:///C:/Users/lione/CampusSphere-V1-Complete-main/marketing-assets/motion-studio/index.html) !

### Prompt CS-1 — « De 12 Groupes WhatsApp à 1 Seul Campus » (`14s` · `9:16` ou `16:9`)
```text
[COLLE LE BLOC SOCLE EN REMPLAÇANT LA COULEUR D'ACCENT #22C55E PAR ORANGE #FF9800 ET LE NOM PAR CAMPUSSPHERE]

SCÉNARIO MOTION DESIGN (14 secondes) :
- 0s → 3.5s : 6 notifications WhatsApp chaotiques poppent à l'écran (« PDF introuvable », « Qui a l'annale ? », « C'est quand le CC ? ») puis s'aspirent dans un flash orange #FF9800.
- 3.5s → 7.5s : Interface « L'Agora · CampusSphere » : Bibliothèque de cours triée par filière + carte « Upload de cours → +5 pts d'Impact » qui s'incrémente en direct.
- 7.5s → 11s : Interface « Les Sphères · Projets & Clubs » : mini tableau Kanban animé (À faire → En cours → Validé) + badge « Pont 1 clic vers Sphera IA ».
- 11s → 14s : Logo CampusSphere (CS orange) + « Ton campus, enfin organisé. » + CTA orange « campussphere.app ».
```

### Prompt CS-2 — « Score d'Impact & Entraide » (`10s` · `9:16`)
```text
[COLLE LE BLOC SOCLE AVEC ACCENT ORANGE #FF9800 POUR CAMPUSSPHERE]

SCÉNARIO MOTION DESIGN (10 secondes) :
- 0s → 3s : « SUR CAMPUSSPHERE, AIDER TA PROMO TE FAIT BRILLER. »
- 3s → 7.5s : Carte profil étudiant sombre : chaque partage de cours/annale déclenche un badge flottant « +5 IMPACT » qui fait monter la jauge de rang étudiant (0 → 45 → 120 pts) avec étoiles validées par les pairs.
- 7.5s → 10s : Logo CS + « Partage tes cours, révise avec Sphera IA » + « campussphere.app ».
```

