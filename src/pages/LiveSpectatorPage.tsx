import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, Bell, MonitorPlay, Radio, Tv, Users } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { subscribeChampionshipBySlug } from '../lib/championshipService';
import { subscribeToPlayers } from '../lib/playerService';
import { subscribeToMatches } from '../lib/matchService';
import {
  ARENA_ASSETS,
  QA_DEMO_SLUG,
  QA_STRESS_CHAMPIONSHIP,
  QA_STRESS_MATCHES,
  QA_STRESS_PLAYERS,
} from '../data/sportPresets';
import { soundEngine } from '../lib/soundEngine';
import type { Championship } from '../types/arena';
import type { Match } from '../types/match';
import type { Player } from '../types/player';
import {
  ArenaWordmark,
  ConnectionIndicator,
  EditorialImage,
  SoundToggleButton,
} from '../components/ArenaPrimitives';
import { PlayerCard } from '../components/players/PlayerCard';
import { PlayerDetailModal } from '../components/players/PlayerDetailModal';
import { AchievementsGallery } from '../components/achievements/AchievementsGallery';
import { useToast } from '../components/ToastProvider';

type LiveTab = 'stage' | 'tables' | 'athletes' | 'achievements';

export function LiveSpectatorPage() {
  const { slug = '' } = useParams();
  const { connectionStatus, setConnectionStatus, muted, toggleMute } = useFirebase();
  const { pushToast } = useToast();

  const isDemo = slug === QA_DEMO_SLUG;
  const [championship, setChampionship] = useState<Championship | null>(
    isDemo ? QA_STRESS_CHAMPIONSHIP : null
  );
  const [loading, setLoading] = useState(!isDemo);
  const [players, setPlayers] = useState<Player[]>(isDemo ? QA_STRESS_PLAYERS : []);
  const [matches, setMatches] = useState<Match[]>(isDemo ? QA_STRESS_MATCHES : []);
  const [activeTab, setActiveTab] = useState<LiveTab>('stage');
  const [autoCycle, setAutoCycle] = useState(false);
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);

  useEffect(() => {
    if (isDemo) {
      setChampionship(QA_STRESS_CHAMPIONSHIP);
      setLoading(false);
      return;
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
        pushToast('Conexão com o telão interrompida', err.message, 'critical');
      }
    );
    return unsub;
  }, [slug, isDemo, setConnectionStatus, pushToast]);

  const championshipId = championship?.id;
  useEffect(() => {
    if (!championshipId) return;
    const unsubPlayers = subscribeToPlayers(
      championshipId,
      (items) => setPlayers(items),
      () => {}
    );
    const unsubMatches = subscribeToMatches(
      championshipId,
      (items) => setMatches(items),
      () => {}
    );
    return () => {
      unsubPlayers();
      unsubMatches();
    };
  }, [championshipId]);

  // TV Auto-Cycle every 15s (Agente 6)
  useEffect(() => {
    if (!autoCycle) return;
    const order: LiveTab[] = ['stage', 'tables', 'athletes', 'achievements'];
    const id = window.setInterval(() => {
      setActiveTab((curr) => order[(order.indexOf(curr) + 1) % order.length]);
    }, 15000);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  const toggleFollow = (playerId: string, playerName: string) => {
    soundEngine.playClick();
    setFollowedIds((prev) => {
      const exists = prev.includes(playerId);
      if (exists) {
        pushToast('Alerta desativado', playerName, 'accent');
        return prev.filter((id) => id !== playerId);
      }
      pushToast(
        'Acompanhando atleta',
        `Você será avisado quando ${playerName} entrar na fila A Seguir.`,
        'bronze'
      );
      return [...prev, playerId];
    });
  };

  const featuredMatch = useMemo(() => {
    const playable = matches.filter((m) => !m.isBye);
    if (championship?.featuredMatchId) {
      const exact = playable.find((m) => m.id === championship.featuredMatchId);
      if (exact) return exact;
    }
    return (
      playable.find((m) => m.status === 'live') ||
      playable.find((m) => m.playerAId && m.playerBId) ||
      QA_STRESS_MATCHES.find((m) => m.status === 'live') ||
      QA_STRESS_MATCHES[0]
    );
  }, [matches, championship?.featuredMatchId]);

  const playerA =
    players.find((p) => p.id === featuredMatch.playerAId) ||
    players[0] ||
    QA_STRESS_PLAYERS[0];
  const playerB =
    players.find((p) => p.id === featuredMatch.playerBId) ||
    players[1] ||
    QA_STRESS_PLAYERS[1];

  const activeTableMatches = useMemo(() => {
    const playable = matches.filter((m) => !m.isBye && (m.playerAId || m.playerBId));
    const active = playable.filter((m) => m.status !== 'finished');
    return active.length > 0 ? active.slice(0, 6) : playable.slice(0, 6);
  }, [matches]);

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] arena-grain flex flex-col">
      {/* Broadcast Top Header */}
      <header className="sticky top-0 z-[30] bg-[#0D0D0F]/92 backdrop-blur-md border-b border-[#2A282D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 min-w-0">
          <div className="flex items-center gap-4 min-w-0 flex-1">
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

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setAutoCycle((v) => !v);
                pushToast(
                  !autoCycle ? 'Modo Telão Auto-Cycle ativado' : 'Modo Telão manual',
                  !autoCycle ? 'Alternância automática a cada 15 segundos.' : undefined,
                  'bronze'
                );
              }}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                autoCycle
                  ? 'bg-[#D9A773] text-[#0D0D0F] border-[#D9A773]'
                  : 'bg-[#171619] text-[#F4EFE6] border-[#2A282D] hover:border-[#5A5552]'
              }`}
            >
              <MonitorPlay className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Modo Telão 15s</span>
            </button>
            <div className="hidden sm:flex">
              <ConnectionIndicator status={connectionStatus} />
            </div>
            <SoundToggleButton muted={muted} onToggle={toggleMute} />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
        {loading ? (
          <div className="h-96 rounded-2xl bg-[#171619] border border-[#2A282D] animate-pulse" />
        ) : !championship ? (
          <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-10 text-center space-y-4 max-w-xl mx-auto mt-10">
            <h1 className="font-editorial text-2xl font-bold text-[#F4EFE6]">
              Transmissão não encontrada
            </h1>
            <p className="text-sm text-[#8E8985]">
              Este campeonato pode estar privado ou o link{' '}
              <span className="score-tabular">/live/{slug}</span> ainda não foi criado.
            </p>
            <Link
              to={`/live/${QA_DEMO_SLUG}`}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-sm font-semibold"
            >
              <Tv className="w-4 h-4 shrink-0" />
              <span>Abrir Telão Demo</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Mobile-Friendly Title + Segmented Broadcast Tabs (Zero Horizontal Zoom) */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="font-semibold text-[#E11D48] inline-flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {championship.status === 'live'
                        ? 'TRANSMISSÃO AO VIVO'
                        : championship.status === 'completed'
                          ? 'TORNEIO FINALIZADO'
                          : 'AQUECIMENTO · PRÉ-JOGO'}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-[#5A5552]">
                    ·
                  </span>
                  <span className="score-tabular text-[#8E8985]">
                    MD{championship.rulesConfig.bestOfSets} · {championship.rulesConfig.pointsPerSet}{' '}
                    pts
                  </span>
                  <span aria-hidden="true" className="text-[#5A5552]">
                    ·
                  </span>
                  <span className="text-[#D9A773]">Somente Leitura</span>
                </div>
                <h1 className="font-editorial text-xl sm:text-2xl font-extrabold text-[#F4EFE6] safe-text-clamp">
                  {championship.name}
                </h1>
              </div>

              {/* Interactive Broadcast Tabs */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#171619] border border-[#2A282D] shrink-0">
                {(
                  [
                    ['stage', 'Palco'],
                    ['tables', 'Mesas'],
                    ['athletes', 'Cards'],
                    ['achievements', 'Selos'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveTab(id);
                    }}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeTab === id
                        ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                        : 'text-[#8E8985] hover:text-[#F4EFE6]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* VIEW 1: WIDESCREEN BROADCAST STAGE */}
            {activeTab === 'stage' && (
              <section className="relative rounded-3xl overflow-hidden border border-[#2A282D] bg-[#171619]">
                <EditorialImage
                  src={ARENA_ASSETS.broadcastStage}
                  alt="Palco principal de transmissão ARENA OS"
                  fallbackTitle="Arena Broadcast Stage"
                  className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#0D0D0F]/80 via-[#0D0D0F]/70 to-[#0D0D0F]" />

                <div className="relative z-10 p-5 sm:p-8 lg:p-10 space-y-8">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs border-b border-[#2A282D]/80 pb-4">
                    <span className="score-tabular text-[#D9A773] font-semibold">
                      MESA {String(featuredMatch.tableNumber).padStart(2, '0')} ·{' '}
                      {featuredMatch.roundLabel.toUpperCase()}
                    </span>
                    <span className="font-semibold text-[#E11D48] tracking-wide">
                      {featuredMatch.status === 'live'
                        ? 'AO VIVO EM TEMPO REAL'
                        : featuredMatch.status === 'finished'
                          ? 'PARTIDA FINALIZADA'
                          : 'AQUECIMENTO NA MESA'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-6 lg:gap-8">
                    <div className="flex items-center gap-4 min-w-0 bg-[#171619]/85 backdrop-blur-md border border-[#2A282D] rounded-2xl p-4 sm:p-5">
                      <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl overflow-hidden border border-[#2A282D] shrink-0 bg-[#0D0D0F]">
                        <EditorialImage
                          src={playerA.photoDataUrl}
                          alt={playerA.name}
                          fallbackTitle={playerA.name}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="score-tabular text-[11px] text-[#FF4D2A] font-semibold">
                          SEED #{String(playerA.seed).padStart(2, '0')}
                          {featuredMatch.status === 'live' && featuredMatch.currentServer === 'A'
                            ? ' · NO SAQUE'
                            : ''}
                          {' · SETS '}
                          {featuredMatch.setsWonA}
                        </p>
                        <h2 className="font-editorial text-base sm:text-xl font-bold text-[#F4EFE6] safe-text-clamp">
                          {playerA.name}
                        </h2>
                        <p className="text-xs text-[#8E8985] truncate">{playerA.nickname}</p>
                      </div>
                    </div>

                    <div className="flex flex-col items-center justify-center px-4 py-2 shrink-0">
                      <div className="flex items-center gap-4 sm:gap-6">
                        <span className="score-fluid-xl font-bold text-[#FF4D2A]">
                          {featuredMatch.currentSetScoreA}
                        </span>
                        <span className="font-editorial text-2xl sm:text-3xl text-[#5A5552]">
                          ×
                        </span>
                        <span className="score-fluid-xl font-bold text-[#F4EFE6]">
                          {featuredMatch.currentSetScoreB}
                        </span>
                      </div>
                      <p className="score-tabular text-xs text-[#D9A773] mt-3">
                        SETS {featuredMatch.setsWonA} — {featuredMatch.setsWonB}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 min-w-0 bg-[#171619]/85 backdrop-blur-md border border-[#2A282D] rounded-2xl p-4 sm:p-5 lg:flex-row-reverse lg:text-right">
                      <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl overflow-hidden border border-[#2A282D] shrink-0 bg-[#0D0D0F]">
                        <EditorialImage
                          src={playerB.photoDataUrl}
                          alt={playerB.name}
                          fallbackTitle={playerB.name}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="score-tabular text-[11px] text-[#D9A773] font-semibold">
                          SEED #{String(playerB.seed).padStart(2, '0')}
                          {featuredMatch.status === 'live' && featuredMatch.currentServer === 'B'
                            ? ' · NO SAQUE'
                            : ''}
                          {' · SETS '}
                          {featuredMatch.setsWonB}
                        </p>
                        <h2 className="font-editorial text-base sm:text-xl font-bold text-[#F4EFE6] safe-text-clamp">
                          {playerB.name}
                        </h2>
                        <p className="text-xs text-[#8E8985] truncate">{playerB.nickname}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {featuredMatch.setsHistory.map((s) => (
                      <div
                        key={s.setNumber}
                        className="px-3.5 py-2 rounded-xl bg-[#0D0D0F]/90 border border-[#2A282D] score-tabular text-xs flex items-center gap-2"
                      >
                        <span className="text-[#8E8985]">S{s.setNumber}</span>
                        <span className="text-[#F4EFE6] font-bold">
                          {s.scoreA}–{s.scoreB}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* VIEW 2: ALL TABLES */}
            {activeTab === 'tables' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {activeTableMatches.map((m) => {
                  const pA =
                    players.find((p) => p.id === m.playerAId) ||
                    QA_STRESS_PLAYERS.find((p) => p.id === m.playerAId);
                  const pB =
                    players.find((p) => p.id === m.playerBId) ||
                    QA_STRESS_PLAYERS.find((p) => p.id === m.playerBId);
                  return (
                    <article
                      key={m.id}
                      className="bg-[#171619] border border-[#2A282D] rounded-2xl p-5 space-y-4 min-w-0"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="score-tabular font-semibold text-[#D9A773] truncate">
                          Mesa {String(m.tableNumber).padStart(2, '0')} · {m.roundLabel}
                        </span>
                        <span
                          className={
                            m.status === 'live'
                              ? 'text-[#E11D48] font-semibold shrink-0'
                              : m.status === 'finished'
                                ? 'text-[#D9A773] font-semibold shrink-0'
                                : 'text-[#8E8985] shrink-0'
                          }
                        >
                          {m.status === 'live'
                            ? 'Ao Vivo'
                            : m.status === 'finished'
                              ? 'Finalizado'
                              : 'A Seguir'}
                        </span>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3 bg-[#0D0D0F] rounded-xl px-3.5 py-2.5 min-w-0">
                          <span className="text-sm font-semibold text-[#F4EFE6] truncate">
                            {pA?.name || 'A definir'}
                          </span>
                          <span className="score-tabular text-base font-bold text-[#FF4D2A] shrink-0">
                            {m.status === 'live' ? m.currentSetScoreA : m.setsWonA}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 bg-[#0D0D0F] rounded-xl px-3.5 py-2.5 min-w-0">
                          <span className="text-sm font-semibold text-[#F4EFE6] truncate">
                            {pB?.name || 'A definir'}
                          </span>
                          <span className="score-tabular text-base font-bold text-[#F4EFE6] shrink-0">
                            {m.status === 'live' ? m.currentSetScoreB : m.setsWonB}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* VIEW 3: MUSE 3D ATHLETE CARDS + FOLLOW ALERTS */}
            {activeTab === 'athletes' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8E8985]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                    <span className="score-tabular">{players.length} competidores inscritos</span>
                  </span>
                  <span>Toque em um card para abrir a ficha e conquistas</span>
                </div>

                {players.length === 0 ? (
                  <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-10 text-center text-sm text-[#8E8985]">
                    Nenhum atleta inscrito neste campeonato ainda.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                    {players.map((p) => {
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
                            <span>{following ? 'Seguindo Atleta' : 'Acompanhar Atleta'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* VIEW 4: PUBLIC ACHIEVEMENTS HALL */}
            {activeTab === 'achievements' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs text-[#8E8985]">
                  <Award className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                  <span>Conquistas desbloqueadas em tempo real pelos competidores</span>
                </div>
                <AchievementsGallery
                  players={players}
                  onSelectPlayer={(pl) => setSelectedPlayer(pl)}
                />
              </div>
            )}
          </>
        )}
      </main>

      <PlayerDetailModal
        player={selectedPlayer}
        onClose={() => setSelectedPlayer(null)}
        readOnly
      />
    </div>
  );
}
