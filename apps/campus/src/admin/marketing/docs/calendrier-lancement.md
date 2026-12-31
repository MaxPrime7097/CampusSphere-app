# Calendrier de Lancement Fixe — Sphera v3.0 & Arena v2 (30 Décembre → 19 Janvier)

> **Comment utiliser ce calendrier (règle anti-dispersion) :**
> 1. **Ne lis pas tout d'un coup.** Chaque matin, ouvre **UNIQUEMENT la fiche du jour** et coche les cases de haut en bas.
> 2. **Respecte le budget temps** indiqué : quand la dernière case du jour est cochée, **tu fermes et tu fais autre chose** (fêtes ou tes révisions de SN).
> 3. **Ta Session Normale du 19 janvier est un avantage caché, pas un obstacle :** dès le **11 janvier**, tu passes en **« Mode Dogfooding » (≤ 20 min/jour)** — tu révises TES propres matières dans Sphera v3.0 et tu partages tes propres fiches `/s/...` et défis `60s` dans ta promo. Zéro travail en double, et tous les campus camerounais sont exactement dans le même pic de stress pré-SN !

---

## Vue d'ensemble des 3 Blocs

| Bloc | Dates | Rythme / jour | Mission unique |
| :--- | :--- | :---: | :--- |
| **BLOC 1 · Prépa Express (5 jours)** | **Mer 30 Déc → Dim 3 Janv** | `30 min – 1h30` | Mettre v3.0 en prod, préparer les visuels/défis, briefer les premiers relais *(réveillon 31 déc & 1er janv protégés)* |
| **BLOC 2 · Semaine de Lancement (7 jours)** | **Lun 4 Janv → Dim 10 Janv** | `1h30 – 2h` | Lancer à la rentrée : 20 proches → Délégués → Vague Créateurs → Double Coup Arena v2 → LinkedIn/X/Presse → Premiers Ambassadeurs |
| **BLOC 3 · Mode Dogfooding Pré-SN (9 jours)** | **Lun 11 Janv → Mar 19 Janv** | `15 – 20 min` *(0 min le 19)* | Tu révises **ta propre SN** sur Sphera v3.0 et tu partages tes vraies fiches/défis pendant que tes Ambassadeurs & Gemini tournent |

---

## Ton Carnet d'Adresses & Codes Tracking (à créer le 31 Déc dans `/admin/ambassadors`)

| Code `?ref=` | Lien prêt à copier | Pour qui ? |
| :--- | :--- | :--- |
| `MAX_DM` | `https://sphera.campussphere.app/download?ref=MAX_DM&utm_source=whatsapp&utm_campaign=jan2027` | Tes 20 proches / camarades (J1 rentrée) |
| `CREA_1` | `https://sphera.campussphere.app/download?ref=CREA_1&utm_source=tiktok&utm_campaign=jan2027` | Ton amie créatrice IA/Tech *(renomme avec son prénom)* |
| `DELEGUES` | `https://sphera.campussphere.app/download?ref=DELEGUES&utm_source=whatsapp&utm_campaign=jan2027` | Les délégués de classe / promos |
| `ARENA_48H` | `https://sphera.campussphere.app/download?ref=ARENA_48H&utm_source=arena&utm_campaign=jan2027` | Fin des Défis 48 h `60 Seconds of Fame` & Live |
| `FOUNDER_LI` | `https://sphera.campussphere.app/download?ref=FOUNDER_LI&utm_source=linkedin&utm_campaign=jan2027` | Post LinkedIn + Médias Tech Cameroun/Afrique |
| `X_LAUNCH` | `https://sphera.campussphere.app/download?ref=X_LAUNCH&utm_source=x&utm_campaign=jan2027` | Thread Fondateur épinglé X Premium |

---

# BLOC 1 — 5 JOURS DE PRÉPARATION EXPRESS (30 Déc → 3 Janv)

> **Rappel :** Il reste **5 jours** avant la rentrée du 4 janvier. On coupe tout le superflu : tu ne fais que les briques qui rendent la semaine du 4 janvier **100 % fluide**.

---

### Mercredi 30 Décembre — **Mise en Prod v3.0 & Sécurisation Code**
- **Budget temps :** `1h30`
- **Objectif unique du jour :** Sphera v3.0 + Arena v2 + le site public (avec l'article #17) sont en ligne et l'APK Android v3.0 est prêt sur `/download`.
- **Fichier à ouvrir :** `marketing-assets/sphera-ai-operating-system.md` (sections A1 & A2)

**Checklist du jour :**
- [ ] **09h30** — Pousser le commit local `d058e69` (`git push origin sphera/ai-infrastructure`), merger `sphera/ai-infrastructure` → `main` et vérifier que le déploiement prod (API + site Sphera) est vert.
- [ ] **10h00** — Récupérer le nouvel **APK Android v3.0** sur CircleCI, l'uploader sur Supabase Storage et vérifier que le bouton `/download` télécharge bien la v3.0.
- [ ] **10h20** — Tester **1 flux complet en prod** sur ton propre téléphone : créer 1 Matière → ajouter 1 cours + 1 annale → ouvrir le Radar d'Examen → lancer 1 Défi 48 h Arena sur un navigateur privé sans compte.
- [ ] **10h40** — *(Mois gratuit Cursor/Grok)* Créer `.cursor/BUGBOT.md` (copié depuis `sphera-ai-operating-system.md` §A1) et lancer en arrière-plan **Cloud Agent #1 (GLM-5 sur les 2 modes d'annales)** + **Cloud Agent #4 (Garde-fous coûts Q&A + Polly)**. *(Tu ne restes pas devant : ils bossent seuls !)*

---

### Jeudi 31 Décembre — **Recherches Automatisées & Codes Tracking** *(Matin seulement — Réveillon 100 % libre !)*
- **Budget temps :** `45 min` *(matin uniquement)*
- **Objectif unique du jour :** Avoir tes listes exactes de personnes/groupes à contacter et tes 6 codes `?ref=` prêts dans l'admin.
- **Fichier à ouvrir :** `marketing-assets/sphera-ai-operating-system.md` (sections A3 & B3)

**Checklist du jour :**
- [ ] **09h30** — Ouvrir `campussphere.app/admin/ambassadors` et créer les **6 codes `?ref=`** du tableau ci-dessus (`MAX_DM`, `CREA_1`, `DELEGUES`, `ARENA_48H`, `FOUNDER_LI`, `X_LAUNCH`) + copier les 6 liens dans un bloc-notes sur ton téléphone.
- [ ] **09h45** — Lancer sur **Grok** (`grok.com`, mode DeepSearch) les **3 prompts §A3** (Verbatims étudiants, 30 créateurs Afrique francophone, Failles concurrents) et exporter les 3 résultats en `.md`.
- [ ] **10h00** — Lancer sur **Gemini** (mode Deep Research) les **2 prompts §B3** prioritaires : **#1 Annuaire Terrain Cameroun** (associations, groupes FB/WA, emails médias) et **#2 Calendrier Examens Jan→Juil 2027**.
- [ ] **10h15** — **Stop travail.** Profite de ton 31 décembre !

---

### Vendredi 1er Janvier — **Pilote Automatique Gemini & Teaser Bonne Année** *(Journée détente)*
- **Budget temps :** `40 min` *(quand tu es posé le soir)*
- **Objectif unique du jour :** Monter une fois pour toute ton cerveau permanent Google AI Pro + poser le 1er teaser sur ton Statut WhatsApp.
- **Fichier à ouvrir :** `marketing-assets/sphera-ai-operating-system.md` (sections B1 & B2)

**Checklist du jour :**
- [ ] **18h00** — Créer ton carnet **NotebookLM Pro** `Sphera HQ — Stratégie & Croissance` et y glisser : la Bible Équipe, `SPHERA_PREMIUM_STRATEGY.md`, `sphera-launch-kit.md`, ce calendrier, et tes rapports DeepSearch/Deep Research exportés hier.
- [ ] **18h15** — Créer tes **3 Gems prioritaires** (`#1 Marketing`, `#3 Analyste Growth`, `#5 Défis Arena & Fiches`) sur `gemini.google.com/gems/create` *(tu créeras #2 et #4 plus tard au besoin)*.
- [ ] **18h25** — Envoyer dans Gemini les **4 Tâches Planifiées** les plus utiles (`#1 Lundi 08h`, `#2 Mercredi 12h`, `#3 Vendredi 18h`, `#4 Dimanche 19h`). Elles tourneront toutes seules même pendant ta SN !
- [ ] **18h35** — Poster **1 Statut WhatsApp** ultra-léger *(zéro vente agressive)* :
  > *« Bonne année 2027 la team 🔥 Cette année zéro nuit blanche pour la SN : j'ai fini de construire Sphera v3.0 (ça croise tes cours + anciennes épreuves pour te dire ce qui tombe). Je lâche le lien lundi à la rentrée 👀 »*

---

### Samedi 2 Janvier — **Usine Visuels & Vidéo Démo 20s**
- **Budget temps :** `1h30`
- **Objectif unique du jour :** Avoir tes visuels v3.0 propres + 1 vraie vidéo démo écran de 20 secondes prête à poster toute la semaine.
- **Fichiers à ouvrir :** `marketing-assets/nano-banana-prompts.md` + `marketing-assets/sphera-ai-operating-system.md` (§A4)

**Checklist du jour :**
- [ ] **10h00** — Faire **4 captures propres** sur ton téléphone (mode sombre v3.0) et les passer dans [shots.so](https://shots.so) en PNG fond transparent :
  1. **Matière 360° + Radar d'Examen**
  2. **Chat-First vocal**
  3. **Sphera Arena v2 (`60 Seconds of Fame` / Podium)**
  4. **Podcast Audio écran verrouillé** (ou bloc Parrainage `+3`)
- [ ] **10h25** — Générer **3 visuels clés** dans Gemini (Nano Banana) depuis `nano-banana-prompts.md` :
  - **Prompt 2** (Story WhatsApp/TikTok `9:16`)
  - **Prompt 6A** (Bannière LinkedIn/X `16:9`)
  - **Prompt 9** (Visuel **Sphera Arena v2 · 60 Seconds of Fame** `4:5`)
- [ ] **10h50** — Lancer sur **Grok Imagine Video** les **8 B-rolls marqués ⭐** dans `sphera-ai-operating-system.md` §A4 (`#1, #5, #6, #9, #13, #16, #17, #18`) et les enregistrer dans Google Drive `Sphera-Media-Bank/`.
- [ ] **11h10** — Enregistrer sur ton téléphone **1 vidéo démo écran brute de 20 secondes** (Script #2 *Radar d'Examen* ou Script #1 *Défi 60s* dans `sphera-launch-kit.md`) + montage rapide sur **CapCut** (ajoute 3s de B-roll `#1` au début + sous-titres auto).
- [ ] **11h25** — Merger les PRs propres des Cloud Agents `#1` et `#4` vérifiées par Bugbot.

---

### Dimanche 3 Janvier — **Munitions de Rentrée & Briefing Relais**
- **Budget temps :** `1h00`
- **Objectif unique du jour :** Tous tes liens, fiches, défis et premiers contacts sont armés pour déclencher dès lundi matin sans improviser.
- **Fichier à ouvrir :** `marketing-assets/sphera-launch-kit.md`

**Checklist du jour :**
- [ ] **16h00** — Créer la **Chaîne WhatsApp Officielle `Sphera Révisions`** (photo : `sphera-app-icon.png`, bio courte + lien `/download`).
- [ ] **16h10** — Pré-générer dans Sphera **3 Fiches « Cheval de Troie »** (sur des matières populaires / tes propres matières de SN) et activer le **partage public `/s/...`** sur chacune.
- [ ] **16h25** — Pré-générer dans **Sphera Arena v2** **3 Défis Asynchrones 48 h (`60 Seconds of Fame`)** prêts à être lancés en 1 clic cette semaine (0 crédit depuis tes cours).
- [ ] **16h40** — **QUI CONTACTER AUJOURD'HUI :**
  - Envoyer un message vocal ou WhatsApp sympa à **ton amie créatrice IA/Tech** : lui proposer le **Mercredi 6 Janvier à 19h30** pour sa vidéo, avec son lien `?ref=CREA_1` + les 2 angles v3.0 (*Radar d'Examen* & *Défi 60s*).
  - Envoyer un petit DM à **2–3 amis proches influents/dynamiques** pour leur demander s'ils peuvent tester lundi et partager un défi dans leur groupe mardi.
- [ ] **16h55** — Préparer ta liste de **20 prénoms** sur WhatsApp (camarades, amis, connaissances étudiants) à qui tu écris demain matin.

---

# BLOC 2 — SEMAINE DE LANCEMENT RENTRÉE (4 Janv → 10 Janv)

> **Créneaux en or au Cameroun :** **12h30–13h30** (pause amphi) et **19h30–21h30** (retour maison / pic WhatsApp & TikTok). Ne poste pas à 15h00 dans le vide !

---

### Lundi 4 Janvier (J1 · Rentrée) — **Crash-Test Privé 1-to-1**
- **Budget temps :** `1h30`
- **Objectif unique du jour :** **15 inscrits** et **10 utilisateurs activés** (`>= 1` cours généré) + 0 bug bloquant.
- **Qui contacter :** **20 proches / camarades étudiants** en DM WhatsApp individuel (jamais en broadcast froid !).
- **Fichier à ouvrir :** `marketing-assets/sphera-launch-kit.md` (§5 Messages WhatsApp)

**Checklist du jour :**
- [ ] **12h30** — Envoyer **10 messages DM personnalisés** (lien `?ref=MAX_DM`) : *« Bonne rentrée [Prénom] ! J'ai fini Sphera v3.0 pour la SN. Teste avec 1 PDF ou photo de ton cours et dis-moi cash ce qui cloche ou ce que t'aimes 🙏 »*.
- [ ] **18h30** — Envoyer les **10 autres DM** + poster ta **Story Nano Banana (Prompt 2)** en Statut WhatsApp.
- [ ] **20h30** — Ouvrir le panel `campussphere.app/admin` : vérifier les inscrits/activés, corriger immédiatement tout mini-bug remonté et noter chaque remarque brute dans ton Google Doc **`Journal Feedback`**.

---

### Mardi 5 Janvier (J2) — **Délégués « Héros de Promo » & Groupes WhatsApp / FB**
- **Budget temps :** `1h30`
- **Objectif unique du jour :** **+25 nouveaux inscrits** grâce aux fiches `/s/...` et défis `60s` sans compte.
- **Qui contacter :** **5 délégués de classe / responsables de filière** + **5 groupes étudiants WhatsApp / Facebook** (issu de ton Deep Research #1).
- **Fichier à ouvrir :** `marketing-assets/sphera-launch-kit.md` (§5) + Gem #5

**Checklist du jour :**
- [ ] **12h30** — Contacter **5 délégués** en DM *(approche 100 % service, zéro pub)* : propose-leur de leur envoyer gratuitement la fiche + quiz `/s/...` + le Défi 60s de leur prochain cours difficile pour aider leur promo (lien `?ref=DELEGUES`).
- [ ] **19h30** — Déposer tes **3 Fiches `/s/...`** + **1 Défi 48 h `60 Seconds of Fame`** dans **5 groupes WhatsApp / Facebook** étudiants pertinents *(1 message utile par groupe, jamais de spam)*.
- [ ] **20h30** — Répondre gentiment à chaque personne qui demande *« c'est quoi l'app ? »* dans les groupes avec le lien `/download`.

---

### Mercredi 6 Janvier (J3) — **VAGUE CRÉATEURS (TikTok / Reels / Statuts WhatsApp)**
- **Budget temps :** `1h30`
- **Objectif unique du jour :** **+40 inscrits** en 24h via la synchro vidéo créateurs + ta propre démo 20s.
- **Qui contacter :** **Ton amie créatrice IA/Tech** + **2–3 amis/créateurs** briefés dimanche.
- **Fichier à ouvrir :** `marketing-assets/sphera-launch-kit.md` (§3 Scripts TikTok) + Gem #4 (réponses commentaires)

**Checklist du jour :**
- [ ] **12h00** — Confirmer en 1 message avec ton amie créatrice qu'elle publie ce soir entre **19h00 et 20h00** avec son lien `?ref=CREA_1` en bio / commentaire épinglé.
- [ ] **19h15** — Publier **ta vidéo démo 20s** (montée samedi) sur **TikTok, Instagram Reels, Statut WhatsApp et ta Chaîne WhatsApp**.
- [ ] **19h30 → 21h30** — **Règle d'or algorithme :** rester connecté et répondre en **< 5 minutes** à 100 % des commentaires sous la vidéo de ton amie et la tienne (*« Dispo Android & iPhone ? »*, *« C'est gratuit ? »*).
- [ ] **21h30** — Consulter dans `campussphere.app/admin/ambassadors` combien d'inscrits son code `CREA_1` a générés et lui envoyer la capture pour la remercier !

---

### Jeudi 7 Janvier (J4) — **DOUBLE COUP SPHERA ARENA v2 & Feedback 48h**
- **Budget temps :** `1h30`
- **Objectif unique du jour :** **>= 30 joueurs** sur le Défi Arena + **5 vrais retours utilisateurs** pour ton Journal Feedback.
- **Qui contacter :** **Ta Chaîne WhatsApp + tes groupes de promo** (Défi Arena) + **10 inscrits des J1–J2** en DM (Feedback).
- **Fichier à ouvrir :** Gem #5 (texte annonce Défi) + Visuel Nano Banana **Prompt 9**

**Checklist du jour :**
- [ ] **12h30** — Lancer le **Défi Asynchrone 48 h (`60 Seconds of Fame`)** sur un thème universel/promo (ex. *Culture G / Droit / Algo / Info*) avec **lot 2 000 FCFA de data** pour le #1 du podium — poster le visuel Prompt 9 + lien sans compte dans Statut, Chaîne WhatsApp et 3 groupes.
- [ ] **17h00** — Envoyer **10 courts DM Feedback** aux premiers inscrits de lundi/mardi : *« Salut ! T'as pu tester Sphera depuis lundi ? Qu'est-ce qui t'a le plus aidé ou bloqué ? »* → copier les réponses dans `Journal Feedback`.
- [ ] **20h30** — *(Optionnel si tu as 20 min d'énergie)* Animer **1 mini-Live Synchrone de 15 min** (QR Code / code 6 lettres + Lo-Fi) pour booster l'ambiance, puis poster la capture du podium en Statut WhatsApp !

---

### Vendredi 8 Janvier (J5) — **ANNONCE FONDATEUR (LinkedIn + Thread X Premium + Presse Afrique)**
- **Budget temps :** `1h30`
- **Objectif unique du jour :** Visibilité écosystème Tech Cameroun / Afrique francophone + premiers relais presse/LinkedIn.
- **Qui contacter :** **5 rédactions / plateformes africaines** (Startup Cameroun, Digital Business Africa, TechCabal, Disrupt Africa, Agence Ecofin — emails de ton Deep Research #1).
- **Fichiers à ouvrir :** `marketing-assets/sphera-launch-kit.md` (§4 LinkedIn + §6 Presse) + `marketing-assets/sphera-ai-operating-system.md` (§A5 Thread X)

**Checklist du jour :**
- [ ] **09h00** — Publier ton **Post Fondateur LinkedIn** (avec la bannière **Prompt 6A** ou ta vidéo démo 20s) + mettre le lien `/demo` et `?ref=FOUNDER_LI` dans le 1er commentaire.
- [ ] **09h30** — Publier et **épingler** ton **Thread Fondateur X Premium** (4 tweets copiés depuis `sphera-ai-operating-system.md` §A5, vidéo 20s sur Tweet 1, lien `?ref=X_LAUNCH`).
- [ ] **13h00** — Envoyer **5 emails personnalisés** aux médias/plateformes tech camerounais et africains (objet + corps dans `sphera-launch-kit.md` §6).
- [ ] **19h30** — Répondre à tous les commentaires LinkedIn & X (les 2 premières heures + le soir comptent double).

---

### Samedi 9 Janvier (J6) — **Recrutement des Premiers Campus Ambassadors**
- **Budget temps :** `1h00`
- **Objectif unique du jour :** Signer **3 à 5 Campus Ambassadors** motivés qui pousseront Sphera pendant TA semaine de révision pré-SN !
- **Qui contacter :** Les **5 à 10 meilleurs utilisateurs / parrains** visibles dans ton panel admin + les délégués réceptifs de mardi.
- **Fichier à ouvrir :** `campussphere.app/admin/ambassadors` + Gem #4

**Checklist du jour :**
- [ ] **11h00** — Ouvrir `campussphere.app/admin` : repérer tes **5–10 utilisateurs les plus actifs** (ceux qui ont généré >= 2 cours ou déjà invité 1 ami) + proclamer le gagnant du **Défi Arena 48 h** lancé jeudi (envoi des 2 000 FCFA data + capture podium en Statut !).
- [ ] **11h20** — Contacter ces **5–10 top utilisateurs** en DM WhatsApp : leur proposer de devenir **Campus Ambassador officiel Sphera** dans leur fac/école (lien personnalisé `?ref=PRENOM`, badge officiel, générations bonus, accès anticipé).
- [ ] **11h45** — Créer un **petit groupe WhatsApp `Sphera Ambassadors · Cameroun`** avec ceux qui disent oui + partager les articles `#17` (*Sphera v3.0 & Arena v2*) et `#14` (*Réviser au Cameroun*) sur ta Chaîne WhatsApp.

---

### Dimanche 10 Janvier (J7) — **Bilan Semaine 1 & Passage en « Mode Dogfooding Pré-SN »**
- **Budget temps :** `45 min`
- **Objectif unique du jour :** Savoir quel canal a le mieux marché, vérifier tes coûts IA, et verrouiller ton mode léger avant ta SN du 19 janv.
- **Fichier à ouvrir :** `campussphere.app/admin` + **Gem #3 (`Analyste Growth`)**

**Checklist du jour :**
- [ ] **19h00** — Relever tes vrais chiffres de la semaine dans l'admin (`Visiteurs`, `Inscrits`, `Activés`, `Partages /s/...`, `Défis Arena`, `Parrainages +3`, `Coût Bedrock + Polly`) et tout coller dans **Gem #3**.
- [ ] **19h20** — Noter les **2 seules priorités** de la semaine suivante (ne touche à rien d'autre !).
- [ ] **19h30** — Vérifier la date exacte de fin de ton **mois gratuit X/Grok/Cursor** et mettre une alarme téléphone à **J-3** pour le check-out propre (télécharger B-rolls, exporter rapports, couper le renouvellement auto).

---

# BLOC 3 — MODE « DOGFOODING PRÉ-SN » (11 Janv → 19 Janv)

> **Règle d'or de cette semaine :** Ta **Session Normale du 19 janvier passe AVANT TOUT**.
> Tu ne fais **PLUS** de grosses sessions marketing (max **15–20 min/jour** le soir). À la place, tu révises **TES propres matières dans Sphera v3.0** et tu transformes tes propres révisions en contenu authentique pour ta promo — pendant que tes **3–5 Ambassadeurs** et tes **Tâches Planifiées Gemini** font tourner la machine !

| Jour | Budget Marketing | Tes révisions SN (sur Sphera v3.0) | Micro-action Growth (15–20 min max) |
| :--- | :---: | :--- | :--- |
| **Lun 11 Janv** | `15 min` | Crée tes propres **Matières 360°** SN + importe tes cours & annales | Partage **1 vraie fiche `/s/...`** d'une de tes matières dans le groupe WhatsApp de ta promo *(« J'ai résumé le chapitre X pour la SN, cadeau sans compte »)*. |
| **Mar 12 Janv** | `15 min` | Révise avec le **Radar d'Examen** + écoute 1 **Podcast** dans le taxi | Envoie un message de motivation + 1 modèle de Défi 60s dans ton groupe **Ambassadeurs** (ils relaient dans leurs facs !). |
| **Mer 13 Janv** | `20 min` | Session révision SN normale | Soumets Sphera (lien `/demo` + bannière **Prompt 6B**) sur **2 annuaires gratuits** en 15 min : **Uneed** + **There's An AI For That** *(tu gardes Product Hunt pour après ta SN, fin janvier, pour avoir 100 % d'énergie !)*. |
| **Jeu 14 Janv** | `15 min` | Révise tes points faibles via le Chat 360° | Lance **1 Défi 48 h `60 Seconds of Fame`** tiré d'une de **tes propres matières de SN** dans ta promo + Chaîne WhatsApp *(tu révises tes questions en même temps !)*. |
| **Ven 15 Janv** | `15 min` | Annales en mode Rapide/Complet sur Sphera | Poste **1 mini-capture authentique** en Statut WhatsApp de ton propre Score de Préparation / Radar d'Examen (*« J-4 avant ma SN, je teste mon propre outil en vrai 😅 »*) + check rapide coût Bedrock/Polly dans l'admin. |
| **Sam 16 Janv** | `15 min` | Révisions intensives SN | Proclame le gagnant du Défi 48 h + félicite tes Ambassadeurs en DM pour leurs inscrits de la semaine. |
| **Dim 17 Janv** | `20 min` | Révisions ciblées sur tes 2 matières clés | Bilan express 15 min dans **Gem #3** + vérifier ton **Check-out Grok/Cursor** si ton mois gratuit approche de J-3. |
| **Lun 18 Janv** | `0 min` | Révisions légères + fiches rapides + arrêt à 18h | **Zéro marketing.** Prépare ta carte d'étudiant, tes stylos et dors **8 heures**. |
| **Mar 19 Janv** | **`0 min`** | **🔥 SESSION NORMALE (SN) — BONNE CHANCE !** | **100 % focus sur tes épreuves.** Tes Tâches Planifiées Gemini et tes Ambassadeurs tournent en autonomie. |

---

## Et juste après tes examens (à partir du 25–28 Janvier) ?
Une fois la Session Normale terminée et la tête libre :
1. **Product Hunt Launch (EN)** en 1 journée dédiée avec tes vrais chiffres de janvier + bannière **Prompt 6B** + teaser **Google Flow/Veo** !
2. **Décision Monétisation (Packs Mobile Money `500 / 1 500 / 4 000 FCFA`)** uniquement si tes chiffres admin de janvier valident les 3 signaux de `SPHERA_PREMIUM_STRATEGY.md` v4.2.
