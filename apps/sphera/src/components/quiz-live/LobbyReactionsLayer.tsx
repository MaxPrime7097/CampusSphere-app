import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { LobbyReactionEvent } from '../../hooks/useQuizSocket';

const LOBBY_REACTION_EMOJIS = ['🔥', '⚡', '🧠', '😂', '💀', '👏'] as const;

interface LobbyReactionsLayerProps {
  reactions: LobbyReactionEvent[];
}

/**
 * Floating real-time emoji reactions drifting upward on the Host Projector lobby screen.
 */
export function LobbyReactionsLayer({ reactions }: LobbyReactionsLayerProps) {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
      aria-hidden="true"
    >
      <AnimatePresence>
        {reactions.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 0, scale: 0.65 }}
            animate={{ opacity: [0, 1, 1, 0], y: -260, scale: [0.65, 1.15, 1, 0.9] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.6, ease: 'easeOut' }}
            style={{ left: `${item.x}%`, bottom: '12%' }}
            className="absolute -translate-x-1/2 flex flex-col items-center gap-0.5"
          >
            <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]">
              {item.emoji}
            </span>
            {item.senderName && (
              <span className="px-2 py-0.5 rounded-full bg-sphera-bg/85 border border-sphera-border/80 text-[10px] font-bold text-white/90 whitespace-nowrap shadow-sm">
                {item.senderName}
              </span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

interface LobbyReactionBarProps {
  onReact: (emoji: string) => void;
  disabled?: boolean;
}

/**
 * Compact chill emoji reaction pill bar for players waiting in the lobby.
 */
export function LobbyReactionBar({ onReact, disabled = false }: LobbyReactionBarProps) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-[11px] font-semibold text-sphera-text-muted">
        Réagis en direct sur l&apos;écran de l&apos;hôte
      </span>
      <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-2 rounded-2xl bg-sphera-surface-2/85 border border-sphera-border/80 shadow-lg">
        {LOBBY_REACTION_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            disabled={disabled}
            onClick={() => onReact(emoji)}
            aria-label={`Envoyer la réaction ${emoji}`}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-sphera-bg/80 hover:bg-sphera-green/15 border border-transparent hover:border-sphera-green/45 flex items-center justify-center text-xl sm:text-2xl transition-transform active:scale-75 hover:-translate-y-0.5 cursor-pointer disabled:opacity-40"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
