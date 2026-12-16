import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FastForward, Radio } from 'lucide-react';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';
import { EditorialImage } from '../ArenaPrimitives';

interface VsClashOverlayProps {
  open: boolean;
  match: Match | null;
  playerA: Player | null;
  playerB: Player | null;
  onDismiss: () => void;
}

function getWinRate(player: Player | null): string {
  if (!player) return '0%';
  const total = player.stats.wins + player.stats.losses;
  if (total === 0) return '—';
  return `${Math.round((player.stats.wins / total) * 100)}%`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function VsClashOverlay({
  open,
  match,
  playerA,
  playerB,
  onDismiss,
}: VsClashOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(onDismiss, 2800);
    return () => window.clearTimeout(timer);
  }, [open, onDismiss]);

  return (
    <AnimatePresence>
      {open && match && playerA && playerB && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[45] bg-[#0D0D0F]/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-8 pb-safe overflow-hidden"
        >
          {/* Ambient radial glow strictly inside Arena OS palette */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-45"
            style={{
              background:
                'radial-gradient(circle at 25% 50%, rgba(255,77,42,0.22), transparent 52%), radial-gradient(circle at 75% 50%, rgba(217,167,115,0.22), transparent 52%)',
            }}
          />

          {/* Top Broadcast Tag */}
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="relative z-10 mb-5 sm:mb-8 flex items-center gap-3 px-4 py-2 rounded-full bg-[#171619] border border-[#2A282D]"
          >
            <Radio className="w-3.5 h-3.5 text-[#E11D48] animate-pulse shrink-0" />
            <span className="score-tabular text-xs font-bold tracking-wider uppercase text-[#F4EFE6]">
              MESA {String(match.tableNumber).padStart(2, '0')} · {match.roundLabel}
            </span>
          </motion.div>

          {/* Dual Muse Athlete Cards Sliding Into Central Clash */}
          <div className="relative z-10 w-full max-w-5xl xl:max-w-7xl 2xl:max-w-[1520px] grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-6">
            {/* Athlete A Card */}
            <motion.div
              initial={{ x: -140, opacity: 0, rotate: -3 }}
              animate={{ x: 0, opacity: 1, rotate: 0 }}
              exit={{ x: -90, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="rounded-3xl bg-[#171619] border border-[#FF4D2A]/60 p-4 sm:p-6 shadow-[0_24px_60px_rgba(255,77,42,0.18)] flex items-center gap-4 min-w-0"
            >
              <div className="w-20 h-24 sm:w-28 sm:h-36 rounded-2xl overflow-hidden border border-[#FF4D2A]/40 bg-[#0D0D0F] flex items-center justify-center shrink-0">
                {playerA.photoDataUrl ? (
                  <EditorialImage
                    src={playerA.photoDataUrl}
                    alt={playerA.name}
                    fallbackTitle={playerA.name}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="font-editorial text-2xl sm:text-3xl font-extrabold text-[#FF4D2A]">
                    {getInitials(playerA.name)}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] score-tabular font-bold">
                  <span className="px-2 py-0.5 rounded-md bg-[#FF4D2A] text-[#0D0D0F]">
                    #{String(playerA.seed).padStart(2, '0')}
                  </span>
                  <span className="text-[#D9A773]">WR {getWinRate(playerA)}</span>
                </div>
                <h2 className="font-editorial text-base sm:text-xl xl:text-2xl 2xl:text-3xl font-extrabold text-[#F4EFE6] leading-tight break-normal line-clamp-2">
                  {playerA.name}
                </h2>
                <p className="text-xs text-[#8E8985] truncate">
                  {playerA.clubOrTeam || playerA.nickname || 'Competidor Oficial'}
                </p>
              </div>
            </motion.div>

            {/* Giant Kinetic VS Impact Emblem */}
            <motion.div
              initial={{ scale: 2.2, opacity: 0, rotate: -14 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 18, delay: 0.14 }}
              className="flex flex-col items-center justify-center py-1 md:px-3 shrink-0"
            >
              <span
                className="font-editorial font-extrabold italic tracking-tighter text-transparent bg-clip-text select-none leading-none"
                style={{
                  fontSize: 'clamp(3rem, 7vw, 5.5rem)',
                  backgroundImage: 'linear-gradient(135deg, #FF4D2A 0%, #F4EFE6 52%, #D9A773 100%)',
                }}
              >
                VS
              </span>
            </motion.div>

            {/* Athlete B Card */}
            <motion.div
              initial={{ x: 140, opacity: 0, rotate: 3 }}
              animate={{ x: 0, opacity: 1, rotate: 0 }}
              exit={{ x: 90, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              className="rounded-3xl bg-[#171619] border border-[#D9A773]/60 p-4 sm:p-6 shadow-[0_24px_60px_rgba(217,167,115,0.16)] flex items-center gap-4 md:flex-row-reverse md:text-right min-w-0"
            >
              <div className="w-20 h-24 sm:w-28 sm:h-36 rounded-2xl overflow-hidden border border-[#D9A773]/40 bg-[#0D0D0F] flex items-center justify-center shrink-0">
                {playerB.photoDataUrl ? (
                  <EditorialImage
                    src={playerB.photoDataUrl}
                    alt={playerB.name}
                    fallbackTitle={playerB.name}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="font-editorial text-2xl sm:text-3xl font-extrabold text-[#D9A773]">
                    {getInitials(playerB.name)}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center md:justify-end gap-2 text-[11px] score-tabular font-bold">
                  <span className="px-2 py-0.5 rounded-md bg-[#D9A773] text-[#0D0D0F]">
                    #{String(playerB.seed).padStart(2, '0')}
                  </span>
                  <span className="text-[#FF4D2A]">WR {getWinRate(playerB)}</span>
                </div>
                <h2 className="font-editorial text-base sm:text-xl xl:text-2xl 2xl:text-3xl font-extrabold text-[#F4EFE6] leading-tight break-normal line-clamp-2">
                  {playerB.name}
                </h2>
                <p className="text-xs text-[#8E8985] truncate">
                  {playerB.clubOrTeam || playerB.nickname || 'Competidor Oficial'}
                </p>
              </div>
            </motion.div>
          </div>

          {/* Skip Button + 2.8s Linear Timer Bar */}
          <div className="relative z-10 mt-6 sm:mt-8 flex flex-col items-center gap-3 w-full max-w-xs">
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[44px] px-4 rounded-xl bg-[#171619] border border-[#2A282D] hover:border-[#F4EFE6] text-xs font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5 transition-colors"
            >
              <FastForward className="w-3.5 h-3.5 shrink-0" />
              <span>Pular Abertura</span>
            </button>

            <div className="w-full h-1 rounded-full bg-[#2A282D] overflow-hidden">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 2.8, ease: 'linear' }}
                className="h-full bg-[#FF4D2A]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
