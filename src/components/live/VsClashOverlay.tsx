import React, { useEffect, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { FastForward, Radio } from 'lucide-react';
import { getSportPreset } from '../../data/sportPresets';
import { getAchievementById } from '../../lib/achievementsCatalog';
import {
  assignUniqueUniformColor,
  getUniformColorOption,
} from '../../lib/athleteStudioService';
import { MONOGRAM_STYLE_CONFIG } from '../../lib/imageProcessor';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';
import { AchievementMiniEmblem } from '../achievements/AchievementBadge';
import { EditorialImage } from '../ArenaPrimitives';

interface VsClashOverlayProps {
  open: boolean;
  match: Match | null;
  playerA: Player | null;
  playerB: Player | null;
  sportId?: string;
  championshipId?: string;
  onDismiss: () => void;
}

const INTRO_DURATION_MS = 3200;

interface ClashParticle {
  id: number;
  dx: number;
  dy: number;
  size: number;
  color: string;
  delay: number;
}

// Deterministic metallic clash particles strictly within the 8-token palette
const METALLIC_PARTICLES: ClashParticle[] = [
  { id: 1, dx: -120, dy: -76, size: 6, color: '#FF4D2A', delay: 0.16 },
  { id: 2, dx: 126, dy: -68, size: 5, color: '#D9A773', delay: 0.17 },
  { id: 3, dx: -95, dy: 82, size: 5, color: '#D9A773', delay: 0.18 },
  { id: 4, dx: 108, dy: 74, size: 6, color: '#FF4D2A', delay: 0.17 },
  { id: 5, dx: -158, dy: -18, size: 4, color: '#F4EFE6', delay: 0.19 },
  { id: 6, dx: 152, dy: 22, size: 4, color: '#F4EFE6', delay: 0.2 },
  { id: 7, dx: -44, dy: -112, size: 5, color: '#D9A773', delay: 0.18 },
  { id: 8, dx: 48, dy: 108, size: 5, color: '#FF4D2A', delay: 0.19 },
  { id: 9, dx: -76, dy: -42, size: 3, color: '#F4EFE6', delay: 0.21 },
  { id: 10, dx: 82, dy: -34, size: 3, color: '#F4EFE6', delay: 0.2 },
  { id: 11, dx: -68, dy: 44, size: 4, color: '#FF4D2A', delay: 0.21 },
  { id: 12, dx: 72, dy: 46, size: 4, color: '#D9A773', delay: 0.22 },
];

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

function resolveGlowColor(
  championshipId: string | undefined,
  player: Player | null,
  fallbackHex: string
): string {
  if (!player) return fallbackHex;
  const uniform = assignUniqueUniformColor({
    championshipId,
    editingPlayerId: player.id,
    seed: player.seed,
  });
  const option = getUniformColorOption(uniform.id);
  switch (option.id) {
    case 'bordo_carmesim':
      return '#E11D48';
    case 'branco_editorial':
    case 'prata_titanio':
      return '#F4EFE6';
    case 'dourado_bronze':
    case 'cobre_metalico':
      return '#D9A773';
    case 'grafite_obsidiana':
      return '#8E8985';
    case 'vermelho_cinetico':
    case 'laranja_solar':
    default:
      return MONOGRAM_STYLE_CONFIG[player.monogramStyle]?.accentHex || fallbackHex;
  }
}

export function VsClashOverlay({
  open,
  match,
  playerA,
  playerB,
  sportId = 'table-tennis',
  championshipId,
  onDismiss,
}: VsClashOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const sport = useMemo(() => getSportPreset(sportId), [sportId]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(onDismiss, INTRO_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [open, onDismiss]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onDismiss]);

  const badgesA = useMemo(() => {
    if (!playerA) return [];
    return playerA.unlockedAchievements
      .map((u) => getAchievementById(u.achievementId))
      .filter((def): def is NonNullable<typeof def> => Boolean(def))
      .slice(0, 3);
  }, [playerA]);

  const badgesB = useMemo(() => {
    if (!playerB) return [];
    return playerB.unlockedAchievements
      .map((u) => getAchievementById(u.achievementId))
      .filter((def): def is NonNullable<typeof def> => Boolean(def))
      .slice(0, 3);
  }, [playerB]);

  const glowA = useMemo(
    () => resolveGlowColor(championshipId, playerA, '#FF4D2A'),
    [championshipId, playerA]
  );
  const glowB = useMemo(
    () => resolveGlowColor(championshipId, playerB, '#D9A773'),
    [championshipId, playerB]
  );

  return (
    <AnimatePresence>
      {open && match && playerA && playerB && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          role="dialog"
          aria-modal="true"
          aria-label="Abertura do duelo ao vivo"
          className="fixed inset-0 z-[45] bg-[#0D0D0F]/96 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-8 pb-safe overflow-hidden"
        >
          {/* Layer 0: Subtle Camera Micro-Shake Container on Central Collision */}
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : {
                    x: [0, -6, 5, -3, 2, 0],
                    y: [0, 3, -3, 2, 0],
                  }
            }
            transition={{
              delay: 0.16,
              duration: 0.36,
              ease: 'easeOut',
            }}
            className="relative w-full h-full flex flex-col items-center justify-center will-change-transform"
          >
            {/* Layer 1: Textured Atmospheric 2.5D Background + Dual Uniform Glows */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-50"
              style={{
                background: `radial-gradient(circle at 22% 50%, ${glowA}38, transparent 52%), radial-gradient(circle at 78% 50%, ${glowB}38, transparent 52%)`,
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(-24deg, #F4EFE6 0px, #F4EFE6 1px, transparent 1px, transparent 22px)',
              }}
            />

            {/* Diagonal Luminous Clash Beam (#FF4D2A & #D9A773) */}
            {!prefersReducedMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scaleX: 0, rotate: -24 }}
                animate={{
                  opacity: [0, 0.95, 0.25, 0],
                  scaleX: [0, 1.35, 1.5],
                  rotate: -24,
                }}
                transition={{ delay: 0.14, duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute w-[140vw] h-[3px] will-change-transform"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, #FF4D2A 32%, #F4EFE6 50%, #D9A773 68%, transparent 100%)',
                  boxShadow: '0 0 28px rgba(255,77,42,0.75)',
                }}
              />
            )}

            {/* Giant Kinetic Background Syne Watermark */}
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 1.15 }}
              animate={{ opacity: 0.06, scale: 1 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center select-none overflow-hidden"
            >
              <span
                className="font-editorial font-extrabold italic tracking-tighter text-[#F4EFE6] whitespace-nowrap leading-none"
                style={{ fontSize: 'clamp(9rem, 28vw, 24rem)' }}
              >
                ARENA
              </span>
            </motion.div>

            {/* Top Broadcast Tag */}
            <motion.div
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06, duration: 0.28 }}
              className="relative z-10 mb-4 sm:mb-7 flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#171619] border border-[#2A282D] max-w-full"
            >
              <Radio className="w-3.5 h-3.5 text-[#E11D48] animate-pulse shrink-0" />
              <span className="score-tabular text-[11px] sm:text-xs font-bold tracking-wider uppercase text-[#F4EFE6] truncate">
                {sport.ui.venueUnitLabel} {String(match.tableNumber).padStart(2, '0')} ·{' '}
                {match.roundLabel}
              </span>
            </motion.div>

            {/* Dual 2.5D Layered Athlete Cards + Central VS Impact */}
            <div className="relative z-10 w-full max-w-5xl xl:max-w-7xl 2xl:max-w-[1520px] grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-6">
              {/* ATHLETE A — 2.5D Layered Card */}
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { x: -110, opacity: 0, scale: 0.94 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { x: -70, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 250, damping: 22 }}
                className="relative rounded-3xl bg-[#171619]/95 border border-[#FF4D2A]/60 p-4 sm:p-6 shadow-[0_24px_60px_rgba(255,77,42,0.18)] overflow-hidden min-w-0 will-change-transform"
              >
                {/* Layer 1: Diagonal Textured Backplate */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'linear-gradient(125deg, rgba(255,77,42,0.22) 0%, transparent 48%, rgba(217,167,115,0.12) 100%)',
                  }}
                />
                {/* Layer 2: Giant Seed Watermark */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -bottom-4 font-editorial text-7xl sm:text-8xl font-extrabold italic text-[#F4EFE6]/[0.05] select-none leading-none"
                >
                  #{String(playerA.seed).padStart(2, '0')}
                </span>

                <div className="relative z-10 flex items-center gap-4 min-w-0">
                  {/* Layer 3: Uniform Glow Silhouette + 2.5D Breathing Portrait */}
                  <div className="relative w-20 h-24 sm:w-28 sm:h-36 shrink-0">
                    <motion.div
                      aria-hidden="true"
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { opacity: [0.45, 0.8, 0.45], scale: [0.96, 1.06, 0.96] }
                      }
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="pointer-events-none absolute -inset-1.5 rounded-2xl blur-md will-change-transform"
                      style={{ backgroundColor: glowA }}
                    />
                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { y: [0, -3.5, 0], scale: [1, 1.035, 1] }
                      }
                      transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                      className="relative w-full h-full rounded-2xl overflow-hidden border-2 border-[#FF4D2A]/70 bg-[#0D0D0F] flex items-center justify-center will-change-transform"
                    >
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
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0D0D0F]/80 to-transparent" />
                    </motion.div>
                  </div>

                  {/* Layer 4: Kinetic Typography & Quick Duel Summary */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] score-tabular font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-[#FF4D2A] text-[#0D0D0F]">
                        Cabeça #{String(playerA.seed).padStart(2, '0')}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#0D0D0F] border border-[#2A282D] text-[#D9A773]">
                        WR {getWinRate(playerA)}
                      </span>
                    </div>

                    <h2 className="font-editorial text-base sm:text-xl xl:text-2xl 2xl:text-3xl font-extrabold text-[#F4EFE6] leading-tight break-normal line-clamp-2">
                      {playerA.name}
                    </h2>

                    <p className="text-xs text-[#8E8985] truncate">
                      {playerA.clubOrTeam || playerA.nickname || 'Competidor Oficial'}
                    </p>

                    {/* Top Achievement Badges */}
                    <div className="flex items-center gap-1.5 pt-0.5">
                      {badgesA.length > 0 ? (
                        <>
                          {badgesA.map((ach) => (
                            <AchievementMiniEmblem key={ach.id} achievement={ach} />
                          ))}
                          {playerA.unlockedAchievements.length > 3 && (
                            <span className="score-tabular text-[10px] font-bold text-[#D9A773] pl-0.5">
                              +{playerA.unlockedAchievements.length - 3}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8985]">
                          Em busca do 1º selo
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* GIANT KINETIC VS COLLISION CORE + METALLIC PARTICLES */}
              <div className="relative flex flex-col items-center justify-center py-1 md:px-3 shrink-0">
                {/* Metallic Collision Sparks */}
                {!prefersReducedMotion &&
                  METALLIC_PARTICLES.map((p) => (
                    <motion.span
                      key={p.id}
                      aria-hidden="true"
                      initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                      animate={{
                        opacity: [0, 1, 0],
                        x: [0, p.dx],
                        y: [0, p.dy],
                        scale: [0.5, 1.2, 0.2],
                      }}
                      transition={{
                        delay: p.delay,
                        duration: 0.72,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="pointer-events-none absolute rounded-full will-change-transform"
                      style={{
                        width: p.size,
                        height: p.size,
                        backgroundColor: p.color,
                        boxShadow: `0 0 10px ${p.color}`,
                      }}
                    />
                  ))}

                {/* Radial Impact Shockwave behind VS */}
                {!prefersReducedMotion && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: 0.3 }}
                    animate={{ opacity: [0, 0.85, 0], scale: [0.3, 2.2, 2.8] }}
                    transition={{ delay: 0.14, duration: 0.65, ease: 'easeOut' }}
                    className="pointer-events-none absolute w-24 h-24 rounded-full border-2 border-[#FF4D2A] will-change-transform"
                  />
                )}

                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { scale: 2.3, opacity: 0, rotate: -14 }
                  }
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  exit={{ scale: 0.65, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 18, delay: 0.12 }}
                  className="relative z-10 will-change-transform"
                >
                  <span
                    className="font-editorial font-extrabold italic tracking-tighter text-transparent bg-clip-text select-none leading-none block"
                    style={{
                      fontSize: 'clamp(3.2rem, 7.5vw, 5.75rem)',
                      backgroundImage:
                        'linear-gradient(135deg, #FF4D2A 0%, #F4EFE6 50%, #D9A773 100%)',
                      filter: 'drop-shadow(0 0 24px rgba(255,77,42,0.45))',
                    }}
                  >
                    VS
                  </span>
                </motion.div>
              </div>

              {/* ATHLETE B — 2.5D Layered Card */}
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { x: 110, opacity: 0, scale: 0.94 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { x: 70, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 250, damping: 22 }}
                className="relative rounded-3xl bg-[#171619]/95 border border-[#D9A773]/60 p-4 sm:p-6 shadow-[0_24px_60px_rgba(217,167,115,0.16)] overflow-hidden min-w-0 will-change-transform"
              >
                {/* Layer 1: Diagonal Textured Backplate */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'linear-gradient(235deg, rgba(217,167,115,0.22) 0%, transparent 48%, rgba(255,77,42,0.12) 100%)',
                  }}
                />
                {/* Layer 2: Giant Seed Watermark */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-2 -bottom-4 font-editorial text-7xl sm:text-8xl font-extrabold italic text-[#F4EFE6]/[0.05] select-none leading-none"
                >
                  #{String(playerB.seed).padStart(2, '0')}
                </span>

                <div className="relative z-10 flex items-center gap-4 md:flex-row-reverse md:text-right min-w-0">
                  {/* Layer 3: Uniform Glow Silhouette + 2.5D Breathing Portrait */}
                  <div className="relative w-20 h-24 sm:w-28 sm:h-36 shrink-0">
                    <motion.div
                      aria-hidden="true"
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { opacity: [0.45, 0.8, 0.45], scale: [0.96, 1.06, 0.96] }
                      }
                      transition={{
                        duration: 2.2,
                        delay: 0.35,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="pointer-events-none absolute -inset-1.5 rounded-2xl blur-md will-change-transform"
                      style={{ backgroundColor: glowB }}
                    />
                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { y: [0, -3.5, 0], scale: [1, 1.035, 1] }
                      }
                      transition={{
                        duration: 2.4,
                        delay: 0.3,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="relative w-full h-full rounded-2xl overflow-hidden border-2 border-[#D9A773]/70 bg-[#0D0D0F] flex items-center justify-center will-change-transform"
                    >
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
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0D0D0F]/80 to-transparent" />
                    </motion.div>
                  </div>

                  {/* Layer 4: Kinetic Typography & Quick Duel Summary */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center md:justify-end gap-2 text-[11px] score-tabular font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-[#D9A773] text-[#0D0D0F]">
                        Cabeça #{String(playerB.seed).padStart(2, '0')}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#0D0D0F] border border-[#2A282D] text-[#FF4D2A]">
                        WR {getWinRate(playerB)}
                      </span>
                    </div>

                    <h2 className="font-editorial text-base sm:text-xl xl:text-2xl 2xl:text-3xl font-extrabold text-[#F4EFE6] leading-tight break-normal line-clamp-2">
                      {playerB.name}
                    </h2>

                    <p className="text-xs text-[#8E8985] truncate">
                      {playerB.clubOrTeam || playerB.nickname || 'Competidor Oficial'}
                    </p>

                    {/* Top Achievement Badges */}
                    <div className="flex items-center md:justify-end gap-1.5 pt-0.5">
                      {badgesB.length > 0 ? (
                        <>
                          {badgesB.map((ach) => (
                            <AchievementMiniEmblem key={ach.id} achievement={ach} />
                          ))}
                          {playerB.unlockedAchievements.length > 3 && (
                            <span className="score-tabular text-[10px] font-bold text-[#D9A773] pl-0.5">
                              +{playerB.unlockedAchievements.length - 3}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8985]">
                          Em busca do 1º selo
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Skip Button + 3.2s GPU-Accelerated Timer Bar */}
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
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: INTRO_DURATION_MS / 1000, ease: 'linear' }}
                  className="h-full w-full origin-left bg-[#FF4D2A] will-change-transform"
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
