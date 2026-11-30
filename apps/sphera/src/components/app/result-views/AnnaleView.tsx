import { useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Question as HelpCircle, Medal as Award, MagnifyingGlass as Search, CaretUpDown as ChevronsUpDown, Funnel as Filter, X } from '@phosphor-icons/react'
import DownloadPDFButton from '../../shared/DownloadPDFButton'
import { useDownloadPDF } from '../../../hooks/useDownloadPDF'
import type { WorkspaceSlots } from '../workspaceSlots'
import { useInlineSpheraAsk } from '../useInlineSpheraAsk'
import { formatText } from './formatText'
import { QuestionCard } from './AnnaleAnswers'

export function AnnaleView({
  annale,
  sourceName,
  sessionId,
  sessionType = 'annale',
  onAskQuestion,
  onSaveNote,
  workspaceSlots,
}: {
  annale: any;
  sourceName?: string;
  sessionId?: string | number | null;
  sessionType?: 'session' | 'annale';
  onAskQuestion?: (prompt: string) => void;
  onSaveNote?: (title: string, text: string) => Promise<void> | void;
  workspaceSlots?: WorkspaceSlots;
}) {
  const { t } = useTranslation('study')
  const rawAnnale = annale || {};
  let content = rawAnnale.content !== undefined ? rawAnnale.content : rawAnnale;
  if (typeof content === 'string') {
    try { content = JSON.parse(content); } catch {}
  }
  const mode: 'rapide' | 'complete' =
    rawAnnale?.type === 'annale_rapide'
      ? 'rapide'
      : rawAnnale?.type === 'annale_complete'
      ? 'complete'
      : (content?.mode === 'rapide' || rawAnnale?.mode === 'rapide' ? 'rapide' : 'complete');
  const isRawArray = Array.isArray(content);
  const rawSections: any[] = useMemo(
    () =>
      !isRawArray
        ? Array.isArray(content?.sections)
          ? content.sections
          : Array.isArray(content?.parties)
          ? content.parties
          : []
        : [],
    [isRawArray, content?.sections, content?.parties],
  );
  const hasSections = Array.isArray(rawSections) && rawSections.length > 0;
  const hasLegacy = !isRawArray && Array.isArray(content?.corrections) && content.corrections.length > 0;
  const hasQuestions = !isRawArray && Array.isArray(content?.questions) && content.questions.length > 0;
  const conseils = content?.conseils_generaux || rawAnnale?.conseils_generaux || [];
  const { isDownloading, generateAnnale } = useDownloadPDF();
  const inlineAsk = useInlineSpheraAsk({ sessionId, sessionType });

  const handleQuestionAsk = (key: string, questionNum: number | string, prompt: string) => {
    if (sessionId) {
      inlineAsk.ask(key, prompt, `Aide Sphera • Q${questionNum}`)
    } else if (onAskQuestion) {
      onAskQuestion(prompt)
    }
  }

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [areAllExpanded, setAreAllExpanded] = useState(false);

  // Flatten questions list to compute stats
  const allQuestions: any[] = useMemo(() => {
    if (isRawArray) return content;
    if (hasSections) {
      return rawSections.flatMap((s: any, sIdx: number) =>
        (s.questions || []).map((q: any, qIdx: number) => ({
          ...q,
          _secIdx: sIdx,
          _secName: s.nom || s.titre || `Section ${sIdx + 1}`,
          _key: `sec-${sIdx}-q-${qIdx}`,
          numero: q.numero || qIdx + 1,
        }))
      );
    }
    if (hasLegacy) return content.corrections.map((c: any, i: number) => ({ ...c, _key: `legacy-${i}`, numero: c.numero || i + 1 }));
    if (hasQuestions) return content.questions.map((q: any, i: number) => ({ ...q, _key: `q-${i}`, numero: q.numero || i + 1 }));
    return [];
  }, [content, isRawArray, hasSections, rawSections, hasLegacy, hasQuestions]);

  const totalQuestions = allQuestions.length;

  // Type counts
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: totalQuestions, qcm: 0, code: 0, preuve: 0, ouvert: 0 };
    allQuestions.forEach(q => {
      const t = (q.type || 'ouvert').toLowerCase().trim();
      if (counts[t] !== undefined) counts[t]++;
      else counts.ouvert++;
    });
    return counts;
  }, [allQuestions, totalQuestions]);

  const toggleQuestion = (key: string) => {
    setExpandedMap(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleAll = () => {
    const nextState = !areAllExpanded;
    setAreAllExpanded(nextState);
    const newMap: Record<string, boolean> = {};
    allQuestions.forEach(q => {
      newMap[q._key || `q-${q.numero}`] = nextState;
    });
    setExpandedMap(newMap);
  };

  // Filter questions based on search query and selected type
  const filterQuestion = (q: any) => {
    const normType = (q.type || 'ouvert').toLowerCase().trim();
    if (selectedType !== 'all') {
      if (selectedType === 'ouvert' && normType !== 'qcm' && normType !== 'code' && normType !== 'preuve') {
        // match
      } else if (normType !== selectedType) {
        return false;
      }
    }

    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase().trim();
    const statement = (q.enonce || q.question || '').toLowerCase();
    const answer = (q.reponse || q.reponse_attendue || q.reponse_courte || q.correction || q.answer || '').toLowerCase();
    const expl = (q.explication || '').toLowerCase();
    const sec = (q._secName || '').toLowerCase();
    return statement.includes(query) || answer.includes(query) || expl.includes(query) || sec.includes(query);
  };

  const annaleHeaderPortal = workspaceSlots?.headerSlot
    ? createPortal(
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#ff9800]/15 text-[#ff9800] border border-[#ff9800]/30 shrink-0">
              {mode === 'complete' ? 'Complète' : 'Rapide'}
            </span>
            <span className="text-xs text-sphera-text-muted truncate hidden sm:inline">
              {totalQuestions} question{totalQuestions > 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleAll}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sphera-surface hover:bg-sphera-surface-2 text-white border border-sphera-border transition-colors cursor-pointer"
              title={areAllExpanded ? t('resultViews.collapseAll') : t('resultViews.expandAll')}
            >
              <ChevronsUpDown className="w-3.5 h-3.5 text-[#ff9800]" />
              <span className="hidden md:inline">{areAllExpanded ? t('resultViews.collapseAll') : t('resultViews.expandAll')}</span>
            </button>
            <DownloadPDFButton
              onDownload={() => generateAnnale(annale, sourceName || content?.titre)}
              isDownloading={isDownloading}
              label="PDF"
              className="!px-2.5 !py-1.5 !text-xs !rounded-lg cursor-pointer"
            />
          </div>
        </div>,
        workspaceSlots.headerSlot
      )
    : null

  return (
    <div className="flex flex-col gap-5">
      {annaleHeaderPortal}

      {/* Top Action Bar fallback when rendered outside StudyWorkspacePanel */}
      {!workspaceSlots?.headerSlot && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAll}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sphera-surface hover:bg-sphera-surface-2 text-white border border-sphera-border transition-colors cursor-pointer"
            >
              <ChevronsUpDown className="w-3.5 h-3.5 text-[#ff9800]" />
              <span>{areAllExpanded ? t('resultViews.collapseAll') : t('resultViews.expandAll')}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <DownloadPDFButton
              onDownload={() => generateAnnale(annale, sourceName || content?.titre)}
              isDownloading={isDownloading}
              label={t('resultViews.downloadCorrection')}
            />
          </div>
        </div>
      )}

      {/* Header Card */}
      <div className="flex flex-col gap-4 p-5 rounded-2xl bg-sphera-bg border border-sphera-border/60">
        <div className="flex items-center justify-between pb-3 border-b border-sphera-border/60">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-xs text-[#ff9800] font-semibold flex items-center gap-2">
                <span>{t('resultViews.examCorrection')}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-sphera-surface border border-sphera-border text-sphera-text-muted font-normal">
                  {mode === 'complete' ? t('resultViews.completeMode') : t('resultViews.rapidMode')}
                </span>
              </p>
              <p className="text-xs text-sphera-text-muted mt-1">
                {t('resultViews.questionsCorrected', { count: totalQuestions })}
              </p>
            </div>
          </div>
          <span className="text-xs text-sphera-text-muted/60 font-mono">sphera.campussphere.app</span>
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-white font-display">
          {content?.titre || rawAnnale?.source_title || rawAnnale?.source_filename || t('resultViews.annaleTitle')}
        </h2>

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-sphera-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('resultViews.searchQuestionPlaceholder')}
              className="w-full pl-10 pr-9 py-2 bg-sphera-surface rounded-xl border border-sphera-border text-xs sm:text-sm text-white placeholder:text-sphera-text-muted/60 focus:outline-none focus:border-[#ff9800]/50 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sphera-text-muted hover:text-white p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Type Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[
              { id: 'all', label: t('resultViews.allQuestions'), count: typeCounts.all },
              { id: 'qcm', label: 'QCM', count: typeCounts.qcm },
              { id: 'code', label: 'Code', count: typeCounts.code },
              { id: 'preuve', label: 'Preuve', count: typeCounts.preuve },
              { id: 'ouvert', label: 'Ouvert', count: typeCounts.ouvert },
            ].map(filter => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setSelectedType(filter.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                  selectedType === filter.id
                    ? 'bg-[#ff9800] text-black shadow-sm'
                    : 'bg-sphera-surface hover:bg-sphera-surface-2 text-sphera-text-muted hover:text-white border border-sphera-border'
                }`}
              >
                <span>{filter.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${selectedType === filter.id ? 'bg-black/20 text-black' : 'bg-white/10 text-white/70'}`}>
                  {filter.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sections Structurées */}
      {hasSections && (
        <div className="space-y-6">
          {rawSections.map((section: any, sIdx: number) => {
            const secQuestions = (section.questions || []).map((q: any, qIdx: number) => ({
              ...q,
              _secIdx: sIdx,
              _secName: section.nom || section.titre || `Section ${sIdx + 1}`,
              _key: `sec-${sIdx}-q-${qIdx}`,
              numero: q.numero || qIdx + 1,
            }));

            const filteredSecQuestions = secQuestions.filter(filterQuestion);
            if (filteredSecQuestions.length === 0 && (searchQuery || selectedType !== 'all')) {
              return null;
            }

            return (
              <div key={sIdx} className="space-y-3">
                <div className="flex items-center gap-3 pb-2 border-b border-sphera-border/50">
                  <span className="flex-shrink-0 w-8 h-8 rounded-xl bg-[#ff9800]/20 text-[#ff9800] text-xs font-bold flex items-center justify-center">
                    {sIdx + 1}
                  </span>
                  <div className="flex-1">
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      {section.nom || section.titre || section.section || `Section ${sIdx + 1}`}
                    </h3>
                    <p className="text-xs text-sphera-text-muted">
                      {filteredSecQuestions.length} question{filteredSecQuestions.length > 1 ? 's' : ''} affichée{filteredSecQuestions.length > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredSecQuestions.map((q: any) => {
                    const askKey = `annale-${q._key}`
                    const inlineEntry = inlineAsk.entries[askKey]
                    return (
                      <QuestionCard
                        key={q._key}
                        question={q}
                        mode={mode}
                        isOpen={expandedMap[q._key] ?? areAllExpanded}
                        onToggle={() => toggleQuestion(q._key)}
                        onAskQuestion={(sessionId || onAskQuestion) ? (prompt) => handleQuestionAsk(askKey, q.numero, prompt) : undefined}
                        inlineEntry={inlineEntry}
                        onStopInline={() => inlineAsk.stop(askKey)}
                        onCloseInline={() => inlineAsk.close(askKey)}
                        onRetryInline={inlineEntry ? () => handleQuestionAsk(askKey, q.numero, inlineEntry.prompt) : undefined}
                        onSaveNote={onSaveNote}
                      />
                    )
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Legacy Format / Raw Array */}
      {(!hasSections && (hasLegacy || isRawArray || hasQuestions)) && (
        <div className="space-y-3">
          {allQuestions.filter(filterQuestion).map((q: any) => {
            const askKey = `annale-${q._key}`
            const inlineEntry = inlineAsk.entries[askKey]
            return (
              <QuestionCard
                key={q._key}
                question={q}
                mode={mode}
                isOpen={expandedMap[q._key] ?? areAllExpanded}
                onToggle={() => toggleQuestion(q._key)}
                onAskQuestion={(sessionId || onAskQuestion) ? (prompt) => handleQuestionAsk(askKey, q.numero, prompt) : undefined}
                inlineEntry={inlineEntry}
                onStopInline={() => inlineAsk.stop(askKey)}
                onCloseInline={() => inlineAsk.close(askKey)}
                onRetryInline={inlineEntry ? () => handleQuestionAsk(askKey, q.numero, inlineEntry.prompt) : undefined}
                onSaveNote={onSaveNote}
              />
            )
          })}
        </div>
      )}

      {/* Zero match state */}
      {totalQuestions > 0 && allQuestions.filter(filterQuestion).length === 0 && (
        <div className="p-8 text-center bg-sphera-surface-2 rounded-2xl border border-sphera-border">
          <Filter className="w-10 h-10 text-sphera-text-muted mx-auto mb-3 opacity-60" />
          <h3 className="text-base font-semibold text-white mb-1">Aucune question trouvée</h3>
          <p className="text-xs text-sphera-text-muted">
            Aucun résultat ne correspond aux filtres actuels ({selectedType !== 'all' ? `filtre: ${selectedType}` : ''} {searchQuery ? `"${searchQuery}"` : ''}).
          </p>
          <button
            type="button"
            onClick={() => { setSearchQuery(''); setSelectedType('all'); }}
            className="mt-4 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sphera-surface text-white border border-sphera-border hover:bg-sphera-surface-2 transition-colors cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        </div>
      )}

      {/* Fallback si aucun contenu reconnu */}
      {totalQuestions === 0 && (
        <div className="p-8 text-center bg-sphera-surface-2 rounded-2xl border border-sphera-border opacity-60">
          <HelpCircle className="w-12 h-12 text-sphera-text-muted mx-auto mb-4" />
          <h3 className="text-lg font-medium text-white mb-1">Aucune correction trouvée</h3>
          <p className="text-sm text-sphera-text-muted max-w-md mx-auto">
            La correction n'a pas pu être structurée correctement, ou le format est non reconnu.
          </p>
        </div>
      )}

      {/* Conseils Stratégiques pour l'Épreuve */}
      {Array.isArray(conseils) && conseils.length > 0 && (
        <div className="sphera-card p-6 border-[#ff9800]/30 bg-[#ff9800]/5 mt-4">
          <h3 className="text-[#ff9800] font-bold flex items-center gap-2 mb-4 text-base">
            <Award className="w-5 h-5" /> Conseils Stratégiques pour l'Épreuve
          </h3>
          <ul className="space-y-3">
            {conseils.map((c: string, i: number) => (
              <li key={i} className="flex items-start gap-3 text-sm text-white/90">
                <span className="text-[#ff9800] font-bold">→</span>
                <div className="flex-1 leading-relaxed">{formatText(c)}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
