import rawMotionStudioHtml from "./motion-studio.html?raw";
import docCalendrier from "./docs/calendrier-lancement.md?raw";
import docLaunchKit from "./docs/launch-kit.md?raw";
import docPlaybook7j from "./docs/playbook-7j.md?raw";
import docAiSystem from "./docs/ai-operating-system.md?raw";
import docMusiques from "./docs/guide-musiques.md?raw";
import docNanoBanana from "./docs/nano-banana-prompts.md?raw";
import docMotionPrompts from "./docs/motion-design-prompts.md?raw";
import docBibleEquipe from "./docs/bible-equipe.md?raw";
import docPremium from "./docs/strategie-premium.md?raw";

export type MarketingDocCategory = "Lancement" | "Création & Médias" | "Stratégie & Équipe";

export interface MarketingDocument {
  id: string;
  filename: string;
  title: string;
  subtitle: string;
  category: MarketingDocCategory;
  badge?: string;
  content: string;
}

export const MARKETING_DOCUMENTS: MarketingDocument[] = [
  {
    id: "calendrier-lancement",
    filename: "sphera-calendrier-lancement-janvier.md",
    title: "Calendrier Fixe (30 Déc → 19 Janv)",
    subtitle: "Checklist jour par jour, contacts & codes ?ref=",
    category: "Lancement",
    badge: "Priorité",
    content: docCalendrier,
  },
  {
    id: "launch-kit",
    filename: "sphera-launch-kit.md",
    title: "Kit de Lancement v3.0",
    subtitle: "7 scripts TikTok, LinkedIn, WhatsApp, Presse & Product Hunt",
    category: "Lancement",
    badge: "v3.0",
    content: docLaunchKit,
  },
  {
    id: "playbook-7j",
    filename: "sphera-launch-playbook-7j.md",
    title: "Playbook Lancement 7 Jours",
    subtitle: "Plan d'exécution rentrée S1 & objectifs funnel",
    category: "Lancement",
    content: docPlaybook7j,
  },
  {
    id: "guide-musiques",
    filename: "guide-musiques-et-sons.md",
    title: "Guide Musiques & Sons par Capsule",
    subtitle: "Titres TikTok/Reels, BPM & mots-clés libres de droits",
    category: "Création & Médias",
    badge: "Audio",
    content: docMusiques,
  },
  {
    id: "nano-banana-prompts",
    filename: "nano-banana-prompts.md",
    title: "Prompts Visuels Nano Banana",
    subtitle: "Flyers, Stories 9:16, Bannières 16:9 & Sphera Arena v2",
    category: "Création & Médias",
    badge: "Images",
    content: docNanoBanana,
  },
  {
    id: "motion-design-prompts",
    filename: "gemini-motion-design-prompts.md",
    title: "Prompts Motion Design (Gemini Canvas)",
    subtitle: "Templates animés 60 fps Sphera & CampusSphere",
    category: "Création & Médias",
    badge: "Vidéo",
    content: docMotionPrompts,
  },
  {
    id: "ai-operating-system",
    filename: "sphera-ai-operating-system.md",
    title: "Système d'Exploitation IA",
    subtitle: "5 Gems, 5 Tâches Planifiées, 18 B-rolls Grok & Cloud Agents",
    category: "Stratégie & Équipe",
    content: docAiSystem,
  },
  {
    id: "bible-equipe",
    filename: "CAMPUSSPHERE_SPHERA_BIBLE_EQUIPE.md",
    title: "Bible Officielle Équipe (100 %)",
    subtitle: "Produit, Tech, Pitchs & FAQ CampusSphere + Sphera v3.0",
    category: "Stratégie & Équipe",
    badge: "Équipe",
    content: docBibleEquipe,
  },
  {
    id: "strategie-premium",
    filename: "SPHERA_PREMIUM_STRATEGY.md",
    title: "Stratégie Monétisation & Coûts IA",
    subtitle: "Packs Mobile Money (500–4 000 FCFA), Bedrock, GLM-5 & Polly",
    category: "Stratégie & Équipe",
    badge: "v4.2",
    content: docPremium,
  },
];

/**
 * Builds the standalone Motion Studio HTML document with same-origin logo URLs
 * injected from the current CampusSphere host (so Canvas export never triggers CORS taint).
 */
export function buildMotionStudioSrcDoc(origin: string): string {
  const safeOrigin = origin.replace(/\/+$/, "");
  const inlineLogoScript = `<script>
    window.SPHERA_LOGO_DATA_URL = ${JSON.stringify(`${safeOrigin}/icons/sphera-ring-icon.png`)};
    window.CS_LOGO_DATA_URL = ${JSON.stringify(`${safeOrigin}/cs-app-icon.png`)};
  </script>`;
  return rawMotionStudioHtml.replace('<script src="./logo-data.js"></script>', inlineLogoScript);
}
