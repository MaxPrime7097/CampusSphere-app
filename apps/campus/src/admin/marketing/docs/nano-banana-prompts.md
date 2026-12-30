# Prompts Nano Banana (App Gemini) — Modèle Sur-Mesure App Mobile / EdTech (Sphera v3.0 + Arena v2)

> **Pourquoi cette version est bien meilleure pour Sphera v3.0 :**
> - Alignée à **100 % sur Sphera v3.0 & Sphera Arena v2** : positionnement **Compagnon d'Étude Proactif par Matière** (*Matières 360°*, *Radar d'Examen*, *Chat-First vocal*, *Défis 48 h · 60 Seconds of Fame* & *QR Code amphi*).
> - Seulement **2 images obligatoires** (`Image 1` = ta vraie capture Sphera v3.0, `Image 2` = ton logo `sphera-app-icon.png`). Les **Images 3 et 4 sont facultatives** : la direction artistique Sphera (*Dark Studio façon Linear / Spotify / Apple*) est intégrée directement dans les consignes.
> - **Mise en page adaptée à chaque format** : vraie composition **2 colonnes** pour les bannières `16:9` (LinkedIn / Product Hunt / YouTube), **zone QR code blanche réservée** sur le flyer campus, et **zone basse libre** pour le sticker lien en Story `9:16`.
> - **Protection stricte de l'interface** : Nano Banana garde tes vrais écrans Sphera nets sans réécrire les textes à l'intérieur.

---

## Checklist rapide des fichiers à joindre

### Image 2 (commune à TOUS les prompts — déjà prête)
- `apps/sphera/public/sphera-app-icon.png` *(logo anneau vert Sphera fond transparent)*.

### Image 1 (ta vraie capture Sphera v3.0 — à joindre en premier)
> **Astuce 2 min sur [shots.so](https://shots.so) (gratuit) :** glisse ta capture d'écran mobile (mode sombre) dans un cadre iPhone/Android moderne et exporte en **PNG fond transparent**.
> **4 captures v3.0 suffisent pour TOUS les prompts ci-dessous :**
> 1. **Matière 360° + Radar d'Examen** (score de préparation `0–100 %` + thèmes fréquents)
> 2. **Accueil Chat-First** (micro vocal + réponse contextuelle `@Matière`)
> 3. **Sphera Arena v2** (Défi `60 Seconds of Fame` / Podium ou Lobby QR Code)
> 4. **Podcast Audio écran verrouillé** (ou bloc Parrainage `+3`)

| # | Asset | Image 1 recommandée (v3.0) |
| :--- | :--- | :--- |
| **1** | Flyer Campus A5 (`4:5`) | Mockup smartphone (PNG transparent) de **Matière 360° + Radar d'Examen** |
| **2** | Story WhatsApp / TikTok / IG (`9:16`) | Mockup smartphone (PNG transparent) du **Chat-First vocal** ou du **Radar d'Examen** |
| **3** | Visuel Podcast Audio Taxi (`4:5`) | Capture **écran verrouillé Android** (lecteur Podcast Sphera) ou lecteur audio dans cadre smartphone |
| **4** | Visuel Parrainage `+3` (`1:1`) | Capture du bloc **« Invite un ami, gagnez +3 générations chacun »** (Paramètres → Usage & Quota) |
| **5** | Recrutement Campus Ambassadors (`4:5`) | Mockup smartphone de **Matière 360°** ou de **Sphera Arena v2** |
| **6A** | Bannière LinkedIn / Startup Cameroun (`16:9` FR) | `apps/sphera/public/sphera_preview.png` *(ou nouvelle capture desktop Matière 360° split-screen sur `shots.so`)* |
| **6B** | Bannière Product Hunt / International (`16:9` EN) | `apps/sphera/public/sphera_preview.png` *(ou capture desktop Matière 360° + mobile côte à côte sur `shots.so`)* |
| **7** | Couverture Carrousel IG / LinkedIn (`4:5`) | Mockup smartphone de **Matière 360° (Cours + Annales + Radar)** |
| **8** | Miniature YouTube / TikTok (`16:9` ou `9:16`) | Mockup smartphone en gros plan du **Radar d'Examen + Score de préparation** |
| **9** | Visuel Spécial **Sphera Arena v2** (`4:5`) | Mockup smartphone ou PC de **Sphera Arena v2** (Défi `60 Seconds of Fame` ou Lobby QR Code amphi) |

### Images 3 et 4 *(facultatives)*
- Si tu veux guider l'ambiance en plus : joins 1 ou 2 visuels dark-mode épurés (ex. nos maquettes dans `marketing-assets/`, ou recherche Pinterest/Dribbble : `mobile app promo poster dark mode`, `Linear launch banner dark`, `Spotify dark campaign`).
- Si tu n'en joins pas : **supprime simplement la ligne `Images 3 et 4`** avant d'envoyer dans Gemini.

---

## PROMPT 1 — Flyer Campus A5 / Affiche Amphi (Portrait 4:5 · avec zone QR)

> **Fichiers joints :** `Image 1` (mockup Matière 360° + Radar d'Examen Sphera v3.0) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]
> *Après génération : colle ton QR code (`https://sphera.campussphere.app/download?ref=FLYER_CAMPUS&utm_source=campus`) dans le carré blanc en bas à droite via Canva.*

```text
BRIEF VISUEL SPHERA
Produit : Sphera v3.0, compagnon d'étude IA proactif par matière sur mobile (croise cours & anciennes épreuves, Radar d'Examen, fiches, quiz, dictée vocale, podcasts hors-ligne et défis Arena)
Type : Flyer / Affiche campus imprimable & partageable
Public cible : Étudiants d'universités, grandes écoles, BTS et lycéens (Cameroun & Afrique francophone)
Objectif unique : Faire scanner le QR code ou aller télécharger l'app sur sphera.campussphere.app/download
Textes exacts à afficher (sans aucune faute ni ajout) :
- Badge haut : « v3.0 · GRATUIT »
- Titre exact : « SACHE CE QUI TOMBE À L'EXAMEN. »
- Sous-titre exact : « Sphera croise tes cours et anciennes épreuves : Radar d'Examen, Fiches, Quiz, Voix & Podcasts hors-ligne. »
- Infos pratiques (petit, discret) : « 10 générations offertes / semaine • Android, iPhone & Web • Hors-ligne »
- Appel à l'action (bouton) : « Télécharge sur sphera.campussphere.app »
- Libellé sous la zone QR : « SCANNE TON QR ICI »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone profond #0D0E10 avec fine grille architecturale très discrète
- Couleur secondaire (30 %) : surfaces gris anthracite #16181C avec fines bordures subtiles
- Couleur d'accent (10 %) : vert émeraude #22C55E (halo radial doux derrière le visuel produit + bouton CTA)
- Typographie : linéale moderne — Plus Jakarta Sans (Bold) pour le titre, Inter pour les textes
- Format : portrait 4:5

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (capture/mockup de l'app Sphera v3.0) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (APP MOBILE / EDTECH)
Crée une affiche produit moderne, épurée et haut de gamme (esthétique studio sombre façon Apple / Linear / Spotify Dark).
Un seul message clair : tout doit guider le regard vers le visuel produit et l'appel à l'action.

1. Visuel principal (Image 1) :
Utilise UNIQUEMENT l'Image 1 comme visuel central, en grand, parfaitement nette et à l'identique. Ne redessine pas, ne floute pas et ne réécris pas les textes à l'intérieur de l'écran. Si le fond est transparent, garde-le transparent et ajoute un léger halo lumineux vert #22C55E derrière l'appareil. N'ajoute aucun autre téléphone, ordinateur, main, personnage ou objet autour. Ne laisse jamais le visuel chevaucher un texte.

2. Logo (Image 2) :
Place le logo en haut à gauche (~14 à 18 % de largeur) accompagné du nom « Sphera » et du petit badge « v3.0 · GRATUIT », avec marge de sécurité, sans cercle ni fond ajouté, sans modifier le logo.

3. Composition & Zone QR Code :
- Haut : Logo + Titre massif très lisible + Sous-titre aéré.
- Centre : Visuel principal (Image 1) bien mis en valeur avec de l'air autour.
- Bas gauche : Bouton d'appel à l'action vert #22C55E avec texte noir très contrasté + infos pratiques discrètes.
- Bas droite : Laisse un carré blanc pur aux coins arrondis avec une fine bordure vert #22C55E, totalement VIDE à l'intérieur (prêt à recevoir un QR code), avec le petit texte « SCANNE TON QR ICI » dessous.

4. Références (si Images 3–4 jointes) :
Inspire-toi uniquement de la qualité de lumière, de l'équilibre des marges et de l'ambiance générale. Ne reprends aucun texte, logo, couleur, objet ni composition à l'identique.

5. Règles strictes :
- Aucun texte inventé, aucune faute d'orthographe, aucun élément décoratif cliché.
- Priorité absolue : 1) lisibilité parfaite des textes, 2) intégrité 100 % du logo et de la capture Image 1, 3) sobriété premium.
```

---

## PROMPT 2 — Statut WhatsApp & Story TikTok / Instagram (Vertical 9:16 · zone sticker libre)

> **Fichiers joints :** `Image 1` (mockup Chat-First vocal ou Radar d'Examen Sphera v3.0) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Sphera v3.0, compagnon d'étude IA mobile qui connaît toute ta matière, croise cours & anciennes épreuves et te coache même à la voix
Type : Story mobile (Statut WhatsApp, Instagram Story, TikTok)
Public cible : Étudiants sur mobile en période de CC et Session Normale (SN)
Objectif unique : Faire cliquer sur le lien en bas de la story pour tester ou télécharger Sphera
Textes exacts à afficher (sans aucune faute ni ajout) :
- Badge haut : « SPHERA v3.0 · GRATUIT »
- Titre exact : « TON COMPAGNON IA PAR MATIÈRE. »
- Sous-titre exact : « Parle-lui à la voix ou importe tes cours & annales : Radar d'Examen, Fiches, Quiz et Podcasts hors-ligne. »
- Infos pratiques (petit, discret) : « 10 générations / semaine + 3 bonus offertes • Android & iPhone »
- Appel à l'action (bouton) : « Essayer sur sphera.campussphere.app »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone profond #0D0E10 avec halo radial vert très subtil en haut
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E (sur « PAR MATIÈRE. » et sur le bouton CTA)
- Typographie : linéale moderne — Plus Jakarta Sans (Bold) pour le titre, Inter pour les textes
- Format : vertical 9:16

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (mockup smartphone Sphera v3.0) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (STORY MOBILE 9:16)
Crée un visuel vertical 9:16 ultra-lisible sur petit écran, moderne et épuré (style studio sombre tech).

1. Visuel principal (Image 1) :
Utilise UNIQUEMENT l'Image 1 au centre, grande et parfaitement nette, sans redessiner ni déformer l'interface à l'intérieur de l'écran. Garde le fond transparent avec un léger halo vert #22C55E derrière le smartphone. Aucun autre objet, main ou personnage ajouté.

2. Logo (Image 2) :
Place le logo en haut centré ou haut gauche (~16 % de largeur) avec le badge « SPHERA v3.0 · GRATUIT », sans modification ni fond ajouté.

3. Zone de sécurité mobile (TRÈS IMPORTANT) :
- Laisse les 10 % tout en haut propres (zone d'interface Instagram/WhatsApp).
- Laisse les **15 % tout en bas totalement libres et sobres** (zone réservée pour poser un sticker lien en story).
- Ordre de lecture : Logo → Titre très grand → Image 1 → Sous-titre → Bouton CTA vert #22C55E + infos pratiques → Zone basse libre.

4. Règles strictes :
- Uniquement mes textes exacts, zéro faute, zéro décor superflu.
- Si Images 3–4 jointes : inspiration d'ambiance uniquement, ne rien copier.
- Priorité : 1) lisibilité immédiate sur smartphone, 2) intégrité 100 % du logo et de l'Image 1, 3) design épuré.
```

---

## PROMPT 3 — Visuel « Podcast Audio dans le Taxi » (Portrait 4:5)

> **Fichiers joints :** `Image 1` (capture écran verrouillé lecteur Podcast Sphera ou lecteur audio en cadre smartphone) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Mode Podcast Audio de Sphera transformant un cours en dialogue audio clair écoutable écran verrouillé et hors-ligne
Type : Post informatif réseaux sociaux (Instagram, Facebook, LinkedIn, WhatsApp)
Public cible : Étudiants qui veulent rentabiliser leurs trajets quotidiens sans consommer de data
Objectif unique : Télécharger l'app Sphera pour écouter ses cours en audio
Textes exacts à afficher (sans aucune faute ni ajout) :
- Titre exact : « ÉCOUTE TES COURS DANS LE TAXI. »
- Sous-titre exact : « Sphera transforme tes chapitres en podcasts audio clairs, écran verrouillé et hors-ligne. »
- Infos pratiques (petit, discret) : « Contrôles écran verrouillé • Export MP3 • Gratuit Android & iPhone »
- Appel à l'action (bouton) : « Télécharger sur sphera.campussphere.app/download »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone #0D0E10
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E
- Typographie : Plus Jakarta Sans (titres) et Inter (textes)
- Format : portrait 4:5

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (capture audio Sphera) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (POST PRODUIT 4:5)
Crée un visuel minimaliste façon campagne Spotify Dark / Apple : ambiance nocturne élégante, léger halo vert émeraude discret derrière l'Image 1, beaucoup d'espace négatif.

1. Visuel principal (Image 1) :
Utilise UNIQUEMENT l'Image 1 au centre sous le titre, nette et non modifiée, sans altérer aucun texte de l'écran. Aucun casque, aucune voiture, aucune main ni personnage ajouté.

2. Logo (Image 2) :
En haut à gauche (~16 % de largeur), tel quel, sans cercle ni fond ajouté.

3. Hiérarchie :
Logo → Titre massif blanc (avec « DANS LE TAXI. » en vert #22C55E) → Image 1 → Sous-titre clair → Infos pratiques discrètes → Bouton CTA vert #22C55E texte noir.

4. Règles strictes :
Uniquement les textes fournis, zéro faute, zéro icône ou décor ajouté. Si Images 3–4 jointes, ambiance uniquement.
```

---

## PROMPT 4 — Visuel Parrainage « +3 Générations Bonus » (Carré 1:1)

> **Fichiers joints :** `Image 1` (capture du bloc Parrainage dans Paramètres → Usage & Quota) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Parrainage étudiant Sphera (+3 générations IA bonus permanentes pour le parrain et le filleul dès le 1er cours généré)
Type : Visuel promotionnel communauté (Instagram, WhatsApp, groupe Facebook)
Public cible : Étudiants utilisant Sphera et leurs camarades de promo
Objectif unique : Inciter les étudiants à partager leur lien personnel depuis le menu profil Sphera
Textes exacts à afficher (sans aucune faute ni ajout) :
- Titre exact : « INVITE 1 AMI. GAGNEZ +3 GÉNÉRATIONS CHACUN. »
- Sous-titre exact : « Bonus permanent crédité automatiquement dès que ton camarade génère son premier cours. »
- Infos pratiques (petit, discret) : « Jusqu'à +15 générations bonus / mois • En plus des 10 générations hebdomadaires »
- Appel à l'action (bouton) : « Partage ton lien depuis Sphera »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone #0D0E10
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E (sur « +3 GÉNÉRATIONS » et bouton CTA)
- Typographie : Plus Jakarta Sans (titres) et Inter (textes)
- Format : carré 1:1

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (capture bloc parrainage Sphera) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (CARRÉ 1:1)
Crée un visuel carré 1:1 propre, lumineux par contraste (texte blanc et accent vert #22C55E sur fond noir carbone #0D0E10), avec fine grille architecturale en fond.

1. Visuel principal (Image 1) :
Place UNIQUEMENT l'Image 1 au centre sous le titre, nette et identique, avec une ombre portée douce et un subtil halo vert #22C55E. Ne réécris pas les textes de la capture. N'ajoute aucun cadeau 3D, confettis ou personnage.

2. Logo (Image 2) :
En haut à gauche (~15 % de largeur), intact, sans fond ajouté.

3. Hiérarchie :
Logo → Titre grand et impactant → Image 1 → Sous-titre → Infos pratiques en petit → Bouton CTA vert #22C55E texte noir.

4. Règles strictes :
Uniquement mes textes exacts, zéro faute, zéro ajout. Si Images 3–4 jointes, ambiance uniquement.
```

---

## PROMPT 5 — Recrutement Programme Campus Ambassadors (Portrait 4:5)

> **Fichiers joints :** `Image 1` (mockup Matière 360° ou Sphera Arena v2) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Programme officiel Campus Ambassadors de Sphera by CampusSphere (Cameroun & Afrique francophone)
Type : Affiche de recrutement étudiant
Public cible : Étudiants dynamiques, délégués de classe, présidents de clubs et créateurs de contenu campus
Objectif unique : Postuler pour devenir Campus Ambassador Sphera
Textes exacts à afficher (sans aucune faute ni ajout) :
- Badge haut : « PROGRAMME OFFICIEL »
- Titre exact : « DEVIENS CAMPUS AMBASSADOR SPHERA. »
- Sous-titre exact : « Aide ta promo à réussir ses examens et représente Sphera dans ton université. »
- Infos pratiques (petit, discret) : « Lien personnalisé • Générations bonus • Accès anticipé • Badge officiel »
- Appel à l'action (bouton) : « Postule sur contact@campussphere.app »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone #0D0E10
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E
- Typographie : Plus Jakarta Sans (titres) et Inter (textes)
- Format : portrait 4:5

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (mockup Sphera) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (RECRUTEMENT 4:5)
Crée une affiche de recrutement moderne, sélective et aspirante (esthétique tech dark studio).

1. Visuel principal (Image 1) :
Utilise UNIQUEMENT l'Image 1 au centre sous le titre, nette et intacte, sans redessiner l'écran ni ajouter de personnages ou d'icônes autour.

2. Logo (Image 2) :
En haut à gauche (~16 % de largeur) avec le badge « PROGRAMME OFFICIEL », sans modification.

3. Hiérarchie :
Logo + Badge → Titre fort (avec « CAMPUS AMBASSADOR » en vert #22C55E) → Image 1 → Sous-titre → Infos pratiques discrètes → Bouton CTA vert #22C55E texte noir.

4. Règles strictes :
Uniquement mes textes exacts, zéro faute, zéro ajout. Si Images 3–4 jointes, ambiance uniquement.
```

---

## PROMPT 6A — Bannière Lancement LinkedIn / X / Startup Cameroun (Paysage 16:9 · 2 colonnes · FR)

> **Fichiers joints :** `Image 1` (`apps/sphera/public/sphera_preview.png` ou nouvelle capture Matière 360° split-screen sur `shots.so`) + `Image 2` (`apps/sphera/public/sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Sphera v3.0 by CampusSphere, premier compagnon d'étude IA proactif par matière sur mobile (Matières 360°, Radar d'Examen, Chat vocal, Podcasts hors-ligne et Sphera Arena v2)
Type : Bannière de lancement produit (LinkedIn, X, Startup Cameroun)
Public cible : Étudiants, fondateurs, écosystème tech africain et médias EdTech
Objectif unique : Faire tester la démo sans compte sur sphera.campussphere.app/demo
Textes exacts à afficher (sans aucune faute ni ajout) :
- Badge haut : « Sphera by CampusSphere · v3.0 »
- Titre exact : « L'IA qui connaît toute ta matière. Jusqu'au jour de l'examen. »
- Sous-titre exact : « Matières 360° · Radar d'Examen · Chat vocal · Corrigés d'annales · Podcasts hors-ligne · Arena 48h »
- Infos pratiques (petit, discret) : « Android, iPhone & Web • 10 générations gratuites / semaine »
- Appel à l'action (bouton) : « Tester la démo : sphera.campussphere.app/demo »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone #0D0E10 avec fine grille tech discrète
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E
- Typographie : Plus Jakarta Sans (titres) et Inter (textes)
- Format : paysage 16:9

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (capture interface Sphera v3.0) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (BANNIÈRE 16:9 — 2 COLONNES)
Crée une bannière de lancement SaaS haut de gamme en **composition 2 colonnes équilibrées** (style Linear / Vercel / Apple Keynote) :

- **Colonne gauche (48 % de largeur, alignée à gauche) :**
  1. En haut : Logo (Image 2, petit et net, sans cercle) + badge « Sphera by CampusSphere · v3.0 ».
  2. Titre grand et percutant : « L'IA qui connaît toute ta matière. » en blanc, puis « Jusqu'au jour de l'examen. » en vert #22C55E.
  3. Sous-titre sobre en gris clair.
  4. Bouton CTA vert #22C55E texte noir très lisible + infos pratiques discrètes juste en dessous.

- **Colonne droite (52 % de largeur) :**
  Place UNIQUEMENT l'Image 1 flottante avec coins légèrement arrondis, ombre portée réaliste et discret halo vert #22C55E derrière. Ne recadre pas brutalement, ne redessine pas et ne déforme aucun texte de l'Image 1. Aucun autre objet ni main ajouté.

- Règles strictes :
  Uniquement mes textes exacts, zéro faute, beaucoup de respiration autour des deux colonnes. Si Images 3–4 jointes, ambiance uniquement.
```

---

## PROMPT 6B — Bannière Lancement Product Hunt / International (Paysage 16:9 · 2 colonnes · EN)

> **Fichiers joints :** `Image 1` (`apps/sphera/public/sphera_preview.png` ou capture desktop Matière 360° + mobile sur `shots.so`) + `Image 2` (`apps/sphera/public/sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Sphera v3.0 by CampusSphere, proactive subject-level AI study companion with 360° Subjects, Exam Radar, voice agentic chat, offline audio podcasts & 48h Arena challenges
Type : Product Hunt & international launch hero banner
Public cible : University students, EdTech makers, and Product Hunt early adopters worldwide
Objectif unique : Drive clicks to the zero-signup interactive demo at sphera.campussphere.app/demo
Textes exacts à afficher (sans aucune faute ni ajout) :
- Badge haut : « Sphera by CampusSphere · v3.0 »
- Titre exact : « Beyond NotebookLM. An AI coach for your entire subject. »
- Sous-titre exact : « 360° Subjects · Exam Radar · Voice Agentic Chat · Past-Exam Solutions · Offline Podcasts · Arena 48h »
- Infos pratiques (petit, discret) : « Android, iPhone & Web • 10 free generations / week • Zero-login sharing »
- Appel à l'action (bouton) : « Try live demo: sphera.campussphere.app/demo »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : carbon black #0D0E10 with subtle architectural grid
- Couleur secondaire (30 %) : charcoal #16181C
- Couleur d'accent (10 %) : emerald green #22C55E
- Typographie : Plus Jakarta Sans (headings) and Inter (body)
- Format : landscape 16:9

FICHIERS JOINTS (dans cet ordre)
Image 1 = MAIN VISUAL (Sphera v3.0 app UI screenshot) — use strictly as-is
Image 2 = SPHERA LOGO (transparent background) — use strictly as-is
Images 3 & 4 (optional) = MOOD / LIGHTING REFERENCES ONLY

CONSIGNES SPHERA (PRODUCT HUNT 16:9 — 2 COLUMNS)
Create a crisp, Silicon Valley-grade 16:9 launch banner using a **clean 2-column split layout** (Linear / Vercel / Raycast dark studio aesthetic):

- **Left column (48% width, left-aligned):**
  1. Top: Logo (Image 2, crisp, no added circle/box) + badge « Sphera by CampusSphere · v3.0 ».
  2. Bold headline: « Beyond NotebookLM. » in white + « An AI coach for your entire subject. » in emerald #22C55E.
  3. Clean light-gray subtitle.
  4. High-contrast emerald #22C55E CTA pill button with black text + subtle practical info underneath.

- **Right column (52% width):**
  Display ONLY Image 1 floating cleanly with subtle rounded corners, soft drop shadow, and gentle emerald #22C55E ambient backlight. Do NOT redraw, blur, or rewrite any text inside Image 1. No extra people, hands, or props.

- Strict rules:
  Use ONLY the exact English copy above with zero typos and generous breathing room. If Images 3–4 are attached, draw mood/lighting inspiration only.
```

---

## PROMPT 7 — Couverture Carrousel Instagram / LinkedIn / TikTok (Portrait 4:5)

> **Fichiers joints :** `Image 1` (mockup Matière 360° + Radar d'Examen Sphera v3.0) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Carrousel éducatif Sphera v3.0 montrant pourquoi organiser ses cours et annales par Matière 360° fait réviser 3 fois plus vite que les résumés PDF isolés
Type : Couverture de carrousel informatif
Public cible : Étudiants sur Instagram, LinkedIn et TikTok qui préparent leurs examens (CC, SN, partiels)
Objectif unique : Donner envie de glisser vers la slide 2 et découvrir Sphera v3.0
Textes exacts à afficher (sans aucune faute ni ajout) :
- Badge haut : « MÉTHODE EXAMEN · v3.0 »
- Titre exact : « POURQUOI RÉVISER PAR MATIÈRE CHANGE TOUT. »
- Sous-titre exact : « Croise tes cours et anciennes épreuves pour repérer exactement ce qui tombe. »
- Infos pratiques (petit, discret) : « Radar d'Examen • Active Recall • Glisse pour lire → »
- Appel à l'action (bouton) : « Découvrir sphera.campussphere.app »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone #0D0E10
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E
- Typographie : Plus Jakarta Sans (titres) et Inter (textes)
- Format : portrait 4:5

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (mockup Sphera v3.0) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (COUVERTURE CARROUSEL 4:5)
Crée une couverture de carrousel éditoriale ultra-propre et aérée (style tech/éducation premium sur fond sombre).

1. Visuel principal (Image 1) :
Place UNIQUEMENT l'Image 1 sous le titre, nette et intacte, avec un subtil halo vert #22C55E derrière. Ne redessine pas l'écran et n'ajoute aucun autre objet ni personnage.

2. Logo (Image 2) :
En haut à gauche (~15 % de largeur) avec le badge « MÉTHODE EXAMEN · v3.0 », sans modification.

3. Hiérarchie :
Logo + Badge → Titre très grand (« PAR MATIÈRE CHANGE TOUT. » en vert #22C55E) → Image 1 → Sous-titre → Infos pratiques avec la flèche « → » bien visible → Bouton CTA vert #22C55E texte noir.

4. Règles strictes :
Uniquement mes textes exacts, zéro faute, zéro ajout. Si Images 3–4 jointes, ambiance uniquement.
```

---

## PROMPT 8 — Miniature Vidéo YouTube / Couverture TikTok & Reels (Paysage 16:9 · 2 colonnes)

> **Fichiers joints :** `Image 1` (mockup smartphone gros plan Radar d'Examen + Score de préparation Sphera v3.0) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]
> *Pour une couverture TikTok/Reels verticale, change simplement `Format : paysage 16:9` en `Format : portrait 9:16` et la composition passe en vertical.*

```text
BRIEF VISUEL SPHERA
Produit : Vidéo démo Sphera v3.0 montrant le Radar d'Examen qui croise les cours et anciennes épreuves pour repérer ce qui tombe à l'examen
Type : Miniature vidéo à fort taux de clic (YouTube / TikTok / Reels)
Public cible : Étudiants qui cherchent à cibler ce qui tombe vraiment à la Session Normale / aux partiels
Objectif unique : Faire cliquer sur la vidéo démo
Textes exacts à afficher (sans aucune faute ni ajout) :
- Titre exact : « CE QUI TOMBE À L'EXAMEN ! »
- Sous-titre exact : « Le Radar d'Examen de Sphera v3.0 croise tes cours et annales. »
- Infos pratiques (petit, discret) : « Matière 360° • Voix • Annales • Podcasts »
- Appel à l'action (bouton) : « 100 % GRATUIT · SPHERA v3.0 »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone #0D0E10
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E (très contrasté sur « À L'EXAMEN ! » et le badge CTA)
- Typographie : Plus Jakarta Sans (ExtraBold) pour le titre, Inter pour les textes
- Format : paysage 16:9

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (mockup smartphone Sphera v3.0) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (MINIATURE VIDÉO 16:9)
Crée une miniature vidéo ultra-percutante, lisible même en tout petit sur un fil mobile :

- **Gauche (55 %) :** Logo (Image 2) en haut à gauche + Titre GÉANT en 3 lignes courtes à très fort contraste blanc + vert #22C55E + sous-titre court + badge vert #22C55E « 100 % GRATUIT · SPHERA v3.0 ».
- **Droite (45 %) :** UNIQUEMENT l'Image 1 en grand, légèrement inclinée pour le dynamisme, avec un halo vert #22C55E net derrière. Ne modifie pas l'intérieur de l'écran. Aucun visage choqué, aucune flèche rouge criarde, aucun objet ajouté.

- Règles strictes :
  Uniquement mes textes exacts, zéro faute, contraste maximal. Si Images 3–4 jointes, ambiance uniquement.
```

---

## PROMPT 9 — Visuel Spécial « Sphera Arena v2 » (Défis 48 h · 60 Seconds of Fame & Live QR Code · Portrait 4:5)

> **Fichiers joints :** `Image 1` (mockup smartphone ou PC de **Sphera Arena v2** : Défi `60 Seconds of Fame`, Podium ou Lobby QR Code) + `Image 2` (`sphera-app-icon.png`) [+ `Images 3–4` optionnelles]

```text
BRIEF VISUEL SPHERA
Produit : Sphera Arena v2, mode quiz compétitif intégré à Sphera proposant des Défis Asynchrones 48 h sur WhatsApp (60 Seconds of Fame, Survie 3 Vies) et des Lives synchrones en amphi avec QR Code et Lo-Fi
Type : Visuel événementiel / viralité campus (groupes de promo WhatsApp, clubs, BDE, Instagram, Statut)
Public cible : Étudiants, délégués de classe et groupes d'études voulant se défier sur leur cours avant la SN / les partiels
Objectif unique : Rejoindre un défi 60s sans compte ou lancer une partie sur Sphera Arena v2
Textes exacts à afficher (sans aucune faute ni ajout) :
- Badge haut : « SPHERA ARENA v2 · DÉFI 48H »
- Titre exact : « 60 SECONDES POUR BATTRE TA PROMO. »
- Sous-titre exact : « Lance un défi WhatsApp 48 h ou un Live amphi par QR Code depuis tes cours — puis comprends tes erreurs en 1 clic. »
- Infos pratiques (petit, discret) : « Sans compte pour jouer • 60s of Fame & Survie 3 Vies • 100 % gratuit »
- Appel à l'action (bouton) : « Relever le défi : sphera.campussphere.app/sphera-live »

Direction artistique & Palette (règle 60-30-10) :
- Couleur principale (60 %) : noir carbone #0D0E10 avec grille subtile et halo vert énergique
- Couleur secondaire (30 %) : gris anthracite #16181C
- Couleur d'accent (10 %) : vert émeraude #22C55E
- Typographie : Plus Jakarta Sans (Bold) pour le titre, Inter pour les textes
- Format : portrait 4:5

FICHIERS JOINTS (dans cet ordre)
Image 1 = VISUEL PRINCIPAL (mockup Sphera Arena v2) — à utiliser tel quel
Image 2 = LOGO SPHERA (fond transparent) — à utiliser tel quel
Images 3 et 4 (optionnelles) = RÉFÉRENCES D'AMBIANCE UNIQUEMENT

CONSIGNES SPHERA (SPHERA ARENA v2 · 4:5)
Crée un visuel dynamique et énergique tout en restant propre et moderne (esthétique studio sombre tech, zéro surcharge).

1. Visuel principal (Image 1) :
Place UNIQUEMENT l'Image 1 en grand au centre sous le titre, intacte et parfaitement lisible, avec un halo vert #22C55E lumineux derrière. Ne redessine pas l'écran et n'ajoute aucun trophée 3D, confettis ni personnage.

2. Logo (Image 2) :
En haut à gauche (~16 % de largeur) + badge « SPHERA ARENA v2 · DÉFI 48H », intact.

3. Hiérarchie :
Logo + Badge → Titre puissant (« BATTRE TA PROMO. » en vert #22C55E) → Image 1 → Sous-titre → Infos pratiques discrètes → Bouton CTA vert #22C55E texte noir.

4. Règles strictes :
Uniquement mes textes exacts, zéro faute, zéro ajout. Si Images 3–4 jointes, ambiance uniquement.
```
