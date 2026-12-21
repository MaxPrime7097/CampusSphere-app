import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowClockwise,
  Sparkle,
  WarningCircle,
  Lightning,
  BookOpen,
  Exam,
} from '@phosphor-icons/react';
import {
  createQuizLiveFromResource,
  generateAnnaleFromResource,
  generateStudyFromResource,
} from '../services/spheraApi';
import { invalidateSpheraSessions } from '../hooks/useSpheraQueries';
import { encodeHashId } from '../lib/hashids';

type HandoffIntent = 'workspace' | 'tool' | 'annale_workspace' | 'annale_correct' | 'live';
type StudyToolName = 'fiche' | 'quiz' | 'flashcards' | 'mindmap' | 'audio';

const VALID_TOOLS = new Set<StudyToolName>(['fiche', 'quiz', 'flashcards', 'mindmap', 'audio']);

const TOOL_LABELS: Record<StudyToolName, string> = {
  fiche: 'de ta fiche de révision',
  quiz: 'de ton quiz interactif',
  flashcards: 'de tes flashcards',
  mindmap: 'de ta carte mentale',
  audio: 'de ton cours audio',
};

function getIntentCopy(intent: HandoffIntent, tool: StudyToolName | null, mode: 'complete' | 'rapide') {
  switch (intent) {
    case 'annale_workspace':
      return {
        title: "Ouverture de l'annale…",
        subtitle: "Extraction du sujet pour activer le chat IA gratuit et la correction à la demande.",
        icon: Exam,
      };
    case 'annale_correct':
      return {
        title: mode === 'rapide' ? 'Correction rapide en cours…' : 'Correction complète en cours…',
        subtitle: "Sphera analyse l'épreuve et rédige un corrigé structuré question par question.",
        icon: Exam,
      };
    case 'tool':
      return {
        title: `Génération ${tool ? TOOL_LABELS[tool] : "de l'outil"}…`,
        subtitle: 'Sphera extrait ton document et prépare ton espace de révision.',
        icon: Sparkle,
      };
    case 'live':
      return {
        title: 'Création de ton Sphera Live…',
        subtitle: 'Génération des questions multijoueur à partir de la ressource.',
        icon: Lightning,
      };
    case 'workspace':
    default:
      return {
        title: "Préparation de l'espace d'étude…",
        subtitle: 'Extraction du document pour ouvrir le chat IA gratuit et tes outils à la carte.',
        icon: BookOpen,
      };
  }
}

export default function OpenResourceHandoff() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const resourceId = searchParams.get('resource_id')?.trim() || '';
  const sphereFileId = searchParams.get('sphere_file_id')?.trim() || '';
  const rawIntent = (searchParams.get('intent') || 'workspace').trim().toLowerCase();
  const intent: HandoffIntent =
    rawIntent === 'tool' ||
    rawIntent === 'annale_workspace' ||
    rawIntent === 'annale_correct' ||
    rawIntent === 'live'
      ? rawIntent
      : 'workspace';
  const rawTool = (searchParams.get('tool') || '').trim().toLowerCase() as StudyToolName;
  const tool: StudyToolName | null = VALID_TOOLS.has(rawTool) ? rawTool : null;
  const mode: 'complete' | 'rapide' =
    searchParams.get('mode')?.trim().toLowerCase() === 'rapide' ? 'rapide' : 'complete';
  const docTitle = searchParams.get('title')?.trim() || '';

  const [error, setError] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const startedKeyRef = useRef<string | null>(null);

  const runHandoff = useCallback(async () => {
    if (!resourceId && !sphereFileId) {
      setError('Aucune ressource CampusSphere spécifiée dans le lien.');
      return;
    }

    setError(null);
    setIsQuotaError(false);

    try {
      if (intent === 'live') {
        if (!resourceId) {
          throw new Error("Sphera Live depuis un fichier de sphère n'est pas encore disponible.");
        }
        const room = await createQuizLiveFromResource({
          resource_id: resourceId,
          ...(docTitle ? { title: docTitle } : {}),
        });
        invalidateSpheraSessions();
        navigate(`/live/host?code=${encodeURIComponent(room.roomCode)}`, { replace: true });
        return;
      }

      if (intent === 'annale_workspace' || intent === 'annale_correct') {
        if (!resourceId) {
          throw new Error("La correction d'annale nécessite une ressource Campus.");
        }
        const res = await generateAnnaleFromResource({
          resource_id: resourceId,
          mode,
          init_only: intent === 'annale_workspace',
        });
        invalidateSpheraSessions();
        const hashId = encodeHashId(res.data.id) || String(res.data.id);
        navigate(`/annales/${hashId}`, { replace: true });
        return;
      }

      const selectedTools: StudyToolName[] =
        intent === 'tool' && tool ? [tool] : [];

      const res = await generateStudyFromResource({
        ...(resourceId ? { resource_id: resourceId } : { sphere_file_id: sphereFileId }),
        tool_types: selectedTools,
      });
      invalidateSpheraSessions();
      const hashId = encodeHashId(res.data.id) || String(res.data.id);
      const toolQuery = selectedTools.length === 1 ? `?tool=${selectedTools[0]}` : '';
      navigate(`/sessions/${hashId}${toolQuery}`, { replace: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Impossible d'ouvrir cette ressource dans Sphera.";
      const lower = msg.toLowerCase();
      setIsQuotaError(
        lower.includes('quota') ||
          lower.includes('générations') ||
          lower.includes('limite') ||
          lower.includes('429'),
      );
      setError(msg);
    }
  }, [docTitle, intent, mode, navigate, resourceId, sphereFileId, tool]);

  useEffect(() => {
    const runKey = `${resourceId}:${sphereFileId}:${intent}:${tool ?? ''}:${mode}:${attempt}`;
    if (startedKeyRef.current === runKey) return;
    startedKeyRef.current = runKey;
    void runHandoff();
  }, [attempt, intent, mode, resourceId, runHandoff, sphereFileId, tool]);

  const copy = getIntentCopy(intent, tool, mode);
  const IntentIcon = copy.icon;

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-sphera-border bg-sphera-surface p-6 sm:p-8 text-center shadow-xl">
        {!error ? (
          <div className="space-y-5">
            <div className="mx-auto relative w-16 h-16 flex items-center justify-center">
              <div className="absolute inset-0 rounded-2xl bg-sphera-green/15 animate-pulse" />
              <div className="relative w-14 h-14 rounded-2xl bg-sphera-surface-2 border border-sphera-green/30 flex items-center justify-center text-sphera-green">
                <IntentIcon className="w-7 h-7" weight="duotone" />
              </div>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-white">{copy.title}</h1>
              {docTitle && (
                <p className="text-xs font-medium text-sphera-green truncate px-2" title={docTitle}>
                  {docTitle}
                </p>
              )}
              <p className="text-xs text-sphera-text-muted leading-relaxed pt-1">{copy.subtitle}</p>
            </div>

            <div className="h-1.5 w-full rounded-full bg-sphera-surface-2 overflow-hidden">
              <div className="h-full w-1/2 rounded-full bg-sphera-green animate-[pulse_1.4s_ease-in-out_infinite]" />
            </div>

            <p className="text-[11px] text-sphera-text-muted/80">
              {intent === 'workspace' || intent === 'annale_workspace'
                ? 'Gratuit · 0 génération consommée'
                : 'Cela prend généralement 10 à 25 secondes'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-center text-red-400">
              <WarningCircle className="w-7 h-7" weight="duotone" />
            </div>

            <div className="space-y-2">
              <h1 className="text-base font-semibold text-white">
                {isQuotaError ? 'Quota hebdomadaire atteint' : "Impossible d'ouvrir le document"}
              </h1>
              {docTitle && <p className="text-xs text-sphera-text-muted truncate">{docTitle}</p>}
              <p className="text-xs text-red-300/90 leading-relaxed">{error}</p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              {isQuotaError && intent !== 'workspace' && intent !== 'annale_workspace' ? (
                <button
                  type="button"
                  onClick={() => {
                    const fallbackIntent =
                      intent === 'annale_correct' ? 'annale_workspace' : 'workspace';
                    const nextParams = new URLSearchParams(searchParams);
                    nextParams.set('intent', fallbackIntent);
                    nextParams.delete('tool');
                    navigate(`/open-resource?${nextParams.toString()}`, { replace: true });
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-sphera-green text-black font-semibold text-xs hover:bg-sphera-green/90 transition-colors"
                >
                  Ouvrir l&apos;espace gratuit (Chat IA · 0 gén.)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAttempt((a) => a + 1)}
                  className="w-full py-2.5 px-4 rounded-xl bg-sphera-green text-black font-semibold text-xs hover:bg-sphera-green/90 transition-colors inline-flex items-center justify-center gap-2"
                >
                  <ArrowClockwise className="w-4 h-4" />
                  Réessayer
                </button>
              )}

              <Link
                to="/app"
                className="w-full py-2.5 px-4 rounded-xl border border-sphera-border bg-sphera-surface-2 text-xs font-medium text-white hover:bg-sphera-surface transition-colors inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour au tableau de bord Sphera
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
