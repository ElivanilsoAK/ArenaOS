import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  CopyPlus,
  Crown,
  Download,
  FileText,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Loader2,
  QrCode,
  Save,
  Sparkles,
  Swords,
  Trash2,
  Tv,
  Users,
  Zap,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  BLUEPRINT_LIMITS,
  deleteChampionshipWithSubcollections,
  subscribeChampionshipBySlug,
  updateChampionshipDetails,
  updateChampionshipStatus,
  updateFeaturedMatch,
} from '../lib/championshipService';
import { downloadChampionshipBackupJson } from '../lib/backupService';
import { subscribeToPlayers } from '../lib/playerService';
import { normalizeDemoMatchesForSport, subscribeToMatches } from '../lib/matchService';
import { postDemoSync, subscribeDemoSync } from '../lib/demoSync';
import { ACHIEVEMENTS_CATALOG } from '../lib/achievementsCatalog';
import {
  getFormatLabel,
  getRulesSummaryLabel,
  getSportPreset,
  QA_DEMO_SLUG,
  QA_STRESS_CHAMPIONSHIP,
  QA_STRESS_MATCHES,
  QA_STRESS_PLAYERS,
  SPORT_PRESETS,
} from '../data/sportPresets';
import { soundEngine } from '../lib/soundEngine';
import { toFriendlyErrorMessage } from '../lib/friendlyError';
import type { AchievementDefinition } from '../types/achievement';
import type { Championship, ChampionshipStatus } from '../types/arena';
import type { Match } from '../types/match';
import type { Player } from '../types/player';
import {
  ArenaWordmark,
  SoundToggleButton,
} from '../components/ArenaPrimitives';
import { ConnectionStatusPill } from '../components/ConnectionStatusPill';
import { ShareLinksModal } from '../components/ShareLinksModal';
import { CloneChampionshipModal } from '../components/CloneChampionshipModal';
import { ChampionshipSummaryModal } from '../components/ChampionshipSummaryModal';
import { useToast } from '../components/ToastProvider';
import { CompetitorsManager } from '../components/players/CompetitorsManager';
import { InteractiveBracket } from '../components/bracket/InteractiveBracket';
import { UmpireConsole } from '../components/umpire/UmpireConsole';
import {
  AchievementUnlockOverlay,
  type AchievementUnlockEvent,
} from '../components/achievements/AchievementUnlockOverlay';
import {
  findGrandFinalMatch,
  prepareGrandFinalIntro,
  type GrandFinalScript,
} from '../lib/grandFinalIntroService';
import { FinalIntroModal } from '../components/live/FinalIntroModal';
import { VsClashOverlay } from '../components/live/VsClashOverlay';

type AdminTab = 'overview' | 'players' | 'bracket' | 'umpire';

export function ChampionshipAdminPage() {
  const { slug = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, authReady, setConnectionStatus, muted, toggleMute } =
    useFirebase();
  const { pushToast } = useToast();

  const isDemo = slug === QA_DEMO_SLUG;
  const isDebugMode = searchParams.get('debug') === '1';
  const requestedTab = searchParams.get('tab') as AdminTab | null;
  const requestedMatchId = searchParams.get('match');

  const [championship, setChampionship] = useState<Championship | null>(
    isDemo ? QA_STRESS_CHAMPIONSHIP : null
  );
  const [loading, setLoading] = useState(!isDemo);
  const [players, setPlayers] = useState<Player[]>(isDemo ? QA_STRESS_PLAYERS : []);
  const [playersLoading, setPlayersLoading] = useState(!isDemo);
  const [matches, setMatches] = useState<Match[]>(isDemo ? QA_STRESS_MATCHES : []);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(
    requestedMatchId || (isDemo ? QA_STRESS_CHAMPIONSHIP.featuredMatchId : null)
  );
  const [activeTab, setActiveTab] = useState<AdminTab>(
    requestedTab && ['overview', 'players', 'bracket', 'umpire'].includes(requestedTab)
      ? requestedTab
      : isDemo
        ? 'bracket'
        : 'players'
  );
  const [shareOpen, setShareOpen] = useState(false);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState<'admin' | 'live' | null>(null);
  const [unlockEvent, setUnlockEvent] = useState<AchievementUnlockEvent | null>(null);

  // Lifecycle inline edit & safe deletion state
  const [editName, setEditName] = useState('');
  const [editTables, setEditTables] = useState(1);
  const [savingDetails, setSavingDetails] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deletingChamp, setDeletingChamp] = useState(false);

  // Grand Final Cinematic Intro state
  const [preparingFinalIntro, setPreparingFinalIntro] = useState(false);
  const [finalIntroOpen, setFinalIntroOpen] = useState(false);
  const [finalScript, setFinalScript] = useState<GrandFinalScript | null>(null);
  const [finalVsFallbackOpen, setFinalVsFallbackOpen] = useState(false);

  useEffect(() => {
    document.title = championship
      ? `ARENA OS | ${championship.name} — Gestão`
      : 'ARENA OS | Gestão de Torneios';
  }, [championship]);

  useEffect(() => {
    if (!championship) return;
    setEditName(championship.name);
    setEditTables(championship.tablesCount);
    // Auto-select featured match & Umpire tab for standalone Quick Match (X1)
    if (championship.format === 'quick_match' && championship.featuredMatchId && !selectedMatchId) {
      setSelectedMatchId(championship.featuredMatchId);
      setActiveTab('umpire');
    }
  }, [
    championship?.id,
    championship?.name,
    championship?.tablesCount,
    championship?.format,
    championship?.featuredMatchId,
    selectedMatchId,
  ]);

  useEffect(() => {
    if (isDemo) {
      setChampionship(QA_STRESS_CHAMPIONSHIP);
      setLoading(false);
      return;
    }
    if (!authReady) return;
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setConnectionStatus('syncing');
    const unsub = subscribeChampionshipBySlug(
      slug,
      'owner',
      user.uid,
      (champ, fromCache) => {
        setChampionship(champ);
        setLoading(false);
        setConnectionStatus(fromCache ? 'syncing' : 'online');
      },
      (err) => {
        setLoading(false);
        setConnectionStatus('reconnecting');
        pushToast('Erro ao carregar campeonato', toFriendlyErrorMessage(err), 'critical');
      }
    );
    return unsub;
  }, [slug, isDemo, authReady, user, setConnectionStatus, pushToast]);

  // Real-time Players Subscription
  const championshipId = championship?.id;
  useEffect(() => {
    if (!championshipId) return;
    setPlayersLoading(true);
    const unsub = subscribeToPlayers(
      championshipId,
      (items, fromCache) => {
        setPlayers(items);
        setPlayersLoading(false);
        if (!isDemo) {
          setConnectionStatus(fromCache ? 'syncing' : 'online');
        }
      },
      (err) => {
        setPlayersLoading(false);
        pushToast('Erro ao carregar competidores', toFriendlyErrorMessage(err), 'critical');
      }
    );
    return unsub;
  }, [championshipId, isDemo, setConnectionStatus, pushToast]);

  // Real-time Matches Subscription
  useEffect(() => {
    if (!championshipId) return;
    const unsub = subscribeToMatches(
      championshipId,
      (items, fromCache) => {
        setMatches(items);
        if (!isDemo) {
          setConnectionStatus(fromCache ? 'syncing' : 'online');
        }
      },
      (err) => {
        pushToast('Erro ao carregar partidas', toFriendlyErrorMessage(err), 'critical');
      }
    );
    return unsub;
  }, [championshipId, isDemo, setConnectionStatus, pushToast]);

  const handleTriggerUnlockOverlay = useCallback(
    (achievement: AchievementDefinition, playerName: string) => {
      setUnlockEvent({
        id: `${Date.now()}-${achievement.id}`,
        achievement,
        playerName,
      });
    },
    []
  );

  const handleOpenUmpire = useCallback((matchId: string) => {
    setSelectedMatchId(matchId);
    setActiveTab('umpire');
  }, []);

  // Sync Demo QA featuredMatchId, status & active sport across open /live tabs
  useEffect(() => {
    if (!isDemo) return;
    return subscribeDemoSync((msg) => {
      if (msg.type === 'REQUEST_SYNC' && championship) {
        postDemoSync({
          type: 'FEATURED_MATCH_UPDATED',
          featuredMatchId: championship.featuredMatchId || '',
        });
        postDemoSync({
          type: 'CHAMPIONSHIP_STATUS_UPDATED',
          status: championship.status,
        });
        postDemoSync({
          type: 'SPORT_PRESET_UPDATED',
          sportId: championship.sportId,
          presetId: championship.presetId,
          rulesConfig: championship.rulesConfig,
        });
      }
    });
  }, [isDemo, championship]);

  const handleSwitchDemoSport = (sportId: string) => {
    if (!isDemo) return;
    const sport = getSportPreset(sportId);
    const nextPresetId = sport.rulePresets[0]?.id || 'default';
    soundEngine.playClick();
    normalizeDemoMatchesForSport(sport.id, sport.defaultRules);
    setChampionship((prev) =>
      prev
        ? {
            ...prev,
            sportId: sport.id,
            presetId: nextPresetId,
            rulesConfig: sport.defaultRules,
          }
        : prev
    );
    postDemoSync({
      type: 'SPORT_PRESET_UPDATED',
      sportId: sport.id,
      presetId: nextPresetId,
      rulesConfig: sport.defaultRules,
    });
    pushToast(
      `Modalidade alterada: ${sport.name}`,
      `${getRulesSummaryLabel(sport.id, sport.defaultRules)} atualizado no telão.`,
      'bronze'
    );
  };

  const handleSaveDetails = async () => {
    if (!championship) return;
    const trimmed = editName.trim();
    if (trimmed.length < BLUEPRINT_LIMITS.NAME_MIN) {
      pushToast('Nome muito curto', 'Informe pelo menos 2 caracteres.', 'critical');
      return;
    }
    setSavingDetails(true);
    soundEngine.playClick();
    try {
      if (championship.isDemo) {
        setChampionship((prev) =>
          prev ? { ...prev, name: trimmed, tablesCount: editTables } : prev
        );
        pushToast('Informações atualizadas', trimmed, 'bronze');
      } else {
        await updateChampionshipDetails(championship.id, {
          name: trimmed,
          tablesCount: editTables,
        });
        pushToast('Alterações salvas', trimmed, 'accent');
      }
    } catch (err) {
      pushToast('Falha ao salvar alterações', toFriendlyErrorMessage(err), 'critical');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleDeleteChampionship = async () => {
    if (!championship || championship.isDemo) return;
    if (deleteConfirmName.trim() !== championship.name) return;
    setDeletingChamp(true);
    soundEngine.playClick();
    try {
      await deleteChampionshipWithSubcollections(championship.id);
      pushToast('Campeonato excluído', 'Torneio, atletas e partidas removidos.', 'accent');
      navigate('/admin');
    } catch (err) {
      pushToast('Erro ao excluir campeonato', toFriendlyErrorMessage(err), 'critical');
      setDeletingChamp(false);
    }
  };

  const handleFeatureMatch = useCallback(
    async (matchId: string) => {
      if (!championship) return;
      if (championship.isDemo) {
        setChampionship((prev) => (prev ? { ...prev, featuredMatchId: matchId } : prev));
        postDemoSync({ type: 'FEATURED_MATCH_UPDATED', featuredMatchId: matchId });
        pushToast('Partida destacada no Telão', 'Telão da torcida atualizado.', 'accent');
        return;
      }
      try {
        await updateFeaturedMatch(championship.id, matchId);
        pushToast(
          'Partida destacada no Telão',
          'O telão público foi atualizado em tempo real.',
          'accent'
        );
      } catch (err) {
        pushToast('Falha ao destacar partida', toFriendlyErrorMessage(err), 'critical');
      }
    },
    [championship, pushToast]
  );

  const grandFinalMatch = useMemo(() => findGrandFinalMatch(matches), [matches]);
  const finalPlayerA = useMemo(
    () =>
      grandFinalMatch?.playerAId
        ? players.find((p) => p.id === grandFinalMatch.playerAId) || null
        : null,
    [grandFinalMatch, players]
  );
  const finalPlayerB = useMemo(
    () =>
      grandFinalMatch?.playerBId
        ? players.find((p) => p.id === grandFinalMatch.playerBId) || null
        : null,
    [grandFinalMatch, players]
  );

  const handlePrepareGrandFinalIntro = useCallback(async () => {
    if (!championship || !grandFinalMatch || !finalPlayerA || !finalPlayerB) return;
    if (preparingFinalIntro) return;
    setPreparingFinalIntro(true);
    soundEngine.playClick();
    try {
      const { script } = await prepareGrandFinalIntro({
        championship,
        playerA: finalPlayerA,
        playerB: finalPlayerB,
      });
      setFinalScript(script);
      setFinalIntroOpen(true);

      if (championship.featuredMatchId !== grandFinalMatch.id) {
        void handleFeatureMatch(grandFinalMatch.id);
      }
      postDemoSync({
        type: 'GRAND_FINAL_INTRO_READY',
        matchId: grandFinalMatch.id,
      });
      pushToast(
        'Abertura da Grande Final pronta',
        `${finalPlayerA.name} × ${finalPlayerB.name} · Vinheta liberada para o Telão.`,
        'bronze'
      );
    } finally {
      setPreparingFinalIntro(false);
    }
  }, [
    championship,
    grandFinalMatch,
    finalPlayerA,
    finalPlayerB,
    preparingFinalIntro,
    handleFeatureMatch,
    pushToast,
  ]);

  const handleStatusChange = async (next: ChampionshipStatus) => {
    if (!championship) return;
    soundEngine.playClick();
    const label = next === 'live' ? 'Ao Vivo' : next === 'completed' ? 'Finalizado' : 'Rascunho';
    if (championship.isDemo) {
      setChampionship({ ...championship, status: next });
      postDemoSync({ type: 'CHAMPIONSHIP_STATUS_UPDATED', status: next });
      pushToast('Status atualizado', `Estado atual: ${label}`, 'bronze');
      return;
    }
    try {
      await updateChampionshipStatus(championship.id, next);
      pushToast('Status atualizado', `Estado atual: ${label}`, 'accent');
    } catch (err) {
      pushToast('Falha ao alterar status', toFriendlyErrorMessage(err), 'critical');
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const adminUrl = `${origin}/admin/${slug}`;
  const liveUrl = `${origin}/live/${slug}`;

  const copyQuick = async (url: string, key: 'admin' | 'live') => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(key);
      pushToast(
        key === 'live' ? 'Link da torcida copiado' : 'Link da organização copiado',
        url,
        'accent'
      );
      window.setTimeout(() => setCopiedLink(null), 1800);
    } catch {
      pushToast('Copie o link manualmente', url, 'critical');
    }
  };

  const tabs: { id: AdminTab; label: string; Icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Visão Geral', Icon: LayoutDashboard },
    { id: 'players', label: 'Competidores', Icon: Users },
    { id: 'bracket', label: 'Chaves', Icon: GitBranch },
    { id: 'umpire', label: 'Mesário', Icon: Zap },
  ];

  const liveMatchesCount = matches.filter((m) => m.status === 'live').length;
  const featuredPlayerA = players[0] || QA_STRESS_PLAYERS[0];
  const currentSport = getSportPreset(championship?.sportId || 'table-tennis');

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] arena-grain flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-[264px] border-r border-[#2A282D] bg-[#171619] sticky top-0 h-screen shrink-0 z-[20]">
        <div className="h-16 px-4 border-b border-[#2A282D] flex items-center justify-between">
          <Link to="/admin" className="min-w-0">
            <ArenaWordmark />
          </Link>
        </div>

        <div className="p-4 border-b border-[#2A282D] space-y-2 min-w-0">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 text-xs text-[#8E8985] hover:text-[#F4EFE6] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Voltar ao Hub</span>
          </Link>
          <h2 className="font-editorial text-sm font-bold text-[#F4EFE6] safe-text-clamp">
            {championship?.name || slug}
          </h2>
          <p className="score-tabular text-[11px] text-[#D9A773] truncate">
            {isDemo
              ? `Torneio de Exemplo · ${players.length} Atletas`
              : `${players.length} inscritos · Código: ${slug}`}
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1.5">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveTab(id);
              }}
              className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-medium transition-colors ${
                activeTab === id
                  ? 'bg-[#FF4D2A]/15 text-[#FF4D2A]'
                  : 'text-[#8E8985] hover:text-[#F4EFE6] hover:bg-[#0D0D0F]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {id === 'players' && (
                <span className="score-tabular text-xs opacity-80 shrink-0">{players.length}</span>
              )}
              {id === 'umpire' && liveMatchesCount > 0 && (
                <span className="score-tabular text-[11px] font-bold text-[#E11D48] shrink-0">
                  {liveMatchesCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-[#2A282D] space-y-2.5">
          {isDebugMode && (
            <button
              type="button"
              onClick={() =>
                handleTriggerUnlockOverlay(
                  ACHIEVEMENTS_CATALOG[0],
                  featuredPlayerA.name
                )
              }
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#D9A773] text-[11px] font-semibold text-[#D9A773] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Testar Selo Lendário</span>
            </button>
          )}

          <Link
            to={`/live/${slug}`}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#FF4D2A] text-xs font-semibold text-[#F4EFE6] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Tv className="w-4 h-4 text-[#FF4D2A] shrink-0" />
            <span>Abrir Telão</span>
          </Link>

          <div className="px-1 flex items-center justify-between gap-2">
            <ConnectionStatusPill variant="umpire" compact className="rounded-lg" />
            <SoundToggleButton muted={muted} onToggle={toggleMute} />
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-[30] h-[54px] px-4 bg-[#0D0D0F]/95 backdrop-blur-md border-b border-[#2A282D] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Link
            to="/admin"
            aria-label="Voltar ao Hub"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-[#2A282D] bg-[#171619] flex items-center justify-center text-[#8E8985] shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </Link>
          <span className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
            {championship?.name || slug}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Links e QR Code"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-[#2A282D] bg-[#171619] text-[#D9A773] flex items-center justify-center shrink-0"
          >
            <QrCode className="w-4 h-4 shrink-0" />
          </button>
          <SoundToggleButton muted={muted} onToggle={toggleMute} />
        </div>
      </header>

      {/* Main Panel Content */}
      <main className="flex-1 min-w-0 pb-24 lg:pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
          {loading ? (
            <div className="h-64 rounded-2xl bg-[#171619] border border-[#2A282D] animate-pulse" />
          ) : !championship ? (
            <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-8 text-center space-y-4">
              <h1 className="font-editorial text-xl font-bold text-[#F4EFE6]">
                Campeonato não encontrado ou acesso restrito
              </h1>
              <p className="text-sm text-[#8E8985]">
                Verifique se você está conectado na conta Google proprietária deste torneio.
              </p>
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-sm font-semibold"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Voltar ao Hub</span>
              </Link>
            </div>
          ) : (
            <>
              {/* Contextual Page Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2A282D] pb-5 min-w-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8E8985]">
                    <span className="text-[#D9A773] font-medium">
                      {currentSport.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{getFormatLabel(championship.format)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="score-tabular">
                      {getRulesSummaryLabel(championship.sportId, championship.rulesConfig)}
                    </span>
                  </div>
                  <h1 className="font-editorial text-xl sm:text-2xl font-extrabold text-[#F4EFE6] safe-text-clamp">
                    {championship.name}
                  </h1>
                  <div className="pt-1">
                    <ConnectionStatusPill variant="umpire" className="rounded-xl" />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setSummaryOpen(true);
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl border border-[#2A282D] bg-[#171619] text-xs font-semibold text-[#F4EFE6] hover:border-[#D9A773] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <FileText className="w-4 h-4 text-[#D9A773] shrink-0" />
                    <span>Pôster Resumo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setCloneOpen(true);
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl border border-[#2A282D] bg-[#171619] text-xs font-semibold text-[#F4EFE6] hover:border-[#FF4D2A] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <CopyPlus className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                    <span>Clonar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShareOpen(true);
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl border border-[#2A282D] bg-[#171619] text-xs font-semibold text-[#F4EFE6] hover:border-[#D9A773] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <QrCode className="w-4 h-4 text-[#D9A773] shrink-0" />
                    <span>QR & Links</span>
                  </button>
                  <Link
                    to={`/live/${championship.slug}`}
                    className="min-h-[42px] px-4 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 whitespace-nowrap transition"
                  >
                    <Tv className="w-4 h-4 shrink-0" />
                    <span>Abrir Telão</span>
                  </Link>
                  <div className="hidden lg:flex">
                    <SoundToggleButton muted={muted} onToggle={toggleMute} />
                  </div>
                </div>
              </div>

              {/* Quick Match (X1) 1-Click Broadcast Banner */}
              {championship.format === 'quick_match' && (
                <div className="rounded-2xl bg-[#171619] border border-[#FF4D2A]/45 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Swords className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                    <p className="text-xs text-[#F4EFE6] truncate">
                      <strong className="text-[#FF4D2A]">Desafio X1 Ao Vivo:</strong> escaneie o QR
                      Code ou abra o link público para exibir no telão.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setShareOpen(true);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap hover:brightness-110 transition"
                    >
                      <QrCode className="w-3.5 h-3.5 shrink-0" />
                      <span>QR Code do Telão</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 1: OVERVIEW & LINKS */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* Status Selector */}
                  <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4EFE6]">Estado do Campeonato</p>
                      <p className="text-xs text-[#8E8985]">
                        Altera instantaneamente o cabeçalho do Telão Público.
                      </p>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0D0D0F] border border-[#2A282D] shrink-0">
                      {(
                        [
                          ['draft', 'Rascunho'],
                          ['live', 'Ao Vivo'],
                          ['completed', 'Finalizado'],
                        ] as const
                      ).map(([st, lbl]) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleStatusChange(st)}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            championship.status === st
                              ? st === 'live'
                                ? 'bg-[#E11D48] text-[#F4EFE6]'
                                : st === 'completed'
                                  ? 'bg-[#D9A773] text-[#0D0D0F]'
                                  : 'bg-[#FF4D2A] text-[#0D0D0F]'
                              : 'text-[#8E8985] hover:text-[#F4EFE6]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Export, Clone & JSON Backup Quick Actions */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSummaryOpen(true);
                      }}
                      className="text-left bg-[#171619] border border-[#2A282D] hover:border-[#D9A773] rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors min-w-0"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-[#D9A773]">
                          Pôster Resumo & WhatsApp
                        </p>
                        <p className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
                          Exportar Pódio, Súmula e PDF
                        </p>
                      </div>
                      <FileText className="w-5 h-5 text-[#D9A773] shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setCloneOpen(true);
                      }}
                      className="text-left bg-[#171619] border border-[#2A282D] hover:border-[#FF4D2A] rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors min-w-0"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-[#FF4D2A]">
                          Criar Nova Edição
                        </p>
                        <p className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
                          Copiar Regras e Atletas
                        </p>
                      </div>
                      <CopyPlus className="w-5 h-5 text-[#FF4D2A] shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        downloadChampionshipBackupJson(championship, players, matches);
                        pushToast(
                          'Cópia do torneio salva',
                          `${players.length} atletas e ${matches.length} partidas salvos no arquivo.`,
                          'bronze'
                        );
                      }}
                      className="text-left bg-[#171619] border border-[#2A282D] hover:border-[#D9A773] rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors min-w-0"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-[#D9A773]">
                          Cópia de Segurança
                        </p>
                        <p className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
                          Salvar Cópia do Torneio
                        </p>
                      </div>
                      <Download className="w-5 h-5 text-[#D9A773] shrink-0" />
                    </button>
                  </div>

                  {/* Two Independent Links Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-2.5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#D9A773] truncate">
                          Acesso da Organização & Mesário
                        </span>
                        <button
                          type="button"
                          onClick={() => copyQuick(adminUrl, 'admin')}
                          className="text-xs font-semibold text-[#F4EFE6] hover:text-[#D9A773] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          {copiedLink === 'admin' ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{copiedLink === 'admin' ? 'Copiado' : 'Copiar Link'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[#8E8985]">
                        Para gerenciar atletas, chaves e marcar pontos na mesa.
                      </p>
                      <p className="score-tabular text-xs text-[#8E8985] truncate bg-[#0D0D0F] border border-[#2A282D] rounded-xl px-3 py-2.5">
                        {adminUrl}
                      </p>
                    </div>

                    <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-2.5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#FF4D2A] truncate">
                          Link Público da Torcida & Telão
                        </span>
                        <button
                          type="button"
                          onClick={() => copyQuick(liveUrl, 'live')}
                          className="text-xs font-semibold text-[#F4EFE6] hover:text-[#FF4D2A] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          {copiedLink === 'live' ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{copiedLink === 'live' ? 'Copiado' : 'Copiar Link'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[#8E8985]">
                        Compartilhe com os jogadores e espectadores ou abra na TV.
                      </p>
                      <p className="score-tabular text-xs text-[#8E8985] truncate bg-[#0D0D0F] border border-[#2A282D] rounded-xl px-3 py-2.5">
                        {liveUrl}
                      </p>
                    </div>
                  </div>

                  {/* Inline Identity & Venue Editor */}
                  <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-editorial text-base font-bold text-[#F4EFE6]">
                        Identidade & Estrutura da Arena
                      </h2>
                      <span className="text-[11px] text-[#8E8985]">
                        Atualiza instantaneamente no Telão
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-7 space-y-1.5 min-w-0">
                        <label
                          htmlFor="edit-champ-name"
                          className="text-xs font-semibold text-[#8E8985] block"
                        >
                          Nome do Campeonato
                        </label>
                        <input
                          id="edit-champ-name"
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.NAME_MAX}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] focus:border-[#FF4D2A] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1.5">
                        <label
                          htmlFor="edit-champ-tables"
                          className="text-xs font-semibold text-[#8E8985] block"
                        >
                          {currentSport.ui.venueUnitPlural}
                        </label>
                        <input
                          id="edit-champ-tables"
                          type="number"
                          min={BLUEPRINT_LIMITS.TABLES_MIN}
                          max={BLUEPRINT_LIMITS.TABLES_MAX}
                          value={editTables}
                          onChange={(e) =>
                            setEditTables(
                              Math.max(
                                BLUEPRINT_LIMITS.TABLES_MIN,
                                Math.min(BLUEPRINT_LIMITS.TABLES_MAX, Number(e.target.value) || 1)
                              )
                            )
                          }
                          className="w-full min-h-[44px] px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] score-tabular text-sm font-bold text-[#F4EFE6] focus:border-[#FF4D2A] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          disabled={
                            savingDetails ||
                            (editName.trim() === championship.name &&
                              editTables === championship.tablesCount)
                          }
                          onClick={handleSaveDetails}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-40 transition whitespace-nowrap"
                        >
                          {savingDetails ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          ) : (
                            <Save className="w-4 h-4 shrink-0" />
                          )}
                          <span>Salvar Alterações</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Rules Matrix */}
                  <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-4">
                    <h2 className="font-editorial text-base font-bold text-[#F4EFE6]">
                      Parâmetros Esportivos Configurados ({currentSport.name})
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                      {[
                        ['Modalidade', currentSport.name],
                        [
                          championship.sportId === 'ea-fc'
                            ? 'Regime'
                            : championship.sportId === 'billiards'
                              ? 'Pontuação'
                              : 'Pontos/Set',
                          championship.sportId === 'ea-fc'
                            ? championship.rulesConfig.pointsPerSet === 1
                              ? 'Gol de Ouro'
                              : 'Placar Aberto'
                            : championship.sportId === 'billiards' &&
                                championship.rulesConfig.pointsPerSet === 1
                              ? '+1 Frame Direto'
                              : String(championship.rulesConfig.pointsPerSet),
                        ],
                        [
                          'Formato',
                          championship.sportId === 'ea-fc' &&
                          championship.rulesConfig.bestOfSets === 1
                            ? 'Jogo Único'
                            : `MD${championship.rulesConfig.bestOfSets}`,
                        ],
                        [
                          'Desempate',
                          championship.sportId === 'ea-fc'
                            ? 'Prorrogação / Pênaltis'
                            : championship.rulesConfig.winByTwo
                              ? 'Vai a 2'
                              : 'Ponto seco',
                        ],
                        [
                          currentSport.ui.hasServeIndicator ? 'Alternância' : 'Turnos',
                          currentSport.ui.hasServeIndicator
                            ? championship.sportId === 'billiards'
                              ? 'Saída Alternada'
                              : `A cada ${championship.rulesConfig.servesPerTurn}`
                            : 'Livre (Tempo Real)',
                        ],
                        [currentSport.ui.venueUnitPlural, String(championship.tablesCount)],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="p-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] min-w-0"
                        >
                          <p className="text-[11px] text-[#8E8985] truncate">{label}</p>
                          <p className="score-tabular text-sm sm:text-base font-bold text-[#F4EFE6] mt-1 truncate">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Danger Zone: Full Subcollection Delete */}
                  {!isDemo && (
                    <div className="bg-[#171619] border border-[#E11D48]/35 rounded-2xl p-5 space-y-4">
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-[#E11D48] shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-1">
                          <h2 className="font-editorial text-base font-bold text-[#F4EFE6]">
                            Zona de Perigo · Exclusão Definitiva
                          </h2>
                          <p className="text-xs text-[#8E8985]">
                            Exclui definitivamente o campeonato, seus atletas, chaves e placares.
                            Esta ação não pode ser desfeita.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <input
                          type="text"
                          value={deleteConfirmName}
                          onChange={(e) => setDeleteConfirmName(e.target.value)}
                          placeholder={`Digite "${championship.name}" para liberar`}
                          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#E11D48] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={deletingChamp || deleteConfirmName.trim() !== championship.name}
                          onClick={handleDeleteChampionship}
                          className="min-h-[44px] px-4 rounded-xl bg-[#E11D48] text-[#F4EFE6] text-xs font-bold inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-40 transition whitespace-nowrap shrink-0"
                        >
                          {deletingChamp ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          ) : (
                            <Trash2 className="w-4 h-4 shrink-0" />
                          )}
                          <span>
                            {deletingChamp ? 'Excluindo...' : 'Excluir Campeonato'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: FULL COMPETITORS MANAGEMENT */}
              {activeTab === 'players' && (
                <CompetitorsManager
                  championshipId={championship.id}
                  ownerId={user?.uid || championship.ownerId}
                  isDemo={isDemo}
                  debugMode={isDebugMode}
                  sportId={championship.sportId}
                  players={players}
                  matches={matches}
                  loading={playersLoading}
                  onTriggerAchievementOverlay={handleTriggerUnlockOverlay}
                />
              )}

              {/* Optional Grand Final Intro Preparation Bar (Chaves & Mesário tabs) */}
              {(activeTab === 'bracket' || activeTab === 'umpire') && grandFinalMatch && (
                <div className="rounded-2xl bg-[#171619] border border-[#D9A773]/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#0D0D0F] border border-[#D9A773]/40 flex items-center justify-center shrink-0">
                      <Crown className="w-5 h-5 text-[#D9A773]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                        Grande Final · {grandFinalMatch.roundLabel}
                      </p>
                      <p className="text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate">
                        {finalPlayerA && finalPlayerB
                          ? `${finalPlayerA.name} × ${finalPlayerB.name}`
                          : 'Aguardando definição dos 2 finalistas'}
                      </p>
                      <p className="text-[11px] text-[#8E8985]">
                        Dispara vinheta oficial com campanha dos finalistas, contagem regressiva e
                        trilha épica no Telão.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={preparingFinalIntro || !finalPlayerA || !finalPlayerB}
                    onClick={handlePrepareGrandFinalIntro}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-[#D9A773] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center justify-center gap-2 text-center hover:brightness-110 disabled:opacity-45 transition shrink-0 sm:whitespace-nowrap"
                  >
                    {preparingFinalIntro ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Sparkles className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {preparingFinalIntro
                        ? 'Preparando Abertura...'
                        : 'Preparar Abertura da Grande Final'}
                    </span>
                  </button>
                </div>
              )}

              {/* TAB 3: INTERACTIVE BRACKET, STANDINGS & ANIMATED DRAW */}
              {activeTab === 'bracket' && (
                <InteractiveBracket
                  championship={championship}
                  ownerId={user?.uid || championship.ownerId}
                  isDemo={isDemo}
                  debugMode={isDebugMode}
                  players={players}
                  matches={matches}
                  featuredMatchId={championship.featuredMatchId || ''}
                  onOpenUmpire={handleOpenUmpire}
                  onFeatureMatch={handleFeatureMatch}
                />
              )}

              {/* TAB 4: MOBILE-FIRST & DESKTOP UMPIRE CONSOLE */}
              {activeTab === 'umpire' && (
                <UmpireConsole
                  championship={championship}
                  players={players}
                  matches={matches}
                  selectedMatchId={selectedMatchId}
                  onSelectMatch={(id) => setSelectedMatchId(id)}
                  featuredMatchId={championship.featuredMatchId || ''}
                  onFeatureMatch={handleFeatureMatch}
                  onGoToBracket={() => setActiveTab('bracket')}
                  onTriggerAchievementOverlay={handleTriggerUnlockOverlay}
                />
              )}
              {/* Discreet Multi-Sport Switcher (Hidden unless ?debug=1) */}
              {isDemo && isDebugMode && (
                <div className="rounded-2xl bg-[#171619] border border-[#D9A773]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FlaskConical className="w-4 h-4 text-[#D9A773] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                        Modo Demonstração Multi-Modalidades (Sincronizado com o Telão)
                      </p>
                      <p className="text-xs text-[#8E8985]">
                        Alterne entre as 3 modalidades ativas para testar o Mesário e o Telão em tempo
                        real.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {SPORT_PRESETS.filter((s) => s.isActive).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSwitchDemoSport(s.id)}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                          championship.sportId === s.id
                            ? 'bg-[#FF4D2A] border-[#FF4D2A] text-[#0D0D0F]'
                            : 'bg-[#0D0D0F] border-[#2A282D] text-[#F4EFE6] hover:border-[#D9A773]'
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                    <Link
                      to="/admin?view=ranking&demo=1"
                      onClick={() => soundEngine.playClick()}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-bold border border-[#D9A773]/60 bg-[#0D0D0F] text-[#D9A773] hover:border-[#FF4D2A] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span>Ver Ranking da Liga</span>
                    </Link>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação do campeonato"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-[30] bg-[#171619]/95 backdrop-blur-md border-t border-[#2A282D] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveTab(id);
              }}
              className={`h-full flex flex-col items-center justify-center gap-1 ${
                activeTab === id ? 'text-[#FF4D2A]' : 'text-[#8E8985]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Cinematic Achievement Unlock Overlay (z-[60]) */}
      <AchievementUnlockOverlay
        event={unlockEvent}
        onDismiss={() => setUnlockEvent(null)}
      />

      <ShareLinksModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        championshipName={championship?.name || slug}
        slug={slug}
      />

      <CloneChampionshipModal
        open={cloneOpen}
        source={championship}
        ownerId={user?.uid ?? null}
        onClose={() => setCloneOpen(false)}
        onCloned={(created) => navigate(`/admin/${created.slug}`)}
      />

      {championship && (
        <ChampionshipSummaryModal
          open={summaryOpen}
          onClose={() => setSummaryOpen(false)}
          championship={championship}
          players={players}
          matches={matches}
        />
      )}

      {/* Special Grand Final Intro Sequence + Instant VS Clash Fallback */}
      <FinalIntroModal
        open={finalIntroOpen}
        championship={championship}
        match={grandFinalMatch}
        playerA={finalPlayerA}
        playerB={finalPlayerB}
        script={finalScript}
        onDismiss={() => setFinalIntroOpen(false)}
        onFallbackVsClash={() => {
          setFinalIntroOpen(false);
          setFinalVsFallbackOpen(true);
        }}
      />

      <VsClashOverlay
        open={finalVsFallbackOpen}
        match={grandFinalMatch}
        playerA={finalPlayerA}
        playerB={finalPlayerB}
        sportId={championship?.sportId}
        championshipId={championship?.id}
        onDismiss={() => setFinalVsFallbackOpen(false)}
      />
    </div>
  );
}
