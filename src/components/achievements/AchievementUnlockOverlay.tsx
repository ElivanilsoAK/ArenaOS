import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { X } from 'lucide-react';
import { RARITY_THEMES } from '../../lib/achievementsCatalog';
import { soundEngine } from '../../lib/soundEngine';
import type { AchievementDefinition } from '../../types/achievement';
import { AchievementIcon } from './AchievementBadge';

export interface AchievementUnlockEvent {
  id: string;
  achievement: AchievementDefinition;
  playerName: string;
}

interface AchievementUnlockOverlayProps {
  event: AchievementUnlockEvent | null;
  onDismiss: () => void;
}

export function AchievementUnlockOverlay({
  event,
  onDismiss,
}: AchievementUnlockOverlayProps) {
  useEffect(() => {
    if (!event) return;

    soundEngine.playVictoryChord();

    // Strict Arena OS palette particles ONLY (#FF4D2A, #F4EFE6, #D9A773)
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReduced) {
      confetti({
        particleCount: event.achievement.rarity === 'lendario' ? 70 : 42,
        spread: 68,
        startVelocity: 32,
        origin: { x: 0.5, y: 0.18 },
        colors: ['#FF4D2A', '#F4EFE6', '#D9A773'],
        ticks: 180,
        disableForReducedMotion: true,
      });
    }

    const timer = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(timer);
  }, [event, onDismiss]);

  const theme = event ? RARITY_THEMES[event.achievement.rarity] : null;

  return (
    <div
      aria-live="assertive"
      className="fixed top-4 left-4 right-4 z-[60] flex justify-center pointer-events-none"
    >
      <AnimatePresence>
        {event && theme && (
          <motion.div
            key={event.id}
            initial={{ opacity: 0, y: -28, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            style={{ boxShadow: theme.glowStyle }}
            className={`pointer-events-auto w-full max-w-md rounded-2xl border ${theme.borderClass} bg-[#171619]/95 backdrop-blur-xl p-4 flex items-center gap-3.5 min-w-0 overflow-hidden ${
              theme.isMetallicAnimated ? 'legendary-sheen ring-1 ring-inset ring-[#D9A773]/40' : ''
            }`}
          >
            <div
              className={`w-12 h-12 rounded-xl bg-[#0D0D0F] border ${theme.borderClass} ${theme.textClass} flex items-center justify-center shrink-0`}
            >
              <AchievementIcon name={event.achievement.iconName} className="w-6 h-6" />
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold min-w-0">
                <span className={`${theme.textClass} whitespace-nowrap shrink-0`}>
                  Conquista {theme.label}
                </span>
                <span aria-hidden="true" className="text-[#8E8985]/70">
                  ·
                </span>
                <span className="text-[#8E8985] truncate">{event.playerName}</span>
              </div>
              <p className="font-editorial text-base font-extrabold text-[#F4EFE6] truncate">
                {event.achievement.title}
              </p>
              <p className="text-xs text-[#8E8985] truncate">{event.achievement.criteria}</p>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fechar alerta de conquista"
              className="min-w-[44px] min-h-[44px] rounded-xl text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-4 h-4 shrink-0" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
