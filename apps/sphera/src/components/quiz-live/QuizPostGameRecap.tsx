import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkSimple,
  Check,
  CheckCircle,
  DownloadSimple,
  Fire,
  Sparkle,
  XCircle,
} from '@phosphor-icons/react';
import { syncQuizMistakesToMemory } from '../../services/spheraApi';
import { MathText } from './MathText';

export interface RecapItem {
  questionIndex: number;
  question: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  correct: boolean;
  explanation?: string | null;
  topicTag?: string | null;
}

interface QuizPostGameRecapProps {
  roomCode: string;
  quizTitle?: string;
  items: RecapItem[];
  isAuthenticated: boolean;
  maxStreak?: number;
}

export function QuizPostGameRecap({
  roomCode,
  quizTitle,
  items,
  isAuthenticated,
  maxStreak,
}: QuizPostGameRecapProps) {
  const navigate = useNavigate();
  const [savedToMemory, setSavedToMemory] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);
  const [showAll, setShowAll] = useState(false);

  if (items.length === 0) return null;

  const missed = items.filter((it) => !it.correct);
  const correctCount = items.length - missed.length;
  const accuracy = Math.round((correctCount / items.length) * 100);

  const missedTopics = Array.from(
    new Set(
      missed
        .map((m) => (m.topicTag && m.topicTag.trim() ? m.topicTag.trim() : m.question.slice(0, 65)))
        .filter(Boolean),
    ),
  ).slice(0, 5);

  const handleSyncMistakes = async () => {
    if (!isAuthenticated || missedTopics.length === 0 || savingMemory || savedToMemory) return;
    setSavingMemory(true);
    try {
      await syncQuizMistakesToMemory(roomCode, {
        missedTopics,
        quizTitle,
      });
      setSavedToMemory(true);
    } catch {
      // ignore silently
    } finally {
      setSavingMemory(false);
    }
  };

  const handleReviewInChat = () => {
    const prompt =
      missed.length > 0
        ? `Je viens de faire le défi Sphera Live « ${quizTitle || roomCode} » (${correctCount}/${items.length}). Explique-moi simplement et avec des exemples les notions que j'ai ratées : ${missedTopics.join(' ; ')}.`
        : `Je viens de réussir le défi Sphera Live « ${quizTitle || roomCode} » (${correctCount}/${items.length}) ! Propose-moi 3 questions pièges plus poussées pour aller encore plus loin.`;
    navigate('/chat', { state: { initialQuestion: prompt } });
  };

  const displayedItems = showAll ? items : missed.length > 0 ? missed : items.slice(0, 4);

  return (
    <div className="w-full max-w-2xl mx-auto space-y-5">
      {/* Compact Stats & Action Banner */}
      <div className="rounded-2xl border border-sphera-green/35 bg-gradient-to-br from-sphera-green/12 via-sphera-surface to-sphera-surface-2 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkle className="w-5 h-5 text-sphera-green" weight="fill" />
            <h3 className="font-display text-lg sm:text-xl font-bold text-white">
              Bilan pédagogique Sphera
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-full bg-sphera-bg border border-sphera-border text-white">
              {correctCount}/{items.length} ({accuracy}%)
            </span>
            {typeof maxStreak === 'number' && maxStreak >= 2 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-500/35 text-orange-400">
                <Fire className="w-3.5 h-3.5" weight="fill" />
                Série max {maxStreak}
              </span>
            )}
          </div>
        </div>

        {missed.length > 0 ? (
          <p className="text-xs sm:text-sm text-sphera-text-muted leading-relaxed">
            Tu as raté <strong className="text-white">{missed.length} question{missed.length > 1 ? 's' : ''}</strong>
            {missedTopics.length > 0 && (
              <>
                {' '}
                notamment sur : <span className="text-white/90">{missedTopics.slice(0, 3).join(', ')}</span>.
              </>
            )}
          </p>
        ) : (
          <p className="text-xs sm:text-sm text-sphera-green font-medium">
            Sans-faute impressionnant ! Tu maîtrises ce chapitre sur le bout des doigts.
          </p>
        )}

        {isAuthenticated ? (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleReviewInChat}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sphera-green hover:brightness-110 text-black font-bold text-xs sm:text-sm transition cursor-pointer"
            >
              <span>{missed.length > 0 ? 'Comprendre mes erreurs avec Sphera' : 'Aller plus loin avec Sphera'}</span>
              <ArrowRight className="w-4 h-4" weight="bold" />
            </button>

            {missed.length > 0 && (
              <button
                type="button"
                onClick={() => void handleSyncMistakes()}
                disabled={savingMemory || savedToMemory}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sphera-surface hover:bg-sphera-bg border border-sphera-border text-xs font-semibold text-white transition disabled:opacity-70 cursor-pointer"
              >
                {savedToMemory ? (
                  <>
                    <Check className="w-4 h-4 text-sphera-green" weight="bold" />
                    <span className="text-sphera-green">Ajouté à ta mémoire Sphera</span>
                  </>
                ) : (
                  <>
                    <BookmarkSimple className="w-4 h-4 text-sphera-green" />
                    <span>Enregistrer dans ma mémoire</span>
                  </>
                )}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <p className="text-xs text-sphera-text-muted">
              Crée un compte Sphera gratuit (10 générations/semaine) pour transformer tes erreurs en fiches, quiz et révisions guidées par matière.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to={`/register?utm_source=sphera_live&room=${encodeURIComponent(roomCode)}`}
                className="h-10 px-4 rounded-xl bg-sphera-green text-black font-bold text-xs sm:text-sm inline-flex items-center gap-2 hover:brightness-110 transition"
              >
                <span>
                  {missed.length > 0
                    ? 'Comprendre mes erreurs gratuitement'
                    : 'Créer mes propres défis sur Sphera'}
                </span>
                <ArrowRight className="w-4 h-4" weight="bold" />
              </Link>
              <Link
                to="/download?utm_source=sphera_live"
                className="h-10 px-3.5 rounded-xl bg-sphera-surface border border-sphera-border hover:border-sphera-green/40 text-white font-medium text-xs sm:text-sm inline-flex items-center gap-1.5 transition"
              >
                <DownloadSimple className="w-4 h-4 text-sphera-green" />
                <span>Télécharger l&apos;app</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Detailed Missed / All Questions List */}
      <div className="space-y-2.5 text-left">
        <div className="flex items-center justify-between px-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-sphera-text-muted">
            {showAll
              ? `Toutes les questions (${items.length})`
              : missed.length > 0
                ? `Tes questions à revoir (${missed.length})`
                : 'Aperçu des réponses'}
          </h4>
          {missed.length > 0 && missed.length < items.length && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="text-xs font-semibold text-sphera-green hover:underline cursor-pointer"
            >
              {showAll ? 'Voir uniquement mes erreurs' : `Tout afficher (${items.length})`}
            </button>
          )}
        </div>

        {displayedItems.map((item) => (
          <div
            key={item.questionIndex}
            className={`rounded-xl border p-4 space-y-2 ${
              item.correct
                ? 'border-sphera-green/25 bg-sphera-surface-2/60'
                : 'border-red-500/30 bg-red-950/15'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {item.correct ? (
                <CheckCircle className="w-5 h-5 text-sphera-green shrink-0 mt-0.5" weight="fill" />
              ) : (
                <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" weight="fill" />
              )}
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-semibold text-white">
                  <MathText text={item.question} />
                </p>
                {!item.correct && item.selectedIndex !== null && item.options[item.selectedIndex] && (
                  <p className="text-xs text-red-300">
                    Ta réponse : <MathText text={item.options[item.selectedIndex]} />
                  </p>
                )}
                {item.options[item.correctIndex] && (
                  <p className="text-xs text-sphera-green font-medium">
                    Bonne réponse : <MathText text={item.options[item.correctIndex]} />
                  </p>
                )}
                {item.explanation && (
                  <p className="text-xs text-sphera-text-muted leading-relaxed pt-1">
                    <MathText text={item.explanation} />
                  </p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
