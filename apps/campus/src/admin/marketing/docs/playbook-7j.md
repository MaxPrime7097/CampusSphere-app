# Plan d'Attaque Lancement — Sphera v3.0 & Arena v2 (Semaine 1 : 0 → 100 Étudiants Actifs)

> **Complément direct de [sphera-launch-kit.md](file:///C:/Users/lione/.gemini/antigravity-cli/brain/c946ee7d-0ce3-4a00-a69b-6efe1f12886f/sphera-launch-kit.md)** (qui contient déjà tous les scripts prêts à copier-coller).
> Ici, on passe en **mode exécution pure** : quoi faire exactement, dans quel ordre, à quelle heure et comment mesurer ce qui marche dans `campussphere.app/admin/ambassadors`.

---

## 1. Objectifs Chiffrés de la Semaine 1 (Funnel North Star)

Ne cours pas après les « vues » ni les « likes ». La seule métrique qui compte en Semaine 1, c'est **l'étudiant activé** (= quelqu'un qui a importé un vrai cours ou une photo de cahier et généré au moins 1 fiche/quiz/corrigé).

| Étape du funnel | Cible Semaine 1 | Où la suivre | Seuil d'alerte (si en dessous → action) |
| :--- | :---: | :--- | :--- |
| **Visiteurs uniques** (`/`, `/demo`, `/download`, `/s/...`) | **600 – 1 000** | Analytics / Admin | Pas assez de distribution → doubler J2 & J3 |
| **Inscriptions créées** (`/register`) | **120 – 180** | Admin Acquisition | Conversion < 12 % → tester les liens `/s/...` et `/demo` au lieu de `/` |
| **Étudiants activés** *(≥ 1 vrai cours généré)* | **60 – 100** | Admin Acquisition | Activation < 45 % des inscrits → contacter 5 non-activés en DM (voir §5) |
| **Fiches partagées** *(liens `/s/...` ou `/a/...`)* | **25 – 40** | Admin / DB | Boucle virale faible → rappeler l'astuce partage sans compte dans les vidéos |
| **Parrainages réussis** *(+3 générations débloquées)* | **15 – 25** | Admin Ambassadors | Peu de parrainages → mettre en avant le bouton *Inviter un ami +3* dès le 1er quiz fini |

---

## 2. Préparation J-0 *(45 minutes chrono, AVANT d'envoyer un seul message)*

Fais ces **4 tâches dans cet ordre** avant d'annoncer quoi que ce soit :

1. **Vérifier que la prod est bien à jour (`main` + APK v3.0 + Arena v2)**
   - S'assurer que le dernier code (`v3.0.0` + `Sphera Arena v2`) est déployé sur `sphera.campussphere.app`.
   - Tester 1 fois sur ton téléphone :
     - Ouverture d'un **Défi 48 h (`60 Seconds of Fame`)** en navigation privée + écran Bilan des erreurs → inscription.
     - Ouverture d'un lien `/s/...` sans compte + aperçu WhatsApp + création d'une **Matière 360°** avec Radar d'Examen.
     - Téléchargement de l'APK sur `/download` et inscription `?ref=TEST`.
2. **Créer 6 codes tracking propres dans `campussphere.app/admin/ambassadors`**
   - `MAX_DM` *(tes contacts directs & WhatsApp perso)*
   - `GROUPES_WA` *(tes partages de fiches `/s/...` & défis 48 h dans les groupes de promo)*
   - `DELEGUES` *(les délégués de classe / associations)*
   - `LINKEDIN` *(ton post fondateur)*
   - `ARENA_48H` *(les défis asynchrones 48 h & soirée Live du J4)*
   - `[PRENOM_AMIE]` + `[PRENOM_AMI_2]` *(1 code nominatif par ami/créateur influent)*
3. **Pré-générer tes 2 munitions virales en or massif**
   - **3 Défis Asynchrones 48 h (`60 Seconds of Fame`)** *(ton arme virale #1 !)* : 1 en Droit/Éco, 1 en Info/Sciences, 1 en Culture G Concours/BTS → copie les 3 liens directs WhatsApp.
   - **3 Fiches / Annales « Cheval de Troie » (`/s/...`, `/a/...`)** sur les mêmes filières + 1 Matière 360° remplie (2 cours + 1 annale) pour montrer le **Radar d'Examen** en vidéo.
4. **Tourner UNE vidéo démo courte (20 secondes, 9:16)**
   - Montre le **Radar d'Examen** (Matière 360° : 2 cours + 1 annale → *« Tombé 2× aux annales »*) OU la **Dictée vocale** sur l'accueil Chat-First → génération en 1 clic. Ajoute les sous-titres sur **CapCut** (5 min).

---

## 3. Calendrier Chirurgical : Jour 1 → Jour 7

> **Créneaux de pic au Cameroun / Afrique francophone (WAT / UTC+1) :**
> - Midi : **12h30 – 13h45** *(pause amphi / taxi)*
> - Soir : **19h30 – 22h00** *(pic absolu sur WhatsApp, TikTok & Facebook)*

### Jour 1 — Crash-Test Cercle Proche *(Objectif : 15 inscrits · 10 cours générés)*
- **Action (18h–21h) :** Envoie un message WhatsApp **1-to-1** (jamais un message transféré !) à **20 amis/camarades étudiants** avec ton lien `?ref=MAX_DM`.
- **Demande précise :** *« Teste-moi ça sur UN vrai cours à toi ce soir (une photo de cahier ou un PDF) et dis-moi honnêtement ce qui t'a plu ou bloqué. »*
- **But caché :** Débusquer le moindre bug terrain avant les gros volumes + générer tes 10 premiers vrais comptes actifs.

### Jour 2 — Opération « Cheval de Troie » WhatsApp & Groupes Facebook *(Objectif : +25 inscrits)*
- **Action midi (12h30) :** Contacte **5 délégués de promo / responsables de clubs** (Douala, Yaoundé I/II, IUC, IUT, Dschang, Buea) avec le *Message B* du [Launch Kit](file:///C:/Users/lione/.gemini/antigravity-cli/brain/c946ee7d-0ce3-4a00-a69b-6efe1f12886f/sphera-launch-kit.md#L115-L123) : propose de **leur préparer gratuitement** la fiche + quiz de leur prochain CC.
- **Action soir (20h00) :** Poste tes **3 Fiches Cheval de Troie** dans **5 groupes WhatsApp / Facebook étudiants** ciblés en utilisant le *Message A* du kit (*« J'ai résumé ce chapitre + un quiz, accessible sans créer de compte »*).
- **Bonus SEO/Social :** Partage l'article `#14` (*Réussir ses examens au Cameroun*) dans 2–3 groupes Facebook Bac / BTS / Concours Cameroun (sa couverture custom s'affiche automatiquement en grand !).

### Jour 3 — Vague Créateurs & Amis Influents *(Objectif : +35 à 50 inscrits)*
- **Action matin (10h00) :** Envoie le *Message de briefing* du kit avec leurs **liens personnels trackés** à ton amie créatrice et à 2–3 amis influents. Donne-leur 1 script simple (le *Script 1 — Photo de cahier* ou *Script 2 — PDF WhatsApp*).
- **Action soir (19h30–21h30) :** Synchronise leurs publications (TikTok + Reels + Statut WhatsApp) le **même soir** pour créer un effet « je vois Sphera partout ».
- **Critique :** Reste connecté pendant 2 heures pour répondre à **chaque commentaire** sous leurs vidéos (ex. *« Oui ça marche sur iPhone aussi depuis Safari, clique le lien en bio ! »*). Ça double littéralement les clics.

### Jour 4 — Double Coup « Sphera Arena v2 » : Défi 48 h WhatsApp + Live 20h30 *(Objectif : viralité maximale)*
- **Midi (12h30) — Défi Asynchrone 48 h (`60 Seconds of Fame`) :** lance 1 défi ouvert 48 h dans 5 groupes WhatsApp + Statuts + chez tes créateurs (*« Qui bat mon score en 60s avant samedi 20h ? Sans compte, 2 000 FCFA de data pour le #1 🔥 »*). Zéro contrainte d'horaire : les étudiants jouent toute l'après-midi et cliquent sur *« Comprendre mes erreurs avec Sphera »* à la fin !
- **Soir (20h30) — Live Synchrone (15 min) :** mode *Clash Classique* ou *Survie 3 Vies* avec musique Lo-Fi, podium théâtral et **QR Code** partagé en statut.
- **À la fin du podium :** capture du classement + message dans les groupes annonçant le prochain défi dimanche.

### Jour 5 — Annonce Fondateur (LinkedIn + Médias Tech Africains) *(Objectif : crédibilité, partenaires & backlinks)*
- **Action matin (09h00 WAT) :** Publie le *Post Fondateur LinkedIn* du [Launch Kit](file:///C:/Users/lione/.gemini/antigravity-cli/brain/c946ee7d-0ce3-4a00-a69b-6efe1f12886f/sphera-launch-kit.md#L147-L178) avec ta vidéo démo 20s (ou 1 carrousel 4 slides de tes visuels Shots.so).
- **Action midi (13h00) :** Envoie le *Pitch Email Médias Tech* du kit (personnalisé avec 1 ligne par média) aux **5 médias prioritaires** du §4 ci-dessous.
- **Action soir (20h00) :** Partage l'article `#15` (*Réviser avec son téléphone hors-ligne*) en Statut WhatsApp + LinkedIn commentaire.

### Jour 6 — Conversion Top Utilisateurs → Premiers Campus Ambassadors *(Objectif : 3 à 5 ambassadeurs actifs)*
- Ouvre `campussphere.app/admin/ambassadors`.
- Repère les **5 à 10 étudiants qui ont le plus généré de cours ou déjà parrainé au moins 1 ami**.
- Envoie-leur le *Message C (Recrutement Ambassadeur)* du kit en DM WhatsApp/email.
- **Défi simple pour eux :** *« Amène 10 étudiants actifs de ta fac cette semaine → tu débloques ton pack bonus partiels + statut ambassadeur officiel. »*

### Jour 7 — Bilan Chiffré & Décision Vague 2 *(30 minutes d'analyse froide)*
- Regarde tes 4 chiffres dans l'admin :
  1. **Quel canal a ramené le plus d'inscrits activés ?** (WhatsApp fiches vs Créateurs TikTok vs Sphera Live vs LinkedIn) → **Double la mise uniquement sur le canal #1 en Semaine 2.**
  2. **Qu'ont dit les utilisateurs en feedback ?** → Note les 2 frictions principales (max 2) pour un mini-patch rapide lundi matin.
  3. **Si activation > 40 % :** Lance la vague **Plateformes & Annuaires** (ci-dessous) en Semaine 2–3 !

---

## 4. Plateformes de Lancement & Médias *(Classés par ROI réel — zéro site mort)*

### A. Afrique & Cameroun *(Priorité Semaine 1–2 — ton vrai public cible)*

| Plateforme / Média | Pourquoi ça vaut le coup | Action exacte |
| :--- | :--- | :--- |
| **Startup Cameroun** (`startupcameroon.cm`) | Visibilité directe écosystème Douala/Yaoundé + étudiants tech | Soumission profil startup + email pitch fondateur |
| **Digital Business Africa** (`digitalbusiness.africa`) | Très lu au Cameroun & Afrique Centrale, relaie volontiers les innovations EdTech locales | Email pitch + lien `/demo` + 2 captures |
| **Agence Ecofin** (`agenceecofin.com` — rubrique Tech) | Forte autorité SEO francophone & crédibilité partenaires/écoles | Email court axé *IA mobile + hors-ligne pour étudiants* |
| **TechCabal** & **Disrupt Africa** | Référence pan-africaine anglophone/bilingue (utile aussi pour Buea/Bamenda & diaspora) | Pitch EN court + chiffres Semaine 1 *(envoyer dès que tu dépasses 100 utilisateurs !)* |
| **Groupes Facebook Étudiants Cameroun** *(Bac, BTS/HND, Concours ENSP/IUT/ESSEC, Univ. Douala/Yaoundé)* | Trafic étudiant massif et gratuit, encore plus fort que LinkedIn pour les L1-L3 | Poster uniquement des **fiches/annales corrigées gratuites (`/s/...`)** + articles `#14` et `#15` |

### B. Plateformes « Product Hunt » & Annuaires IA *(Priorité Semaine 2–3 — backlinks SEO + trafic international)*

> [!TIP]
> Ne lance **pas** Product Hunt à froid le Jour 1. Fais d'abord **Uneed / Fazier / Annuaires IA** en Semaine 2 pour récolter des backlinks + tester ton messaging EN, puis lance **Product Hunt** un **mardi ou mercredi à 09h01 heure Cameroun (00h01 PST)** quand tu as déjà 30–50 vrais utilisateurs/amis prêts à upvoter et commenter ton lancement.

| Plateforme | Coût | Timing recommandé | Ce que ça t'apporte |
| :--- | :---: | :---: | :--- |
| **Uneed** (`uneed.best`) | Gratuit (file d'attente) | Semaine 2 | Meilleure alternative communautaire à Product Hunt, très bon taux de clics |
| **Fazier** (`fazier.com`) | Gratuit | Semaine 2 | Lancement rapide + badge + backlink dofollow |
| **There's An AI For That** (`theresanaiforthat.com`) | Payant/Gratuit selon slot | Semaine 2 | Plus gros trafic organique mondial pour les outils IA étudiants |
| **Futurepedia** (`futurepedia.io`) & **Toolify.ai** | Gratuit / Freemiun | Semaine 2 | Backlinks SEO forts + trafic continu d'étudiants internationaux |
| **BetaList** (`betalist.com`) | Gratuit (file) | Semaine 2 | Early adopters internationaux + retours UX |
| **Product Hunt** (`producthunt.com`) | Gratuit | **Semaine 3** *(Mardi 09h01 WAT)* | Crédibilité massive, badge *Featured*, pique de trafic international *(fiche déjà prête dans [sphera-launch-kit.md](file:///C:/Users/lione/.gemini/antigravity-cli/brain/c946ee7d-0ce3-4a00-a69b-6efe1f12886f/sphera-launch-kit.md#L214-L238))* |

---

## 5. Protocole « Feedback 48h » *(Le secret pour passer de 15 % à 45 % d'activation)*

48 heures après les premières inscriptions, envoie ces **2 messages ultra-courts** en DM à 10 utilisateurs (5 activés + 5 inscrits qui n'ont rien généré) :

**Aux 5 qui ONT généré un cours :**
```text
Salut [Prénom], c'est Max le créateur de Sphera 👋 Merci d'avoir testé l'app !
Petite question rapide : qu'est-ce que t'as trouvé le plus utile (fiche, quiz, audio, corrigé) — et quel seul truc tu changerais pour l'utiliser avant tes prochains CC ?
```

**Aux 5 inscrits qui N'ONT PAS encore généré de cours :**
```text
Salut [Prénom], c'est Max (créateur de Sphera) 👋 J'ai vu que tu t'es inscrit mais tu n'as pas encore testé de cours.
Par curiosité, t'as eu un bug, un truc pas clair ou juste pas encore eu le temps ? Dis-moi cash, ça m'aide énormément à améliorer l'app 🙏
```

---

## 6. Les 4 Règles d'Or Terrain (Anti-Flop & Anti-Ban)

1. **Jamais de lien nu « Télécharge mon app » dans un groupe WhatsApp de classe** → Toujours donner **d'abord** une vraie fiche ou un vrai corrigé ouvrable sans compte (`/s/...` ou `/a/...`). La valeur vend le produit.
2. **Ne jamais poster dans plus de 5–8 groupes WhatsApp par jour** depuis le même numéro avec le même texte → Adapte toujours le nom de la matière/filière (sinon WhatsApp peut restreindre ton compte).
3. **1 seul CTA par post/vidéo** : soit `/demo` (pour curieux froids), soit `/download?ref=...` (pour audience chaude Android/iPhone), soit `/s/...` (pour groupes d'étude). Jamais 3 liens différents dans le même message.
4. **Visuels prêts à générer** : si tu veux produire 3 visuels propres en 15 min avant J3, utilise les prompts déjà prêts dans `marketing-assets/` (1 flyer campus A5, 1 story WhatsApp 9:16, 1 bannière LinkedIn 16:9).
