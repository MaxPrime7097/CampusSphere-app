import React, { useState, useEffect, useRef } from 'react'
import { CheckCircle as CheckCircle2, Lightbulb, CaretDown as ChevronDown, CaretRight as ChevronRight, Code as Code2, Calculator, AlignLeft, Target, BookOpen, BookmarkSimple as BookMarked, Lightning as Zap, Sparkle as Sparkles, Check, Copy, Scales, ChatCircle } from '@phosphor-icons/react'
import { InlineSpheraAnswerCard, type InlineAskEntry } from '../InlineSpheraExplanation'
import { isTextEnglish } from '../../../utils/detectLanguage'
import { formatText } from './formatText'

// ────────────────────────────────────────────────────────────────────────────
// ANNALE VIEW (V2)
// ────────────────────────────────────────────────────────────────────────────

const TYPE_CONFIG = {
  qcm: { label: "QCM", icon: <CheckCircle2 className="w-3 h-3" />, color: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/25" },
  code: { label: "Code", icon: <Code2 className="w-3 h-3" />, color: "bg-violet-500/15 text-violet-400 ring-violet-500/25" },
  preuve: { label: "Preuve", icon: <Calculator className="w-3 h-3" />, color: "bg-blue-500/15 text-blue-400 ring-blue-500/25" },
  ouvert: { label: "Ouvert", icon: <AlignLeft className="w-3 h-3" />, color: "bg-[#ff9800]/15 text-[#ff9800] ring-[#ff9800]/25" },
} as const;

function TypeBadge({ type }: { type: string }) {
  const normType = (type || 'ouvert').toLowerCase().trim();
  const cfg = TYPE_CONFIG[normType as keyof typeof TYPE_CONFIG] ?? TYPE_CONFIG.ouvert;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ring-1 ${cfg.color}`}>
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

function QcmAnswer({ reponse, explication }: { reponse: string; explication?: string }) {
  const letterMatch = reponse.match(/\b([A-D])\b/i);
  const letter = letterMatch ? letterMatch[1].toUpperCase() : null;

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3.5 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
        {letter && (
          <span className="flex-shrink-0 w-9 h-9 rounded-lg bg-emerald-500 text-black font-extrabold text-base flex items-center justify-center shadow-md shadow-emerald-500/20">
            {letter}
          </span>
        )}
        <div className="flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-1">
            Réponse Validée
          </p>
          <div className="text-sm font-medium text-white/95 leading-relaxed">
            {formatText(reponse)}
          </div>
        </div>
      </div>

      {explication && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-sphera-surface-2 border border-sphera-border">
          <Lightbulb className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400/90 mb-1">
              Justification & Analyse
            </p>
            <div className="text-sm text-white/80 leading-relaxed">
              {formatText(explication)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CodeAnswer({ reponse, explication }: { reponse: string; explication?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(reponse).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl overflow-hidden border border-violet-500/30 bg-[#0d0d12] shadow-lg">
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#161622] border-b border-violet-500/20">
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5 mr-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
            </div>
            <Code2 className="w-3.5 h-3.5 text-violet-400" />
            <span className="text-xs font-semibold text-violet-300 font-mono">Solution de Code</span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400 font-semibold">Copié !</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copier le code</span>
              </>
            )}
          </button>
        </div>
        <pre className="p-4 text-xs sm:text-sm text-emerald-300 font-mono leading-relaxed overflow-x-auto whitespace-pre-wrap selection:bg-violet-500/30">
          <code>{reponse}</code>
        </pre>
      </div>

      {explication && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/25">
          <Code2 className="w-4 h-4 text-violet-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-400 mb-1">
              Explication de l'algorithme
            </p>
            <div className="text-sm text-white/80 leading-relaxed">
              {formatText(explication)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProofAnswer({ reponse, explication }: { reponse: string; explication?: string }) {
  const steps = reponse.split(/\n+/).filter(line => line.trim().length > 0);
  const isMultiStep = steps.length > 1;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-4 space-y-3">
        <div className="flex items-center gap-2 text-blue-400">
          <Calculator className="w-4 h-4" />
          <span className="text-xs font-bold uppercase tracking-wider">Démonstration Pas à Pas</span>
        </div>

        {isMultiStep ? (
          <div className="space-y-2.5">
            {steps.map((step, idx) => (
              <div key={idx} className="flex items-start gap-3 p-2.5 rounded-lg bg-sphera-surface/50 border border-blue-500/15">
                <span className="flex-shrink-0 w-5 h-5 rounded-md bg-blue-500/20 text-blue-400 text-xs font-bold font-mono flex items-center justify-center mt-0.5">
                  {idx + 1}
                </span>
                <div className="flex-1 text-sm text-white/90 leading-relaxed font-mono">
                  {formatText(step)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-white/90 leading-relaxed font-mono border-l-2 border-blue-500/40 pl-4 py-1">
            {formatText(reponse)}
          </div>
        )}
      </div>

      {explication && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25">
          <BookOpen className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400 mb-1">
              Raisonnement & Principes
            </p>
            <div className="text-sm text-white/80 leading-relaxed">
              {formatText(explication)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function OpenAnswer({ reponse, explication }: { reponse: string; explication?: string }) {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3.5 p-4 rounded-xl bg-sphera-surface-2 border border-sphera-border">
        <Target className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-1">
            Solution Détaillée
          </p>
          <div className="text-sm text-white/95 leading-relaxed font-medium">
            {formatText(reponse)}
          </div>
        </div>
      </div>

      {explication && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25">
          <BookOpen className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400 mb-1">
              Explication & Approfondissement
            </p>
            <div className="text-sm text-white/80 leading-relaxed">
              {formatText(explication)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AdaptiveAnswer({ question }: { question: any }) {
  const normType = (question.type || 'ouvert').toLowerCase().trim();
  const reponse = question.reponse || question.reponse_attendue || question.reponse_courte || question.correction || question.answer || question.solution || '';
  const explication = question.explication || question.justification || question.raisonnement || '';

  return (
    <div className="space-y-3 mt-3">
      {normType === 'qcm' && <QcmAnswer reponse={reponse} explication={explication} />}
      {normType === 'code' && <CodeAnswer reponse={reponse} explication={explication} />}
      {normType === 'preuve' && <ProofAnswer reponse={reponse} explication={explication} />}
      {normType !== 'qcm' && normType !== 'code' && normType !== 'preuve' && (
        <OpenAnswer reponse={reponse} explication={explication} />
      )}

      {/* Étapes de résolution si structurées */}
      {Array.isArray(question.etapes_resolution) && question.etapes_resolution.length > 0 && (
        <div className="p-4 rounded-xl bg-sphera-surface-2 border border-sphera-border space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted">
            Étapes de Résolution Détaillées
          </p>
          <div className="space-y-2">
            {question.etapes_resolution.map((etape: string, idx: number) => (
              <div key={idx} className="flex items-start gap-3 text-sm text-white/85">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-sphera-surface border border-sphera-border text-xs font-bold flex items-center justify-center text-sphera-text-muted mt-0.5">
                  {idx + 1}
                </span>
                <div className="flex-1 leading-relaxed">{formatText(etape)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Barème de notation si fourni */}
      {Array.isArray(question.bareme) && question.bareme.length > 0 && (
        <div className="p-4 rounded-xl bg-sphera-surface-2 border border-sphera-border space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-sphera-text-muted">
            Barème Indicatif
          </p>
          <div className="divide-y divide-sphera-border">
            {question.bareme.map((b: any, idx: number) => (
              <div key={idx} className="py-2 flex items-center justify-between text-xs">
                <span className="text-white/85">{b.critere || b.element || `Critère ${idx + 1}`}</span>
                <span className="font-semibold text-emerald-400 font-mono ml-4">
                  {b.points !== undefined ? `${b.points} pt${b.points > 1 ? 's' : ''}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Référence au cours */}
      {(question.source_cours || question.chapitre) && (
        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-purple-500/10 border border-purple-500/20">
          <BookMarked className="w-4 h-4 text-purple-400 flex-shrink-0" />
          <div className="text-xs">
            <span className="font-bold text-purple-400 uppercase tracking-wider mr-2">Référence cours :</span>
            <span className="text-white/80">{question.source_cours || question.chapitre}</span>
          </div>
        </div>
      )}

      {/* À retenir / Piège fréquent */}
      {(question.a_retenir || question.piege_frequent || question.pieges_frequents) && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#ff9800]/10 border border-[#ff9800]/25">
          <Lightbulb className="w-4 h-4 text-[#ff9800] flex-shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <p className="font-bold text-[#ff9800] uppercase tracking-wider mb-1">
              À Retenir / Piège Fréquent
            </p>
            <div className="text-white/85 leading-relaxed">
              {formatText(
                question.a_retenir ||
                question.piege_frequent ||
                (Array.isArray(question.pieges_frequents) ? question.pieges_frequents.join(' • ') : question.pieges_frequents)
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AskSpheraButton({
  questionNum,
  enonce,
  onAskQuestion,
}: {
  questionNum: number | string;
  enonce: string;
  onAskQuestion?: (prompt: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as any)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  if (!onAskQuestion) return null;

  const enonceShort = enonce ? (enonce.length > 80 ? enonce.slice(0, 80) + '...' : enonce) : '';
  const isEn = isTextEnglish(enonce);

  return (
    <div className="relative inline-block" ref={containerRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((v) => !v);
        }}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-sphera-green hover:border-sphera-green/50 transition-all cursor-pointer shadow-xs active:scale-95"
        title="Poser une question ciblée à Sphera sur cette correction"
      >
        <Sparkles weight="fill" className="w-3.5 h-3.5 text-sphera-green" />
        <span>Demander à Sphera</span>
        <ChevronDown className={`w-3 h-3 text-sphera-text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 bottom-full mb-2 w-72 sm:w-80 p-2 rounded-xl border border-sphera-border bg-sphera-surface-2/95 backdrop-blur-md shadow-2xl z-50 text-xs animate-in fade-in zoom-in-95 duration-150 space-y-1 origin-bottom-right"
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-sphera-text-muted">
            Actions rapides Q{questionNum}
          </div>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onAskQuestion(
                isEn
                  ? `Can you explain step-by-step the solution to question Q${questionNum}: "${enonceShort}"? Please detail the reasoning and key formulas clearly in English.`
                  : `Peux-tu m'expliquer pas à pas la correction de la question Q${questionNum} : "${enonceShort}" ? Je n'ai pas bien compris le raisonnement.`
              );
            }}
            className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-sphera-surface transition-colors group cursor-pointer"
          >
            <ChatCircle weight="duotone" className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-white font-medium group-hover:text-sphera-green transition-colors">Expliquer cette question</p>
              <p className="text-[11px] text-sphera-text-muted truncate">Détailler le raisonnement et les formules</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onAskQuestion(
                isEn
                  ? `Give me a similar practice exercise to question Q${questionNum} ("${enonceShort}") with its full statement and step-by-step solution in English.`
                  : `Donne-moi un exercice d'entraînement similaire à la question Q${questionNum} ("${enonceShort}") avec son énoncé complet et sa correction détaillée.`
              );
            }}
            className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-sphera-surface transition-colors group cursor-pointer"
          >
            <Target weight="duotone" className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-white font-medium group-hover:text-cyan-400 transition-colors">Exercice similaire</p>
              <p className="text-[11px] text-sphera-text-muted truncate">S'entraîner sur la même notion avec corrigé</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onAskQuestion(
                isEn
                  ? `For question Q${questionNum} ("${enonceShort}"), are there alternative valid solution methods accepted in grading? Explain clearly in English.`
                  : `Pour la question Q${questionNum}, je voudrais tester une autre méthode de résolution. Peux-tu analyser si d'autres démarches sont acceptées au barème ?`
              );
            }}
            className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-sphera-surface transition-colors group cursor-pointer"
          >
            <Scales weight="duotone" className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-white font-medium group-hover:text-purple-400 transition-colors">Tester une autre méthode</p>
              <p className="text-[11px] text-sphera-text-muted truncate">Vérifier la validité et le barème indicatif</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onAskQuestion(
                isEn
                  ? `What are the classic exam pitfalls and writing tips for question Q${questionNum} ("${enonceShort}") to earn full credit? Answer clearly in English.`
                  : `Quels sont les pièges classiques et astuces de rédaction pour la question Q${questionNum} ? Comment s'assurer d'obtenir le maximum de points ?`
              );
            }}
            className="flex items-start gap-2.5 w-full p-2 rounded-lg text-left hover:bg-sphera-surface transition-colors group cursor-pointer"
          >
            <Zap weight="duotone" className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-white font-medium group-hover:text-amber-400 transition-colors">Astuces & pièges d'examen</p>
              <p className="text-[11px] text-sphera-text-muted truncate">Ce que les examinateurs sanctionnent</p>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}

export function QuestionCard({
  question,
  mode,
  isOpen,
  onToggle,
  onAskQuestion,
  inlineEntry,
  onStopInline,
  onCloseInline,
  onRetryInline,
  onSaveNote,
}: {
  question: any;
  mode?: 'complete' | 'rapide';
  isOpen?: boolean;
  onToggle?: () => void;
  onAskQuestion?: (prompt: string) => void;
  inlineEntry?: InlineAskEntry;
  onStopInline?: () => void;
  onCloseInline?: () => void;
  onRetryInline?: () => void;
  onSaveNote?: (title: string, text: string) => Promise<void> | void;
}) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = isOpen !== undefined ? isOpen : localOpen;
  const toggle = onToggle ?? (() => setLocalOpen(v => !v));

  const num = question.numero || 1;
  const enonce = question.enonce || question.question || '';
  const pts = question.points ? `${question.points} pt${question.points > 1 ? 's' : ''}` : null;
  const repDirecte = question.reponse || question.reponse_attendue || question.reponse_courte || question.correction || question.answer || question.solution || '';

  if (mode === 'rapide') {
    return (
      <div className="sphera-card p-4 hover:border-[#ff9800]/30 transition-all duration-200 mb-3">
        <div className="flex items-start gap-3">
          <span className="flex-shrink-0 min-w-[2rem] h-7 rounded-lg bg-[#ff9800]/15 text-[#ff9800] text-xs font-bold flex items-center justify-center ring-1 ring-[#ff9800]/25 px-2">
            Q{num}
          </span>
          <div className="flex-1 space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-sm font-semibold text-white leading-relaxed">
                {formatText(enonce)}
              </div>
              <div className="flex items-center gap-2">
                {pts && (
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-sphera-surface border border-sphera-border text-sphera-text-muted">
                    {pts}
                  </span>
                )}
                {question.type && <TypeBadge type={question.type} />}
              </div>
            </div>

            <div className="text-sm text-emerald-400 font-medium leading-relaxed bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
              {formatText(repDirecte)}
            </div>

            <div className="flex items-center justify-between pt-1 gap-2 flex-wrap">
              {(question.explication || question.source_cours || question.a_retenir) ? (
                <button
                  type="button"
                  onClick={() => setLocalOpen(v => !v)}
                  className="text-xs text-[#ff9800] hover:text-[#ff9800]/80 font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  {localOpen ? 'Masquer les détails' : 'Afficher l\'explication et les détails'}
                  <ChevronDown className={`w-3 h-3 transition-transform ${localOpen ? 'rotate-180' : ''}`} />
                </button>
              ) : <div />}
              <AskSpheraButton questionNum={num} enonce={enonce} onAskQuestion={onAskQuestion} />
            </div>

            {localOpen && (
              <div className="pt-2 animate-in fade-in">
                <AdaptiveAnswer question={question} />
              </div>
            )}

            {inlineEntry && onStopInline && onCloseInline && (
              <InlineSpheraAnswerCard
                entry={inlineEntry}
                onStop={onStopInline}
                onClose={onCloseInline}
                onRetry={onRetryInline}
                onSaveNote={onSaveNote}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sphera-card overflow-hidden hover:border-[#ff9800]/30 transition-all duration-200 mb-3">
      <button
        type="button"
        onClick={toggle}
        className="w-full flex items-start gap-3 px-5 py-4 text-left hover:bg-sphera-surface-2 transition-colors cursor-pointer"
      >
        <span className="flex-shrink-0 min-w-[2rem] h-7 rounded-lg bg-[#ff9800]/15 text-[#ff9800] text-xs font-bold flex items-center justify-center ring-1 ring-[#ff9800]/25 px-2 mt-0.5">
          Q{num}
        </span>
        <div className="flex-1 text-sm font-semibold text-white leading-relaxed">
          {formatText(enonce)}
        </div>
        <div className="flex-shrink-0 flex items-center gap-2 mt-0.5">
          {pts && (
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-sphera-surface border border-sphera-border text-sphera-text-muted hidden sm:inline-flex">
              {pts}
            </span>
          )}
          {question.type && <TypeBadge type={question.type} />}
          <div className="w-6 h-6 rounded-md bg-sphera-surface flex items-center justify-center text-sphera-text-muted">
            {open ? <ChevronDown className="w-4 h-4 text-white" /> : <ChevronRight className="w-4 h-4" />}
          </div>
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 pt-1 space-y-3 animate-in fade-in slide-in-from-top-1 border-t border-sphera-border/40">
          <AdaptiveAnswer question={question} />
          <div className="flex items-center justify-between pt-3 border-t border-sphera-border/30">
            <span className="text-[11px] text-sphera-text-muted">Besoin d'aide ou d'approfondir cette question ?</span>
            <AskSpheraButton questionNum={num} enonce={enonce} onAskQuestion={onAskQuestion} />
          </div>
          {inlineEntry && onStopInline && onCloseInline && (
            <InlineSpheraAnswerCard
              entry={inlineEntry}
              onStop={onStopInline}
              onClose={onCloseInline}
              onRetry={onRetryInline}
              onSaveNote={onSaveNote}
            />
          )}
        </div>
      )}
    </div>
  );
}
