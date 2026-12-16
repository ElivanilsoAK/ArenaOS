import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Award,
  Bell,
  GitBranch,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Radio,
  Search,
  Sparkles,
  Trophy,
  Tv,
  Users,
  Zap,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { subscribeChampionshipBySlug } from '../lib/championshipService';
import { subscribeToPlayers } from '../lib/playerService';
import { subscribeToMatches, updateMatchState } from '../lib/matchService';
import { postDemoSync, subscribeDemoSync } from '../lib/demoSync';
import { analyzeMatchState, applyPointScored } from '../lib/rulesEngine';
import { getAchievementById } from '../lib/achievementsCatalog';
import {
  getRulesSummaryLabel,
  getSportPreset,
  QA_DEMO_SLUG,
  QA_STRESS_CHAMPIONSHIP,
  QA_STRESS_MATCHES,
  QA_STRESS_PLAYERS,
} from '../data/sportPresets';
import { soundEngine } from '../lib/soundEngine';
import { duelMusicEngine } from '../lib/duelMusicEngine';
import { toFriendlyErrorMessage } from '../lib/friendlyError';
import type { Championship } from '../types/arena';
import type { Match } from '../types/match';
import type { Player } from '../types/player';
import { ArenaWordmark } from '../components/ArenaPrimitives';
import { ArenaAudioMixer } from '../components/live/ArenaAudioMixer';
import { ConnectionStatusPill } from '../components/ConnectionStatusPill';
import { InstallPwaBanner } from '../components/InstallPwaBanner';
import { PlayerCard } from '../components/players/PlayerCard';
import { PlayerDetailModal } from '../components/players/PlayerDetailModal';
import { AchievementsGallery } from '../components/achievements/AchievementsGallery';
import {
  AchievementUnlockOverlay,
  type AchievementUnlockEvent,
} from '../components/achievements/AchievementUnlockOverlay';
import { InteractiveBracket } from '../components/bracket/InteractiveBracket';
import { BroadcastMainStage } from '../components/live/BroadcastMainStage';
import { VsClashOverlay } from '../components/live/VsClashOverlay';
import { FinalIntroModal } from '../components/live/FinalIntroModal';
import {
  buildFallbackFinalScript,
  isFinalRoundLabel,
  loadPreparedFinalScript,
  type GrandFinalScript,
} from '../lib/grandFinalIntroService';
import { LiveTablesRadar } from '../components/live/LiveTablesRadar';
import { ChampionPodium } from '../components/live/ChampionPodium';
import {
  FollowAlertBanner,
  MAX_FOLLOWED_ATHLETES,
  useFollowAthletes,
} from '../components/live/FollowAthleteManager';
import { useToast } from '../components/ToastProvider';

type LiveTab = 'live' | 'bracket' | 'rankings';
const AUTO_CYCLE_SECONDS = 15;

export function LiveSpectatorPage() {
  const { slug = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { setConnectionStatus, muted, toggleMute } = useFirebase();
  const { pushToast } = useToast();

  const isDemo = slug === QA_DEMO_SLUG;
  const isDebugMode = searchParams.get('debug') === '1';
  const [championship, setChampionship] = useState<Championship | null>(
    isDemo ? QA_STRESS_CHAMPIONSHIP : null
  );
  const [loading, setLoading] = useState(!isDemo);
  const [players, setPlayers] = useState<Player[]>(isDemo ? QA_STRESS_PLAYERS : []);
  const [matches, setMatches] = useState<Match[]>(isDemo ? QA_STRESS_MATCHES : []);

  const [activeTab, setActiveTab] = useState<LiveTab>('live');
  const [localFocusMatchId, setLocalFocusMatchId] = useState<string | null>(null);
  const [vsClashOpen, setVsClashOpen] = useState(false);
  const [finalIntroOpen, setFinalIntroOpen] = useState(false);
  const [finalScript, setFinalScript] = useState<GrandFinalScript | null>(null);
  const [autoCycle, setAutoCycle] = useState(false);
  const [cycleProgress, setCycleProgress] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [previewPodium, setPreviewPodium] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [unlockEvent, setUnlockEvent] = useState<AchievementUnlockEvent | null>(null);

  useEffect(() => {
    document.title = championship
      ? `ARENA OS | ${championship.name} — Ao Vivo`
      : 'ARENA OS | Transmissão Ao Vivo';
  }, [championship]);

  // 1. Public Championship Subscription (Zero Login Required) + BroadcastChannel Demo QA Sync
  useEffect(() => {
    if (isDemo) {
      setChampionship(QA_STRESS_CHAMPIONSHIP);
      setLoading(false);
      setConnectionStatus('online');

      const unsubSync = subscribeDemoSync((msg) => {
        if (msg.type === 'FEATURED_MATCH_UPDATED') {
          setChampionship((prev) =>
            prev ? { ...prev, featuredMatchId: msg.featuredMatchId } : prev
          );
        } else if (msg.type === 'CHAMPIONSHIP_STATUS_UPDATED') {
          setChampionship((prev) => (prev ? { ...prev, status: msg.status } : prev));
        } else if (msg.type === 'SPORT_PRESET_UPDATED') {
          setChampionship((prev) =>
            prev
              ? {
                  ...prev,
                  sportId: msg.sportId,
                  presetId: msg.presetId,
                  rulesConfig: msg.rulesConfig,
                }
              : prev
          );
        }
      });

      // Pull fresh state from any open /admin/demo-qa-stress tab
      postDemoSync({ type: 'REQUEST_SYNC' });
      return unsubSync;
    }

    setLoading(true);
    setConnectionStatus('syncing');
    const unsub = subscribeChampionshipBySlug(
      slug,
      'public',
      undefined,
      (champ, fromCache) => {
        setChampionship(champ);
        setLoading(false);
        setConnectionStatus(fromCache ? 'syncing' : 'online');
      },
      (err) => {
        setLoading(false);
        setConnectionStatus('reconnecting');
        pushToast('Conexão com o telão interrompida', toFriendlyErrorMessage(err), 'critical');
      }
    );
    return unsub;
  }, [slug, isDemo, setConnectionStatus, pushToast]);

  // 2. Real-time Players & Matches Listeners + Anti-Replay Initial Achievement Snapshot (S4-T01)
  const knownAchievementsRef = useRef<Set<string>>(new Set());
  const seededChampIdRef = useRef<string | null>(null);
  const championshipId = championship?.id;

  useEffect(() => {
    if (!championshipId) return;
    knownAchievementsRef.current = new Set();
    seededChampIdRef.current = null;

    const unsubPlayers = subscribeToPlayers(
      championshipId,
      (items) => {
        if (seededChampIdRef.current !== championshipId) {
          // Capture initial snapshot on first load so refresh never replays old unlocks
          items.forEach((p) => {
            p.unlockedAchievements.forEach((u) => {
              knownAchievementsRef.current.add(`${p.id}:${u.achievementId}`);
            });
          });
          seededChampIdRef.current = championshipId;
        } else {
          for (const p of items) {
            for (const u of p.unlockedAchievements) {
              const key = `${p.id}:${u.achievementId}`;
              if (knownAchievementsRef.current.has(key)) continue;
              knownAchievementsRef.current.add(key);

              const def = getAchievementById(u.achievementId);
              if (def) {
                soundEngine.playVictoryChord();
                setUnlockEvent({
                  id: `${Date.now()}-${key}`,
                  achievement: def,
                  playerName: p.name,
                });
              }
            }
          }
        }
        setPlayers(items);
      },
      () => setConnectionStatus('reconnecting')
    );
    const unsubMatches = subscribeToMatches(
      championshipId,
      (items) => setMatches(items),
      () => setConnectionStatus('reconnecting')
    );
    return () => {
      unsubPlayers();
      unsubMatches();
    };
  }, [championshipId, setConnectionStatus]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    soundEngine.playClick();
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      pushToast('Tela cheia bloqueada', 'Use F11 ou o modo tela cheia do navegador.', 'accent');
    }
  };

  // Resolve official featured match vs local spectator override
  const officialFeaturedMatch = useMemo(() => {
    const playable = matches.filter((m) => !m.isBye);
    if (championship?.featuredMatchId) {
      const exact = playable.find((m) => m.id === championship.featuredMatchId);
      if (exact) return exact;
    }
    return (
      playable.find((m) => m.status === 'live') ||
      playable.find((m) => m.playerAId && m.playerBId) ||
      null
    );
  }, [matches, championship?.featuredMatchId]);

  const stageMatch = useMemo(() => {
    if (localFocusMatchId) {
      const exact = matches.find((m) => m.id === localFocusMatchId);
      if (exact) return exact;
    }
    return officialFeaturedMatch;
  }, [localFocusMatchId, matches, officialFeaturedMatch]);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const stagePlayerA = stageMatch?.playerAId ? playerMap.get(stageMatch.playerAId) || null : null;
  const stagePlayerB = stageMatch?.playerBId ? playerMap.get(stageMatch.playerBId) || null : null;

  // Determine Match Point status for Smart Auto-Cycle Pause & Audio
  const stageAnalysis = useMemo(() => {
    if (!stageMatch || !championship) return null;
    return analyzeMatchState(stageMatch, championship.rulesConfig, championship.sportId);
  }, [stageMatch, championship]);

  const isMatchPointActive = Boolean(
    stageMatch?.status === 'live' && stageAnalysis?.matchPointFor
  );

  // Helper: launch Grand Final extended intro (with instant fallback script if not pre-generated)
  const triggerGrandFinalIntro = useCallback(
    (targetMatch: Match | null, pA: Player | null, pB: Player | null) => {
      if (!championship || !targetMatch || !pA || !pB) {
        setVsClashOpen(true);
        return;
      }
      const cached = loadPreparedFinalScript(championship.id);
      const resolved = cached || buildFallbackFinalScript(championship, pA, pB);
      setFinalScript(resolved);
      setVsClashOpen(false);
      setFinalIntroOpen(true);
    },
    [championship]
  );

  // Sync cross-tab "Preparar Abertura da Grande Final" signal on same device (TV + Gestão)
  useEffect(() => {
    if (!championship) return;
    return subscribeDemoSync((msg) => {
      if (msg.type === 'GRAND_FINAL_INTRO_READY') {
        const target = matches.find((m) => m.id === msg.matchId) || stageMatch;
        if (!target) return;
        const pA = target.playerAId ? playerMap.get(target.playerAId) || null : null;
        const pB = target.playerBId ? playerMap.get(target.playerBId) || null : null;
        if (pA && pB) {
          setLocalFocusMatchId(null);
          setActiveTab('live');
          triggerGrandFinalIntro(target, pA, pB);
        }
      }
    });
  }, [championship, matches, stageMatch, playerMap, triggerGrandFinalIntro]);

  // 3. Auto-trigger VS Clash (or Grand Final Intro) when official featuredMatchId switches to a new LIVE match
  const prevFeaturedIdRef = useRef<string | null>(null);
  useEffect(() => {
    const currentId = officialFeaturedMatch?.id ?? null;
    if (!currentId) return;

    if (prevFeaturedIdRef.current === null) {
      prevFeaturedIdRef.current = currentId;
      return;
    }
    if (
      prevFeaturedIdRef.current !== currentId &&
      !localFocusMatchId &&
      officialFeaturedMatch?.status === 'live' &&
      officialFeaturedMatch.playerAId &&
      officialFeaturedMatch.playerBId
    ) {
      prevFeaturedIdRef.current = currentId;
      if (isFinalRoundLabel(officialFeaturedMatch.roundLabel)) {
        const pA = playerMap.get(officialFeaturedMatch.playerAId) || null;
        const pB = playerMap.get(officialFeaturedMatch.playerBId) || null;
        triggerGrandFinalIntro(officialFeaturedMatch, pA, pB);
      } else {
        setVsClashOpen(true);
        soundEngine.playMatchPointPulse();
      }
    } else {
      prevFeaturedIdRef.current = currentId;
    }
  }, [officialFeaturedMatch, localFocusMatchId, playerMap, triggerGrandFinalIntro]);

  // 4. Spectator Real-Time Audio Controller (reacts to score, serve, critical & finish deltas)
  const prevStageSnapshotRef = useRef<{
    id: string;
    scoreA: number;
    scoreB: number;
    server: string;
    status: string;
    setsTotal: number;
    critical: string | null;
  } | null>(null);

  useEffect(() => {
    if (!stageMatch || !stageAnalysis) return;
    const criticalKey = stageAnalysis.matchPointFor
      ? `mp-${stageAnalysis.matchPointFor}`
      : stageAnalysis.setPointFor
        ? `sp-${stageAnalysis.setPointFor}`
        : null;

    const currentSnap = {
      id: stageMatch.id,
      scoreA: stageMatch.currentSetScoreA,
      scoreB: stageMatch.currentSetScoreB,
      server: stageMatch.currentServer,
      status: stageMatch.status,
      setsTotal: stageMatch.setsHistory.length,
      critical: criticalKey,
    };

    const prev = prevStageSnapshotRef.current;
    prevStageSnapshotRef.current = currentSnap;

    if (!prev || prev.id !== currentSnap.id) return;

    if (prev.status !== 'finished' && currentSnap.status === 'finished') {
      // Victory fanfare is triggered seamlessly by duelMusicEngine as the duel track stops
    } else if (currentSnap.critical && currentSnap.critical !== prev.critical) {
      soundEngine.playMatchPointPulse();
    } else if (currentSnap.setsTotal > prev.setsTotal) {
      soundEngine.playVictoryChord();
    } else if (currentSnap.scoreA !== prev.scoreA || currentSnap.scoreB !== prev.scoreB) {
      if (currentSnap.server !== prev.server) {
        soundEngine.playServeSwap();
      } else {
        soundEngine.playPointPing();
      }
    }
  }, [stageMatch, stageAnalysis]);

  // 5. Adaptive Duel Music Lifecycle + Automatic First-Interaction AudioContext Unlock
  useEffect(() => {
    duelMusicEngine.attachBroadcastPage();

    const handleFirstInteraction = () => {
      duelMusicEngine.unlockAndResume();
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      duelMusicEngine.detachBroadcastPage();
    };
  }, []);

  useEffect(() => {
    if (!stageMatch || !stageAnalysis) {
      duelMusicEngine.updateMatchState({
        matchId: null,
        status: 'idle',
        streakCount: 0,
        isCriticalPoint: false,
      });
      return;
    }

    const isCriticalPoint = Boolean(
      stageAnalysis.matchPointFor || stageAnalysis.setPointFor || stageAnalysis.isDeuce
    );

    duelMusicEngine.updateMatchState({
      matchId: stageMatch.id,
      status: stageMatch.status,
      streakCount: stageMatch.momentumStreak.count,
      isCriticalPoint,
    });
  }, [stageMatch, stageAnalysis]);

  const activeSport = useMemo(
    () => getSportPreset(championship?.sportId || 'table-tennis'),
    [championship?.sportId]
  );

  // 6. Follow Athlete Manager (max 3 persisted + Web Notifications + z-[60] Alert Banner)
  const { followedIds, toggleFollow, activeAlert, dismissAlert } = useFollowAthletes({
    slug,
    matches,
    players,
    onNotifyToast: pushToast,
  });

  // 7. TV / Projector Auto-Cycle 15s with Smart Pause during Match Point, VS Clash, or Grand Final Intro
  const autoCyclePaused = isMatchPointActive || vsClashOpen || finalIntroOpen;

  useEffect(() => {
    if (!autoCycle) {
      setCycleProgress(0);
      return;
    }

    const order: LiveTab[] = ['live', 'bracket', 'rankings'];
    const tickMs = 200;
    const step = (tickMs / (AUTO_CYCLE_SECONDS * 1000)) * 100;

    const timer = window.setInterval(() => {
      if (autoCyclePaused) return;
      setCycleProgress((prev) => {
        const next = prev + step;
        if (next >= 100) {
          setActiveTab((curr) => order[(order.indexOf(curr) + 1) % order.length]);
          return 0;
        }
        return next;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [autoCycle, autoCyclePaused]);

  const handleWatchMatch = useCallback((matchId: string) => {
    setLocalFocusMatchId(matchId);
    setActiveTab('live');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // 8. Champion Podium Resolution (Final finished OR status === 'completed' OR QA Preview)
  const podiumData = useMemo(() => {
    const finalMatch = matches.find(
      (m) => m.stage === 'knockout' && !m.nextMatchId && m.roundLabel === 'Final'
    );
    const tournamentConcluded =
      Boolean(finalMatch && finalMatch.status === 'finished' && finalMatch.winnerId) ||
      championship?.status === 'completed';

    if (!tournamentConcluded && !previewPodium) return null;

    const sortedByPerformance = [...players].sort((a, b) => {
      if (b.stats.wins !== a.stats.wins) return b.stats.wins - a.stats.wins;
      const diffA = a.stats.setsWon - a.stats.setsLost;
      const diffB = b.stats.setsWon - b.stats.setsLost;
      if (diffB !== diffA) return diffB - diffA;
      return b.stats.pointsFor - b.stats.pointsAgainst - (a.stats.pointsFor - a.stats.pointsAgainst);
    });

    if (finalMatch && finalMatch.status === 'finished' && finalMatch.winnerId) {
      const champ = playerMap.get(finalMatch.winnerId) || sortedByPerformance[0];
      const runnerId =
        finalMatch.winnerId === finalMatch.playerAId ? finalMatch.playerBId : finalMatch.playerAId;
      const runnerUp = (runnerId ? playerMap.get(runnerId) : null) || sortedByPerformance[1] || null;

      // Semifinal losers for 3rd place
      const semiFinals = matches.filter(
        (m) => m.stage === 'knockout' && m.roundLabel === 'Semifinal' && m.status === 'finished'
      );
      const thirds: Player[] = [];
      semiFinals.forEach((sf) => {
        const loserId = sf.winnerId === sf.playerAId ? sf.playerBId : sf.playerAId;
        const p = loserId ? playerMap.get(loserId) : null;
        if (p && p.id !== champ?.id && p.id !== runnerUp?.id) thirds.push(p);
      });

      if (!champ) return null;
      return {
        champion: champ,
        runnerUp,
        thirdPlaces:
          thirds.length > 0
            ? thirds
            : sortedByPerformance.filter((p) => p.id !== champ.id && p.id !== runnerUp?.id).slice(0, 2),
        isPreview: false,
      };
    }

    if (sortedByPerformance.length === 0) return null;
    return {
      champion: sortedByPerformance[0],
      runnerUp: sortedByPerformance[1] || null,
      thirdPlaces: sortedByPerformance.slice(2, 4),
      isPreview: !tournamentConcluded && previewPodium,
    };
  }, [matches, championship?.status, previewPodium, players, playerMap]);

  // 9. Overall Standings Table (Tab 3)
  const overallRanking = useMemo(() => {
    return [...players].sort((a, b) => {
      if (b.stats.wins !== a.stats.wins) return b.stats.wins - a.stats.wins;
      const sDiffA = a.stats.setsWon - a.stats.setsLost;
      const sDiffB = b.stats.setsWon - b.stats.setsLost;
      if (sDiffB !== sDiffA) return sDiffB - sDiffA;
      return b.stats.pointsFor - b.stats.pointsAgainst - (a.stats.pointsFor - a.stats.pointsAgainst);
    });
  }, [players]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return players;
    return players.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.nickname.toLowerCase().includes(q) ||
        p.clubOrTeam.toLowerCase().includes(q)
    );
  }, [players, searchQuery]);

  // Demo QA helper: Simulate a live point right from the /live/demo-qa-stress QA bar
  const handleSimulateLivePoint = async () => {
    if (!isDemo || !stageMatch || !championship) return;
    try {
      const side = Math.random() > 0.45 ? 'A' : 'B';
      const mutation = applyPointScored(
        stageMatch,
        side,
        championship.rulesConfig,
        championship.sportId
      );
      const next = mutation.nextMatch;
      await updateMatchState(championship.id, stageMatch.id, {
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
    } catch (err) {
      pushToast(
        'Não foi possível atualizar o placar',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const navTabs: { id: LiveTab; label: string; Icon: typeof Tv }[] = [
    { id: 'live', label: 'Ao Vivo', Icon: Radio },
    { id: 'bracket', label: 'Chaves & Jogos', Icon: GitBranch },
    { id: 'rankings', label: 'Classificação & Cards', Icon: Users },
  ];

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] arena-grain flex flex-col">
      {/* Top 2px Auto-Cycle Progress Indicator */}
      {autoCycle && (
        <div className="fixed top-0 left-0 right-0 z-[50] h-[3px] bg-[#2A282D] pointer-events-none">
          <div
            className="h-full bg-[#FF4D2A] transition-[width] duration-200 ease-linear"
            style={{ width: `${cycleProgress}%` }}
          />
        </div>
      )}

      {/* Broadcast Header */}
      <header className="sticky top-0 z-[30] bg-[#0D0D0F]/94 backdrop-blur-md border-b border-[#2A282D]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 shrink-0 sm:shrink sm:flex-1">
            <Link to="/" className="shrink-0">
              <ArenaWordmark />
            </Link>
            <span aria-hidden="true" className="hidden sm:inline text-[#2A282D]">
              /
            </span>
            <p className="hidden sm:block font-editorial text-sm font-bold text-[#F4EFE6] truncate">
              {championship?.name || slug}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* TV Auto-Cycle Toggle */}
            <button
              type="button"
              aria-label="Alternância Automática (Modo TV)"
              title="Alternância Automática (Modo TV)"
              onClick={() => {
                soundEngine.playClick();
                setAutoCycle((v) => !v);
                setCycleProgress(0);
                pushToast(
                  !autoCycle
                    ? 'Alternância Automática (Modo TV) ativada'
                    : 'Alternância Automática desativada',
                  !autoCycle
                    ? 'Alterna as telas automaticamente e pausa nos momentos decisivos.'
                    : undefined,
                  'bronze'
                );
              }}
              className={`min-h-[38px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                autoCycle
                  ? 'bg-[#FF4D2A] text-[#0D0D0F] border-[#FF4D2A]'
                  : 'bg-[#171619] text-[#F4EFE6] border-[#2A282D] hover:border-[#D9A773]'
              }`}
            >
              <MonitorPlay className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">
                {autoCycle
                  ? autoCyclePaused
                    ? 'Pausado (Clímax)'
                    : 'Modo TV Ativo'
                  : 'Modo TV'}
              </span>
            </button>

            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              title="Tela Cheia (TV / Projetor)"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[#171619] border border-[#2A282D] hover:border-[#D9A773] text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 shrink-0" />
              ) : (
                <Maximize2 className="w-4 h-4 shrink-0" />
              )}
            </button>

            <div className="hidden lg:flex">
              <ConnectionStatusPill variant="spectator" className="rounded-xl" />
            </div>

            {/* Arena Audio Mixer (Duel Music + Point SFX) */}
            <ArenaAudioMixer sfxMuted={muted} onToggleSfx={toggleMute} />
          </div>
        </div>
      </header>

      {/* Main Spectator Content */}
      <main className="flex-1 max-w-7xl 2xl:max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-12 space-y-6">
        {loading ? (
          <div className="h-96 rounded-3xl bg-[#171619] border border-[#2A282D] animate-pulse" />
        ) : !championship ? (
          <div className="bg-[#171619] border border-[#2A282D] rounded-3xl p-10 text-center space-y-4 max-w-xl mx-auto mt-10">
            <h1 className="font-editorial text-2xl font-bold text-[#F4EFE6]">
              Transmissão não encontrada
            </h1>
            <p className="text-sm text-[#8E8985]">
              Este campeonato pode estar privado ou o código{' '}
              <span className="score-tabular text-[#F4EFE6]">{slug}</span> ainda não foi criado.
            </p>
            <Link
              to={`/live/${QA_DEMO_SLUG}`}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-sm font-semibold"
            >
              <Tv className="w-4 h-4 shrink-0" />
              <span>Ver Torneio de Exemplo</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Tournament Subheader + Desktop Navigation Tabs */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="font-extrabold text-[#E11D48] inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#E11D48] animate-pulse shrink-0" />
                    <span>AO VIVO • TEMPO REAL</span>
                  </span>
                  <span aria-hidden="true" className="text-[#8E8985]/70">
                    ·
                  </span>
                  <span className="score-tabular text-[#D9A773] font-medium">
                    {activeSport.name}
                  </span>
                  <span aria-hidden="true" className="text-[#8E8985]/70">
                    ·
                  </span>
                  <span className="score-tabular text-[#8E8985]">
                    {getRulesSummaryLabel(championship.sportId, championship.rulesConfig)}
                  </span>
                  {followedIds.length > 0 && (
                    <>
                      <span aria-hidden="true" className="text-[#8E8985]/70">
                        ·
                      </span>
                      <span className="score-tabular text-[#FF4D2A] font-semibold inline-flex items-center gap-1">
                        <Bell className="w-3 h-3 shrink-0" />
                        <span>
                          {followedIds.length}/{MAX_FOLLOWED_ATHLETES} seguidos
                        </span>
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-editorial text-xl sm:text-2xl font-extrabold text-[#F4EFE6] safe-text-clamp">
                    {championship.name}
                  </h1>
                  <div className="lg:hidden">
                    <ConnectionStatusPill variant="spectator" compact className="rounded-lg" />
                  </div>
                </div>
              </div>

              {/* Desktop Segmented Spectator Tabs */}
              <div className="hidden lg:grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#171619] border border-[#2A282D] shrink-0">
                {navTabs.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveTab(id);
                      setCycleProgress(0);
                    }}
                    className={`min-h-[44px] px-4 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                      activeTab === id
                        ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                        : 'text-[#8E8985] hover:text-[#F4EFE6]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Animated Champion Podium (Top of /live/:slug when Final finished or QA Preview) */}
            {podiumData && (
              <ChampionPodium
                championshipName={championship.name}
                champion={podiumData.champion}
                runnerUp={podiumData.runnerUp}
                thirdPlaces={podiumData.thirdPlaces}
                isPreview={podiumData.isPreview}
                onClosePreview={() => setPreviewPodium(false)}
                onSelectPlayer={(pl) => setSelectedPlayer(pl)}
              />
            )}

            {/* TAB 1: AO VIVO (Palco Principal + Radar de Mesas + Fila A Seguir) */}
            {activeTab === 'live' && (
              <div className="space-y-7">
                <BroadcastMainStage
                  championship={championship}
                  match={stageMatch}
                  playerA={stagePlayerA}
                  playerB={stagePlayerB}
                  isLocalOverride={Boolean(localFocusMatchId)}
                  onResetToOfficial={() => setLocalFocusMatchId(null)}
                  onReplayVs={() => {
                    if (stageMatch && isFinalRoundLabel(stageMatch.roundLabel) && stagePlayerA && stagePlayerB) {
                      triggerGrandFinalIntro(stageMatch, stagePlayerA, stagePlayerB);
                    } else {
                      setVsClashOpen(true);
                    }
                  }}
                  onSelectPlayer={(pl) => setSelectedPlayer(pl)}
                />

                <LiveTablesRadar
                  tablesCount={championship.tablesCount}
                  matches={matches}
                  players={players}
                  focusedMatchId={stageMatch?.id ?? null}
                  followedIds={followedIds}
                  onWatchMatch={handleWatchMatch}
                  onToggleFollow={toggleFollow}
                  onSelectPlayer={(pl) => setSelectedPlayer(pl)}
                />
              </div>
            )}

            {/* TAB 2: CHAVES & JOGOS (100% Read-Only Public Bracket + Summary Modal) */}
            {activeTab === 'bracket' && (
              <InteractiveBracket
                championship={championship}
                readOnly
                players={players}
                matches={matches}
                featuredMatchId={championship.featuredMatchId || ''}
                onWatchMatch={handleWatchMatch}
                onSelectPlayer={(pl) => setSelectedPlayer(pl)}
              />
            )}

            {/* TAB 3: CLASSIFICAÇÃO, PLAYER CARDS 3D & CONQUISTAS */}
            {activeTab === 'rankings' && (
              <div className="space-y-8">
                {/* Overall Classification Table */}
                <section className="bg-[#171619] border border-[#2A282D] rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#2A282D] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Trophy className="w-4 h-4 text-[#D9A773] shrink-0" />
                      <h2 className="font-editorial text-base font-extrabold text-[#F4EFE6] truncate">
                        Classificação Geral dos Competidores
                      </h2>
                    </div>
                    <span className="score-tabular text-xs text-[#8E8985] shrink-0">
                      {overallRanking.length} atletas
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#2A282D] text-[10px] uppercase tracking-wider text-[#8E8985] score-tabular">
                          <th className="py-3 pl-5 pr-2 w-10">Pos</th>
                          <th className="py-3 px-2">Atleta</th>
                          <th className="py-3 px-2 text-right">J</th>
                          <th className="py-3 px-2 text-right">V</th>
                          <th className="py-3 px-2 text-right">D</th>
                          <th className="py-3 px-2 text-right">{activeSport.ui.periodPlural} +/-</th>
                          <th className="py-3 px-2 text-right">{activeSport.ui.unitLabel} +/-</th>
                          <th className="py-3 pl-2 pr-5 text-right text-[#D9A773]">WR%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2A282D]/60 text-xs">
                        {overallRanking.map((p, idx) => {
                          const played = p.stats.wins + p.stats.losses;
                          const setsDiff = p.stats.setsWon - p.stats.setsLost;
                          const ptsDiff = p.stats.pointsFor - p.stats.pointsAgainst;
                          const wr = played > 0 ? Math.round((p.stats.wins / played) * 100) : 0;
                          return (
                            <tr
                              key={p.id}
                              onClick={() => {
                                soundEngine.playClick();
                                setSelectedPlayer(p);
                              }}
                              className="hover:bg-[#0D0D0F]/70 cursor-pointer transition-colors"
                            >
                              <td className="py-3 pl-5 pr-2 score-tabular font-extrabold text-[#D9A773]">
                                {idx + 1}º
                              </td>
                              <td className="py-3 px-2 font-semibold text-[#F4EFE6] max-w-[200px] truncate">
                                {p.name}
                              </td>
                              <td className="py-3 px-2 text-right score-tabular text-[#8E8985]">
                                {played}
                              </td>
                              <td className="py-3 px-2 text-right score-tabular font-bold text-[#F4EFE6]">
                                {p.stats.wins}
                              </td>
                              <td className="py-3 px-2 text-right score-tabular text-[#8E8985]">
                                {p.stats.losses}
                              </td>
                              <td className="py-3 px-2 text-right score-tabular text-[#F4EFE6]">
                                {setsDiff > 0 ? `+${setsDiff}` : setsDiff}
                              </td>
                              <td className="py-3 px-2 text-right score-tabular text-[#8E8985]">
                                {ptsDiff > 0 ? `+${ptsDiff}` : ptsDiff}
                              </td>
                              <td className="py-3 pl-2 pr-5 text-right score-tabular font-extrabold text-[#FF4D2A]">
                                {wr}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Searchable Muse 3D Player Cards Showcase */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-editorial text-base sm:text-lg font-extrabold text-[#F4EFE6]">
                        Cards 3D dos Atletas (Toque para ficha e conquistas)
                      </h2>
                      <p className="text-xs text-[#8E8985]">
                        Acompanhe até {MAX_FOLLOWED_ATHLETES} atletas para receber alertas quando
                        forem chamados para a mesa.
                      </p>
                    </div>

                    <div className="relative w-full sm:w-64 shrink-0">
                      <Search className="w-4 h-4 text-[#8E8985] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar atleta ou clube..."
                        className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#171619] border border-[#2A282D] text-xs text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:outline-none focus:border-[#FF4D2A]"
                      />
                    </div>
                  </div>

                  {filteredCards.length === 0 ? (
                    <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-8 text-center text-xs text-[#8E8985]">
                      Nenhum competidor encontrado para esta busca.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                      {filteredCards.map((p) => {
                        const following = followedIds.includes(p.id);
                        return (
                          <div key={p.id} className="space-y-2 min-w-0">
                            <PlayerCard
                              player={p}
                              readOnly
                              onSelect={(pl) => {
                                soundEngine.playClick();
                                setSelectedPlayer(pl);
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => toggleFollow(p.id, p.name)}
                              className={`w-full min-h-[42px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                                following
                                  ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                                  : 'bg-[#171619] border border-[#2A282D] text-[#F4EFE6] hover:border-[#FF4D2A]'
                              }`}
                            >
                              <Bell className="w-3.5 h-3.5 shrink-0" />
                              <span>{following ? 'Acompanhando' : 'Acompanhar Atleta'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Championship Achievements Gallery */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 text-xs text-[#8E8985]">
                    <Award className="w-4 h-4 text-[#D9A773] shrink-0" />
                    <h2 className="font-editorial text-base font-extrabold text-[#F4EFE6]">
                      Galeria de Conquistas Colecionáveis
                    </h2>
                  </div>
                  <AchievementsGallery
                    players={players}
                    sportId={championship.sportId}
                    onSelectPlayer={(pl) => setSelectedPlayer(pl)}
                  />
                </section>
              </div>
            )}

            {/* Discrete Preview Bar (Hidden unless ?debug=1) */}
            {isDemo && isDebugMode && (
              <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                    Modo Demonstração · Controles de Prévia
                  </p>
                  <p className="text-xs text-[#8E8985]">
                    Teste animações do telão instantaneamente ou abra{' '}
                    <Link
                      to={`/admin/${QA_DEMO_SLUG}`}
                      className="text-[#FF4D2A] underline font-semibold"
                    >
                      o painel de gestão
                    </Link>{' '}
                    em outra aba para acompanhar ao vivo.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playMatchPointPulse();
                      setVsClashOpen(true);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#FF4D2A] text-xs font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#FF4D2A] shrink-0" />
                    <span>Simular VS Clash</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSimulateLivePoint}
                    className="min-h-[44px] px-3 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap hover:brightness-110 transition"
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>Simular Ponto Ao Vivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setPreviewPodium((v) => !v);
                    }}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      previewPodium
                        ? 'bg-[#D9A773] border-[#D9A773] text-[#0D0D0F]'
                        : 'bg-[#0D0D0F] border-[#2A282D] hover:border-[#D9A773] text-[#D9A773]'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span>{previewPodium ? 'Ocultar Pódio' : 'Prévia do Pódio Final'}</span>
                  </button>
                </div>
              </div>
            )}
            {/* Discreet PWA Install Prompt for Mobile Spectators */}
            <InstallPwaBanner compact className="rounded-2xl" />
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar with Safe Area */}
      <nav
        aria-label="Navegação do espectador"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-[30] bg-[#171619]/95 backdrop-blur-md border-t border-[#2A282D] pb-safe"
      >
        <div className="grid grid-cols-3 h-16 items-center">
          {navTabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveTab(id);
                setCycleProgress(0);
              }}
              className={`h-full flex flex-col items-center justify-center gap-1 px-1 ${
                activeTab === id ? 'text-[#FF4D2A]' : 'text-[#8E8985]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-semibold truncate max-w-full">{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Special Grand Final Extended Intro Overlay (z-[50]) with Epic Track & VS Clash Fallback */}
      <FinalIntroModal
        open={finalIntroOpen}
        championship={championship}
        match={stageMatch}
        playerA={stagePlayerA}
        playerB={stagePlayerB}
        script={finalScript}
        activateEpicTrack
        onDismiss={() => setFinalIntroOpen(false)}
        onFallbackVsClash={() => {
          setFinalIntroOpen(false);
          setVsClashOpen(true);
        }}
      />

      {/* Full-Screen Cinematic VS Clash Overlay (z-[45]) */}
      <VsClashOverlay
        open={vsClashOpen}
        match={stageMatch}
        playerA={stagePlayerA}
        playerB={stagePlayerB}
        sportId={championship?.sportId}
        championshipId={championship?.id}
        onDismiss={() => setVsClashOpen(false)}
      />

      {/* Follow Athlete Callout Banner (z-[60]) */}
      <FollowAlertBanner
        alert={activeAlert}
        onWatchMatch={handleWatchMatch}
        onDismiss={dismissAlert}
      />

      {/* Live Achievement Unlock Overlay on Broadcast Screen (z-[60]) */}
      <AchievementUnlockOverlay
        event={unlockEvent}
        onDismiss={() => setUnlockEvent(null)}
      />

      {/* Read-Only 3D Player Detail Modal */}
      <PlayerDetailModal
        player={selectedPlayer}
        matches={matches}
        players={players}
        sportId={championship?.sportId}
        onClose={() => setSelectedPlayer(null)}
        readOnly
      />
    </div>
  );
}
