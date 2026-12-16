import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Flame,
  Radio,
  RotateCcw,
  Sparkles,
  Tv,
} from 'lucide-react';
import { analyzeMatchState } from '../../lib/rulesEngine';
import { ARENA_ASSETS, getSportPreset } from '../../data/sportPresets';
import { soundEngine } from '../../lib/soundEngine';
import type { Championship } from '../../types/arena';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';
import { EditorialImage } from '../ArenaPrimitives';

interface BroadcastMainStageProps {
  championship: Championship;
  match: Match | null;
  playerA: Player | null;
  playerB: Player | null;
  isLocalOverride: boolean;
  onResetToOfficial: () => void;
  onReplayVs: () => void;
  onSelectPlayer: (player: Player) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function BroadcastMainStage({
  championship,
  match,
  playerA,
  playerB,
  isLocalOverride,
  onResetToOfficial,
  onReplayVs,
  onSelectPlayer,
}: BroadcastMainStageProps) {
  const sport = useMemo(() => getSportPreset(championship.sportId), [championship.sportId]);
  const ui = sport.ui;

  const analysis = useMemo(() => {
    if (!match) return null;
    return analyzeMatchState(match, championship.rulesConfig, championship.sportId);
  }, [match, championship.rulesConfig, championship.sportId]);

  const isLive = match?.status === 'live';
  const isFinished = match?.status === 'finished';

  const tensionState = useMemo(() => {
    if (!match || !analysis) {
      return {
        tone: 'neutral' as const,
        badge: 'PRÉ-JOGO NA ARENA',
        borderClass: 'border-[#2A282D]',
      };
    }
    if (isFinished) {
      return {
        tone: 'bronze' as const,
        badge: 'PARTIDA ENCERRADA',
        borderClass: 'border-[#D9A773]/60',
      };
    }
    if (analysis.matchPointFor) {
      const p = analysis.matchPointFor === 'A' ? playerA : playerB;
      return {
        tone: 'crimson' as const,
        badge: `MATCH POINT · ${p?.name.split(' ')[0] || analysis.matchPointFor}`,
        borderClass: 'border-[#E11D48] shadow-[0_0_40px_rgba(225,29,72,0.22)]',
      };
    }
    if (analysis.setPointFor) {
      const p = analysis.setPointFor === 'A' ? playerA : playerB;
      return {
        tone: 'vermilion' as const,
        badge: `${ui.periodLabel} POINT · ${p?.name.split(' ')[0] || analysis.setPointFor}`,
        borderClass: 'border-[#FF4D2A] shadow-[0_0_32px_rgba(255,77,42,0.18)]',
      };
    }
    if (ui.supportsSideSwap && match.sideSwapPending) {
      return {
        tone: 'bronze' as const,
        badge: 'TROCA DE LADO DA MESA',
        borderClass: 'border-[#D9A773]',
      };
    }
    if (analysis.isDeuce) {
      return {
        tone: 'bronze' as const,
        badge: 'VAI A 2 · DEUCE',
        borderClass: 'border-[#D9A773]/80',
      };
    }
    return {
      tone: 'neutral' as const,
      badge: isLive ? 'AO VIVO · TEMPO REAL' : 'PRÉ-JOGO NA ARENA',
      borderClass: 'border-[#2A282D]',
    };
  }, [
    analysis,
    isFinished,
    isLive,
    match,
    playerA,
    playerB,
    ui.periodLabel,
    ui.supportsSideSwap,
  ]);

  if (!match || !analysis) {
    return (
      <section className="rounded-3xl bg-[#171619] border border-[#2A282D] p-10 text-center space-y-3">
        <Tv className="w-8 h-8 text-[#D9A773] mx-auto" />
        <h2 className="font-editorial text-xl font-bold text-[#F4EFE6]">
          Aguardando próxima partida no Palco Principal
        </h2>
        <p className="text-xs text-[#8E8985]">
          Assim que o mesário iniciar um jogo, o placar aparecerá automaticamente em tempo real.
        </p>
      </section>
    );
  }

  const momentumPlayer =
    match.momentumStreak.player === 'A'
      ? playerA
      : match.momentumStreak.player === 'B'
        ? playerB
        : null;

  return (
    <section
      className={`relative rounded-3xl overflow-hidden border bg-[#171619] transition-all duration-300 ${tensionState.borderClass}`}
    >
      {/* Editorial Broadcast Stage Background */}
      <EditorialImage
        src={ARENA_ASSETS.broadcastStage}
        alt="Palco principal ARENA OS"
        fallbackTitle="Arena OS Broadcast"
        className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0D0D0F]/85 via-[#0D0D0F]/75 to-[#0D0D0F]/95 pointer-events-none" />

      <div className="relative z-10 p-4 sm:p-7 lg:p-9 space-y-6">
        {/* Broadcast Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A282D]/80 pb-4">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="score-tabular px-2.5 py-1 rounded-lg bg-[#FF4D2A] text-[#0D0D0F] text-[11px] font-extrabold uppercase shrink-0">
              {ui.venueUnitLabel} {String(match.tableNumber).padStart(2, '0')}
            </span>
            <span className="font-editorial text-xs sm:text-sm font-bold text-[#F4EFE6] truncate">
              {match.roundLabel}
            </span>
            <span aria-hidden="true" className="text-[#8E8985]/70">
              ·
            </span>
            <span className="score-tabular text-[11px] font-semibold text-[#D9A773] uppercase shrink-0">
              {analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1
                ? `${sport.name} · PLACAR DE GOLS`
                : `MELHOR DE ${championship.rulesConfig.bestOfSets} ${ui.periodPlural}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isLocalOverride && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onResetToOfficial();
                }}
                className="min-h-[44px] px-3.5 rounded-lg bg-[#D9A773] text-[#0D0D0F] text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap hover:brightness-110 transition"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Voltar ao Palco Oficial</span>
              </button>
            )}

            {playerA && playerB && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onReplayVs();
                }}
                className="min-h-[44px] px-3.5 rounded-lg bg-[#171619]/90 border border-[#2A282D] hover:border-[#D9A773] text-[11px] font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                <span>Rever VS</span>
              </button>
            )}

            <span
              className={`min-h-[34px] px-3 rounded-lg text-[11px] font-extrabold tracking-wide inline-flex items-center gap-1.5 uppercase whitespace-nowrap ${
                tensionState.tone === 'crimson'
                  ? 'bg-[#E11D48] text-[#F4EFE6] animate-pulse'
                  : tensionState.tone === 'vermilion'
                    ? 'bg-[#FF4D2A]/20 border border-[#FF4D2A] text-[#FF4D2A]'
                    : tensionState.tone === 'bronze'
                      ? 'bg-[#D9A773]/20 border border-[#D9A773] text-[#D9A773]'
                      : 'bg-[#0D0D0F]/80 border border-[#2A282D] text-[#E11D48]'
              }`}
            >
              {match.sideSwapPending ? (
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Radio className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate max-w-[200px] xl:max-w-none">{tensionState.badge}</span>
            </span>
          </div>
        </div>

        {/* Main Broadcast Scoreboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-5 lg:gap-8">
          {/* Athlete A Panel */}
          <button
            type="button"
            disabled={!playerA}
            onClick={() => {
              if (playerA) {
                soundEngine.playClick();
                onSelectPlayer(playerA);
              }
            }}
            className={`text-left flex items-center gap-3.5 sm:gap-4 min-w-0 bg-[#171619]/90 backdrop-blur-md border rounded-2xl p-3.5 sm:p-5 transition-colors hover:border-[#FF4D2A] ${
              isLive && ui.hasServeIndicator && match.currentServer === 'A'
                ? 'border-[#FF4D2A]/70'
                : 'border-[#2A282D]'
            }`}
          >
            <div className="w-14 h-16 sm:w-20 sm:h-24 rounded-xl overflow-hidden border border-[#2A282D] bg-[#0D0D0F] flex items-center justify-center shrink-0">
              {playerA?.photoDataUrl ? (
                <EditorialImage
                  src={playerA.photoDataUrl}
                  alt={playerA.name}
                  fallbackTitle={playerA.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <span className="font-editorial text-lg sm:text-xl font-extrabold text-[#FF4D2A]">
                  {getInitials(playerA?.name || 'A')}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 min-w-0">
                {isLive && ui.hasServeIndicator && match.currentServer === 'A' && (
                  <motion.span
                    layoutId="live-serve-ball"
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="w-2.5 h-2.5 rounded-full bg-[#FF4D2A] shadow-[0_0_12px_#FF4D2A] shrink-0"
                    title={ui.serveActiveLabel}
                  />
                )}
                <span className="score-tabular text-[11px] font-bold text-[#FF4D2A] truncate">
                  {playerA ? `#${String(playerA.seed).padStart(2, '0')}` : 'ATLETA A'}
                  {isLive && ui.hasServeIndicator && match.currentServer === 'A'
                    ? ` · ${ui.serveActiveLabel}`
                    : ''}
                </span>
              </div>

              <h2 className="font-editorial text-base sm:text-xl xl:text-2xl font-extrabold text-[#F4EFE6] leading-tight break-normal line-clamp-2">
                {playerA?.name || 'A definir'}
              </h2>

              <p className="text-xs text-[#8E8985] truncate">
                {playerA?.clubOrTeam || playerA?.nickname || 'Competidor Oficial'}
              </p>
            </div>

            {!(analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1) && (
              <div className="shrink-0 text-center px-2.5 py-1.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D]">
                <p className="text-[9px] uppercase tracking-wider text-[#8E8985]">
                  {ui.periodPlural}
                </p>
                <p className="score-tabular text-xl sm:text-2xl font-extrabold text-[#FF4D2A] leading-tight">
                  {match.setsWonA}
                </p>
              </div>
            )}
          </button>

          {/* Giant Center Tabular Score (Zero Wrap even at 24 × 22 on 360px) */}
          <div className="flex flex-col items-center justify-center px-2 py-2 shrink-0">
            <div className="flex items-center justify-center gap-3 sm:gap-5 whitespace-nowrap">
              <div className="min-w-[68px] sm:min-w-[100px] text-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={`live-a-${analysis.isDirectPeriodMode ? match.setsWonA : match.currentSetScoreA}`}
                    initial={{ y: -22, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 22, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="inline-block score-tabular font-extrabold text-[#FF4D2A] leading-none"
                    style={{ fontSize: 'clamp(3.25rem, 10vw, 7rem)' }}
                  >
                    {analysis.isDirectPeriodMode ? match.setsWonA : match.currentSetScoreA}
                  </motion.span>
                </AnimatePresence>
              </div>

              <span className="font-editorial text-2xl sm:text-4xl font-bold text-[#8E8985]/70 select-none">
                ×
              </span>

              <div className="min-w-[68px] sm:min-w-[100px] text-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={`live-b-${analysis.isDirectPeriodMode ? match.setsWonB : match.currentSetScoreB}`}
                    initial={{ y: -22, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 22, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="inline-block score-tabular font-extrabold text-[#F4EFE6] leading-none"
                    style={{ fontSize: 'clamp(3.25rem, 10vw, 7rem)' }}
                  >
                    {analysis.isDirectPeriodMode ? match.setsWonB : match.currentSetScoreB}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-2 text-xs score-tabular">
              <span className="text-[#8E8985]">
                {analysis.isDirectPeriodMode
                  ? `${ui.periodPlural} · MD${championship.rulesConfig.bestOfSets}`
                  : analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1
                    ? 'PLACAR OFICIAL · GOLS'
                    : `${ui.periodLabel} ${Math.min(analysis.currentSetNumber, championship.rulesConfig.bestOfSets)}`}
              </span>
              {analysis.isDecidingSet && (
                <span className="px-2 py-0.5 rounded-md bg-[#E11D48]/20 border border-[#E11D48]/50 text-[#E11D48] text-[10px] font-bold uppercase">
                  DECISIVO
                </span>
              )}
            </div>
          </div>

          {/* Athlete B Panel */}
          <button
            type="button"
            disabled={!playerB}
            onClick={() => {
              if (playerB) {
                soundEngine.playClick();
                onSelectPlayer(playerB);
              }
            }}
            className={`text-left lg:text-right flex items-center lg:flex-row-reverse gap-3.5 sm:gap-4 min-w-0 bg-[#171619]/90 backdrop-blur-md border rounded-2xl p-3.5 sm:p-5 transition-colors hover:border-[#D9A773] ${
              isLive && ui.hasServeIndicator && match.currentServer === 'B'
                ? 'border-[#FF4D2A]/70'
                : 'border-[#2A282D]'
            }`}
          >
            <div className="w-14 h-16 sm:w-20 sm:h-24 rounded-xl overflow-hidden border border-[#2A282D] bg-[#0D0D0F] flex items-center justify-center shrink-0">
              {playerB?.photoDataUrl ? (
                <EditorialImage
                  src={playerB.photoDataUrl}
                  alt={playerB.name}
                  fallbackTitle={playerB.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <span className="font-editorial text-lg sm:text-xl font-extrabold text-[#D9A773]">
                  {getInitials(playerB?.name || 'B')}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center lg:justify-end gap-2 min-w-0">
                {isLive && ui.hasServeIndicator && match.currentServer === 'B' && (
                  <motion.span
                    layoutId="live-serve-ball"
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="w-2.5 h-2.5 rounded-full bg-[#FF4D2A] shadow-[0_0_12px_#FF4D2A] shrink-0"
                    title={ui.serveActiveLabel}
                  />
                )}
                <span className="score-tabular text-[11px] font-bold text-[#D9A773] truncate">
                  {playerB ? `#${String(playerB.seed).padStart(2, '0')}` : 'ATLETA B'}
                  {isLive && ui.hasServeIndicator && match.currentServer === 'B'
                    ? ` · ${ui.serveActiveLabel}`
                    : ''}
                </span>
              </div>

              <h2 className="font-editorial text-base sm:text-xl xl:text-2xl font-extrabold text-[#F4EFE6] leading-tight break-normal line-clamp-2">
                {playerB?.name || 'A definir'}
              </h2>

              <p className="text-xs text-[#8E8985] truncate">
                {playerB?.clubOrTeam || playerB?.nickname || 'Competidor Oficial'}
              </p>
            </div>

            {!(analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1) && (
              <div className="shrink-0 text-center px-2.5 py-1.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D]">
                <p className="text-[9px] uppercase tracking-wider text-[#8E8985]">
                  {ui.periodPlural}
                </p>
                <p className="score-tabular text-xl sm:text-2xl font-extrabold text-[#D9A773] leading-tight">
                  {match.setsWonB}
                </p>
              </div>
            )}
          </button>
        </div>

        {/* Momentum Bar + Closed Periods History Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#2A282D]/70">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 min-w-0">
            <span className="text-[11px] font-semibold text-[#8E8985] uppercase tracking-wider shrink-0">
              Parciais:
            </span>
            {match.setsHistory.length === 0 ? (
              <span className="text-xs text-[#8E8985]/70">
                {ui.periodLabel} 1 em andamento
              </span>
            ) : (
              match.setsHistory.map((s) => (
                <div
                  key={s.setNumber}
                  className="px-3 py-1.5 rounded-xl bg-[#0D0D0F]/90 border border-[#2A282D] score-tabular text-xs flex items-center gap-1.5 shrink-0"
                >
                  <span className="text-[#8E8985]">
                    {ui.periodLabel[0]}
                    {s.setNumber}
                  </span>
                  <span className={s.winner === 'A' ? 'text-[#FF4D2A] font-bold' : 'text-[#F4EFE6]'}>
                    {s.scoreA}
                  </span>
                  <span className="text-[#8E8985]/70">–</span>
                  <span className={s.winner === 'B' ? 'text-[#D9A773] font-bold' : 'text-[#F4EFE6]'}>
                    {s.scoreB}
                  </span>
                </div>
              ))
            )}
          </div>

          {match.momentumStreak.count >= 3 && momentumPlayer && !isFinished && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              className="px-3.5 py-1.5 rounded-xl bg-[#D9A773]/15 border border-[#D9A773]/60 inline-flex items-center gap-2 shrink-0 self-start sm:self-auto"
            >
              <Flame className="w-4 h-4 text-[#D9A773] shrink-0" />
              <span className="score-tabular text-xs font-extrabold text-[#D9A773] whitespace-nowrap">
                SEQUÊNCIA: +{match.momentumStreak.count}
              </span>
              <span className="text-xs text-[#F4EFE6] truncate max-w-[140px]">
                {momentumPlayer.name.split(' ')[0]}
              </span>
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}
