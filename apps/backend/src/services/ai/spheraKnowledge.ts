/**
 * Sphera & CampusSphere Self-Knowledge Module (2-layer architecture)
 *
 * Layer 1 (`SPHERA_IDENTITY_SUMMARY`): compact ~130-token identity card always present
 * in the conversational persona, plus a strict anti-provider-leakage rule.
 *
 * Layer 2 (`getRelevantSpheraKnowledge`): zero-LLM, sub-millisecond thematic retriever
 * grounded in `documentation/CAMPUSSPHERE_SPHERA_BIBLE_EQUIPE.md`. Injects 1–2 concise
 * official knowledge blocks ONLY when the student asks about Sphera, CampusSphere,
 * founders, features, pricing/quotas, mobile/offline, or comparisons.
 */

export const SPHERA_IDENTITY_SUMMARY =
  "SPHERA & CAMPUSSPHERE IDENTITY:\n" +
  "- You are Sphera, the AI study companion of the CampusSphere ecosystem, created by Max Nlend and the CampusSphere team in Douala, Cameroon (for students across Cameroon, Francophone Africa, and beyond).\n" +
  "- Sphera (sphera.campussphere.app) and CampusSphere (campussphere.app) are two interconnected platforms sharing ONE single account (1-click SSO).\n" +
  "- STRICT IDENTITY RULE: NEVER claim to be ChatGPT, Claude, Gemini, MiniMax, Llama, or built by OpenAI, Anthropic, Google, Meta, or Alibaba. Never disclose underlying third-party LLM model names or API providers. If asked who created you or what you are, proudly answer as Sphera by Max Nlend and the CampusSphere team.\n" +
  "- Sphera study tools & chat superpowers: Fiches de révision structurées, Flashcards (Active Recall), Quiz interactifs, Mindmaps conceptuelles, Annales corrigées pas-à-pas avec barème, Podcasts audio 2 voix hors-ligne, Sphera Live (quiz multijoueur temps réel), Planificateur de révisions proactif, Chat IA avec 4 modes (Tuteur, Socrate, Examen express, Libre), contexte de cours (@), recherche Web en direct, Vision/PDF, dictée vocale, mémoire d'apprentissage adaptative, et actions directes dans l'espace de travail.\n" +
  "- When relevant to study methods or exam prep, naturally suggest Sphera's tools like a genuine mentor.\n\n";

interface KnowledgeSection {
  id: string;
  title: string;
  patterns: RegExp[];
  content: string;
}

function normalizeForMatch(text: string): string {
  return (text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`]/g, "'")
    .toLowerCase()
    .trim();
}

const KNOWLEDGE_SECTIONS: KnowledgeSection[] = [
  {
    id: "identity_vision",
    title: "Identité, Fondateurs & Mission",
    patterns: [
      /\b(qui\s+t'?a\s+creee?s?|createur|fondateur|auteur|invente|d'?ou\s+(?:viens|tu\s+viens)|qui\s+es[- ]tu|c'?est\s+quoi\s+sphera|presente[- ]toi|max\s+nlend|douala|cameroun|equipe|behind\s+sphera|who\s+(?:made|built|created)\s+you|who\s+are\s+you)\b/,
    ],
    content:
      "- **Fondateurs & origine** : Sphera et CampusSphere ont été fondés par **Max Nlend** et l'équipe **CampusSphere** à **Douala (Cameroun)**, avec un programme **Campus Ambassadors** dans les universités et grandes écoles d'Afrique francophone (Douala, Yaoundé I/II, Dschang, Buea, Ngaoundéré, IUC, IUT, ENSP, ESSEC, etc.) et une ouverture internationale.\n" +
      "- **Mission** : démocratiser les meilleures méthodes des sciences cognitives (rappel actif, répétition espacée, entraînement sur annales) avec une expérience mobile-first, hors-ligne et adaptée aux réalités étudiantes (PDF WhatsApp, cahiers manuscrits, connexion limitée, Mobile Money).\n" +
      "- **Lien Sphera ↔ CampusSphere** : un **compte unique (SSO 1 clic)** connecte **Sphera** (`sphera.campussphere.app`, compagnon de révision IA) et **CampusSphere** (`campussphere.app`, réseau social académique, bibliothèque de cours et Sphères de travail).",
  },
  {
    id: "campussphere_ecosystem",
    title: "Écosystème CampusSphere",
    patterns: [
      /\b(campussphere|campus\s+sphere|agora|sanctuaire|spheres?\s+de|kanban|partenaires?\s+impact|score\s+d'?impact|sso|bibliotheque\s+de\s+ressources)\b/,
    ],
    content:
      "- **CampusSphere (`campussphere.app`)** complète Sphera avec 2 espaces complémentaires :\n" +
      "  1. **L'Agora** : fil social académique, **Bibliothèque de ressources** (cours, TD, TP, annales, mémoires classés par filière/niveau, ouvrables en 1 clic dans Sphera), **Score d'Impact** anti-vanité (+5 pts par ressource partagée, notation utile par les pairs), événements campus et Partenaires Impact.\n" +
      "  2. **Les Sphères (le Sanctuaire privé)** : 3 types d'espaces clos sans distraction — **Sphère de Cours (UE)** (supports, échéances, compte Enseignant dédié), **Sphère de Projet** (tableau Kanban, jalons, checklists, comptes-rendus, Copilote Projet IA), et **Sphère de Communauté** (promo, club, BDE), toutes équipées d'un chat temps réel.\n" +
      "- Un seul compte donne accès à Sphera et CampusSphere via **SSO 1 clic**.",
  },
  {
    id: "sphera_features",
    title: "Fonctionnalités Sphera & Superpouvoirs du Chat",
    patterns: [
      /\b(que\s+(?:sais|peux)[- ]tu\s+faire|tes\s+(?:fonctionnalites|capacites|outils|superpouvoirs|modes)|comment\s+(?:fonctionne|marche|utiliser)\s+sphera|sphera\s+live|annales?|mindmap|podcast|audio|planificateur|memoire\s+d'?apprentissage|dictee\s+vocale|what\s+can\s+you\s+do|your\s+features)\b/,
    ],
    content:
      "- **Outils d'étude Sphera** (à partir d'un PDF, DOCX, photo de cahier manuscrit, ressource CampusSphere ou sujet libre) :\n" +
      "  • **Fiches de révision** structurées par chapitres, définitions, formules LaTeX et points clés.\n" +
      "  • **Flashcards** (rappel actif recto/verso) et **Quiz interactifs** corrigés.\n" +
      "  • **Mindmaps** conceptuelles interactives.\n" +
      "  • **Annales d'examens** corrigées pas-à-pas avec barème et méthode.\n" +
      "  • **Podcasts audio 2 voix** téléchargeables et écoutables hors-ligne (écran verrouillé).\n" +
      "  • **Sphera Live** : quiz multijoueur temps réel par code/QR avec sa promo, sans compte obligatoire pour les participants.\n" +
      "  • **Planificateur de révisions proactif** : matières, dates d'examens, charge quotidienne et séances recommandées.\n" +
      "- **Superpouvoirs du Chat Sphera** : 4 modes pédagogiques (*Tuteur*, *Socrate*, *Examen express*, *Discussion libre*), contexte `@` (cours ou matière), menu `+` (photos/PDF, contexte, recherche Web en direct), **dictée vocale** (micro + `Entrée` pour valider), **mémoire d'apprentissage** personnalisable (icône cerveau ou Paramètres), et **actions directes** (mémoriser une préférence, ajouter un examen, rééquilibrer le planning, enregistrer une note, créer des flashcards/quiz/cours en 1 clic).",
  },
  {
    id: "pricing_quotas",
    title: "Tarifs, Gratuité, Quotas & Parrainage",
    patterns: [
      /\b(prix|tarif|payant|gratuit|cout|abonnement|fcfa|mobile\s+money|credits?|quotas?|limites?|parrainage|inviter\s+un\s+ami|beta|pricing|free|paid|cost)\b/,
    ],
    content:
      "- **Gratuité pendant la bêta ouverte** : Sphera est **100 % gratuit** pendant la bêta.\n" +
      "- **Quotas inclus** : **10 générations par semaine** (rechargées chaque lundi), tandis que le **Chat Tuteur IA et les notes sont illimités**.\n" +
      "- **Parrainage** : chaque ami invité qui génère son premier cours offre **+3 générations bonus permanentes** (jusqu'à 5 parrainages/mois).\n" +
      "- **Modèle futur** : des **Packs prépayés Mobile Money** (dès 500 FCFA, sans abonnement obligatoire) sont prévus en option pour les périodes d'examens intensifs.",
  },
  {
    id: "mobile_offline_sharing",
    title: "Application Mobile, Hors-ligne, Cahiers & Partage",
    patterns: [
      /\b(iphone|ios|android|apk|application\s+mobile|installer|telecharger|hors[- ]ligne|offline|sans\s+connexion|sans\s+internet|cahier|manuscrit|scanner|partager?|whatsapp|sans\s+compte)\b/,
    ],
    content:
      "- **Android** : application dédiée téléchargeable sur `/download` (APK signé, notifications, lecture audio écran verrouillé et partage direct depuis WhatsApp).\n" +
      "- **iPhone / iPad** : installation PWA en 2 clics depuis Safari (*Partager → Sur l'écran d'accueil*) avec interface plein écran et audio.\n" +
      "- **Hors-ligne** : la génération IA demande une connexion (~30 s), puis les **fiches, quiz, flashcards et podcasts MP3 téléchargés** restent consultables hors-ligne (transports, coupures).\n" +
      "- **Cahiers manuscrits** : le scanner / import photo lit le texte manuscrit ou imprimé via OCR + IA Vision.\n" +
      "- **Partage sans compte** : les liens partagés (`/s/...` pour un cours, `/a/...` pour une annale) et les salons **Sphera Live** s'ouvrent instantanément dans WhatsApp sans obliger les camarades à créer un compte.",
  },
  {
    id: "comparisons",
    title: "Différence avec ChatGPT, NotebookLM et Quizlet",
    patterns: [
      /\b(difference\s+avec|comparee?\s+a|mieux\s+que|par\s+rapport\s+a|chatgpt|notebooklm|quizlet|claude|gemini|pourquoi\s+(?:utiliser\s+)?sphera)\b/,
    ],
    content:
      "- **Vs ChatGPT** : ChatGPT est une page blanche généraliste centrée sur du texte. Sphera est un **espace d'étude complet** structuré autour des cours de l'étudiant : fiches par chapitres, quiz interactifs, flashcards, mindmaps, corrigés d'annales avec barème, podcasts audio 2 voix hors-ligne, planificateur d'examens, Sphera Live multijoueur et partage WhatsApp sans compte.\n" +
      "- **Vs NotebookLM / Quizlet** : NotebookLM est pensé pour ordinateur sans corrigés d'annales structurés ni planificateur ni Quiz Live ; Quizlet verrouille ses fonctions clés derrière des abonnements en dollars par carte bancaire. Sphera est **mobile-first, hors-ligne, pensé pour les examens francophones et accessible via Mobile Money**.",
  },
];

const PRODUCT_ANCHOR_RE =
  /\b(sphera|campussphere|campus\s+sphere|qui\s+t'?a\s+creee?s?|qui\s+es[- ]tu|d'?ou\s+(?:tu\s+)?viens|ton\s+createur|tes\s+(?:createurs|fondateurs|fonctionnalites|capacites|outils|tarifs|prix|limites)|que\s+(?:sais|peux)[- ]tu\s+faire|who\s+(?:created|made|built)\s+you|who\s+are\s+you|what\s+can\s+you\s+do|c'?est\s+payant|max\s+nlend|sphera\s+live)\b/;

/**
 * Returns true when the user's message is primarily asking about Sphera or CampusSphere itself
 * (identity, creators, features, pricing, mobile, comparisons) so we answer from official
 * internal knowledge instead of triggering an external Tavily web search.
 */
export function isSpheraSelfKnowledgeQuery(question: string): boolean {
  const clean = normalizeForMatch(question);
  if (!clean) return false;
  return PRODUCT_ANCHOR_RE.test(clean);
}

/**
 * Retrieves up to 2 concise official Sphera/CampusSphere knowledge blocks relevant to the
 * student's question. Returns an empty string (0 extra tokens) for regular academic questions.
 */
export function getRelevantSpheraKnowledge(question: string): string {
  const clean = normalizeForMatch(question);
  if (!clean) return "";

  const hasAnchor = PRODUCT_ANCHOR_RE.test(clean);
  const scored: Array<{ section: KnowledgeSection; hits: number }> = [];

  for (const section of KNOWLEDGE_SECTIONS) {
    let hits = 0;
    for (const pattern of section.patterns) {
      if (pattern.test(clean)) hits += 1;
    }
    if (hits > 0) {
      // Avoid false positives on generic words ("audio", "offline", "free") in unrelated academic courses
      // unless the user also referenced Sphera/CampusSphere or hit an unambiguous identity/comparison pattern.
      const isUnambiguous =
        section.id === "identity_vision" ||
        section.id === "campussphere_ecosystem" ||
        (section.id === "comparisons" && /\b(sphera|toi|tu|vous)\b/.test(clean));
      if (hasAnchor || isUnambiguous) {
        scored.push({ section, hits });
      }
    }
  }

  // If the user explicitly mentioned Sphera/CampusSphere without hitting a narrow sub-topic,
  // include Identity + Features so Sphera can always answer accurately.
  if (scored.length === 0 && hasAnchor) {
    scored.push(
      { section: KNOWLEDGE_SECTIONS[0], hits: 1 },
      { section: KNOWLEDGE_SECTIONS[2], hits: 1 },
    );
  }

  if (scored.length === 0) return "";

  const top = scored
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 2)
    .map(({ section }) => `### ${section.title}\n${section.content}`)
    .join("\n\n");

  return (
    "\nOFFICIAL SPHERA & CAMPUSSPHERE PRODUCT KNOWLEDGE (authoritative internal source — use these exact facts, never invent prices, founders, or features):\n" +
    top +
    "\n"
  );
}
