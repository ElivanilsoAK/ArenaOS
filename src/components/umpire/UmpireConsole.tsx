import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Award,
  CheckCircle2,
  Flame,
  Keyboard,
  Loader2,
  Minus,
  Radio,
  RotateCcw,
  Sun,
  Trophy,
  Tv,
  Undo2,
  Zap,
} from 'lucide-react';
import { useFirebase } from '../../context/FirebaseContext';
import {
  analyzeMatchState,
  applyCloseManualPeriod,
  applyPointDecrement,
  applyPointScored,
  applyUndoLastEvent,
  computeCurrentServer,
  evaluateMatchAchievements,
} from '../../lib/rulesEngine';
import { getSportPreset } from '../../data/sportPresets';
import { finalizeMatchAndAdvance, updateMatchState } from '../../lib/matchService';
import { grantAchievementToPlayer } from '../../lib/playerService';
import { getAchievementById } from '../../lib/achievementsCatalog';
import { toFriendlyErrorMessage } from '../../lib/friendlyError';
import { soundEngine } from '../../lib/soundEngine';
import type { AchievementDefinition } from '../../types/achievement';
import type { Championship } from '../../types/arena';
import type { Match, MatchSide } from '../../types/match';
import type { Player } from '../../types/player';
import { EditorialImage } from '../ArenaPrimitives';
import { useToast } from '../ToastProvider';

interface UmpireConsoleProps {
  championship: Championship;
  players: Player[];
  matches: Match[];
  selectedMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  featuredMatchId: string;
  onFeatureMatch: (matchId: string) => Promise<void>;
  onGoToBracket: () => void;
  onTriggerAchievementOverlay: (achievement: AchievementDefinition, playerName: string) => void;
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UmpireConsole({
  championship,
  players,
  matches,
  selectedMatchId,
  onSelectMatch,
  featuredMatchId,
  onFeatureMatch,
  onGoToBracket,
  onTriggerAchievementOverlay,
}: UmpireConsoleProps) {
  const { pushToast } = useToast();
  const { toggleMute } = useFirebase();
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const [finishModalDismissedFor, setFinishModalDismissedFor] = useState<string | null>(null);
  const [manualCloseOpen, setManualCloseOpen] = useState(false);
  const [penaltyWinner, setPenaltyWinner] = useState<MatchSide>('A');
  const [finalizing, setFinalizing] = useState(false);
  const [keyPressedSide, setKeyPressedSide] = useState<MatchSide | null>(null);
  const keyFlashTimerRef = useRef<number | null>(null);
  const keyboardActionsRef = useRef<{
    enabled: boolean;
    leftSide: MatchSide;
    rightSide: MatchSide;
    supportsSideSwap: boolean;
    scorePoint: (side: MatchSide) => void;
    undo: () => void;
    swapSides: () => void;
    toggleMute: () => void;
  } | null>(null);

  const sport = useMemo(() => getSportPreset(championship.sportId), [championship.sportId]);
  const ui = sport.ui;

  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  // Playable matches sorted: live first, then ready pending, then finished
  const selectableMatches = useMemo(() => {
    const withPlayers = matches.filter((m) => !m.isBye && m.playerAId && m.playerBId);
    const rank = (s: Match['status']) => (s === 'live' ? 0 : s === 'pending' ? 1 : 2);
    return [...withPlayers].sort((a, b) => {
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      if (a.round !== b.round) return a.round - b.round;
      return a.matchNumber - b.matchNumber;
    });
  }, [matches]);

  const activeMatch = useMemo(() => {
    if (selectedMatchId) {
      const exact = matches.find((m) => m.id === selectedMatchId);
      if (exact) return exact;
    }
    return selectableMatches[0] || null;
  }, [matches, selectedMatchId, selectableMatches]);

  // Release Wake Lock cleanly on unmount
  useEffect(() => {
    return () => {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, []);

  const toggleWakeLock = async () => {
    soundEngine.playClick();
    if (wakeLockActive) {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        await wakeLockRef.current.release().catch(() => {});
      }
      wakeLockRef.current = null;
      setWakeLockActive(false);
      pushToast('Tela em modo normal', 'Bloqueio automático restaurado.', 'accent');
      return;
    }

    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) {
      pushToast(
        'Recurso indisponível neste aparelho',
        'Mantenha a tela ativa manualmente nas configurações do celular.',
        'bronze'
      );
      return;
    }

    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      pushToast('Tela mantida acesa', 'O aparelho não apagará durante a arbitragem.', 'bronze');
    } catch {
      pushToast(
        'Não foi possível manter a tela acesa',
        'Verifique o modo economia de bateria do dispositivo.',
        'critical'
      );
    }
  };

  const analysis = useMemo(() => {
    if (!activeMatch) return null;
    return analyzeMatchState(activeMatch, championship.rulesConfig, championship.sportId);
  }, [activeMatch, championship.rulesConfig, championship.sportId]);

  // Reset dismiss tracker whenever match, sport, or rules change or drop out of ready-to-finish
  useEffect(() => {
    if (!activeMatch || !analysis?.matchReadyToFinish) {
      setFinishModalDismissedFor(null);
    }
    setManualCloseOpen(false);
  }, [activeMatch?.id, analysis?.matchReadyToFinish, championship.sportId, championship.rulesConfig.bestOfSets]);

  // Desktop keyboard shortcuts listener (S6-T03)
  useEffect(() => {
    const triggerKeyFlash = (side: MatchSide) => {
      setKeyPressedSide(side);
      if (keyFlashTimerRef.current) {
        window.clearTimeout(keyFlashTimerRef.current);
      }
      keyFlashTimerRef.current = window.setTimeout(() => {
        setKeyPressedSide(null);
      }, 180);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const actions = keyboardActionsRef.current;
      if (!actions || !actions.enabled) return;

      const key = event.key;
      const lower = key.toLowerCase();
      const hasModifier = event.ctrlKey || event.metaKey || event.altKey;

      if ((event.ctrlKey || event.metaKey) && lower === 'z') {
        event.preventDefault();
        actions.undo();
        return;
      }

      if (hasModifier) return;

      if (key === 'ArrowLeft' || lower === 'a') {
        event.preventDefault();
        triggerKeyFlash(actions.leftSide);
        actions.scorePoint(actions.leftSide);
      } else if (key === 'ArrowRight' || lower === 'l') {
        event.preventDefault();
        triggerKeyFlash(actions.rightSide);
        actions.scorePoint(actions.rightSide);
      } else if (key === 'Backspace') {
        event.preventDefault();
        actions.undo();
      } else if (lower === 's' && actions.supportsSideSwap) {
        event.preventDefault();
        actions.swapSides();
      } else if (lower === 'm') {
        event.preventDefault();
        actions.toggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (keyFlashTimerRef.current) {
        window.clearTimeout(keyFlashTimerRef.current);
      }
    };
  }, []);

  const playerA = activeMatch?.playerAId ? playerMap.get(activeMatch.playerAId) || null : null;
  const playerB = activeMatch?.playerBId ? playerMap.get(activeMatch.playerBId) || null : null;
  const isFinished = activeMatch?.status === 'finished';

  const predictedAchievements = useMemo(() => {
    if (!activeMatch || !analysis?.matchReadyToFinish || !analysis.leadingWinnerSide) return [];
    const winPlayer = analysis.leadingWinnerSide === 'A' ? playerA : playerB;
    if (!winPlayer) return [];
    const isFinal =
      activeMatch.stage === 'knockout' &&
      !activeMatch.nextMatchId &&
      activeMatch.roundLabel === 'Final';
    const ids = evaluateMatchAchievements({
      match: activeMatch,
      winnerSide: analysis.leadingWinnerSide,
      winnerPlayer: winPlayer,
      rules: championship.rulesConfig,
      isTournamentFinal: isFinal,
      sportId: championship.sportId,
    });
    return ids
      .map((id) => getAchievementById(id))
      .filter((def): def is AchievementDefinition => Boolean(def));
  }, [activeMatch, analysis, championship.rulesConfig, championship.sportId, playerA, playerB]);

  const criticalBanner = useMemo(() => {
    if (!activeMatch || !analysis) return null;
    if (isFinished) {
      return {
        tone: 'bronze' as const,
        label: 'PARTIDA FINALIZADA · SÚMULA OFICIAL',
        detail:
          activeMatch.winnerId === activeMatch.playerAId
            ? `Vencedor: ${playerA?.name || 'Atleta A'}`
            : `Vencedor: ${playerB?.name || 'Atleta B'}`,
      };
    }
    if (analysis.matchReadyToFinish) {
      return {
        tone: 'bronze' as const,
        label: 'VITÓRIA ALCANÇADA · AGUARDANDO CONFIRMAÇÃO',
        detail: 'Revise o placar e confirme para avançar na chave.',
      };
    }
    if (analysis.matchPointFor) {
      const p = analysis.matchPointFor === 'A' ? playerA : playerB;
      return {
        tone: 'crimson' as const,
        label: 'MATCH POINT',
        detail: p?.name || `Atleta ${analysis.matchPointFor}`,
      };
    }
    if (analysis.setPointFor) {
      const p = analysis.setPointFor === 'A' ? playerA : playerB;
      return {
        tone: 'vermilion' as const,
        label: `${ui.periodLabel} POINT · ${ui.periodLabel} ${analysis.currentSetNumber}`,
        detail: p?.name || `Atleta ${analysis.setPointFor}`,
      };
    }
    if (analysis.isDeuce) {
      return {
        tone: 'bronze' as const,
        label: 'VAI A 2 · DEUCE (SAQUE ALTERNADO A CADA 1)',
        detail: `${ui.periodLabel} ${analysis.currentSetNumber} · Diferença de 2 pontos obrigatória`,
      };
    }
    return null;
  }, [activeMatch, analysis, isFinished, playerA, playerB, ui.periodLabel]);

  if (!activeMatch || !analysis) {
    return (
      <div className="rounded-3xl bg-[#171619] border border-dashed border-[#2A282D] p-10 text-center space-y-4 max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-2xl bg-[#FF4D2A]/15 border border-[#FF4D2A]/30 text-[#FF4D2A] flex items-center justify-center mx-auto">
          <Zap className="w-6 h-6 shrink-0" />
        </div>
        <div className="space-y-1">
          <h3 className="font-editorial text-lg font-bold text-[#F4EFE6]">
            Nenhuma partida pronta para o Mesário
          </h3>
          <p className="text-xs text-[#8E8985]">
            Gere as chaves na aba Chaves para iniciar o placar em tempo real.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onGoToBracket();
          }}
          className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs font-extrabold"
        >
          Ir para Chaves
        </button>
      </div>
    );
  }

  const isFeatured = featuredMatchId === activeMatch.id;
  const canSwapInitialServer =
    !isFinished &&
    activeMatch.setsHistory.length === 0 &&
    activeMatch.currentSetScoreA === 0 &&
    activeMatch.currentSetScoreB === 0;

  const hasValidWinnerScore =
    activeMatch.setsWonA !== activeMatch.setsWonB &&
    !(
      analysis.isManualPeriodMode &&
      championship.rulesConfig.bestOfSets === 1 &&
      activeMatch.setsHistory.length === 0 &&
      activeMatch.currentSetScoreA === activeMatch.currentSetScoreB
    );

  const showFinishModal =
    !isFinished &&
    analysis.matchReadyToFinish &&
    hasValidWinnerScore &&
    finishModalDismissedFor !== activeMatch.id;

  const handleScorePoint = async (side: MatchSide) => {
    if (isFinished || analysis.matchReadyToFinish) return;

    const mutation = applyPointScored(
      activeMatch,
      side,
      championship.rulesConfig,
      championship.sportId
    );
    const next = mutation.nextMatch;

    // Immediate tactical audio feedback
    if (mutation.matchReadyToFinish || mutation.setClosed) {
      soundEngine.playVictoryChord();
    } else if (mutation.enteredCritical === 'match_point') {
      soundEngine.playMatchPointPulse();
    } else if (mutation.serveChanged) {
      soundEngine.playServeSwap();
    } else {
      soundEngine.playPointPing();
    }

    try {
      await updateMatchState(championship.id, activeMatch.id, {
        status: next.status,
        setsHistory: next.setsHistory,
        currentSetScoreA: next.currentSetScoreA,
        currentSetScoreB: next.currentSetScoreB,
        setsWonA: next.setsWonA,
        setsWonB: next.setsWonB,
        currentServer: next.currentServer,
        sideSwapPending: next.sideSwapPending,
        momentumStreak: next.momentumStreak,
        savedMatchPointsA: next.savedMatchPointsA,
        savedMatchPointsB: next.savedMatchPointsB,
        eventLog: next.eventLog,
      });

      // Mid-match instant achievements (e.g. Sequência Letal 5+, Muralha 11-0, Sobrevivente 14-12)
      for (const candidate of mutation.unlockedCandidates) {
        const targetPlayer = candidate.side === 'A' ? playerA : playerB;
        if (!targetPlayer) continue;
        const granted = await grantAchievementToPlayer(
          championship.id,
          targetPlayer,
          candidate.achievementId,
          activeMatch.id
        );
        if (granted) {
          const def = getAchievementById(candidate.achievementId);
          if (def) {
            onTriggerAchievementOverlay(def, targetPlayer.name);
          }
        }
      }
    } catch (err) {
      pushToast(
        'Não foi possível salvar o ponto',
        toFriendlyErrorMessage(err, 'Verifique sua conexão e tente novamente.'),
        'critical'
      );
    }
  };

  const handleDecrementPoint = async (side: MatchSide) => {
    if (isFinished) return;
    soundEngine.playClick();
    const updated = applyPointDecrement(
      activeMatch,
      side,
      championship.rulesConfig,
      championship.sportId
    );
    if (updated === activeMatch) return;

    try {
      await updateMatchState(championship.id, activeMatch.id, {
        currentSetScoreA: updated.currentSetScoreA,
        currentSetScoreB: updated.currentSetScoreB,
        setsWonA: updated.setsWonA,
        setsWonB: updated.setsWonB,
        setsHistory: updated.setsHistory,
        currentServer: updated.currentServer,
        momentumStreak: updated.momentumStreak,
        eventLog: updated.eventLog,
      });
    } catch (err) {
      pushToast(
        'Não foi possível corrigir o placar',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const handleCloseManualPeriod = async (winnerOverride?: MatchSide) => {
    if (isFinished || !analysis.isManualPeriodMode) return;
    const closed = applyCloseManualPeriod(activeMatch, championship.rulesConfig, winnerOverride);
    if (!closed.nextMatch || closed.nextMatch === activeMatch) return;

    soundEngine.playVictoryChord();
    setManualCloseOpen(false);
    try {
      await updateMatchState(championship.id, activeMatch.id, {
        status: closed.nextMatch.status,
        setsHistory: closed.nextMatch.setsHistory,
        currentSetScoreA: closed.nextMatch.currentSetScoreA,
        currentSetScoreB: closed.nextMatch.currentSetScoreB,
        setsWonA: closed.nextMatch.setsWonA,
        setsWonB: closed.nextMatch.setsWonB,
        eventLog: closed.nextMatch.eventLog,
      });
    } catch (err) {
      pushToast(
        'Não foi possível encerrar a partida',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const handleUndo = async () => {
    if (isFinished || activeMatch.eventLog.length === 0) return;
    soundEngine.playClick();
    const restored = applyUndoLastEvent(activeMatch);
    if (!restored) return;

    try {
      await updateMatchState(championship.id, activeMatch.id, {
        currentSetScoreA: restored.currentSetScoreA,
        currentSetScoreB: restored.currentSetScoreB,
        setsWonA: restored.setsWonA,
        setsWonB: restored.setsWonB,
        setsHistory: restored.setsHistory,
        currentServer: restored.currentServer,
        sidesSwapped: restored.sidesSwapped,
        sideSwapPending: restored.sideSwapPending,
        momentumStreak: restored.momentumStreak,
        savedMatchPointsA: restored.savedMatchPointsA,
        savedMatchPointsB: restored.savedMatchPointsB,
        eventLog: restored.eventLog,
      });
      pushToast('Ponto desfeito', 'Estado anterior restaurado com precisão.', 'accent');
    } catch (err) {
      pushToast(
        'Não foi possível desfazer',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const handleSwapSides = async () => {
    if (isFinished) return;
    soundEngine.playServeSwap();
    try {
      await updateMatchState(championship.id, activeMatch.id, {
        sidesSwapped: !activeMatch.sidesSwapped,
        sideSwapPending: false,
      });
    } catch (err) {
      pushToast(
        'Não foi possível inverter os lados',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const handleToggleInitialServer = async () => {
    if (!canSwapInitialServer) return;
    soundEngine.playServeSwap();
    const nextInit: MatchSide = activeMatch.initialServer === 'A' ? 'B' : 'A';
    const nextCurr = computeCurrentServer(
      nextInit,
      1,
      activeMatch.currentSetScoreA,
      activeMatch.currentSetScoreB,
      championship.rulesConfig,
      championship.sportId
    );
    try {
      await updateMatchState(championship.id, activeMatch.id, {
        initialServer: nextInit,
        currentServer: nextCurr,
      });
    } catch (err) {
      pushToast(
        'Não foi possível alterar o saque inicial',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const handleConfirmFinishMatch = async () => {
    if (finalizing || isFinished) return;
    setFinalizing(true);
    soundEngine.playVictoryChord();
    try {
      const res = await finalizeMatchAndAdvance({
        championship,
        match: activeMatch,
        allMatches: matches,
        players,
      });

      const winnerName =
        res.winnerSide === 'A' ? playerA?.name || 'Atleta A' : playerB?.name || 'Atleta B';

      pushToast(
        `Vitória confirmada: ${winnerName}`,
        activeMatch.nextMatchId
          ? 'Vencedor avançado automaticamente para a próxima fase.'
          : 'Estatísticas e classificação atualizadas.',
        'bronze'
      );

      // Fire cinematic achievement overlay for first newly unlocked badge
      if (res.newlyUnlocked.length > 0) {
        const first = res.newlyUnlocked[0];
        const def = getAchievementById(first.achievementId);
        if (def) {
          onTriggerAchievementOverlay(def, first.playerName);
        }
      }

      if (res.nextFeaturedMatchId) {
        await onFeatureMatch(res.nextFeaturedMatchId);
      }
    } catch (err) {
      pushToast(
        'Não foi possível finalizar a partida',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    } finally {
      setFinalizing(false);
    }
  };

  // Visual order respects sidesSwapped
  const panels: {
    side: MatchSide;
    player: Player | null;
    score: number;
    setsWon: number;
    isServing: boolean;
    streak: number;
    accentColor: string;
    buttonBg: string;
  }[] = [
    {
      side: 'A',
      player: playerA,
      score: analysis.isDirectPeriodMode ? activeMatch.setsWonA : activeMatch.currentSetScoreA,
      setsWon: activeMatch.setsWonA,
      isServing: ui.hasServeIndicator && activeMatch.currentServer === 'A',
      streak: activeMatch.momentumStreak.player === 'A' ? activeMatch.momentumStreak.count : 0,
      accentColor: '#FF4D2A',
      buttonBg: '#FF4D2A',
    },
    {
      side: 'B',
      player: playerB,
      score: analysis.isDirectPeriodMode ? activeMatch.setsWonB : activeMatch.currentSetScoreB,
      setsWon: activeMatch.setsWonB,
      isServing: ui.hasServeIndicator && activeMatch.currentServer === 'B',
      streak: activeMatch.momentumStreak.player === 'B' ? activeMatch.momentumStreak.count : 0,
      accentColor: '#D9A773',
      buttonBg: '#F4EFE6',
    },
  ];
  const orderedPanels =
    ui.supportsSideSwap && activeMatch.sidesSwapped ? [panels[1], panels[0]] : panels;

  keyboardActionsRef.current = {
    enabled: !isFinished && !showFinishModal && !manualCloseOpen,
    leftSide: orderedPanels[0].side,
    rightSide: orderedPanels[1].side,
    supportsSideSwap: ui.supportsSideSwap,
    scorePoint: (side) => {
      void handleScorePoint(side);
    },
    undo: () => {
      void handleUndo();
    },
    swapSides: () => {
      void handleSwapSides();
    },
    toggleMute,
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Top Bar: Match Selector + Table + Featured + Wake Lock */}
      <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="score-tabular px-2.5 py-1.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs font-bold text-[#D9A773] shrink-0">
            M{String(activeMatch.tableNumber).padStart(2, '0')}
          </span>
          <select
            aria-label="Selecionar partida ativa no mesário"
            value={activeMatch.id}
            onChange={(e) => {
              soundEngine.playClick();
              onSelectMatch(e.target.value);
            }}
            className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate focus:outline-none focus:border-[#FF4D2A]"
          >
            {selectableMatches.map((m) => {
              const pAName = m.playerAId ? playerMap.get(m.playerAId)?.name || 'Atleta A' : 'A definir';
              const pBName = m.playerBId ? playerMap.get(m.playerBId)?.name || 'Atleta B' : 'A definir';
              const tag =
                m.status === 'live' ? '[AO VIVO]' : m.status === 'finished' ? '[FINAL]' : '[PEND]';
              return (
                <option key={m.id} value={m.id}>
                  {`${tag} M${m.tableNumber} · ${m.roundLabel} — ${pAName} vs ${pBName}`}
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onFeatureMatch(activeMatch.id);
            }}
            className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              isFeatured
                ? 'bg-[#FF4D2A] border-[#FF4D2A] text-[#0D0D0F]'
                : 'bg-[#0D0D0F] border-[#2A282D] text-[#F4EFE6] hover:border-[#FF4D2A]'
            }`}
          >
            <Tv className="w-3.5 h-3.5 shrink-0" />
            <span>{isFeatured ? 'No Telão' : 'Destacar Telão'}</span>
          </button>

          <button
            type="button"
            onClick={toggleWakeLock}
            title="Impede a tela do celular de apagar durante o jogo"
            className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              wakeLockActive
                ? 'bg-[#D9A773] border-[#D9A773] text-[#0D0D0F]'
                : 'bg-[#0D0D0F] border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6]'
            }`}
          >
            <Sun className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {wakeLockActive ? 'Tela Acesa' : 'Manter Tela Acesa'}
            </span>
          </button>
        </div>
      </div>

      {/* Animated Critical & Side-Swap Banners */}
      <AnimatePresence mode="popLayout">
        {ui.supportsSideSwap && activeMatch.sideSwapPending && !isFinished && (
          <motion.div
            key="side-swap-banner"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-2xl bg-[#D9A773]/15 border border-[#D9A773] px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="font-editorial text-xs sm:text-sm font-extrabold text-[#D9A773] tracking-wide">
                TROCA DE LADO DA MESA
              </p>
              <p className="text-[11px] text-[#F4EFE6] truncate">
                {analysis.isDecidingSet
                  ? `Set decisivo atingiu ${championship.rulesConfig.switchSidesOnDecidingSetAt} pontos (regra ITTF).`
                  : 'Novo set iniciado — inverta os lados do placar para acompanhar a mesa.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSwapSides}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#D9A773] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:brightness-110 transition"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>Inverter Lados</span>
            </button>
          </motion.div>
        )}

        {criticalBanner && (
          <motion.div
            key={criticalBanner.label}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className={`rounded-2xl px-4 py-3 border flex items-center justify-between gap-3 ${
              criticalBanner.tone === 'crimson'
                ? 'bg-[#E11D48]/15 border-[#E11D48]'
                : criticalBanner.tone === 'vermilion'
                  ? 'bg-[#FF4D2A]/15 border-[#FF4D2A]'
                  : 'bg-[#D9A773]/12 border-[#D9A773]/60'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Radio
                className={`w-4 h-4 shrink-0 ${
                  criticalBanner.tone === 'crimson'
                    ? 'text-[#E11D48] animate-pulse'
                    : criticalBanner.tone === 'vermilion'
                      ? 'text-[#FF4D2A] animate-pulse'
                      : 'text-[#D9A773]'
                }`}
              />
              <div className="min-w-0">
                <p
                  className={`font-editorial text-xs sm:text-sm font-extrabold tracking-wide truncate ${
                    criticalBanner.tone === 'crimson'
                      ? 'text-[#E11D48]'
                      : criticalBanner.tone === 'vermilion'
                        ? 'text-[#FF4D2A]'
                        : 'text-[#D9A773]'
                  }`}
                >
                  {criticalBanner.label}
                </p>
                <p className="text-[11px] text-[#F4EFE6] truncate">{criticalBanner.detail}</p>
              </div>
            </div>

            {analysis.matchReadyToFinish && !isFinished && (
              <button
                type="button"
                onClick={() => setFinishModalDismissedFor(null)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#D9A773] text-[#0D0D0F] text-xs font-extrabold whitespace-nowrap shrink-0"
              >
                Finalizar
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Match Header Strip: Round, Period Number & Rules */}
      <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-[#8E8985]">
        <span className="truncate font-medium">
          {activeMatch.roundLabel} · {sport.name} · {ui.periodLabel}{' '}
          {Math.min(analysis.currentSetNumber, championship.rulesConfig.bestOfSets)} de{' '}
          {championship.rulesConfig.bestOfSets}
          {analysis.isDecidingSet ? ` (${ui.periodLabel} Decisivo)` : ''}
        </span>
        <span className="score-tabular text-[#D9A773] font-bold shrink-0">
          {analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1
            ? `GOLS ${activeMatch.currentSetScoreA} — ${activeMatch.currentSetScoreB}`
            : `${ui.periodPlural} ${activeMatch.setsWonA} — ${activeMatch.setsWonB}`}
        </span>
      </div>

      {/* Main Dual Scoreboard Panels (2 Columns, Zero Overflow on 360px Mobile) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-5">
        {orderedPanels.map((panel) => (
          <div
            key={panel.side}
            className={`rounded-3xl bg-[#171619] border p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0 transition-colors ${
              panel.isServing && !isFinished
                ? 'border-[#FF4D2A]/70'
                : 'border-[#2A282D]'
            }`}
          >
            {/* Competitor Identity + Serve/Break Indicator */}
            <div className="space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                {ui.hasServeIndicator ? (
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider truncate ${
                      panel.isServing && !isFinished ? 'text-[#FF4D2A]' : 'text-[#8E8985]'
                    }`}
                  >
                    {panel.isServing && !isFinished ? (
                      <motion.span
                        layoutId="active-serve-ball"
                        className="w-2.5 h-2.5 rounded-full bg-[#FF4D2A] shadow-[0_0_10px_#FF4D2A] shrink-0"
                      />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#2A282D] shrink-0" />
                    )}
                    <span className="truncate">
                      {panel.isServing && !isFinished ? ui.serveActiveLabel : ui.serveIdleLabel}
                    </span>
                  </span>
                ) : (
                  <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#8E8985] truncate">
                    {panel.side === 'A' ? 'MANDANTE' : 'VISITANTE'}
                  </span>
                )}

                <span
                  className="score-tabular px-2 py-0.5 rounded-lg bg-[#0D0D0F] border border-[#2A282D] text-xs sm:text-sm font-extrabold shrink-0"
                  style={{ color: panel.accentColor }}
                >
                  {analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1
                    ? `${panel.score}g`
                    : panel.setsWon}
                </span>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl overflow-hidden border border-[#2A282D] bg-[#0D0D0F] flex items-center justify-center shrink-0">
                  {panel.player?.photoDataUrl ? (
                    <EditorialImage
                      src={panel.player.photoDataUrl}
                      alt={panel.player.name}
                      fallbackTitle={panel.player.name}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span className="font-editorial text-xs font-extrabold text-[#D9A773]">
                      {getInitials(panel.player?.name || panel.side)}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-editorial text-xs sm:text-base font-extrabold text-[#F4EFE6] truncate">
                    {panel.player?.name || `Atleta ${panel.side}`}
                  </h3>
                  <p className="text-[10px] sm:text-xs text-[#8E8985] truncate">
                    {panel.player?.nickname ||
                      (panel.player ? `#${String(panel.player.seed).padStart(2, '0')}` : 'Atleta')}
                  </p>
                </div>
              </div>
            </div>

            {/* Giant Tabular Score Display with Kinetic Roll Animation */}
            <div className="relative rounded-2xl bg-[#0D0D0F] border border-[#2A282D] py-4 sm:py-6 flex flex-col items-center justify-center overflow-hidden min-w-0">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`${panel.side}-${panel.score}`}
                  initial={{ y: -18, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 18, opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="score-tabular font-bold text-[#F4EFE6] leading-none select-none"
                  style={{ fontSize: 'clamp(2.75rem, 11vw, 5.5rem)' }}
                >
                  {panel.score}
                </motion.span>
              </AnimatePresence>

              {panel.streak >= 3 && !isFinished && (
                <span className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#D9A773]/15 border border-[#D9A773]/50 text-[10px] font-bold text-[#D9A773] score-tabular">
                  <Flame className="w-3 h-3 shrink-0" />
                  <span>{panel.streak} seguidos</span>
                </span>
              )}
            </div>

            {/* Giant Thumb-Zone +1 PONTO Button + Discreet -1 Correction */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={isFinished || analysis.matchReadyToFinish}
                onClick={() => handleScorePoint(panel.side)}
                style={{
                  backgroundColor: panel.buttonBg,
                  touchAction: 'manipulation',
                }}
                className={`w-full min-h-[84px] sm:min-h-[110px] rounded-2xl font-editorial text-base sm:text-xl font-extrabold text-[#0D0D0F] active:scale-[0.97] disabled:opacity-35 transition-all flex flex-col items-center justify-center select-none shadow-lg ${
                  keyPressedSide === panel.side
                    ? 'scale-[0.96] ring-2 ring-[#F4EFE6] brightness-110'
                    : ''
                }`}
              >
                <span>+1 {ui.unitSingular}</span>
              </button>

              <button
                type="button"
                disabled={isFinished || panel.score <= 0}
                onClick={() => handleDecrementPoint(panel.side)}
                style={{ touchAction: 'manipulation' }}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] hover:border-[#8E8985]/60 disabled:opacity-30 inline-flex items-center justify-center gap-1 transition-colors select-none"
              >
                <Minus className="w-3.5 h-3.5 shrink-0" />
                <span>Corrigir -1</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Tactical Footer Bar: Undo, Sport-Specific Actions, Sets/Frames History Strip */}
      <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-3.5 sm:p-4 space-y-3.5">
        <div
          className={`grid gap-2 sm:gap-3 ${
            analysis.isManualPeriodMode
              ? 'grid-cols-2'
              : ui.supportsSideSwap
                ? 'grid-cols-3'
                : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            disabled={isFinished || activeMatch.eventLog.length === 0}
            onClick={handleUndo}
            style={{ touchAction: 'manipulation' }}
            className="min-h-[46px] px-2.5 sm:px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#FF4D2A] text-xs font-semibold text-[#F4EFE6] disabled:opacity-35 flex items-center justify-center gap-1.5 transition-colors"
          >
            <Undo2 className="w-4 h-4 text-[#FF4D2A] shrink-0" />
            <span className="truncate">Desfazer</span>
            {activeMatch.eventLog.length > 0 && (
              <span className="score-tabular text-[10px] text-[#8E8985] shrink-0">
                ({activeMatch.eventLog.length})
              </span>
            )}
          </button>

          {ui.hasServeIndicator && (
            <button
              type="button"
              disabled={!canSwapInitialServer}
              onClick={handleToggleInitialServer}
              style={{ touchAction: 'manipulation' }}
              title="Disponível somente antes do primeiro lance (0 × 0)"
              className="min-h-[46px] px-2.5 sm:px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#D9A773] text-xs font-semibold text-[#F4EFE6] disabled:opacity-35 flex items-center justify-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-4 h-4 text-[#D9A773] shrink-0" />
              <span className="truncate">
                {championship.sportId === 'billiards' ? '1ª Tacada' : '1º Sacador'}
              </span>
            </button>
          )}

          {ui.supportsSideSwap && (
            <button
              type="button"
              disabled={isFinished}
              onClick={handleSwapSides}
              style={{ touchAction: 'manipulation' }}
              className="min-h-[46px] px-2.5 sm:px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#D9A773] text-xs font-semibold text-[#F4EFE6] disabled:opacity-35 flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4 text-[#D9A773] shrink-0" />
              <span className="truncate">Inverter Lados</span>
            </button>
          )}

          {analysis.isManualPeriodMode && (
            <button
              type="button"
              disabled={isFinished || analysis.matchReadyToFinish}
              onClick={() => {
                soundEngine.playClick();
                if (activeMatch.currentSetScoreA !== activeMatch.currentSetScoreB) {
                  void handleCloseManualPeriod();
                } else {
                  setPenaltyWinner('A');
                  setManualCloseOpen(true);
                }
              }}
              style={{ touchAction: 'manipulation' }}
              className="min-h-[46px] px-3 rounded-xl bg-[#D9A773] text-[#0D0D0F] font-editorial text-xs font-extrabold disabled:opacity-35 flex items-center justify-center gap-1.5 hover:brightness-110 transition"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {championship.rulesConfig.bestOfSets === 1
                  ? 'Encerrar Partida'
                  : `Fechar Jogo ${analysis.currentSetNumber}`}
              </span>
            </button>
          )}
        </div>

        {/* Compact Horizontal History Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <span className="text-[11px] font-semibold text-[#8E8985] shrink-0">Parciais:</span>
          {activeMatch.setsHistory.length === 0 ? (
            <span className="text-[11px] text-[#8E8985]/70">
              {ui.periodLabel} 1 em andamento
            </span>
          ) : (
            activeMatch.setsHistory.map((s) => (
              <span
                key={s.setNumber}
                className="score-tabular px-2.5 py-1 rounded-lg bg-[#0D0D0F] border border-[#2A282D] text-xs font-bold text-[#F4EFE6] shrink-0"
              >
                <span className="text-[#8E8985] mr-1.5 font-normal">
                  {ui.periodLabel[0]}
                  {s.setNumber}
                </span>
                <span className={s.winner === 'A' ? 'text-[#FF4D2A]' : 'text-[#F4EFE6]'}>
                  {s.scoreA}
                </span>
                <span className="text-[#8E8985]/70 mx-1">–</span>
                <span className={s.winner === 'B' ? 'text-[#D9A773]' : 'text-[#F4EFE6]'}>
                  {s.scoreB}
                </span>
              </span>
            ))
          )}
        </div>
      </div>

      {/* Desktop Keyboard Shortcuts Discreet Bar (S6-T03) */}
      <div
        aria-label="Atalhos de teclado do mesário"
        className="hidden lg:flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#171619]/70 border border-[#2A282D] px-4 py-2.5 text-[11px] text-[#8E8985]"
      >
        <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.14em] text-[#D9A773] shrink-0">
          <Keyboard className="w-3.5 h-3.5 shrink-0" />
          <span>Atalhos do Teclado</span>
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono">
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6]">
              A / ←
            </kbd>{' '}
            +1 Esq
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6]">
              L / →
            </kbd>{' '}
            +1 Dir
          </span>
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6]">
              Backspace
            </kbd>{' '}
            Desfazer
          </span>
          {ui.supportsSideSwap && (
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6]">
                S
              </kbd>{' '}
              Inverter Lados
            </span>
          )}
          <span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6]">
              M
            </kbd>{' '}
            Som
          </span>
        </div>
      </div>

      {/* EA FC Tie-Breaker / Penalties Modal when closing a tied match */}
      <AnimatePresence>
        {manualCloseOpen && !isFinished && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[50] bg-[#0D0D0F]/85 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              className="w-full max-w-md rounded-3xl bg-[#171619] border border-[#FF4D2A] p-6 space-y-5 shadow-2xl"
            >
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF4D2A]">
                  Empate no Tempo Normal ({activeMatch.currentSetScoreA} ×{' '}
                  {activeMatch.currentSetScoreB})
                </p>
                <h3 className="font-editorial text-lg font-extrabold text-[#F4EFE6]">
                  Decisão na Prorrogação / Pênaltis
                </h3>
                <p className="text-xs text-[#8E8985]">
                  Selecione quem venceu a disputa de desempate para registrar o resultado oficial.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {(['A', 'B'] as const).map((side) => {
                  const p = side === 'A' ? playerA : playerB;
                  const active = penaltyWinner === side;
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setPenaltyWinner(side);
                      }}
                      className={`min-h-[52px] px-4 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                        active
                          ? 'bg-[#FF4D2A]/15 border-[#FF4D2A] text-[#F4EFE6]'
                          : 'bg-[#0D0D0F] border-[#2A282D] text-[#8E8985]'
                      }`}
                    >
                      <span className="font-editorial text-sm font-bold truncate">
                        {p?.name || `Atleta ${side}`}
                      </span>
                      <span className="text-[11px] font-bold uppercase text-[#D9A773] shrink-0">
                        {active ? 'Vencedor Pênaltis' : 'Selecionar'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setManualCloseOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6]"
                >
                  Voltar ao Placar
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseManualPeriod(penaltyWinner)}
                  className="min-h-[44px] px-5 rounded-xl bg-[#D9A773] text-[#0D0D0F] font-editorial text-xs font-extrabold hover:brightness-110 transition"
                >
                  Confirmar Desempate
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Match Finish Confirmation Modal */}
      <AnimatePresence>
        {showFinishModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[50] bg-[#0D0D0F]/85 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              className="w-full max-w-lg rounded-3xl bg-[#171619] border border-[#D9A773] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#D9A773]/15 border border-[#D9A773]/40 text-[#D9A773] flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5 shrink-0" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9A773]">
                    Fim de Jogo · {activeMatch.roundLabel}
                  </p>
                  <h3 className="font-editorial text-lg font-extrabold text-[#F4EFE6] truncate">
                    {analysis.leadingWinnerSide === 'A'
                      ? playerA?.name || 'Atleta A'
                      : playerB?.name || 'Atleta B'}
                  </h3>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0D0D0F] border border-[#2A282D] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8E8985]">
                    {analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1
                      ? 'Placar Final em Gols'
                      : `Placar Final em ${ui.periodPlural}`}
                  </span>
                  <span className="score-tabular text-base font-extrabold text-[#D9A773]">
                    {analysis.isManualPeriodMode && championship.rulesConfig.bestOfSets === 1
                      ? `${activeMatch.currentSetScoreA} × ${activeMatch.currentSetScoreB}`
                      : `${activeMatch.setsWonA} × ${activeMatch.setsWonB}`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeMatch.setsHistory.map((s) => (
                    <span
                      key={s.setNumber}
                      className="score-tabular px-2.5 py-1 rounded-lg bg-[#171619] border border-[#2A282D] text-xs font-bold text-[#F4EFE6]"
                    >
                      {ui.periodLabel[0]}
                      {s.setNumber}: {s.scoreA}–{s.scoreB}
                    </span>
                  ))}
                </div>
              </div>

              {predictedAchievements.length > 0 && (
                <div className="rounded-2xl bg-[#D9A773]/10 border border-[#D9A773]/40 p-3.5 space-y-2">
                  <p className="text-[11px] font-bold text-[#D9A773] inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 shrink-0" />
                    <span>Conquistas detectadas automaticamente:</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {predictedAchievements.map((ach) => (
                      <span
                        key={ach.id}
                        className="px-2.5 py-1 rounded-lg bg-[#0D0D0F] border border-[#D9A773]/50 text-[11px] font-semibold text-[#F4EFE6]"
                      >
                        {ach.title}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={finalizing}
                  onClick={async () => {
                    await handleUndo();
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] inline-flex items-center justify-center gap-1.5"
                >
                  <Undo2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Desfazer Último Ponto</span>
                </button>

                <button
                  type="button"
                  disabled={finalizing}
                  onClick={handleConfirmFinishMatch}
                  className="min-h-[46px] px-5 rounded-xl bg-[#D9A773] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 transition"
                >
                  {finalizing ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>Confirmar Vitória & Avançar na Chave</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
