import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  Broadcast,
  Check,
  CheckCircle as CheckCircle2,
  Clock,
  Copy,
  DownloadSimple,
  FileCode,
  Fire,
  GameController,
  GraduationCap,
  Lightning,
  Medal as Award,
  Plus,
  Sliders,
  Sparkle as Sparkles,
  Spinner as Loader2,
  Timer,
  Trash as Trash2,
  Upload,
  WhatsappLogo,
  X,
} from '@phosphor-icons/react';
import {
  createOrPreviewQuizFromStudySession,
  createOrPreviewQuizFromSubject,
  createQuizManual,
  generateQuizFromPrompt,
  generateQuizQuestionsFromResource,
  generateQuizQuestionsFromUpload,
  getQuizLiveSources,
  type QuizLiveConfig,
  type QuizLiveDeliveryMode,
  type QuizLiveMode,
  type QuizLiveQuestionInput,
  type QuizLiveSourceSession,
  type QuizLiveSourceSubject,
} from '../../services/spheraApi';

interface QuizSetupSessionResult {
  roomCode: string;
  title: string;
  questions: QuizLiveQuestionInput[];
  mode?: QuizLiveMode;
  deliveryMode?: QuizLiveDeliveryMode;
  expiresAt?: string | null;
  config?: QuizLiveConfig;
}

interface QuizSetupFormProps {
  onSessionCreated: (session: QuizSetupSessionResult) => void;
  initialSessionId?: number | null;
  initialSubjectId?: number | null;
}

interface QuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  timeLimit: number;
  points: number;
  explanation?: string;
  topicTag?: string;
}

const TIME_PRESETS = [10, 15, 20, 30, 45, 60, 90, 120];
const POINTS_PRESETS = [500, 1000, 1500, 2000];

const PROMPT_EXAMPLES: Record<'study' | 'fun', Array<{ label: string; prompt: string }>> = {
  study: [
    {
      label: 'Informatique · Pointeurs C',
      prompt: "Défi piège niveau L2 sur les pointeurs, l'allocation dynamique (malloc/free) et les fuites mémoire en langage C",
    },
    {
      label: 'Réseaux · TCP/IP & CIDR',
      prompt: 'Modèle OSI, routage OSPF, adressage IPv4, découpage en sous-réseaux et masques CIDR',
    },
    {
      label: 'Droit · Grands arrêts',
      prompt: 'Les grands arrêts du droit administratif (Blanco, Cadot, Terrier, Bac d’Eloka) et la notion de service public',
    },
    {
      label: 'Médecine · Système nerveux',
      prompt: "Neuroanatomie de base, fonctionnement des synapses, potentiel d'action et réflexes myotatiques",
    },
    {
      label: 'Physique · Thermodynamique',
      prompt: 'Le premier et le deuxième principe de la thermodynamique, enthalpie, entropie et cycles moteurs',
    },
    {
      label: 'Éco & Gestion · Macroéconomie',
      prompt: 'Inflation, calcul du PIB, politique monétaire des banques centrales et chômage structurel',
    },
  ],
  fun: [
    {
      label: 'Culture G · Grand Mix',
      prompt: 'Quiz fun et rythmé de culture générale : histoire, sciences, géographie, records et faits surprenants',
    },
    {
      label: 'IA & Tech · D’Alan Turing aux LLM',
      prompt: "Quiz passionnant sur l'histoire de la tech, l'intelligence artificielle, les géants du numérique et les grandes inventions",
    },
    {
      label: 'Cinéma & Séries cultes',
      prompt: 'Quiz pop-culture sur le cinéma et les séries cultes : réalisateurs, répliques mythiques, Oscars et anecdotes de tournage',
    },
    {
      label: 'Géographie · Capitales pièges',
      prompt: 'Défi géographique sur les capitales pièges, drapeaux, merveilles du monde et records insolites de la planète',
    },
    {
      label: 'Sciences & Espace insolite',
      prompt: "Quiz ludique sur les mystères de l'univers, le cerveau humain et les records incroyables de la nature",
    },
    {
      label: 'Sport · Légendes & records',
      prompt: 'Quiz dynamique sur les plus grands exploits du football, des Jeux olympiques, du basket et de l’athlétisme',
    },
  ],
};

const JSON_TEMPLATE_EXAMPLE = `{
  "title": "Mon Quiz Sphera",
  "questions": [
    {
      "question": "Quel protocole assure un transport fiable orienté connexion ?",
      "options": ["UDP", "TCP", "ICMP", "ARP"],
      "correctIndex": 1,
      "explanation": "TCP établit une connexion (3-way handshake) et garantit la livraison ordonnée.",
      "topicTag": "Réseaux",
      "timeLimit": 30,
      "points": 1000
    }
  ]
}`;

export function QuizSetupForm({
  onSessionCreated,
  initialSessionId = null,
  initialSubjectId = null,
}: QuizSetupFormProps) {
  const { t } = useTranslation('live');
  const [activeTab, setActiveTab] = useState<'prompt' | 'courses' | 'file' | 'manual'>(
    initialSessionId || initialSubjectId ? 'courses' : 'prompt',
  );
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<QuizLiveMode>('CLASSIC');
  const [deliveryMode, setDeliveryMode] = useState<QuizLiveDeliveryMode>('LIVE');
  const [expiresInHours, setExpiresInHours] = useState<number>(48);
  const [sprintDurationSec, setSprintDurationSec] = useState<number>(60);
  const [initialLives, setInitialLives] = useState<number>(3);

  const [sourceSessionId, setSourceSessionId] = useState<number | null>(initialSessionId);
  const [sourceSubjectId, setSourceSubjectId] = useState<number | null>(initialSubjectId);

  const [loading, setLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [exampleCategory, setExampleCategory] = useState<'study' | 'fun'>('study');
  const [copiedJsonTemplate, setCopiedJsonTemplate] = useState(false);

  const [topicPrompt, setTopicPrompt] = useState('');
  const [promptDifficulty, setPromptDifficulty] = useState<'lycee' | 'licence' | 'master'>('licence');
  const [promptCount, setPromptCount] = useState<number>(10);

  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [subjects, setSubjects] = useState<QuizLiveSourceSubject[]>([]);
  const [studySessions, setStudySessions] = useState<QuizLiveSourceSession[]>([]);

  const [resourceInput, setResourceInput] = useState('');
  const [generateFile, setGenerateFile] = useState<File | null>(null);
  const [defaultTimeLimit, setDefaultTimeLimit] = useState(30);
  const [defaultPoints] = useState(1000);

  const [bulkTime, setBulkTime] = useState<number>(30);
  const [bulkPoints, setBulkPoints] = useState<number>(1000);

  const [questions, setQuestions] = useState<QuestionItem[]>([
    { question: '', options: ['', '', '', ''], correctIndex: 0, timeLimit: 30, points: 1000 },
  ]);

  useEffect(() => {
    setSourcesLoading(true);
    getQuizLiveSources()
      .then((res) => {
        if (res?.data) {
          setSubjects(res.data.subjects || []);
          setStudySessions(res.data.sessions || []);
        }
      })
      .catch(() => {})
      .finally(() => setSourcesLoading(false));
  }, []);

  const currentConfig: QuizLiveConfig = {
    ...(mode === 'SPRINT_60S' ? { sprintDurationSec } : {}),
    ...(mode === 'SURVIVAL' ? { initialLives } : {}),
  };

  const formatRawQuestions = (rawList: QuizLiveQuestionInput[]): QuestionItem[] =>
    rawList.map((q) => ({
      question: q.question || '',
      options:
        Array.isArray(q.options) && q.options.length >= 4
          ? q.options.slice(0, 4)
          : [q.options?.[0] || '', q.options?.[1] || '', q.options?.[2] || '', q.options?.[3] || ''],
      correctIndex:
        typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0,
      timeLimit: typeof q.timeLimit === 'number' && q.timeLimit > 0 ? q.timeLimit : defaultTimeLimit,
      points: typeof q.points === 'number' && q.points > 0 ? q.points : defaultPoints,
      explanation: q.explanation || '',
      topicTag: q.topicTag || '',
    }));

  const handleGenerateFromPrompt = async () => {
    if (topicPrompt.trim().length < 3) {
      setError('Décris un thème ou un chapitre (ex. "Les pointeurs en C" ou "Droit des contrats L2").');
      return;
    }
    setIsGenerating(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await generateQuizFromPrompt({
        prompt: topicPrompt.trim(),
        title: title.trim() || undefined,
        difficulty: promptDifficulty,
        questionCount: promptCount,
        timeLimit: defaultTimeLimit,
        points: defaultPoints,
      });
      const payload = res?.data;
      if (!payload?.questions?.length) throw new Error('Aucune question générée.');
      if (payload.title && !title.trim()) setTitle(payload.title);
      setQuestions(formatRawQuestions(payload.questions));
      setActiveTab('manual');
      setSuccessMessage(`${payload.questions.length} questions générées — vérifie et lance !`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadFromStudySession = async (session: QuizLiveSourceSession, autoLaunch: boolean) => {
    setIsGenerating(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await createOrPreviewQuizFromStudySession({
        sessionId: session.id,
        artefactId: session.existingQuizArtefactId ?? undefined,
        title: title.trim() || session.title,
        timeLimit: defaultTimeLimit,
        points: defaultPoints,
        autoCreate: autoLaunch,
        mode,
        deliveryMode,
        expiresInHours,
        config: currentConfig,
      });
      const data = res?.data;
      if (!data) throw new Error('Impossible de charger ce cours.');

      if (autoLaunch && data.roomCode) {
        onSessionCreated({
          roomCode: data.roomCode,
          title: data.title,
          questions: data.questions || [],
          mode: data.mode ?? mode,
          deliveryMode: data.deliveryMode ?? deliveryMode,
          expiresAt: data.expiresAt ?? null,
          config: data.config ?? currentConfig,
        });
        return;
      }

      setSourceSessionId(session.id);
      setSourceSubjectId(session.subjectId);
      if (!title.trim()) setTitle(data.title);
      setQuestions(formatRawQuestions(data.questions || []));
      setActiveTab('manual');
      setSuccessMessage(
        data.creditsUsed === 0
          ? `${data.questions.length} questions chargées depuis ton cours (0 crédit IA) !`
          : `${data.questions.length} questions générées depuis ton cours !`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Impossible de charger ce cours.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadFromSubject = async (subject: QuizLiveSourceSubject, autoLaunch: boolean) => {
    setIsGenerating(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await createOrPreviewQuizFromSubject({
        subjectId: subject.id,
        title: title.trim() || `Défi ${subject.name}`,
        timeLimit: defaultTimeLimit,
        points: defaultPoints,
        autoCreate: autoLaunch,
        mode,
        deliveryMode,
        expiresInHours,
        config: currentConfig,
      });
      const data = res?.data;
      if (!data) throw new Error('Impossible de charger cette matière.');

      if (autoLaunch && data.roomCode) {
        onSessionCreated({
          roomCode: data.roomCode,
          title: data.title,
          questions: data.questions || [],
          mode: data.mode ?? mode,
          deliveryMode: data.deliveryMode ?? deliveryMode,
          expiresAt: data.expiresAt ?? null,
          config: data.config ?? currentConfig,
        });
        return;
      }

      setSourceSubjectId(subject.id);
      setSourceSessionId(null);
      if (!title.trim()) setTitle(data.title);
      setQuestions(formatRawQuestions(data.questions || []));
      setActiveTab('manual');
      setSuccessMessage(
        data.creditsUsed === 0
          ? `${data.questions.length} questions compilées depuis ta Matière 360° (0 crédit IA) !`
          : `${data.questions.length} questions générées pour ${subject.name} !`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Impossible de charger cette matière.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUnifiedFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    const isJson =
      uploadedFile.name.toLowerCase().endsWith('.json') || uploadedFile.type === 'application/json';

    if (isJson) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const content = event.target?.result as string;
          const parsed = JSON.parse(content) as
            | QuizLiveQuestionInput[]
            | { title?: string; questions?: QuizLiveQuestionInput[] };
          let list: QuizLiveQuestionInput[] = [];
          if (Array.isArray(parsed) && parsed.length > 0) {
            list = parsed;
          } else if (!Array.isArray(parsed) && Array.isArray(parsed.questions)) {
            list = parsed.questions;
            if (parsed.title && !title) setTitle(parsed.title);
          } else {
            throw new Error('Format invalide');
          }

          if (!title.trim()) setTitle(uploadedFile.name.replace(/\.json$/i, ''));
          setQuestions(formatRawQuestions(list));
          setGenerateFile(null);
          setActiveTab('manual');
          setSuccessMessage(t('setup.jsonImportSuccess', { count: list.length }));
          setError(null);
        } catch {
          setError(t('setup.errorInvalidJson'));
        }
      };
      reader.readAsText(uploadedFile);
      e.target.value = '';
      return;
    }

    setError(null);
    setGenerateFile(uploadedFile);
  };

  const handleGenerateQuestions = async () => {
    if (!generateFile && !resourceInput.trim()) {
      setError(t('setup.errorNoFileOrId'));
      return;
    }
    setIsGenerating(true);
    setError(null);
    setSuccessMessage(null);
    try {
      let res;
      if (generateFile) {
        res = await generateQuizQuestionsFromUpload(generateFile, title, defaultTimeLimit, defaultPoints);
      } else {
        const raw = resourceInput.trim();
        if (!raw) throw new Error(t('setup.errorInvalidId'));
        res = await generateQuizQuestionsFromResource(raw, title, defaultTimeLimit, defaultPoints);
      }
      const payload = res?.data;
      if (!payload || !Array.isArray(payload.questions) || payload.questions.length === 0) {
        throw new Error(t('setup.errorNoQuestionsGenerated'));
      }
      if (payload.title && !title.trim()) setTitle(payload.title);
      setQuestions(formatRawQuestions(payload.questions));
      setActiveTab('manual');
      setSuccessMessage(t('setup.generatedSuccess', { count: payload.questions.length }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('setup.errorGeneration'));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateSession = async () => {
    if (!title.trim()) {
      setError(t('setup.errorTitleRequired'));
      return;
    }
    if (questions.some((q) => !q.question.trim() || q.options.some((o) => !o.trim()))) {
      setError(t('setup.errorFillQuestions'));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await createQuizManual(title.trim(), questions, {
        mode,
        deliveryMode,
        expiresInHours,
        sourceSessionId,
        sourceSubjectId,
        config: currentConfig,
      });
      const session = res?.data as QuizSetupSessionResult;
      onSessionCreated({
        ...session,
        questions: session.questions || questions,
        title: session.title || title.trim(),
        mode: session.mode ?? mode,
        deliveryMode: session.deliveryMode ?? deliveryMode,
        config: session.config ?? currentConfig,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('setup.errorLaunch'));
    } finally {
      setLoading(false);
    }
  };

  const handleApplyBulkToAll = () => {
    setQuestions((prev) => prev.map((q) => ({ ...q, timeLimit: bulkTime, points: bulkPoints })));
  };

  const handleCopyJsonTemplate = () => {
    navigator.clipboard.writeText(JSON_TEMPLATE_EXAMPLE).catch(() => {});
    setCopiedJsonTemplate(true);
    setTimeout(() => setCopiedJsonTemplate(false), 1800);
  };

  const handleDownloadJsonTemplate = () => {
    const blob = new Blob([JSON_TEMPLATE_EXAMPLE], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sphera-quiz-modele.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const totalPoints = questions.reduce((acc, q) => acc + (q.points || 1000), 0);

  return (
    /* Full-width ergonomic split workspace (zero nested outer card waste on mobile or PC!) */
    <div className="w-full max-w-5xl mx-auto animate-fade-in-up space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-sphera-border/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight">
            Nouvelle partie <span className="text-sphera-green">Sphera Live</span>
          </h1>
          <p className="text-xs sm:text-sm text-sphera-text-muted mt-0.5">
            Choisis les règles à gauche, puis génère tes questions depuis un prompt, un cours ou un fichier.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 lg:gap-8 items-start">
        {/* ─── LEFT COLUMN: Rules (Compact rows, zero bloated boxes) ─── */}
        <aside className="space-y-5 lg:sticky lg:top-6">
          <div className="space-y-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted">
              Format d&apos;épreuve
            </h2>
            <div className="divide-y divide-sphera-border/50 rounded-2xl border border-sphera-border/80 bg-sphera-surface/40 overflow-hidden">
              {(
                [
                  {
                    id: 'CLASSIC',
                    label: 'Clash Classique',
                    desc: 'Question par question. Rapidité récompensée + bonus série 🔥.',
                    icon: Lightning,
                    accent: 'text-sphera-green',
                  },
                  {
                    id: 'SPRINT_60S',
                    label: '60 Seconds of Fame',
                    desc: '60 s chrono pour enchaîner un maximum de questions à ton rythme.',
                    icon: Timer,
                    accent: 'text-cyan-400',
                  },
                  {
                    id: 'SURVIVAL',
                    label: 'Survie (3 vies)',
                    desc: '3 cœurs au départ. Une erreur = -1 vie, les éliminés révisent en fantôme.',
                    icon: Fire,
                    accent: 'text-orange-400',
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`w-full px-3.5 py-3 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                      active ? 'bg-sphera-green/12' : 'hover:bg-sphera-surface-2/60'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                        active
                          ? 'bg-sphera-bg border-sphera-green/50'
                          : 'bg-sphera-bg/60 border-sphera-border/70'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${active ? opt.accent : 'text-sphera-text-muted'}`}
                        weight={active ? 'fill' : 'regular'}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs sm:text-sm font-bold ${active ? 'text-white' : 'text-white/85'}`}>
                          {opt.label}
                        </span>
                        {active && <span className="w-2 h-2 rounded-full bg-sphera-green shrink-0" />}
                      </div>
                      <p className="text-[11px] leading-snug text-sphera-text-muted mt-0.5">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted">
              Rythme de jeu
            </h2>
            <div className="divide-y divide-sphera-border/50 rounded-2xl border border-sphera-border/80 bg-sphera-surface/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setDeliveryMode('LIVE')}
                className={`w-full px-3.5 py-3 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                  deliveryMode === 'LIVE' ? 'bg-sphera-green/12' : 'hover:bg-sphera-surface-2/60'
                }`}
              >
                <Broadcast
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    deliveryMode === 'LIVE' ? 'text-sphera-green' : 'text-sphera-text-muted'
                  }`}
                  weight={deliveryMode === 'LIVE' ? 'fill' : 'regular'}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-white">Live Direct</span>
                    {deliveryMode === 'LIVE' && <span className="w-2 h-2 rounded-full bg-sphera-green shrink-0" />}
                  </div>
                  <p className="text-[11px] leading-snug text-sphera-text-muted mt-0.5">
                    Partie en temps réel (amphi, TD, groupe) avec QR Code.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryMode('ASYNC_CHALLENGE')}
                className={`w-full px-3.5 py-3 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                  deliveryMode === 'ASYNC_CHALLENGE' ? 'bg-[#25D366]/12' : 'hover:bg-sphera-surface-2/60'
                }`}
              >
                <WhatsappLogo
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    deliveryMode === 'ASYNC_CHALLENGE' ? 'text-[#25D366]' : 'text-sphera-text-muted'
                  }`}
                  weight={deliveryMode === 'ASYNC_CHALLENGE' ? 'fill' : 'regular'}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-white">Défi 48 h (WhatsApp)</span>
                    {deliveryMode === 'ASYNC_CHALLENGE' && (
                      <span className="w-2 h-2 rounded-full bg-[#25D366] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-sphera-text-muted mt-0.5">
                    Un lien à partager : chacun joue quand il veut sur un classement commun.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {(mode === 'SPRINT_60S' || mode === 'SURVIVAL' || deliveryMode === 'ASYNC_CHALLENGE') && (
            <div className="flex flex-wrap items-center gap-2.5 text-xs pt-1">
              {mode === 'SPRINT_60S' && (
                <label className="inline-flex items-center gap-2 text-sphera-text-muted">
                  <span>Durée :</span>
                  <select
                    value={sprintDurationSec}
                    onChange={(e) => setSprintDurationSec(Number(e.target.value))}
                    className="bg-sphera-surface border border-sphera-border rounded-lg px-2 py-1 text-white text-xs"
                  >
                    <option value={45}>45 s</option>
                    <option value={60}>60 s</option>
                    <option value={90}>90 s</option>
                    <option value={120}>120 s</option>
                  </select>
                </label>
              )}
              {mode === 'SURVIVAL' && (
                <label className="inline-flex items-center gap-2 text-sphera-text-muted">
                  <span>Vies :</span>
                  <select
                    value={initialLives}
                    onChange={(e) => setInitialLives(Number(e.target.value))}
                    className="bg-sphera-surface border border-sphera-border rounded-lg px-2 py-1 text-white text-xs"
                  >
                    <option value={1}>1 vie</option>
                    <option value={2}>2 vies</option>
                    <option value={3}>3 vies</option>
                    <option value={5}>5 vies</option>
                  </select>
                </label>
              )}
              {deliveryMode === 'ASYNC_CHALLENGE' && (
                <label className="inline-flex items-center gap-2 text-sphera-text-muted">
                  <span>Ouvert :</span>
                  <select
                    value={expiresInHours}
                    onChange={(e) => setExpiresInHours(Number(e.target.value))}
                    className="bg-sphera-surface border border-sphera-border rounded-lg px-2 py-1 text-white text-xs"
                  >
                    <option value={24}>24 h</option>
                    <option value={48}>48 h</option>
                    <option value={72}>72 h</option>
                    <option value={168}>7 jours</option>
                  </select>
                </label>
              )}
            </div>
          )}
        </aside>

        {/* ─── RIGHT COLUMN: Source & Questions (4 clean tabs, immediately above the fold!) ─── */}
        <section className="space-y-4 min-w-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-sphera-surface/80 rounded-xl p-1 border border-sphera-border/70">
            {(
              [
                { id: 'prompt', label: 'Prompt', icon: Sparkles },
                { id: 'courses', label: 'Mes Cours', icon: BookOpen },
                { id: 'file', label: 'Fichier / Doc', icon: Upload },
                { id: 'manual', label: `Questions (${questions.length})`, icon: Sliders },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setError(null);
                  }}
                  className={`text-xs font-bold py-2.5 px-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-sphera-surface-2 text-white shadow-sm border border-sphera-border'
                      : 'text-sphera-text-muted hover:text-white'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-sphera-green' : ''}`} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ── Tab 1: Prompt direct ── */}
          {activeTab === 'prompt' && (
            <div className="space-y-4">
              <textarea
                rows={4}
                value={topicPrompt}
                onChange={(e) => setTopicPrompt(e.target.value)}
                placeholder="Décris le chapitre, le niveau ou les pièges que tu veux tester… (ex. Routage OSPF & masques CIDR niveau L2)"
                className="w-full bg-sphera-surface/70 border border-sphera-border focus:border-sphera-green rounded-2xl px-4 py-3 text-sm text-white focus:outline-none resize-none"
              />

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted">
                    Idées de sujets
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-sphera-surface border border-sphera-border/80 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setExampleCategory('study')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                        exampleCategory === 'study'
                          ? 'bg-sphera-green/15 text-sphera-green'
                          : 'text-sphera-text-muted hover:text-white'
                      }`}
                    >
                      <GraduationCap className="w-3.5 h-3.5" weight={exampleCategory === 'study' ? 'fill' : 'regular'} />
                      <span>Révision &amp; Études</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExampleCategory('fun')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                        exampleCategory === 'fun'
                          ? 'bg-amber-400/15 text-amber-300'
                          : 'text-sphera-text-muted hover:text-white'
                      }`}
                    >
                      <GameController className="w-3.5 h-3.5" weight={exampleCategory === 'fun' ? 'fill' : 'regular'} />
                      <span>Fun &amp; Culture G</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PROMPT_EXAMPLES[exampleCategory].map((ex) => (
                    <button
                      key={ex.label}
                      type="button"
                      onClick={() => setTopicPrompt(ex.prompt)}
                      className={`px-2.5 py-1.5 rounded-lg bg-sphera-surface hover:bg-sphera-surface-2 border text-[11px] font-medium transition-colors cursor-pointer ${
                        exampleCategory === 'fun'
                          ? 'border-amber-400/25 hover:border-amber-400/60 text-amber-100/85 hover:text-white'
                          : 'border-sphera-border hover:border-sphera-green/50 text-sphera-text-muted hover:text-white'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-sphera-text-muted mb-1">Niveau</label>
                  <select
                    value={promptDifficulty}
                    onChange={(e) => setPromptDifficulty(e.target.value as 'lycee' | 'licence' | 'master')}
                    className="w-full bg-sphera-surface border border-sphera-border rounded-xl px-3 py-2 text-white"
                  >
                    <option value="lycee">Accessible / Lycée</option>
                    <option value="licence">Standard / Licence</option>
                    <option value="master">Expert / Master</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sphera-text-muted mb-1">Questions</label>
                  <select
                    value={promptCount}
                    onChange={(e) => setPromptCount(Number(e.target.value))}
                    className="w-full bg-sphera-surface border border-sphera-border rounded-xl px-3 py-2 text-white"
                  >
                    <option value={5}>5 questions</option>
                    <option value={10}>10 questions</option>
                    <option value={15}>15 questions</option>
                    <option value={20}>20 questions</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sphera-text-muted mb-1">Temps / question</label>
                  <select
                    value={defaultTimeLimit}
                    onChange={(e) => setDefaultTimeLimit(Number(e.target.value))}
                    className="w-full bg-sphera-surface border border-sphera-border rounded-xl px-3 py-2 text-white"
                  >
                    {TIME_PRESETS.map((s) => (
                      <option key={s} value={s}>
                        {s} s
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleGenerateFromPrompt()}
                disabled={isGenerating || topicPrompt.trim().length < 3}
                className="w-full bg-sphera-green text-black font-extrabold text-sm sm:text-base rounded-xl px-6 py-3.5 border-b-4 border-emerald-700 active:border-b-0 active:translate-y-0.5 hover:brightness-110 transition-all disabled:opacity-40 flex justify-center items-center gap-2 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Génération Sphera en cours…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" weight="fill" />
                    <span>Générer le défi avec Sphera</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* ── Tab 2: Mes Cours & Matières 360° ── */}
          {activeTab === 'courses' && (
            <div className="space-y-4">
              {sourcesLoading ? (
                <div className="flex items-center justify-center py-10 gap-2 text-xs text-sphera-text-muted">
                  <Loader2 className="w-5 h-5 animate-spin text-sphera-green" />
                  <span>Chargement de tes Matières 360° et Cours…</span>
                </div>
              ) : subjects.length === 0 && studySessions.length === 0 ? (
                <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-sphera-border bg-sphera-surface/30 space-y-1.5">
                  <p className="text-sm text-white font-semibold">Aucun cours importé pour l&apos;instant</p>
                  <p className="text-xs text-sphera-text-muted">
                    Utilise l&apos;onglet <strong>Prompt</strong> ou <strong>Fichier / Doc</strong> pour créer ton premier défi !
                  </p>
                </div>
              ) : (
                <>
                  {subjects.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted">
                        Mes Matières 360° ({subjects.length})
                      </p>
                      <div className="divide-y divide-sphera-border/50 rounded-2xl border border-sphera-border/80 bg-sphera-surface/40 overflow-hidden max-h-48 overflow-y-auto custom-scrollbar">
                        {subjects.map((subj) => (
                          <div
                            key={subj.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-sphera-surface-2/60 transition-colors"
                          >
                            <div className="min-w-0 flex items-center gap-2.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: subj.color || '#22c55e' }}
                              />
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-white truncate">{subj.name}</p>
                                <p className="text-[11px] text-sphera-text-muted">
                                  {subj.coursesCount} cours lié{subj.coursesCount > 1 ? 's' : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isGenerating}
                                onClick={() => void handleLoadFromSubject(subj, false)}
                                className="px-2.5 py-1.5 rounded-lg bg-sphera-bg border border-sphera-border hover:border-sphera-green/50 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                              >
                                Éditer
                              </button>
                              <button
                                type="button"
                                disabled={isGenerating}
                                onClick={() => void handleLoadFromSubject(subj, true)}
                                className="px-3 py-1.5 rounded-lg bg-sphera-green text-black text-[11px] font-bold hover:brightness-110 cursor-pointer disabled:opacity-50"
                              >
                                Lancer
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {studySessions.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted">
                        Mes Cours récents ({studySessions.length})
                      </p>
                      <div className="divide-y divide-sphera-border/50 rounded-2xl border border-sphera-border/80 bg-sphera-surface/40 overflow-hidden max-h-60 overflow-y-auto custom-scrollbar">
                        {studySessions.map((sess) => (
                          <div
                            key={sess.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-sphera-surface-2/60 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-xs sm:text-sm font-bold text-white truncate">{sess.title}</p>
                                {sess.hasExistingQuiz && (
                                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-sphera-green/15 text-sphera-green text-[10px] font-bold">
                                    0 crédit · {sess.existingQuizCount} Q
                                  </span>
                                )}
                              </div>
                              {sess.subjectName && (
                                <p className="text-[11px] text-sphera-text-muted flex items-center gap-1.5 mt-0.5">
                                  <span
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: sess.subjectColor || '#22c55e' }}
                                  />
                                  <span>{sess.subjectName}</span>
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isGenerating}
                                onClick={() => void handleLoadFromStudySession(sess, false)}
                                className="px-2.5 py-1.5 rounded-lg bg-sphera-bg border border-sphera-border hover:border-sphera-green/50 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                              >
                                Éditer
                              </button>
                              <button
                                type="button"
                                disabled={isGenerating}
                                onClick={() => void handleLoadFromStudySession(sess, true)}
                                className="px-3 py-1.5 rounded-lg bg-sphera-green text-black text-[11px] font-bold hover:brightness-110 cursor-pointer disabled:opacity-50"
                              >
                                Lancer
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {isGenerating && (
                    <div className="flex items-center justify-center gap-2 text-xs text-sphera-green pt-1">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Préparation du défi Sphera…</span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── Tab 3: Unified File / Resource / JSON ── */}
          {activeTab === 'file' && (
            <div className="space-y-4">
              <div className={resourceInput.trim() ? 'opacity-30 pointer-events-none' : ''}>
                <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-sphera-border hover:border-sphera-green/50 border-dashed rounded-2xl cursor-pointer bg-sphera-surface/50 hover:bg-sphera-surface transition-colors px-4 text-center">
                  <Upload className="w-6 h-6 text-sphera-green mb-1.5" />
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    Dépose un cours (PDF, DOCX, image) ou un quiz (.json)
                  </p>
                  <p className="text-[11px] text-sphera-text-muted mt-0.5">
                    Les fichiers <span className="font-mono text-sphera-green">.json</span> s&apos;importent instantanément (0 crédit)
                  </p>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.docx,.txt,.md,.markdown,text/markdown,.png,.jpg,.jpeg,.webp,.json,application/json"
                    onChange={handleUnifiedFilePick}
                  />
                </label>

                {generateFile && (
                  <div className="mt-2.5 flex items-center justify-between px-3 py-2 bg-sphera-surface border border-sphera-green/35 rounded-xl">
                    <span className="text-xs text-sphera-green font-medium truncate">{generateFile.name}</span>
                    <button
                      type="button"
                      onClick={() => setGenerateFile(null)}
                      className="text-sphera-text-muted hover:text-red-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className={generateFile ? 'opacity-30 pointer-events-none' : ''}>
                <label className="block text-xs font-semibold text-sphera-text-muted mb-1">
                  Ou lien / HashID d&apos;une ressource CampusSphere
                </label>
                <input
                  type="text"
                  value={resourceInput}
                  onChange={(e) => setResourceInput(e.target.value)}
                  placeholder="Ex : https://campussphere.net/resources/2459VPpQ ou 2459VPpQ"
                  className="w-full bg-sphera-surface/70 border border-sphera-border rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-sphera-green"
                />
              </div>

              <div className="rounded-xl border border-sphera-border/80 bg-sphera-bg/70 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-sphera-border/60 bg-sphera-surface/60">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white">
                    <FileCode className="w-3.5 h-3.5 text-sphera-green" />
                    <span>Format JSON attendu (import direct 0 crédit)</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyJsonTemplate}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sphera-bg border border-sphera-border hover:border-sphera-green/50 text-[11px] font-semibold text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedJsonTemplate ? (
                        <>
                          <Check className="w-3 h-3 text-sphera-green" />
                          <span className="text-sphera-green">Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJsonTemplate}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sphera-green/12 border border-sphera-green/35 hover:bg-sphera-green/20 text-[11px] font-semibold text-sphera-green transition-colors cursor-pointer"
                    >
                      <DownloadSimple className="w-3 h-3" />
                      <span>Modèle .json</span>
                    </button>
                  </div>
                </div>
                <pre className="p-3 text-[11px] leading-relaxed text-sphera-text-muted font-mono overflow-x-auto custom-scrollbar">
                  {JSON_TEMPLATE_EXAMPLE}
                </pre>
                <p className="px-3 pb-2.5 text-[10px] text-sphera-text-muted/80">
                  Astuce : tu peux aussi fournir directement un tableau <code className="text-white/80">[&#123; ... &#125;]</code>. <code className="text-white/80">correctIndex</code> commence à <code className="text-sphera-green">0</code> (0 = A, 1 = B, 2 = C, 3 = D).
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleGenerateQuestions()}
                disabled={isGenerating || (!generateFile && !resourceInput.trim())}
                className="w-full bg-sphera-green text-black font-extrabold text-sm sm:text-base rounded-xl px-6 py-3.5 border-b-4 border-emerald-700 active:border-b-0 active:translate-y-0.5 hover:brightness-110 transition-all disabled:opacity-40 flex justify-center items-center gap-2 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{t('setup.generatingBtn')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>{t('setup.generateBtn')}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* ── Tab 4: Manual Preview & Edit ── */}
          {activeTab === 'manual' && (
            <div className="space-y-4">
              {successMessage && (
                <div className="px-3.5 py-2.5 rounded-xl bg-sphera-green/10 border border-sphera-green/30 text-sphera-green text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{successMessage}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuccessMessage(null)}
                    className="text-sphera-text-muted hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-sphera-text-muted mb-1">
                  {t('setup.sessionTitleLabel')}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Réseaux L2 — Routage & TCP"
                  className="w-full bg-sphera-surface/70 border border-sphera-border rounded-xl px-3.5 py-2.5 text-sm text-white font-semibold focus:outline-none focus:border-sphera-green"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-y border-sphera-border/60 text-xs">
                <div className="flex items-center gap-2 text-sphera-text-muted">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <select
                    value={bulkTime}
                    onChange={(e) => setBulkTime(Number(e.target.value))}
                    className="bg-sphera-surface border border-sphera-border rounded-lg px-2 py-1 text-white"
                  >
                    {TIME_PRESETS.map((s) => (
                      <option key={s} value={s}>
                        {s}s
                      </option>
                    ))}
                  </select>
                  <Award className="w-3.5 h-3.5 text-yellow-400 ml-1" />
                  <select
                    value={bulkPoints}
                    onChange={(e) => setBulkPoints(Number(e.target.value))}
                    className="bg-sphera-surface border border-sphera-border rounded-lg px-2 py-1 text-white"
                  >
                    {POINTS_PRESETS.map((p) => (
                      <option key={p} value={p}>
                        {p} pts
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleApplyBulkToAll}
                    className="px-2.5 py-1 rounded-lg bg-sphera-green/15 border border-sphera-green/35 text-sphera-green font-semibold cursor-pointer"
                  >
                    <Check className="w-3 h-3 inline mr-1" />
                    Appliquer
                  </button>
                </div>
                <span className="text-sphera-text-muted font-medium">
                  {questions.length} Q · {totalPoints} pts
                </span>
              </div>

              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
                {questions.map((q, qIndex) => (
                  <div
                    key={qIndex}
                    className="p-3.5 border border-sphera-border/80 rounded-2xl bg-sphera-surface/50 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sphera-green">
                        Question #{qIndex + 1}
                      </span>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setQuestions(questions.filter((_, i) => i !== qIndex))}
                          className="text-sphera-text-muted hover:text-red-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      value={q.question}
                      onChange={(e) => {
                        const next = [...questions];
                        next[qIndex] = { ...next[qIndex], question: e.target.value };
                        setQuestions(next);
                      }}
                      placeholder={t('setup.questionPromptPlaceholder')}
                      className="w-full bg-sphera-bg border border-sphera-border rounded-xl px-3 py-2 text-sm text-white font-medium focus:outline-none focus:border-sphera-green"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIndex) => {
                        const isSelected = q.correctIndex === oIndex;
                        return (
                          <div
                            key={oIndex}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border ${
                              isSelected ? 'bg-sphera-green/10 border-sphera-green/50' : 'bg-sphera-bg border-sphera-border'
                            }`}
                          >
                            <input
                              type="radio"
                              checked={isSelected}
                              onChange={() => {
                                const next = [...questions];
                                next[qIndex] = { ...next[qIndex], correctIndex: oIndex };
                                setQuestions(next);
                              }}
                              className="accent-[#22c55e] h-4 w-4 shrink-0 cursor-pointer"
                              name={`correct-${qIndex}`}
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const next = [...questions];
                                const opts = [...next[qIndex].options];
                                opts[oIndex] = e.target.value;
                                next[qIndex] = { ...next[qIndex], options: opts };
                                setQuestions(next);
                              }}
                              placeholder={`Option ${String.fromCharCode(65 + oIndex)}`}
                              className="flex-1 bg-transparent text-white text-xs sm:text-sm focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={q.explanation || ''}
                      onChange={(e) => {
                        const next = [...questions];
                        next[qIndex] = { ...next[qIndex], explanation: e.target.value };
                        setQuestions(next);
                      }}
                      placeholder="Explication pédagogique affichée aux résultats (optionnel)"
                      className="w-full bg-sphera-bg/60 border border-sphera-border/60 rounded-xl px-3 py-1.5 text-xs text-sphera-text-muted focus:text-white focus:outline-none focus:border-sphera-green"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setQuestions([
                    ...questions,
                    {
                      question: '',
                      options: ['', '', '', ''],
                      correctIndex: 0,
                      timeLimit: defaultTimeLimit,
                      points: defaultPoints,
                      explanation: '',
                    },
                  ])
                }
                className="flex items-center gap-1.5 text-sphera-green hover:text-green-400 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" /> {t('setup.addQuestionManual')}
              </button>

              <button
                type="button"
                onClick={() => void handleCreateSession()}
                disabled={loading}
                className="w-full bg-sphera-green text-black font-extrabold text-base rounded-xl px-6 py-3.5 border-b-4 border-emerald-700 active:border-b-0 active:translate-y-0.5 hover:brightness-110 transition-all disabled:opacity-50 flex justify-center items-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-5 h-5 animate-spin" />}
                <span>
                  {loading
                    ? t('setup.launching')
                    : deliveryMode === 'ASYNC_CHALLENGE'
                      ? 'Créer le Défi 48 h (QR & lien WhatsApp)'
                      : 'Ouvrir le salon Sphera Live'}
                </span>
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/25 rounded-xl text-red-400 text-xs sm:text-sm text-center font-medium">
              {error}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
