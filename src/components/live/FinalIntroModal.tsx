import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Crown, FastForward, Flame, Sparkles, Swords, Trophy } from 'lucide-react';
import { getSportPreset } from '../../data/sportPresets';
import { getAchievementById } from '../../lib/achievementsCatalog';
import {
  assignUniqueUniformColor,
  getUniformColorOption,
} from '../../lib/athleteStudioService';
import { duelMusicEngine } from '../../lib/duelMusicEngine';
import type { GrandFinalScript } from '../../lib/grandFinalIntroService';
import { MONOGRAM_STYLE_CONFIG } from '../../lib/imageProcessor';
import { soundEngine } from '../../lib/soundEngine';
import type { Championship } from '../../types/arena';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';
import { AchievementMiniEmblem } from '../achievements/AchievementBadge';
import { EditorialImage } from '../ArenaPrimitives';

interface FinalIntroModalProps {
  open: boolean;
  championship: Championship | null;
  match: Match | null;
  playerA: Player | null;
  playerB: Player | null;
  script: GrandFinalScript | null;
  activateEpicTrack?: boolean;
  onDismiss: () => void;
  onFallbackVsClash?: () => void;
}

type IntroAct = 'title' | 'campaign' | 'countdown';
type CountdownStep = '3' | '2' | '1' | 'GO';

const TOTAL_DURATION_MS = 8600;
const ACT2_START_MS = 2100;
const ACT3_START_MS = 5900;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getWinRate(player: Player): string {
  const total = player.stats.wins + player.stats.losses;
  if (total === 0) return '—';
  return `${Math.round((player.stats.wins / total) * 100)}%`;
}

function formatSigned(val: number): string {
  if (val > 0) return `+${val}`;
  return String(val);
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

export function FinalIntroModal({
  open,
  championship,
  match,
  playerA,
  playerB,
  script,
  activateEpicTrack = false,
  onDismiss,
  onFallbackVsClash,
}: FinalIntroModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [act, setAct] = useState<IntroAct>('title');
  const [countdownStep, setCountdownStep] = useState<CountdownStep>('3');

  const sport = useMemo(
    () => getSportPreset(championship?.sportId || 'table-tennis'),
    [championship?.sportId]
  );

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
    () => resolveGlowColor(championship?.id, playerA, '#FF4D2A'),
    [championship?.id, playerA]
  );

  const glowB = useMemo(
    () => resolveGlowColor(championship?.id, playerB, '#D9A773'),
    [championship?.id, playerB]
  );

  // Activate Epic Final track when launching on TV / Broadcast screen
  useEffect(() => {
    if (!open || !activateEpicTrack) return;
    duelMusicEngine.setStyle('epic_final');
    duelMusicEngine.unlockAndResume();
  }, [open, activateEpicTrack]);

  // 3-Act Choreography Timeline & Audio Cues
  useEffect(() => {
    if (!open) return;

    setAct('title');
    setCountdownStep('3');
    soundEngine.playMatchPointPulse();

    const timers: number[] = [];

    timers.push(
      window.setTimeout(() => {
        setAct('campaign');
        soundEngine.playServeSwap();
      }, ACT2_START_MS)
    );

    timers.push(
      window.setTimeout(() => {
        setAct('countdown');
        setCountdownStep('3');
        soundEngine.playPointPing();
      }, ACT3_START_MS)
    );

    timers.push(
      window.setTimeout(() => {
        setCountdownStep('2');
        soundEngine.playPointPing();
      }, ACT3_START_MS + 680)
    );

    timers.push(
      window.setTimeout(() => {
        setCountdownStep('1');
        soundEngine.playMatchPointPulse();
      }, ACT3_START_MS + 1360)
    );

    timers.push(
      window.setTimeout(() => {
        setCountdownStep('GO');
        soundEngine.playVictoryFanfare();
      }, ACT3_START_MS + 2040)
    );

    timers.push(
      window.setTimeout(() => {
        onDismiss();
      }, TOTAL_DURATION_MS)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [open, onDismiss]);

  // Escape key closes cleanly
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onDismiss]);

  const canRender = Boolean(open && championship && match && playerA && playerB && script);

  return (
    <AnimatePresence>
      {canRender && championship && match && playerA && playerB && script && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          role="dialog"
          aria-modal="true"
          aria-label="Abertura Oficial da Grande Final"
          className="fixed inset-0 z-[50] bg-[#0D0D0F]/97 backdrop-blur-xl flex flex-col items-center justify-between p-4 sm:p-8 pb-safe overflow-y-auto overflow-x-hidden"
        >
          {/* Ambient Atmospheric Backplate (8-token palette strictly) */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 opacity-55"
            style={{
              background: `radial-gradient(circle at 20% 45%, ${glowA}35, transparent 50%), radial-gradient(circle at 80% 45%, ${glowB}35, transparent 50%), radial-gradient(circle at 50% 15%, rgba(217,167,115,0.2), transparent 55%)`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-26deg, #F4EFE6 0px, #F4EFE6 1px, transparent 1px, transparent 24px)',
            }}
          />

          {/* Top Broadcast Header Strip */}
          <div className="relative z-10 w-full max-w-5xl xl:max-w-7xl flex items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#171619] border border-[#D9A773]/50 min-w-0 max-w-full">
              <Crown className="w-4 h-4 text-[#D9A773] shrink-0" />
              <span className="score-tabular text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#D9A773] truncate">
                Grande Final · {championship.name}
              </span>
            </div>

            <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#171619] border border-[#2A282D] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#E11D48] animate-pulse" />
              <span className="score-tabular text-[11px] font-bold uppercase tracking-wider text-[#F4EFE6]">
                {sport.ui.venueUnitLabel} {String(match.tableNumber).padStart(2, '0')} · {sport.name}
              </span>
            </div>
          </div>

          {/* Center 3-Act Theatrical Stage */}
          <div className="relative z-10 flex-1 w-full max-w-5xl xl:max-w-7xl flex flex-col items-center justify-center py-6 sm:py-8 min-w-0">
            <AnimatePresence mode="wait">
              {/* ACT 1: CHAMPIONSHIP CROWN & HEADLINE */}
              {act === 'title' && (
                <motion.div
                  key="act-title"
                  initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.06 }}
                  transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                  className="relative w-full flex flex-col items-center text-center px-2 space-y-5 will-change-transform"
                >
                  {/* Diagonal Luminous Clash Beam */}
                  {!prefersReducedMotion && (
                    <motion.div
                      aria-hidden="true"
                      initial={{ opacity: 0, scaleX: 0, rotate: -18 }}
                      animate={{ opacity: [0, 0.9, 0.2], scaleX: [0, 1.3, 1.4], rotate: -18 }}
                      transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute w-[130vw] h-[3px] will-change-transform"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent 0%, #D9A773 28%, #F4EFE6 50%, #FF4D2A 72%, transparent 100%)',
                        boxShadow: '0 0 32px rgba(217,167,115,0.65)',
                      }}
                    />
                  )}

                  {/* Crown Emblem */}
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { y: -20, opacity: 0, scale: 0.7 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#171619] border-2 border-[#D9A773] flex items-center justify-center shadow-[0_0_50px_rgba(217,167,115,0.32)]"
                  >
                    <Trophy className="w-10 h-10 sm:w-12 sm:h-12 text-[#D9A773]" />
                  </motion.div>

                  <p className="score-tabular text-xs sm:text-sm font-extrabold uppercase tracking-[0.26em] text-[#FF4D2A]">
                    DECISÃO OFICIAL DO TÍTULO
                  </p>

                  <h2
                    className="font-editorial font-extrabold italic tracking-tight text-[#F4EFE6] leading-[1.05] max-w-4xl break-words"
                    style={{ fontSize: 'clamp(1.9rem, 5.2vw, 4.4rem)' }}
                  >
                    {script.headline}
                  </h2>

                  <p className="text-sm sm:text-lg text-[#D9A773] font-medium max-w-2xl leading-relaxed">
                    {script.subheadline}
                  </p>
                </motion.div>
              )}

              {/* ACT 2: DUAL FINALISTS CAMPAIGN COMPARISON */}
              {act === 'campaign' && (
                <motion.div
                  key="act-campaign"
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.96 }}
                  transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full space-y-5 will-change-transform"
                >
                  <div className="text-center space-y-1">
                    <p className="score-tabular text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#D9A773]">
                      CAMPANHA DOS FINALISTAS
                    </p>
                    <h2 className="font-editorial text-lg sm:text-2xl font-extrabold text-[#F4EFE6]">
                      Frente a Frente pela Coroa
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-stretch gap-4 sm:gap-5">
                    {/* FINALIST A */}
                    <motion.div
                      initial={prefersReducedMotion ? { opacity: 0 } : { x: -48, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 250, damping: 24 }}
                      className="relative rounded-3xl bg-[#171619]/95 border border-[#FF4D2A]/65 p-4 sm:p-5 overflow-hidden flex flex-col justify-between gap-4 min-w-0 will-change-transform"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="relative w-20 h-24 sm:w-24 sm:h-28 shrink-0">
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-1.5 rounded-2xl blur-md opacity-60"
                            style={{ backgroundColor: glowA }}
                          />
                          <div className="relative w-full h-full rounded-2xl overflow-hidden border-2 border-[#FF4D2A] bg-[#0D0D0F] flex items-center justify-center">
                            {playerA.photoDataUrl ? (
                              <EditorialImage
                                src={playerA.photoDataUrl}
                                alt={playerA.name}
                                fallbackTitle={playerA.name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <span className="font-editorial text-2xl font-extrabold text-[#FF4D2A]">
                                {getInitials(playerA.name)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 score-tabular text-[11px] font-bold">
                            <span className="px-2 py-0.5 rounded-md bg-[#FF4D2A] text-[#0D0D0F]">
                              Cabeça #{String(playerA.seed).padStart(2, '0')}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#0D0D0F] border border-[#2A282D] text-[#D9A773]">
                              WR {getWinRate(playerA)}
                            </span>
                          </div>
                          <h3 className="font-editorial text-lg sm:text-xl font-extrabold text-[#F4EFE6] leading-tight line-clamp-2">
                            {playerA.name}
                          </h3>
                          <p className="text-xs text-[#8E8985] truncate">
                            {playerA.clubOrTeam || playerA.nickname || 'Finalista Oficial'}
                          </p>
                          {badgesA.length > 0 && (
                            <div className="flex items-center gap-1 pt-0.5">
                              {badgesA.map((ach) => (
                                <AchievementMiniEmblem key={ach.id} achievement={ach} />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-[#F4EFE6]/90 leading-relaxed bg-[#0D0D0F]/80 border border-[#2A282D] rounded-xl px-3.5 py-2.5">
                        “{script.introA}”
                      </p>

                      <div className="grid grid-cols-3 gap-2 score-tabular text-center">
                        <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-2">
                          <p className="text-[10px] uppercase text-[#8E8985]">Vitórias</p>
                          <p className="text-sm sm:text-base font-extrabold text-[#F4EFE6]">
                            {playerA.stats.wins}–{playerA.stats.losses}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-2">
                          <p className="text-[10px] uppercase text-[#8E8985] truncate">
                            Saldo {sport.ui.periodPlural}
                          </p>
                          <p className="text-sm sm:text-base font-extrabold text-[#FF4D2A]">
                            {formatSigned(playerA.stats.setsWon - playerA.stats.setsLost)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-2">
                          <p className="text-[10px] uppercase text-[#8E8985]">Sequência</p>
                          <p className="text-sm sm:text-base font-extrabold text-[#D9A773] inline-flex items-center justify-center gap-0.5">
                            <Flame className="w-3.5 h-3.5 text-[#FF4D2A]" />
                            {playerA.stats.bestStreak}
                          </p>
                        </div>
                      </div>
                    </motion.div>

                    {/* CENTER VS SEAL */}
                    <div className="flex flex-col items-center justify-center py-1 md:px-2 shrink-0">
                      <span
                        className="font-editorial font-extrabold italic tracking-tighter text-transparent bg-clip-text select-none leading-none"
                        style={{
                          fontSize: 'clamp(2.6rem, 6vw, 4.5rem)',
                          backgroundImage:
                            'linear-gradient(135deg, #FF4D2A 0%, #F4EFE6 50%, #D9A773 100%)',
                        }}
                      >
                        VS
                      </span>
                    </div>

                    {/* FINALIST B */}
                    <motion.div
                      initial={prefersReducedMotion ? { opacity: 0 } : { x: 48, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 250, damping: 24 }}
                      className="relative rounded-3xl bg-[#171619]/95 border border-[#D9A773]/65 p-4 sm:p-5 overflow-hidden flex flex-col justify-between gap-4 min-w-0 will-change-transform"
                    >
                      <div className="flex items-center gap-3.5 md:flex-row-reverse md:text-right min-w-0">
                        <div className="relative w-20 h-24 sm:w-24 sm:h-28 shrink-0">
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-1.5 rounded-2xl blur-md opacity-60"
                            style={{ backgroundColor: glowB }}
                          />
                          <div className="relative w-full h-full rounded-2xl overflow-hidden border-2 border-[#D9A773] bg-[#0D0D0F] flex items-center justify-center">
                            {playerB.photoDataUrl ? (
                              <EditorialImage
                                src={playerB.photoDataUrl}
                                alt={playerB.name}
                                fallbackTitle={playerB.name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <span className="font-editorial text-2xl font-extrabold text-[#D9A773]">
                                {getInitials(playerB.name)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center md:justify-end gap-1.5 score-tabular text-[11px] font-bold">
                            <span className="px-2 py-0.5 rounded-md bg-[#D9A773] text-[#0D0D0F]">
                              Cabeça #{String(playerB.seed).padStart(2, '0')}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#0D0D0F] border border-[#2A282D] text-[#FF4D2A]">
                              WR {getWinRate(playerB)}
                            </span>
                          </div>
                          <h3 className="font-editorial text-lg sm:text-xl font-extrabold text-[#F4EFE6] leading-tight line-clamp-2">
                            {playerB.name}
                          </h3>
                          <p className="text-xs text-[#8E8985] truncate">
                            {playerB.clubOrTeam || playerB.nickname || 'Finalista Oficial'}
                          </p>
                          {badgesB.length > 0 && (
                            <div className="flex items-center md:justify-end gap-1 pt-0.5">
                              {badgesB.map((ach) => (
                                <AchievementMiniEmblem key={ach.id} achievement={ach} />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-[#F4EFE6]/90 leading-relaxed bg-[#0D0D0F]/80 border border-[#2A282D] rounded-xl px-3.5 py-2.5">
                        “{script.introB}”
                      </p>

                      <div className="grid grid-cols-3 gap-2 score-tabular text-center">
                        <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-2">
                          <p className="text-[10px] uppercase text-[#8E8985]">Vitórias</p>
                          <p className="text-sm sm:text-base font-extrabold text-[#F4EFE6]">
                            {playerB.stats.wins}–{playerB.stats.losses}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-2">
                          <p className="text-[10px] uppercase text-[#8E8985] truncate">
                            Saldo {sport.ui.periodPlural}
                          </p>
                          <p className="text-sm sm:text-base font-extrabold text-[#D9A773]">
                            {formatSigned(playerB.stats.setsWon - playerB.stats.setsLost)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-2">
                          <p className="text-[10px] uppercase text-[#8E8985]">Sequência</p>
                          <p className="text-sm sm:text-base font-extrabold text-[#FF4D2A] inline-flex items-center justify-center gap-0.5">
                            <Flame className="w-3.5 h-3.5 text-[#D9A773]" />
                            {playerB.stats.bestStreak}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                </motion.div>
              )}

              {/* ACT 3: GIANT KINETIC COUNTDOWN (3 -> 2 -> 1 -> CLIMAX CALLOUT) */}
              {act === 'countdown' && (
                <motion.div
                  key="act-countdown"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="relative w-full flex flex-col items-center justify-center text-center py-6 min-h-[260px]"
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={countdownStep}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 1.85 }
                      }
                      animate={{ opacity: 1, scale: 1 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.65 }
                      }
                      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                      className="relative flex flex-col items-center justify-center will-change-transform"
                    >
                      {/* Expanding Impact Shockwave Ring */}
                      {!prefersReducedMotion && (
                        <motion.div
                          aria-hidden="true"
                          initial={{ opacity: 0.85, scale: 0.45 }}
                          animate={{ opacity: 0, scale: 2.3 }}
                          transition={{ duration: 0.62, ease: 'easeOut' }}
                          className={`pointer-events-none absolute w-36 h-36 sm:w-48 sm:h-48 rounded-full border-2 will-change-transform ${
                            countdownStep === 'GO' ? 'border-[#D9A773]' : 'border-[#FF4D2A]'
                          }`}
                        />
                      )}

                      {countdownStep !== 'GO' ? (
                        <>
                          <p className="score-tabular text-xs font-extrabold uppercase tracking-[0.25em] text-[#8E8985] mb-2">
                            PREPARE-SE PARA A FINAL
                          </p>
                          <span
                            className="font-editorial font-extrabold italic text-transparent bg-clip-text leading-none select-none"
                            style={{
                              fontSize: 'clamp(6rem, 20vw, 13rem)',
                              backgroundImage:
                                'linear-gradient(135deg, #FF4D2A 0%, #F4EFE6 55%, #D9A773 100%)',
                              filter: 'drop-shadow(0 0 36px rgba(255,77,42,0.5))',
                            }}
                          >
                            {countdownStep}
                          </span>
                        </>
                      ) : (
                        <div className="space-y-3 px-2">
                          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FF4D2A] text-[#0D0D0F] text-xs font-extrabold uppercase tracking-wider">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>BOLA EM JOGO</span>
                          </div>
                          <h2
                            className="font-editorial font-extrabold italic tracking-tight text-transparent bg-clip-text leading-none max-w-4xl break-words"
                            style={{
                              fontSize: 'clamp(2.4rem, 7.5vw, 6rem)',
                              backgroundImage:
                                'linear-gradient(135deg, #D9A773 0%, #F4EFE6 48%, #FF4D2A 100%)',
                              filter: 'drop-shadow(0 0 36px rgba(217,167,115,0.45))',
                            }}
                          >
                            {script.climaxCallout}
                          </h2>
                          <p className="text-sm sm:text-base font-semibold text-[#F4EFE6]">
                            {playerA.name} × {playerB.name}
                          </p>
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Bottom Controls + GPU Timeline Bar */}
          <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-3 pb-1">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onFallbackVsClash && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onFallbackVsClash();
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#171619] border border-[#2A282D] hover:border-[#D9A773] text-xs font-semibold text-[#D9A773] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Swords className="w-3.5 h-3.5 shrink-0" />
                  <span>VS Clash Rápido</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onDismiss();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#171619] border border-[#2A282D] hover:border-[#F4EFE6] text-xs font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FastForward className="w-3.5 h-3.5 shrink-0" />
                <span>Pular Abertura</span>
              </button>
            </div>

            <div className="w-full h-1.5 rounded-full bg-[#2A282D] overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: TOTAL_DURATION_MS / 1000, ease: 'linear' }}
                className="h-full w-full origin-left bg-gradient-to-r from-[#D9A773] via-[#FF4D2A] to-[#E11D48] will-change-transform"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
