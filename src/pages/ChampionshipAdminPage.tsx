import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  GitBranch,
  LayoutDashboard,
  QrCode,
  Sparkles,
  Tv,
  Users,
  Zap,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  subscribeChampionshipBySlug,
  updateChampionshipStatus,
  updateFeaturedMatch,
} from '../lib/championshipService';
import { subscribeToPlayers } from '../lib/playerService';
import { subscribeToMatches } from '../lib/matchService';
import { postDemoSync, subscribeDemoSync } from '../lib/demoSync';
import { ACHIEVEMENTS_CATALOG } from '../lib/achievementsCatalog';
import {
  FORMAT_OPTIONS,
  QA_DEMO_SLUG,
  QA_STRESS_CHAMPIONSHIP,
  QA_STRESS_MATCHES,
  QA_STRESS_PLAYERS,
} from '../data/sportPresets';
import { soundEngine } from '../lib/soundEngine';
import type { AchievementDefinition } from '../types/achievement';
import type { Championship, ChampionshipStatus } from '../types/arena';
import type { Match } from '../types/match';
import type { Player } from '../types/player';
import {
  ArenaWordmark,
  ConnectionIndicator,
  SoundToggleButton,
} from '../components/ArenaPrimitives';
import { ShareLinksModal } from '../components/ShareLinksModal';
import { useToast } from '../components/ToastProvider';
import { CompetitorsManager } from '../components/players/CompetitorsManager';
import { InteractiveBracket } from '../components/bracket/InteractiveBracket';
import { UmpireConsole } from '../components/umpire/UmpireConsole';
import {
  AchievementUnlockOverlay,
  type AchievementUnlockEvent,
} from '../components/achievements/AchievementUnlockOverlay';

type AdminTab = 'overview' | 'players' | 'bracket' | 'umpire';

export function ChampionshipAdminPage() {
  const { slug = '' } = useParams();
  const { user, authReady, connectionStatus, setConnectionStatus, muted, toggleMute } =
    useFirebase();
  const { pushToast } = useToast();

  const isDemo = slug === QA_DEMO_SLUG;
  const [championship, setChampionship] = useState<Championship | null>(
    isDemo ? QA_STRESS_CHAMPIONSHIP : null
  );
  const [loading, setLoading] = useState(!isDemo);
  const [players, setPlayers] = useState<Player[]>(isDemo ? QA_STRESS_PLAYERS : []);
  const [playersLoading, setPlayersLoading] = useState(!isDemo);
  const [matches, setMatches] = useState<Match[]>(isDemo ? QA_STRESS_MATCHES : []);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(
    isDemo ? QA_STRESS_CHAMPIONSHIP.featuredMatchId : null
  );
  const [activeTab, setActiveTab] = useState<AdminTab>(isDemo ? 'bracket' : 'players');
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState<'admin' | 'live' | null>(null);
  const [unlockEvent, setUnlockEvent] = useState<AchievementUnlockEvent | null>(null);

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
        pushToast('Erro ao sincronizar campeonato', err.message, 'critical');
      }
    );
    return unsub;
  }, [slug, isDemo, authReady, user, setConnectionStatus, pushToast]);

  // Real-time Players Subscription (Firestore Client SDK or Demo QA Store)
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
        pushToast('Erro ao carregar competidores', err.message, 'critical');
      }
    );
    return unsub;
  }, [championshipId, isDemo, setConnectionStatus, pushToast]);

  // Real-time Matches Subscription (Firestore Client SDK or Demo QA Store)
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
        pushToast('Erro ao carregar partidas', err.message, 'critical');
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

  // Sync Demo QA featuredMatchId & status across open /live tabs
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
      }
    });
  }, [isDemo, championship]);

  const handleFeatureMatch = useCallback(
    async (matchId: string) => {
      if (!championship) return;
      if (championship.isDemo) {
        setChampionship((prev) => (prev ? { ...prev, featuredMatchId: matchId } : prev));
        postDemoSync({ type: 'FEATURED_MATCH_UPDATED', featuredMatchId: matchId });
        pushToast('Partida destacada no Telão (Demo QA)', 'Telão público sincronizado.', 'accent');
        return;
      }
      try {
        await updateFeaturedMatch(championship.id, matchId);
        pushToast('Partida destacada no Telão', 'O link /live foi atualizado em tempo real.', 'accent');
      } catch (err) {
        pushToast(
          'Falha ao destacar partida',
          err instanceof Error ? err.message : 'Tente novamente.',
          'critical'
        );
      }
    },
    [championship, pushToast]
  );

  const handleStatusChange = async (next: ChampionshipStatus) => {
    if (!championship) return;
    soundEngine.playClick();
    if (championship.isDemo) {
      setChampionship({ ...championship, status: next });
      postDemoSync({ type: 'CHAMPIONSHIP_STATUS_UPDATED', status: next });
      pushToast('Status atualizado (Demo QA)', `Modo: ${next}`, 'bronze');
      return;
    }
    try {
      await updateChampionshipStatus(championship.id, next);
      pushToast('Status sincronizado no Firestore', `Status: ${next}`, 'accent');
    } catch (err) {
      pushToast(
        'Falha ao alterar status',
        err instanceof Error ? err.message : 'Tente novamente.',
        'critical'
      );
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
      pushToast(key === 'live' ? 'Link /live copiado' : 'Link /admin copiado', url, 'accent');
      window.setTimeout(() => setCopiedLink(null), 1800);
    } catch {
      pushToast('Copie manualmente', url, 'critical');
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
              ? `Modo Estresse QA · ${players.length} Atletas`
              : `${players.length} inscritos · /admin/${slug}`}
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

          <Link
            to={`/live/${slug}`}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#FF4D2A] text-xs font-semibold text-[#F4EFE6] flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Tv className="w-4 h-4 text-[#FF4D2A] shrink-0" />
            <span>Abrir Telão /live</span>
          </Link>

          <div className="px-1 flex items-center justify-between gap-2">
            <ConnectionIndicator status={connectionStatus} />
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
                      {isDemo ? 'Dados de Estresse QA' : 'Firestore Tempo Real'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {FORMAT_OPTIONS.find((f) => f.id === championship.format)?.label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="score-tabular">
                      MD{championship.rulesConfig.bestOfSets} · {championship.rulesConfig.pointsPerSet} pts
                    </span>
                  </div>
                  <h1 className="font-editorial text-xl sm:text-2xl font-extrabold text-[#F4EFE6] safe-text-clamp">
                    {championship.name}
                  </h1>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShareOpen(true);
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#171619] text-xs font-semibold text-[#F4EFE6] hover:border-[#D9A773] inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                  >
                    <QrCode className="w-4 h-4 text-[#D9A773] shrink-0" />
                    <span>QR & Links</span>
                  </button>
                  <Link
                    to={`/live/${championship.slug}`}
                    className="min-h-[44px] px-4 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-110 whitespace-nowrap transition"
                  >
                    <Tv className="w-4 h-4 shrink-0" />
                    <span>Abrir Telão</span>
                  </Link>
                </div>
              </div>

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

                  {/* Two Independent Links Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-3 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#D9A773]">
                          Link 1 · Gestão & Mesário (Privado)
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
                          <span>{copiedLink === 'admin' ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </div>
                      <p className="score-tabular text-xs text-[#8E8985] truncate bg-[#0D0D0F] border border-[#2A282D] rounded-xl px-3 py-2.5">
                        {adminUrl}
                      </p>
                    </div>

                    <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-3 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#FF4D2A]">
                          Link 2 · Espectadores & Telão (Público)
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
                          <span>{copiedLink === 'live' ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </div>
                      <p className="score-tabular text-xs text-[#8E8985] truncate bg-[#0D0D0F] border border-[#2A282D] rounded-xl px-3 py-2.5">
                        {liveUrl}
                      </p>
                    </div>
                  </div>

                  {/* Rules Matrix */}
                  <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-4">
                    <h2 className="font-editorial text-base font-bold text-[#F4EFE6]">
                      Parâmetros Esportivos Configurados
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                      {[
                        ['Pontos/Set', String(championship.rulesConfig.pointsPerSet)],
                        ['Melhor de', `MD${championship.rulesConfig.bestOfSets}`],
                        ['Vai a 2', championship.rulesConfig.winByTwo ? 'Ativo' : 'Desligado'],
                        ['Saque', `A cada ${championship.rulesConfig.servesPerTurn}`],
                        ['No 10–10', `A cada ${championship.rulesConfig.deuceServesPerTurn}`],
                        ['Mesas', String(championship.tablesCount)],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="p-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] min-w-0"
                        >
                          <p className="text-[11px] text-[#8E8985] truncate">{label}</p>
                          <p className="score-tabular text-base font-bold text-[#F4EFE6] mt-1 truncate">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: FULL COMPETITORS MANAGEMENT (SPRINT 1) */}
              {activeTab === 'players' && (
                <CompetitorsManager
                  championshipId={championship.id}
                  ownerId={user?.uid || championship.ownerId}
                  isDemo={isDemo}
                  players={players}
                  loading={playersLoading}
                  onTriggerAchievementOverlay={handleTriggerUnlockOverlay}
                />
              )}

              {/* TAB 3: INTERACTIVE BRACKET, STANDINGS & ANIMATED DRAW (SPRINT 2) */}
              {activeTab === 'bracket' && (
                <InteractiveBracket
                  championship={championship}
                  ownerId={user?.uid || championship.ownerId}
                  isDemo={isDemo}
                  players={players}
                  matches={matches}
                  featuredMatchId={championship.featuredMatchId || ''}
                  onOpenUmpire={handleOpenUmpire}
                  onFeatureMatch={handleFeatureMatch}
                />
              )}

              {/* TAB 4: MOBILE-FIRST & DESKTOP UMPIRE CONSOLE (SPRINT 2) */}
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
    </div>
  );
}
