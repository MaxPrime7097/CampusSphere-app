import React, { useState, useEffect, useCallback, useRef, useMemo, memo, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { List, CheckCircle as CheckCircle2, CaretDown as ChevronDown, CaretRight as ChevronRight, Lightning as Zap, GitFork, Crosshair as LocateFixed, Sparkle as Sparkles, ArrowsOut as Maximize2, ArrowsIn as Minimize2, Eye, X } from '@phosphor-icons/react'
import ReactFlow, { Background, Controls, Handle, Position, type Node, type Edge, type NodeProps, type ReactFlowInstance } from 'reactflow'
import 'reactflow/dist/style.css'
import type { WorkspaceSlots } from '../workspaceSlots'
import { InlineSpheraAnswerCard } from '../InlineSpheraExplanation'
import { useInlineSpheraAsk } from '../useInlineSpheraAsk'
import { isTextEnglish } from '../../../utils/detectLanguage'
import { saveSessionStudyProgress } from '../../../services/spheraApi'
import { useSessionStudyProgressQuery, invalidateSessionStudyProgress } from '../../../hooks/useSpheraQueries'
import { formatText } from './formatText'

interface FlowData {
  nodes: Node[];
  edges: Edge[];
}

const MINDMAP_COULEURS: Record<string, { hex: string; bg: string; border: string; glow: string; text: string }> = {
  vert: { hex: '#10B981', bg: 'rgba(6, 78, 59, 0.45)', border: '#10b981', glow: 'rgba(16, 185, 129, 0.35)', text: '#34d399' },
  bleu: { hex: '#3B82F6', bg: 'rgba(30, 58, 138, 0.45)', border: '#3b82f6', glow: 'rgba(59, 130, 246, 0.35)', text: '#60a5fa' },
  orange: { hex: '#F59E0B', bg: 'rgba(120, 53, 15, 0.45)', border: '#f59e0b', glow: 'rgba(245, 158, 11, 0.35)', text: '#fbbf24' },
  violet: { hex: '#A855F7', bg: 'rgba(88, 28, 135, 0.45)', border: '#a855f7', glow: 'rgba(168, 85, 247, 0.35)', text: '#c084fc' },
  rose: { hex: '#EC4899', bg: 'rgba(131, 24, 67, 0.45)', border: '#ec4899', glow: 'rgba(236, 72, 153, 0.35)', text: '#f472b6' },
  cyan: { hex: '#06B6D4', bg: 'rgba(22, 78, 99, 0.45)', border: '#06b6d4', glow: 'rgba(6, 182, 212, 0.35)', text: '#22d3ee' },
};

function getBranchColor(couleurStr?: string, index: number = 0) {
  const c = String(couleurStr || '').toLowerCase();
  if (c.includes('vert') || c === 'green') return MINDMAP_COULEURS.vert;
  if (c.includes('bleu') || c === 'blue') return MINDMAP_COULEURS.bleu;
  if (c.includes('orange')) return MINDMAP_COULEURS.orange;
  if (c.includes('violet') || c === 'purple') return MINDMAP_COULEURS.violet;
  if (c.includes('rose') || c === 'pink') return MINDMAP_COULEURS.rose;
  if (c.includes('cyan')) return MINDMAP_COULEURS.cyan;
  const palette = [MINDMAP_COULEURS.vert, MINDMAP_COULEURS.bleu, MINDMAP_COULEURS.orange, MINDMAP_COULEURS.violet, MINDMAP_COULEURS.rose, MINDMAP_COULEURS.cyan];
  return palette[index % palette.length];
}

interface CentralNodeData {
  centralNode: string;
  branchCount: number;
  masteryPct: number;
}

interface BranchNodeData {
  label: string;
  branchIndex: number;
  subCount: number;
  isCollapsed: boolean;
  isMastered: boolean;
  colorHex: string;
  onToggleBranch: (idx: number) => void;
}

interface SubNodeData {
  label: string;
  isMastered: boolean;
}

const MindmapCentralNode = memo(function MindmapCentralNode({ data }: NodeProps<CentralNodeData>) {
  const { t } = useTranslation('study');
  return (
    <>
      <Handle type="source" position={Position.Right} className="!bg-transparent !border-0 !w-1 !h-1" />
      {data.branchCount === 0 ? (
        <div className="p-3 text-center select-none font-bold text-sm text-white">
          {data.centralNode}
        </div>
      ) : (
        <div className="flex flex-col items-start p-3 select-none cursor-pointer">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-0.5">
            {t('mindmap.centralTopicBadge')}
          </span>
          <span className="font-bold text-sm text-white leading-snug">
            {data.centralNode}
          </span>
          <span className="text-[10px] text-sphera-text-muted mt-1 font-mono">
            {t('mindmap.branchSummaryStats', { count: data.branchCount, pct: data.masteryPct })}
          </span>
        </div>
      )}
    </>
  );
});

const MindmapBranchNode = memo(function MindmapBranchNode({ data }: NodeProps<BranchNodeData>) {
  const { t } = useTranslation('study');
  return (
    <>
      <Handle type="target" position={Position.Left} className="!bg-transparent !border-0 !w-1 !h-1" />
      <Handle type="source" position={Position.Right} className="!bg-transparent !border-0 !w-1 !h-1" />
      <div className="flex items-center justify-between gap-2.5 p-2.5 text-left select-none cursor-pointer">
        <div className="flex items-center gap-2 min-w-0">
          {data.isMastered ? (
            <CheckCircle2 weight="fill" className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: data.colorHex }}
            />
          )}
          <span className={`font-semibold text-xs sm:text-sm leading-tight truncate ${data.isMastered ? 'text-emerald-300' : 'text-white'}`}>
            {data.label}
          </span>
        </div>
        {data.subCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleBranch(data.branchIndex);
            }}
            className={`shrink-0 text-[10px] px-2 py-0.5 rounded-full font-bold transition-all border flex items-center gap-0.5 cursor-pointer ${
              data.isCollapsed
                ? 'bg-sphera-surface-2 text-sphera-text-muted border-sphera-border hover:text-white'
                : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
            }`}
            title={data.isCollapsed ? t('mindmap.expandSubBranches') : t('mindmap.collapseSubBranches')}
            aria-label={
              data.isCollapsed
                ? t('mindmap.expandBranchAria', { label: data.label })
                : t('mindmap.collapseBranchAria', { label: data.label })
            }
            aria-expanded={!data.isCollapsed}
          >
            <span>{data.isCollapsed ? `+ ${data.subCount}` : `- ${data.subCount}`}</span>
          </button>
        )}
      </div>
    </>
  );
});

const MindmapSubNode = memo(function MindmapSubNode({ data }: NodeProps<SubNodeData>) {
  return (
    <>
      <Handle type="target" position={Position.Left} className="!bg-transparent !border-0 !w-1 !h-1" />
      <div className="flex items-start gap-1.5 p-2 text-xs leading-snug select-none cursor-pointer">
        {data.isMastered ? (
          <CheckCircle2 weight="fill" className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <span className="text-sphera-text-muted text-[10px] mt-0.5">•</span>
        )}
        <span className={data.isMastered ? 'text-emerald-300 font-medium' : 'text-white/90'}>
          {data.label}
        </span>
      </div>
    </>
  );
});

const mindmapNodeTypes = {
  mindmapCentral: MindmapCentralNode,
  mindmapBranch: MindmapBranchNode,
  mindmapSub: MindmapSubNode,
} as const;

export function MindmapView({
  content,
  sessionId,
  sessionType = 'session',
  artefactId,
  onGenerateBranchQuiz,
  onSaveNote,
  workspaceSlots,
}: {
  content: any
  sessionId?: string | number | null
  sessionType?: 'session' | 'annale'
  artefactId?: string | number
  onGenerateBranchQuiz?: (branchTitle: string, branchSummary: string) => void
  onSaveNote?: (title: string, text: string) => Promise<void> | void
  workspaceSlots?: WorkspaceSlots
}) {
  const { t } = useTranslation('study')
  const mapData = content?.mindmap || content || {};
  const centralNode = mapData?.noeud_central || mapData?.titre || t('mindmap.defaultCentralConcept');
  const branches: any[] = useMemo(
    () => (Array.isArray(mapData?.branches) ? mapData.branches : []),
    [mapData?.branches]
  );

  const [viewMode, setViewMode] = useState<'canvas' | 'tree'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'tree' : 'canvas'
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [collapsedBranches, setCollapsedBranches] = useState<Record<number, boolean>>({});
  const [testMode, setTestMode] = useState(false);
  const [selectedConcept, setSelectedConcept] = useState<{
    id: string;
    label: string;
    branchLabel: string;
    branchSummary: string;
    colorHex: string;
    isSubConcept: boolean;
  } | null>(null);
  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);

  const inlineAsk = useInlineSpheraAsk({ sessionId, sessionType });

  // Persistent concept mastery state (localStorage + cross-device backend sync)
  const { data: mmServerProgress } = useSessionStudyProgressQuery(sessionType === 'session' ? sessionId : null);
  const masteryStorageKey = useMemo(
    () => `sphera_mm_mastered_${sessionId || 'local'}_${artefactId || 'main'}`,
    [sessionId, artefactId]
  );

  const [masteredIds, setMasteredIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(masteryStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch {}
    return new Set();
  });
  const masteredIdsRef = useRef<Set<string>>(masteredIds);
  masteredIdsRef.current = masteredIds;

  useEffect(() => {
    const serverNodes = mmServerProgress?.masteredMindmapNodes;
    if (serverNodes && typeof serverNodes === 'object') {
      const synced = Object.entries(serverNodes)
        .filter(([, v]) => Boolean(v))
        .map(([k]) => k);
      if (synced.length > 0) {
        setMasteredIds((prev) => {
          const merged = new Set([...Array.from(prev), ...synced]);
          masteredIdsRef.current = merged;
          return merged;
        });
      }
    }
  }, [mmServerProgress]);

  useEffect(() => {
    try {
      localStorage.setItem(masteryStorageKey, JSON.stringify(Array.from(masteredIds)));
    } catch {}
  }, [masteredIds, masteryStorageKey]);

  const toggleMastered = useCallback((conceptId: string) => {
    const next = new Set(masteredIdsRef.current);
    if (next.has(conceptId)) next.delete(conceptId);
    else next.add(conceptId);
    masteredIdsRef.current = next;
    setMasteredIds(next);

    if (sessionId && sessionType === 'session') {
      const record: Record<string, boolean> = {};
      next.forEach((id) => { record[id] = true; });
      void saveSessionStudyProgress(sessionId, { masteredMindmapNodes: record })
        .then(() => invalidateSessionStudyProgress(sessionId))
        .catch(() => {});
    }
  }, [sessionId, sessionType]);

  const toggleBranch = useCallback((idx: number) => {
    setCollapsedBranches(prev => ({ ...prev, [idx]: !prev[idx] }));
  }, []);

  const expandAll = () => {
    setTestMode(false);
    setCollapsedBranches({});
    setTimeout(() => {
      reactFlowInstance.current?.fitView({ padding: 0.2, duration: 300 });
    }, 50);
  };

  const collapseAll = () => {
    const all: Record<number, boolean> = {};
    branches.forEach((_, i) => { all[i] = true; });
    setCollapsedBranches(all);
    setTimeout(() => {
      reactFlowInstance.current?.fitView({ padding: 0.2, duration: 300 });
    }, 50);
  };

  const handleToggleTestMode = () => {
    const next = !testMode;
    setTestMode(next);
    if (next) {
      const all: Record<number, boolean> = {};
      branches.forEach((_, i) => { all[i] = true; });
      setCollapsedBranches(all);
      setTimeout(() => {
        reactFlowInstance.current?.fitView({ padding: 0.22, duration: 300 });
      }, 50);
    } else {
      setCollapsedBranches({});
      setTimeout(() => {
        reactFlowInstance.current?.fitView({ padding: 0.2, duration: 300 });
      }, 50);
    }
  };

  const handleRecenter = () => {
    reactFlowInstance.current?.fitView({ padding: 0.2, duration: 400 });
  };

  const getBranchSummary = useCallback((b: any): string => {
    const subs: any[] = Array.isArray(b?.sous_branches) ? b.sous_branches : [];
    const subLabels = subs.map((sb) =>
      typeof sb === 'string' ? sb : (sb.label || sb.nom || sb.texte || '')
    ).filter(Boolean);
    return subLabels.length > 0 ? `${b.label} : ${subLabels.join(', ')}` : String(b?.label || '');
  }, []);

  const selectBranchConcept = useCallback((branchIdx: number, subIdx?: number) => {
    const b = branches[branchIdx];
    if (!b) return;
    const color = getBranchColor(b.couleur, branchIdx);
    const branchSummary = getBranchSummary(b);
    if (subIdx !== undefined) {
      const subs: any[] = Array.isArray(b.sous_branches) ? b.sous_branches : [];
      const sb = subs[subIdx];
      if (!sb) return;
      const subLabel = typeof sb === 'string' ? sb : (sb.label || sb.nom || sb.texte || JSON.stringify(sb));
      setSelectedConcept({
        id: `branch-${branchIdx}-sub-${subIdx}`,
        label: subLabel,
        branchLabel: b.label,
        branchSummary,
        colorHex: color.hex,
        isSubConcept: true,
      });
    } else {
      setSelectedConcept({
        id: `branch-${branchIdx}`,
        label: b.label,
        branchLabel: b.label,
        branchSummary,
        colorHex: color.hex,
        isSubConcept: false,
      });
    }
  }, [branches, getBranchSummary]);

  const onNodeClick = (_event: React.MouseEvent, node: Node) => {
    const subMatch = node.id.match(/^branch-(\d+)-sub-(\d+)$/);
    if (subMatch) {
      selectBranchConcept(parseInt(subMatch[1], 10), parseInt(subMatch[2], 10));
      return;
    }
    if (node.id.startsWith('branch-')) {
      const idx = parseInt(node.id.replace('branch-', ''), 10);
      if (!isNaN(idx)) {
        selectBranchConcept(idx);
        // In visual test mode, clicking a collapsed branch reveals it for verification
        if (collapsedBranches[idx]) {
          toggleBranch(idx);
        }
      }
    } else if (node.id === 'central') {
      const anyCollapsed = branches.some((_, i) => collapsedBranches[i]);
      if (anyCollapsed) {
        expandAll();
      } else {
        collapseAll();
      }
    }
  };

  const triggerExplainConcept = (concept: NonNullable<typeof selectedConcept>) => {
    if (!sessionId) return;
    const isEn = isTextEnglish(`${centralNode} ${concept.branchLabel} ${concept.label}`);
    const prompt = isEn
      ? `In the context of "${centralNode}" (branch "${concept.branchLabel}"), clearly and concisely explain the concept "${concept.label}" in English based on the course, with a concrete example and how it connects to the rest of the chapter.`
      : `Dans le cadre du cours « ${centralNode} » (branche « ${concept.branchLabel} »), explique clairement et de façon concise le concept « ${concept.label} » à partir du cours, avec un exemple concret et son lien avec le reste du chapitre.`;
    inlineAsk.ask(
      `mm-${concept.id}`,
      prompt,
      isEn ? `Concept • ${concept.label}` : `Concept • ${concept.label}`
    );
  };

  const totalSubBranches = branches.reduce((acc, b) => acc + (Array.isArray(b.sous_branches) ? b.sous_branches.length : 0), 0);
  const totalConcepts = branches.length + totalSubBranches;
  const masteredCount = useMemo(() => {
    let count = 0;
    branches.forEach((b, i) => {
      if (masteredIds.has(`branch-${i}`)) count++;
      const subs: any[] = Array.isArray(b.sous_branches) ? b.sous_branches : [];
      subs.forEach((_, j) => {
        if (masteredIds.has(`branch-${i}-sub-${j}`)) count++;
      });
    });
    return count;
  }, [branches, masteredIds]);
  const masteryPct = totalConcepts > 0 ? Math.round((masteredCount / totalConcepts) * 100) : 0;

  // Build the Horizontal Tree (Left-to-Right) structure for ReactFlow
  const { nodes, edges } = useMemo<FlowData>(() => {
    const nodesList: Node[] = [];
    const edgesList: Edge[] = [];

    const branchCount = branches.length;
    if (branchCount === 0) {
      nodesList.push({
        id: 'central',
        type: 'mindmapCentral',
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: {
          centralNode,
          branchCount: 0,
          masteryPct,
        },
        position: { x: 50, y: 150 },
        style: {
          background: 'rgba(24, 27, 36, 0.96)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '12px',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)',
          color: '#fff',
          minWidth: 180,
          maxWidth: 240,
        },
      });
      return { nodes: nodesList, edges: edgesList };
    }

    const SUB_ITEM_HEIGHT = 56;
    const BRANCH_GAP = 20;

    const branchHeights = branches.map((b, i) => {
      const isCollapsed = Boolean(collapsedBranches[i]);
      const subCount = Array.isArray(b.sous_branches) ? b.sous_branches.length : 0;
      if (isCollapsed || subCount === 0) return 56;
      return Math.max(56, subCount * SUB_ITEM_HEIGHT);
    });

    const totalTreeHeight = branchHeights.reduce((acc, h) => acc + h + BRANCH_GAP, 0) - BRANCH_GAP;
    const startY = 40;
    const centralY = startY + totalTreeHeight / 2 - 30;

    // Central core node on the left
    nodesList.push({
      id: 'central',
      type: 'mindmapCentral',
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: {
        centralNode,
        branchCount: branches.length,
        masteryPct,
      },
      position: { x: 40, y: Math.max(40, centralY) },
      style: {
        background: 'rgba(22, 25, 34, 0.98)',
        border: '1px solid rgba(16, 185, 129, 0.35)',
        borderRadius: '12px',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.35)',
        color: '#fff',
        minWidth: 190,
        maxWidth: 250,
        cursor: 'pointer',
        zIndex: 10,
      },
    });

    // Level 1 branches and Level 2 sub-branches horizontally to the right
    let currentY = startY;

    branches.forEach((b: any, i: number) => {
      const branchId = `branch-${i}`;
      const color = getBranchColor(b.couleur, i);
      const subBranches: any[] = Array.isArray(b.sous_branches) ? b.sous_branches : [];
      const subCount = subBranches.length;
      const isCollapsed = Boolean(collapsedBranches[i]);
      const isMastered = masteredIds.has(branchId);
      const isSelected = selectedConcept?.id === branchId;
      const currentBranchHeight = branchHeights[i];

      const branchY = currentY + currentBranchHeight / 2 - 25;

      nodesList.push({
        id: branchId,
        type: 'mindmapBranch',
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: {
          label: b.label,
          branchIndex: i,
          subCount,
          isCollapsed,
          isMastered,
          colorHex: color.hex,
          onToggleBranch: toggleBranch,
        },
        position: { x: 380, y: branchY },
        style: {
          background: isMastered ? 'rgba(6, 78, 59, 0.35)' : 'rgba(24, 27, 37, 0.96)',
          border: isSelected
            ? '2px solid #22c55e'
            : `1px solid ${isMastered ? 'rgba(16, 185, 129, 0.6)' : isCollapsed ? 'rgba(255, 255, 255, 0.12)' : `${color.hex}55`}`,
          borderRadius: '10px',
          boxShadow: isSelected ? '0 0 18px rgba(34, 197, 94, 0.3)' : '0 2px 8px rgba(0, 0, 0, 0.25)',
          color: '#fff',
          minWidth: 185,
          maxWidth: 255,
          cursor: 'pointer',
          zIndex: 5,
        },
      });

      edgesList.push({
        id: `e-central-${branchId}`,
        source: 'central',
        target: branchId,
        type: 'smoothstep',
        style: { stroke: isMastered ? '#10b981' : `${color.hex}88`, strokeWidth: 1.5 },
      });

      // Sub-branches placed horizontally to the right of branch
      if (!isCollapsed && subCount > 0) {
        subBranches.forEach((sb: any, j: number) => {
          const subId = `${branchId}-sub-${j}`;
          const subLabel = typeof sb === 'string' ? sb : (sb.label || sb.nom || sb.texte || JSON.stringify(sb));
          const subY = currentY + j * SUB_ITEM_HEIGHT + 2;
          const isSubMastered = masteredIds.has(subId);
          const isSubSelected = selectedConcept?.id === subId;

          nodesList.push({
            id: subId,
            type: 'mindmapSub',
            sourcePosition: Position.Right,
            targetPosition: Position.Left,
            data: {
              label: subLabel,
              isMastered: isSubMastered,
            },
            position: { x: 700, y: subY },
            style: {
              background: isSubMastered ? 'rgba(6, 78, 59, 0.3)' : 'rgba(18, 20, 28, 0.94)',
              border: isSubSelected
                ? '2px solid #22c55e'
                : `1px solid ${isSubMastered ? 'rgba(16, 185, 129, 0.55)' : 'rgba(255, 255, 255, 0.08)'}`,
              borderRadius: '8px',
              boxShadow: isSubSelected ? '0 0 14px rgba(34, 197, 94, 0.25)' : '0 2px 6px rgba(0, 0, 0, 0.2)',
              color: '#e2e8f0',
              minWidth: 175,
              maxWidth: 240,
              fontSize: '11px',
              cursor: 'pointer',
              zIndex: 2,
            },
          });

          edgesList.push({
            id: `e-${branchId}-${subId}`,
            source: branchId,
            target: subId,
            type: 'smoothstep',
            style: { stroke: isSubMastered ? '#10b981' : `${color.hex}55`, strokeWidth: 1.2 },
          });
        });
      }

      currentY += currentBranchHeight + BRANCH_GAP;
    });

    return { nodes: nodesList, edges: edgesList };
  }, [centralNode, branches, collapsedBranches, masteredIds, selectedConcept?.id, masteryPct, toggleBranch]);

  const handleTreeRowKeyDown =
    (action: () => void) => (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        action();
      }
    };

  const renderSubBranches = (subList: any[], branchIdx: number, level = 1) => {
    if (!Array.isArray(subList) || subList.length === 0) return null;
    return (
      <ul className={`space-y-1.5 ${level > 1 ? 'ml-4 pl-3 border-l border-sphera-border/60' : 'mt-2'}`}>
        {subList.map((item, idx) => {
          const label = typeof item === 'string' ? item : (item.label || item.nom || item.texte || JSON.stringify(item));
          const hasChildren = Array.isArray(item?.sous_branches) && item.sous_branches.length > 0;
          const subId = `branch-${branchIdx}-sub-${idx}`;
          const isMastered = level === 1 && masteredIds.has(subId);
          const isSelected = level === 1 && selectedConcept?.id === subId;

          return (
            <li key={idx} className="text-sm">
              <div
                role={level === 1 ? 'button' : undefined}
                tabIndex={level === 1 ? 0 : undefined}
                onClick={() => level === 1 && selectBranchConcept(branchIdx, idx)}
                onKeyDown={
                  level === 1
                    ? handleTreeRowKeyDown(() => selectBranchConcept(branchIdx, idx))
                    : undefined
                }
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sphera-green/50 ${
                  level === 1 ? 'cursor-pointer hover:bg-sphera-surface' : ''
                } ${isSelected ? 'bg-sphera-green/10 border border-sphera-green/30' : ''}`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {level === 1 ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMastered(subId);
                      }}
                      className="mt-0.5 shrink-0 cursor-pointer"
                      title={isMastered ? t('mindmap.markToReview') : t('mindmap.markAsMastered')}
                      aria-label={
                        isMastered
                          ? t('mindmap.markConceptToReviewAria', { label })
                          : t('mindmap.markConceptMasteredAria', { label })
                      }
                    >
                      <CheckCircle2
                        weight={isMastered ? 'fill' : 'regular'}
                        className={`w-4 h-4 transition-colors ${isMastered ? 'text-sphera-green' : 'text-sphera-text-muted/60 hover:text-white'}`}
                      />
                    </button>
                  ) : (
                    <span className="text-sphera-text-muted mt-1 text-xs">•</span>
                  )}
                  <span className={`leading-snug ${isMastered ? 'text-emerald-300' : 'text-white/90'}`}>
                    {formatText(label)}
                  </span>
                </div>
                {level === 1 && sessionId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const b = branches[branchIdx];
                      const color = getBranchColor(b?.couleur, branchIdx);
                      const concept = {
                        id: subId,
                        label,
                        branchLabel: b?.label || '',
                        branchSummary: getBranchSummary(b),
                        colorHex: color.hex,
                        isSubConcept: true,
                      };
                      setSelectedConcept(concept);
                      triggerExplainConcept(concept);
                    }}
                    className="p-1 rounded-md text-sphera-text-muted hover:text-sphera-green hover:bg-sphera-surface-2 transition-colors shrink-0 cursor-pointer"
                    title={t('mindmap.explainConceptTooltip')}
                    aria-label={t('mindmap.explainConceptAria', { label })}
                  >
                    <Sparkles weight="fill" className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {hasChildren && renderSubBranches(item.sous_branches, branchIdx, level + 1)}
            </li>
          );
        })}
      </ul>
    );
  };

  const progressBarPortal = workspaceSlots?.progressSlot && totalConcepts > 0
    ? createPortal(
        <div className="h-[3px] w-full bg-sphera-surface overflow-hidden">
          <div
            className="h-full bg-sphera-green transition-all duration-300 ease-out"
            style={{ width: `${masteryPct}%` }}
          />
        </div>,
        workspaceSlots.progressSlot
      )
    : null;

  const selectedInlineKey = selectedConcept ? `mm-${selectedConcept.id}` : '';
  const selectedInlineEntry = selectedInlineKey ? inlineAsk.entries[selectedInlineKey] : undefined;
  const isSelectedMastered = selectedConcept ? masteredIds.has(selectedConcept.id) : false;

  const inspectorPanel = selectedConcept ? (
    <div className="max-w-3xl mx-auto space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150">
      {/* Inline streaming explanation above the action bar */}
      {selectedInlineEntry && (
        <div className="max-h-[34vh] overflow-y-auto custom-scrollbar">
          <InlineSpheraAnswerCard
            entry={selectedInlineEntry}
            onStop={() => inlineAsk.stop(selectedInlineKey)}
            onClose={() => inlineAsk.close(selectedInlineKey)}
            onRetry={() => triggerExplainConcept(selectedConcept)}
            onSaveNote={onSaveNote}
          />
        </div>
      )}

      {/* Concept inspector action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: selectedConcept.colorHex }}
          />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-white truncate">
              {selectedConcept.label}
            </p>
            {selectedConcept.isSubConcept && (
              <p className="text-[11px] text-sphera-text-muted truncate">
                {t('mindmap.branchPrefix', { label: selectedConcept.branchLabel })}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => toggleMastered(selectedConcept.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              isSelectedMastered
                ? 'bg-sphera-green/15 border-sphera-green/40 text-sphera-green'
                : 'bg-sphera-surface border-sphera-border text-white/90 hover:border-sphera-green/40 hover:text-sphera-green'
            }`}
          >
            <CheckCircle2 weight={isSelectedMastered ? 'fill' : 'regular'} className="w-3.5 h-3.5" />
            <span>{isSelectedMastered ? t('mindmap.mastered') : t('mindmap.markMastered')}</span>
          </button>

          {sessionId && (
            <button
              type="button"
              onClick={() => triggerExplainConcept(selectedConcept)}
              disabled={selectedInlineEntry?.isStreaming}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sphera-green text-black hover:bg-green-400 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Sparkles weight="fill" className="w-3.5 h-3.5" />
              <span>{t('mindmap.explain')}</span>
            </button>
          )}

          {onGenerateBranchQuiz && (
            <button
              type="button"
              onClick={() =>
                onGenerateBranchQuiz(selectedConcept.branchLabel, selectedConcept.branchSummary)
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 transition-colors cursor-pointer"
              title={t('mindmap.branchQuizTooltip')}
            >
              <Zap weight="fill" className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('mindmap.branchQuizLabel')}</span>
              <span className="sm:hidden">{t('mindmap.quizLabel')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSelectedConcept(null)}
            className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer"
            title={t('mindmap.closeInspectorTooltip')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const footerInspectorPortal =
    workspaceSlots?.footerSlot && !isFullscreen && inspectorPanel
      ? createPortal(inspectorPanel, workspaceSlots.footerSlot)
      : null;

  const mindmapToolbar = (
    <div className="flex items-center justify-between gap-2 w-full min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        <GitFork className="w-4 h-4 text-emerald-400 shrink-0 hidden sm:block" />
        <span className="text-xs sm:text-sm font-semibold text-white truncate hidden md:inline">
          {mapData?.titre || t('mindmap.defaultTitle')}
        </span>
        {totalConcepts > 0 && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sphera-green/15 text-sphera-green border border-sphera-green/30 shrink-0"
            title={t('mindmap.masteredConceptsTooltip')}
          >
            <CheckCircle2 weight="fill" className="w-3 h-3" />
            <span>{masteredCount}/{totalConcepts}</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {/* Visual Test (Active Recall) toggle */}
        <button
          type="button"
          onClick={handleToggleTestMode}
          className={`px-2 py-1 text-xs font-semibold rounded-lg border flex items-center gap-1 transition-all cursor-pointer ${
            testMode
              ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
              : 'bg-sphera-surface border-sphera-border text-sphera-text-muted hover:text-white'
          }`}
          title={t('mindmap.testModeTooltip')}
        >
          <Eye className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {testMode ? t('mindmap.testModeActiveShort') : t('mindmap.testModeShort')}
          </span>
        </button>

        {/* 1. Mode Switcher (Canvas / Arbre) */}
        <div className="inline-flex p-0.5 rounded-lg bg-sphera-surface border border-sphera-border">
          <button
            type="button"
            onClick={() => setViewMode('canvas')}
            className={`px-2 py-1 text-xs font-semibold rounded-md flex items-center gap-1 transition-all cursor-pointer ${
              viewMode === 'canvas'
                ? 'bg-sphera-surface-2 text-emerald-300 shadow-xs'
                : 'text-sphera-text-muted hover:text-white'
            }`}
            title={t('mindmap.canvasViewTooltip')}
          >
            <GitFork className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">{t('mindmap.canvasLabel')}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className={`px-2 py-1 text-xs font-semibold rounded-md flex items-center gap-1 transition-all cursor-pointer ${
              viewMode === 'tree'
                ? 'bg-sphera-surface-2 text-emerald-300 shadow-xs'
                : 'text-sphera-text-muted hover:text-white'
            }`}
            title={t('mindmap.treeViewTooltip')}
          >
            <List className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">{t('mindmap.treeLabel')}</span>
          </button>
        </div>

        {/* 2. Canvas utilities */}
        {viewMode === 'canvas' && (
          <div className="inline-flex p-0.5 rounded-lg bg-sphera-surface border border-sphera-border">
            <button
              type="button"
              onClick={handleRecenter}
              className="p-1 rounded-md text-sphera-text-muted hover:text-emerald-400 hover:bg-sphera-surface-2 transition-colors cursor-pointer"
              title={t('mindmap.recenterTooltip')}
            >
              <LocateFixed className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="p-1 rounded-md text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 transition-colors cursor-pointer"
              title={isFullscreen ? t('mindmap.exitFullscreen') : t('mindmap.fullscreen')}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className={`flex flex-col gap-3 h-full ${isFullscreen ? 'fixed inset-0 z-50 bg-[#070b14] p-4 sm:p-6 overflow-hidden' : ''}`}>
      {progressBarPortal}
      {footerInspectorPortal}

      {workspaceSlots?.headerSlot && !isFullscreen ? (
        createPortal(mindmapToolbar, workspaceSlots.headerSlot)
      ) : (
        /* Standalone or Fullscreen Mindmap Header & Toolbar */
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-sphera-border/60">
          <div className="min-w-0 flex items-center gap-2.5">
            <GitFork className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-semibold text-white truncate">
              {mapData?.titre || t('mindmap.defaultTitle')}
            </h2>
            {totalConcepts > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sphera-green/15 text-sphera-green border border-sphera-green/30 shrink-0">
                <CheckCircle2 weight="fill" className="w-3 h-3" />
                <span>{masteredCount}/{totalConcepts}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleToggleTestMode}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer ${
                testMode
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'bg-sphera-surface-2 border-sphera-border text-sphera-text-muted hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{testMode ? t('mindmap.exitTestMode') : t('mindmap.enterTestMode')}</span>
            </button>

            <div className="inline-flex p-0.5 rounded-xl bg-sphera-surface-2 border border-sphera-border shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode('canvas')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all ${
                  viewMode === 'canvas'
                    ? 'bg-sphera-surface text-emerald-300 shadow-sm border border-emerald-500/20'
                    : 'text-sphera-text-muted hover:text-white'
                }`}
              >
                <GitFork className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('mindmap.canvasLabel')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all ${
                  viewMode === 'tree'
                    ? 'bg-sphera-surface text-emerald-300 shadow-sm border border-emerald-500/20'
                    : 'text-sphera-text-muted hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('mindmap.treeLabel')}</span>
              </button>
            </div>

            {viewMode === 'canvas' && (
              <div className="inline-flex p-0.5 rounded-xl bg-sphera-surface-2 border border-sphera-border shadow-xs">
                <button
                  type="button"
                  onClick={handleRecenter}
                  className="p-1.5 rounded-lg text-sphera-text-muted hover:text-emerald-400 hover:bg-sphera-surface transition-colors"
                  title={t('mindmap.recenterTooltip')}
                >
                  <LocateFixed className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen((prev) => !prev)}
                  className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
                  title={isFullscreen ? t('mindmap.exitFullscreen') : t('mindmap.fullscreen')}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Recall Test Mode subtle hint */}
      {testMode && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 shrink-0 animate-in fade-in">
          <span className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{t('mindmap.testModeBanner')}</span>
          </span>
          <button
            type="button"
            onClick={expandAll}
            className="text-amber-300 hover:text-white font-semibold underline shrink-0 cursor-pointer"
          >
            {t('mindmap.revealAll')}
          </button>
        </div>
      )}

      {/* Main View Area */}
      {branches.length === 0 ? (
        <div className="p-12 text-center bg-sphera-surface-2 rounded-2xl border border-sphera-border opacity-60">
          <GitFork className="w-12 h-12 text-sphera-text-muted mx-auto mb-4" />
          <h3 className="text-lg font-medium text-white mb-1">{t('mindmap.emptyTitle')}</h3>
          <p className="text-sm text-sphera-text-muted max-w-md mx-auto">
            {t('mindmap.emptyDesc')}
          </p>
        </div>
      ) : viewMode === 'canvas' ? (
        /* Real Interactive Radial ReactFlow Mind Map Canvas with Clickable Concept Inspector */
        <div className={`relative w-full rounded-2xl border border-sphera-border bg-[#070b14] overflow-hidden shadow-2xl ${isFullscreen ? 'flex-1 h-full' : workspaceSlots?.headerSlot ? 'flex-1 min-h-[380px] sm:min-h-[480px]' : 'h-[420px] sm:h-[540px] lg:h-[620px]'}`}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={mindmapNodeTypes}
            onNodeClick={onNodeClick}
            fitView
            onInit={(instance) => {
              reactFlowInstance.current = instance;
            }}
            panOnDrag={true}
            zoomOnPinch={true}
            zoomOnScroll={true}
            zoomOnDoubleClick={true}
            minZoom={0.2}
            maxZoom={2.5}
            preventScrolling={true}
          >
            <Background color="#334155" gap={20} size={1} />
            <Controls showInteractive={false} className="bg-sphera-surface-2 border border-sphera-border rounded-xl text-white shadow-2xl" />
          </ReactFlow>

          <div className="absolute bottom-3 left-3 z-10 pointer-events-none text-[11px] text-white/65 bg-black/75 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{t('mindmap.canvasHint')}</span>
          </div>
        </div>
      ) : (
        /* Hierarchical Outline / Tree View */
        <div className="space-y-3 pb-4">
          <div className="p-4 rounded-2xl bg-sphera-surface-2 border border-sphera-border text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-0.5 block">
              {t('mindmap.centralTopicBadge')}
            </span>
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {centralNode}
            </h3>
          </div>

          {branches.map((b: any, i: number) => {
            const color = getBranchColor(b.couleur, i);
            const isExpanded = !collapsedBranches[i];
            const subCount = Array.isArray(b.sous_branches) ? b.sous_branches.length : 0;
            const branchId = `branch-${i}`;
            const isMastered = masteredIds.has(branchId);
            const isSelected = selectedConcept?.id === branchId;

            return (
              <div
                key={i}
                className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                  isSelected
                    ? 'border-sphera-green/60 bg-sphera-surface-2'
                    : isMastered
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-sphera-border bg-sphera-surface-2/60 hover:border-sphera-border/90'
                }`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={() => {
                    selectBranchConcept(i);
                    toggleBranch(i);
                  }}
                  onKeyDown={handleTreeRowKeyDown(() => {
                    selectBranchConcept(i);
                    toggleBranch(i);
                  })}
                  className="w-full p-4 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sphera-green/50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMastered(branchId);
                      }}
                      className="shrink-0 cursor-pointer"
                      title={isMastered ? t('mindmap.markToReview') : t('mindmap.markBranchAsMastered')}
                      aria-label={
                        isMastered
                          ? t('mindmap.markConceptToReviewAria', { label: b.label })
                          : t('mindmap.markBranchMasteredAria', { label: b.label })
                      }
                    >
                      <CheckCircle2
                        weight={isMastered ? 'fill' : 'regular'}
                        className={`w-4 h-4 transition-colors ${isMastered ? 'text-sphera-green' : 'text-sphera-text-muted/60 hover:text-white'}`}
                      />
                    </button>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color.hex }}
                    />
                    <span className={`font-semibold text-sm sm:text-base truncate ${isMastered ? 'text-emerald-300' : 'text-white'}`}>
                      {b.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 ml-2">
                    <span className="text-xs text-sphera-text-muted">
                      {t('mindmap.pointsCount', { count: subCount })}
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-sphera-text-muted" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-sphera-text-muted" />
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-sphera-border/40">
                    {subCount > 0 ? (
                      renderSubBranches(b.sous_branches, i)
                    ) : (
                      <p className="text-xs text-sphera-text-muted italic">{t('mindmap.noSubConcepts')}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Standalone / Fullscreen Inspector Fallback */}
      {(isFullscreen || !workspaceSlots?.footerSlot) && inspectorPanel && (
        <div className="shrink-0 p-3.5 rounded-2xl bg-sphera-surface-2 border border-sphera-border shadow-xl">
          {inspectorPanel}
        </div>
      )}
    </div>
  );
}
