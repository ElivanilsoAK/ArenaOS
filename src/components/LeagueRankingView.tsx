import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import {
  Award,
  Crown,
  ExternalLink,
  FlaskConical,
  Loader2,
  TrendingUp,
  Trophy,
  Tv,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  getFormatLabel,
  getSportPreset,
  QA_DEMO_SLUG,
  QA_STRESS_CHAMPIONSHIP,
  QA_STRESS_PLAYERS,
  SPORT_PRESETS,
} from '../data/sportPresets';
import { soundEngine } from '../lib/soundEngine';
import type { Championship } from '../types/arena';
import type { Match } from '../types/match';
import type { MonogramStyle, Player } from '../types/player';

interface ChampionshipDataset {
  championship: Championship;
  players: Player[];
  championPlayerId: string | null;
}

export interface LeagueParticipation {
  championshipId: string;
  championshipName: string;
  slug: string;
  sportId: string;
  format: Championship['format'];
  status: Championship['status'];
  wins: number;
  losses: number;
  isChampion: boolean;
  achievementsCount: number;
}

export interface AggregatedLeagueAthlete {
  key: string;
  name: string;
  nickname: string;
  clubOrTeam: string;
  photoDataUrl: string;
  monogramStyle: MonogramStyle;
  tournamentsCount: number;
  titles: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  winRate: number;
  achievementsCount: number;
  participations: LeagueParticipation[];
}

interface LeagueRankingViewProps {
  championships: Championship[];
  includeDemoData: boolean;
  onToggleDemoData?: () => void;
  debugMode?: boolean;
}

function buildDemoLeagueDatasets(): ChampionshipDataset[] {
  const top8 = QA_STRESS_PLAYERS.slice(0, 8);
  const top6 = QA_STRESS_PLAYERS.slice(0, 6);

  const snookerChamp: Championship = {
    ...QA_STRESS_CHAMPIONSHIP,
    id: 'demo-league-snooker-2026',
    slug: QA_DEMO_SLUG,
    name: 'Open Noturno de Sinuca Arena 2026',
    sportId: 'billiards',
    presetId: 'snooker-direct-md5',
    format: 'knockout',
    status: 'completed',
    isDemo: true,
  };

  const eafcChamp: Championship = {
    ...QA_STRESS_CHAMPIONSHIP,
    id: 'demo-league-eafc-2026',
    slug: QA_DEMO_SLUG,
    name: 'Copa Relâmpago EA FC / FIFA 2026',
    sportId: 'ea-fc',
    presetId: 'eafc-single-match',
    format: 'quick_match',
    status: 'completed',
    isDemo: true,
  };

  return [
    {
      championship: { ...QA_STRESS_CHAMPIONSHIP, status: 'completed' },
      players: QA_STRESS_PLAYERS,
      championPlayerId: QA_STRESS_PLAYERS[0]?.id ?? null,
    },
    {
      championship: snookerChamp,
      players: top8.map((p, idx) => ({
        ...p,
        stats: {
          ...p.stats,
          wins: idx === 1 ? 5 : Math.max(1, 4 - (idx % 4)),
          losses: idx === 1 ? 0 : 1 + (idx % 2),
          setsWon: 12 - idx,
          setsLost: 4 + (idx % 3),
        },
        unlockedAchievements:
          idx === 1
            ? [
                { achievementId: 'tacada_limpa', unlockedAt: '2026-12-10T18:00:00Z' },
                { achievementId: 'imbativel', unlockedAt: '2026-12-10T18:00:00Z' },
              ]
            : p.unlockedAchievements.slice(0, 1),
      })),
      championPlayerId: top8[1]?.id ?? null,
    },
    {
      championship: eafcChamp,
      players: top6.map((p, idx) => ({
        ...p,
        stats: {
          ...p.stats,
          wins: idx === 0 ? 4 : Math.max(0, 3 - (idx % 3)),
          losses: idx === 0 ? 0 : 1 + (idx % 2),
          setsWon: 4 - (idx % 3),
          setsLost: idx % 2,
        },
        unlockedAchievements:
          idx === 0
            ? [
                { achievementId: 'goleada', unlockedAt: '2026-12-12T20:00:00Z' },
                { achievementId: 'muralha_fc', unlockedAt: '2026-12-12T20:00:00Z' },
              ]
            : [],
      })),
      championPlayerId: top6[0]?.id ?? null,
    },
  ];
}

function resolveChampionId(
  champ: Championship,
  players: Player[],
  matches: Match[]
): string | null {
  const finalMatch = matches.find(
    (m) =>
      m.stage === 'knockout' &&
      !m.nextMatchId &&
      m.status === 'finished' &&
      Boolean(m.winnerId)
  );
  if (finalMatch?.winnerId) return finalMatch.winnerId;

  if (champ.status === 'completed' && players.length > 0) {
    const sorted = [...players].sort((a, b) => {
      if (b.stats.wins !== a.stats.wins) return b.stats.wins - a.stats.wins;
      return b.stats.setsWon - b.stats.setsLost - (a.stats.setsWon - a.stats.setsLost);
    });
    if (sorted[0].stats.wins > 0) return sorted[0].id;
  }
  return null;
}

export function LeagueRankingView({
  championships,
  includeDemoData,
  onToggleDemoData,
  debugMode = false,
}: LeagueRankingViewProps) {
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [realDatasets, setRealDatasets] = useState<ChampionshipDataset[]>([]);
  const [selectedAthlete, setSelectedAthlete] = useState<AggregatedLeagueAthlete | null>(null);

  const realChampionships = useMemo(
    () => championships.filter((c) => !c.isDemo).slice(0, 30),
    [championships]
  );

  const fetchSignature = useMemo(
    () => realChampionships.map((c) => `${c.id}:${c.status}`).join('|'),
    [realChampionships]
  );

  useEffect(() => {
    let cancelled = false;
    if (realChampionships.length === 0) {
      setRealDatasets([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all(
      realChampionships.map(async (champ): Promise<ChampionshipDataset> => {
        try {
          const [playersSnap, matchesSnap] = await Promise.all([
            getDocs(query(collection(db, 'championships', champ.id, 'players'), limit(256))),
            getDocs(query(collection(db, 'championships', champ.id, 'matches'), limit(256))),
          ]);
          const players: Player[] = playersSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Player, 'id'>),
          }));
          const matches: Match[] = matchesSnap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Match, 'id'>),
          }));
          return {
            championship: champ,
            players,
            championPlayerId: resolveChampionId(champ, players, matches),
          };
        } catch {
          return { championship: champ, players: [], championPlayerId: null };
        }
      })
    )
      .then((results) => {
        if (!cancelled) setRealDatasets(results);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchSignature, realChampionships]);

  const allDatasets = useMemo(() => {
    const demo = includeDemoData ? buildDemoLeagueDatasets() : [];
    return [...demo, ...realDatasets];
  }, [includeDemoData, realDatasets]);

  const filteredDatasets = useMemo(() => {
    if (sportFilter === 'all') return allDatasets;
    return allDatasets.filter((d) => d.championship.sportId === sportFilter);
  }, [allDatasets, sportFilter]);

  const aggregatedAthletes = useMemo<AggregatedLeagueAthlete[]>(() => {
    const map = new Map<string, AggregatedLeagueAthlete>();

    for (const ds of filteredDatasets) {
      for (const p of ds.players) {
        const key = p.name.trim().toLowerCase();
        if (!key) continue;

        const isChampion = ds.championPlayerId === p.id;
        const achCount = Array.isArray(p.unlockedAchievements) ? p.unlockedAchievements.length : 0;
        const wins = p.stats?.wins ?? 0;
        const losses = p.stats?.losses ?? 0;
        const setsWon = p.stats?.setsWon ?? 0;
        const setsLost = p.stats?.setsLost ?? 0;

        const participation: LeagueParticipation = {
          championshipId: ds.championship.id,
          championshipName: ds.championship.name,
          slug: ds.championship.slug,
          sportId: ds.championship.sportId,
          format: ds.championship.format,
          status: ds.championship.status,
          wins,
          losses,
          isChampion,
          achievementsCount: achCount,
        };

        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            key,
            name: p.name.trim(),
            nickname: p.nickname || '',
            clubOrTeam: p.clubOrTeam || '',
            photoDataUrl: p.photoDataUrl || '',
            monogramStyle: p.monogramStyle || 'vermilion',
            tournamentsCount: 1,
            titles: isChampion ? 1 : 0,
            wins,
            losses,
            setsWon,
            setsLost,
            winRate: wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) : 0,
            achievementsCount: achCount,
            participations: [participation],
          });
        } else {
          existing.tournamentsCount += 1;
          existing.titles += isChampion ? 1 : 0;
          existing.wins += wins;
          existing.losses += losses;
          existing.setsWon += setsWon;
          existing.setsLost += setsLost;
          existing.achievementsCount += achCount;
          if (!existing.photoDataUrl && p.photoDataUrl) existing.photoDataUrl = p.photoDataUrl;
          if (!existing.nickname && p.nickname) existing.nickname = p.nickname;
          if (!existing.clubOrTeam && p.clubOrTeam) existing.clubOrTeam = p.clubOrTeam;
          const totalPlayed = existing.wins + existing.losses;
          existing.winRate = totalPlayed > 0 ? Math.round((existing.wins / totalPlayed) * 100) : 0;
          existing.participations.push(participation);
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.titles !== a.titles) return b.titles - a.titles;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.achievementsCount !== a.achievementsCount)
        return b.achievementsCount - a.achievementsCount;
      return a.name.localeCompare(b.name);
    });
  }, [filteredDatasets]);

  const hallOfFame = useMemo(() => {
    if (aggregatedAthletes.length === 0) return null;

    const topChampion = [...aggregatedAthletes].sort(
      (a, b) => b.titles - a.titles || b.wins - a.wins
    )[0];

    const eligibleWr = aggregatedAthletes.filter((a) => a.wins + a.losses >= 2);
    const wrPool = eligibleWr.length > 0 ? eligibleWr : aggregatedAthletes;
    const bestWinRate = [...wrPool].sort(
      (a, b) => b.winRate - a.winRate || b.wins - a.wins
    )[0];

    const topCollector = [...aggregatedAthletes].sort(
      (a, b) => b.achievementsCount - a.achievementsCount || b.titles - a.titles
    )[0];

    return { topChampion, bestWinRate, topCollector };
  }, [aggregatedAthletes]);

  const activeSports = useMemo(() => SPORT_PRESETS.filter((s) => s.isActive), []);

  return (
    <div className="space-y-6">
      {/* Sport Filter & Demo Toggle Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#171619] border border-[#2A282D] overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSportFilter('all');
            }}
            className={`min-h-[44px] px-3.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              sportFilter === 'all'
                ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                : 'text-[#8E8985] hover:text-[#F4EFE6]'
            }`}
          >
            Todas ({allDatasets.length})
          </button>
          {activeSports.map((sport) => (
            <button
              key={sport.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSportFilter(sport.id);
              }}
              className={`min-h-[44px] px-3.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                sportFilter === sport.id
                  ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                  : 'text-[#8E8985] hover:text-[#F4EFE6]'
              }`}
            >
              {sport.name}
            </button>
          ))}
        </div>

        {debugMode && onToggleDemoData && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onToggleDemoData();
            }}
            className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
              includeDemoData
                ? 'bg-[#D9A773] border-[#D9A773] text-[#0D0D0F]'
                : 'bg-[#171619] border-[#2A282D] text-[#D9A773] hover:border-[#D9A773]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            <span>{includeDemoData ? 'Liga de Exemplo Ativa' : 'Simular Liga de Exemplo'}</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-12 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-6 h-6 text-[#FF4D2A] animate-spin" />
          <p className="text-xs text-[#8E8985]">
            Consolidando estatísticas entre edições...
          </p>
        </div>
      ) : aggregatedAthletes.length === 0 ? (
        <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-8 sm:p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-center mx-auto">
            <Crown className="w-5 h-5 text-[#D9A773]" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-editorial text-lg font-bold text-[#F4EFE6]">
              Nenhum histórico consolidado nesta modalidade
            </h2>
            <p className="text-xs sm:text-sm text-[#8E8985]">
              Crie campeonatos ou Partidas Rápidas (X1) para alimentar automaticamente o Hall da
              Fama e o ranking geral da sua liga.
            </p>
          </div>
          {debugMode && onToggleDemoData && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onToggleDemoData();
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#D9A773] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center gap-2 hover:brightness-110 transition whitespace-nowrap"
            >
              <FlaskConical className="w-4 h-4 shrink-0" />
              <span>Carregar Dados de Exemplo</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Hall of Fame Top 3 Champagne Bronze Cards */}
          {hallOfFame && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Maior Campeão */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedAthlete(hallOfFame.topChampion);
                }}
                className="text-left rounded-2xl bg-[#171619] border border-[#D9A773]/60 hover:border-[#D9A773] p-5 space-y-3 transition-colors min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                    Maior Campeão (Títulos)
                  </span>
                  <Crown className="w-4 h-4 text-[#D9A773] shrink-0" />
                </div>
                <p className="font-editorial text-lg font-extrabold text-[#F4EFE6] truncate">
                  {hallOfFame.topChampion.name}
                </p>
                <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-[#2A282D]">
                  <span className="score-tabular text-2xl font-extrabold text-[#D9A773]">
                    {hallOfFame.topChampion.titles}{' '}
                    <span className="text-xs font-semibold text-[#8E8985]">
                      {hallOfFame.topChampion.titles === 1 ? 'título' : 'títulos'}
                    </span>
                  </span>
                  <span className="score-tabular text-xs text-[#8E8985] whitespace-nowrap">
                    {hallOfFame.topChampion.wins}V · {hallOfFame.topChampion.tournamentsCount} ed.
                  </span>
                </div>
              </button>

              {/* Melhor Aproveitamento */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedAthlete(hallOfFame.bestWinRate);
                }}
                className="text-left rounded-2xl bg-[#171619] border border-[#D9A773]/45 hover:border-[#D9A773] p-5 space-y-3 transition-colors min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                    Melhor Aproveitamento (WR%)
                  </span>
                  <TrendingUp className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                </div>
                <p className="font-editorial text-lg font-extrabold text-[#F4EFE6] truncate">
                  {hallOfFame.bestWinRate.name}
                </p>
                <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-[#2A282D]">
                  <span className="score-tabular text-2xl font-extrabold text-[#FF4D2A]">
                    {hallOfFame.bestWinRate.winRate}%
                  </span>
                  <span className="score-tabular text-xs text-[#8E8985] whitespace-nowrap">
                    {hallOfFame.bestWinRate.wins}V — {hallOfFame.bestWinRate.losses}D
                  </span>
                </div>
              </button>

              {/* Maior Colecionador de Selos */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedAthlete(hallOfFame.topCollector);
                }}
                className="text-left rounded-2xl bg-[#171619] border border-[#D9A773]/45 hover:border-[#D9A773] p-5 space-y-3 transition-colors min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                    Maior Colecionador de Selos
                  </span>
                  <Award className="w-4 h-4 text-[#D9A773] shrink-0" />
                </div>
                <p className="font-editorial text-lg font-extrabold text-[#F4EFE6] truncate">
                  {hallOfFame.topCollector.name}
                </p>
                <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-[#2A282D]">
                  <span className="score-tabular text-2xl font-extrabold text-[#D9A773]">
                    {hallOfFame.topCollector.achievementsCount}{' '}
                    <span className="text-xs font-semibold text-[#8E8985]">selos</span>
                  </span>
                  <span className="score-tabular text-xs text-[#8E8985] whitespace-nowrap">
                    {hallOfFame.topCollector.tournamentsCount} torneios
                  </span>
                </div>
              </button>
            </div>
          )}

          {/* Consolidated League Ranking Table */}
          <section className="rounded-2xl bg-[#171619] border border-[#2A282D] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#2A282D] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Trophy className="w-4 h-4 text-[#D9A773] shrink-0" />
                <h2 className="font-editorial text-base font-extrabold text-[#F4EFE6] truncate">
                  Ranking Consolidado da Liga
                </h2>
              </div>
              <span className="score-tabular text-xs text-[#8E8985] whitespace-nowrap">
                {aggregatedAthletes.length} atletas · {filteredDatasets.length}{' '}
                {filteredDatasets.length === 1 ? 'edição' : 'edições'} · toque para histórico
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2A282D] text-[10px] uppercase tracking-wider text-[#8E8985] score-tabular">
                    <th className="py-3 pl-5 pr-2 w-10">Pos</th>
                    <th className="py-3 px-2">Atleta</th>
                    <th className="py-3 px-2 text-right">Torneios</th>
                    <th className="py-3 px-2 text-right text-[#D9A773]">Títulos</th>
                    <th className="py-3 px-2 text-right">V</th>
                    <th className="py-3 px-2 text-right">D</th>
                    <th className="py-3 px-2 text-right text-[#FF4D2A]">WR%</th>
                    <th className="py-3 pl-2 pr-5 text-right text-[#D9A773]">Selos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A282D]/60 text-xs">
                  {aggregatedAthletes.map((athlete, idx) => (
                    <tr
                      key={athlete.key}
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedAthlete(athlete);
                      }}
                      className="hover:bg-[#0D0D0F]/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-2 score-tabular font-extrabold text-[#D9A773]">
                        {idx + 1}º
                      </td>
                      <td className="py-3.5 px-2 max-w-[220px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {athlete.photoDataUrl ? (
                            <img
                              src={athlete.photoDataUrl}
                              alt={athlete.name}
                              loading="lazy"
                              decoding="async"
                              className="w-7 h-7 rounded-lg object-cover border border-[#2A282D] shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-center text-[10px] font-bold text-[#D9A773] shrink-0">
                              {athlete.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span className="font-semibold text-[#F4EFE6] truncate">
                            {athlete.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-2 text-right score-tabular text-[#8E8985]">
                        {athlete.tournamentsCount}
                      </td>
                      <td className="py-3.5 px-2 text-right score-tabular font-extrabold text-[#D9A773]">
                        {athlete.titles}
                      </td>
                      <td className="py-3.5 px-2 text-right score-tabular font-bold text-[#F4EFE6]">
                        {athlete.wins}
                      </td>
                      <td className="py-3.5 px-2 text-right score-tabular text-[#8E8985]">
                        {athlete.losses}
                      </td>
                      <td className="py-3.5 px-2 text-right score-tabular font-extrabold text-[#FF4D2A]">
                        {athlete.winRate}%
                      </td>
                      <td className="py-3.5 pl-2 pr-5 text-right score-tabular font-bold text-[#D9A773]">
                        {athlete.achievementsCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Athlete Cross-Edition History Drawer */}
      <AnimatePresence>
        {selectedAthlete && (
          <div
            className="fixed inset-0 z-[50] flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="league-drawer-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedAthlete(null)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-md bg-[#171619] border-l border-[#2A282D] h-full flex flex-col shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedAthlete.photoDataUrl ? (
                    <img
                      src={selectedAthlete.photoDataUrl}
                      alt={selectedAthlete.name}
                      className="w-11 h-11 rounded-xl object-cover border border-[#D9A773]/50 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-[#0D0D0F] border border-[#D9A773]/40 flex items-center justify-center font-editorial font-extrabold text-[#D9A773] shrink-0">
                      {selectedAthlete.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9A773]">
                      Histórico na Liga
                    </p>
                    <h3
                      id="league-drawer-title"
                      className="font-editorial text-base font-extrabold text-[#F4EFE6] truncate"
                    >
                      {selectedAthlete.name}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedAthlete(null)}
                  aria-label="Fechar histórico do atleta"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4 shrink-0" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex-1 space-y-5 pb-safe">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    ['Títulos', String(selectedAthlete.titles), 'text-[#D9A773]'],
                    ['Aproveitamento', `${selectedAthlete.winRate}%`, 'text-[#FF4D2A]'],
                    ['Vitórias / Derrotas', `${selectedAthlete.wins}V – ${selectedAthlete.losses}D`, 'text-[#F4EFE6]'],
                    ['Selos Colecionados', String(selectedAthlete.achievementsCount), 'text-[#D9A773]'],
                  ].map(([lbl, val, cls]) => (
                    <div
                      key={lbl}
                      className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-3.5 min-w-0"
                    >
                      <p className="text-[11px] text-[#8E8985] truncate">{lbl}</p>
                      <p className={`score-tabular text-lg font-extrabold mt-0.5 truncate ${cls}`}>
                        {val}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Participations List */}
                <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8E8985]">
                    Participações por Edição ({selectedAthlete.participations.length})
                  </p>
                  {selectedAthlete.participations.map((part, idx) => {
                    const sp = getSportPreset(part.sportId);
                    return (
                      <div
                        key={`${part.championshipId}-${idx}`}
                        className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-4 space-y-3 min-w-0"
                      >
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="text-[#D9A773] font-semibold">{sp.name}</span>
                              <span className="text-[#8E8985]/70">·</span>
                              <span className="text-[#8E8985]">{getFormatLabel(part.format)}</span>
                            </div>
                            <p className="font-editorial text-sm font-bold text-[#F4EFE6] mt-1 break-words">
                              {part.championshipName}
                            </p>
                          </div>
                          {part.isChampion && (
                            <span className="px-2 py-1 rounded-lg bg-[#D9A773]/15 border border-[#D9A773]/40 text-[10px] font-extrabold text-[#D9A773] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                              <Crown className="w-3 h-3 shrink-0" />
                              <span>CAMPEÃO</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#2A282D] text-xs">
                          <span className="score-tabular text-[#8E8985]">
                            {part.wins}V – {part.losses}D · {part.achievementsCount} selos
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <Link
                              to={`/admin/${part.slug}`}
                              onClick={() => setSelectedAthlete(null)}
                              className="text-[11px] font-semibold text-[#FF4D2A] hover:underline inline-flex items-center gap-1"
                            >
                              <span>Painel</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </Link>
                            <Link
                              to={`/live/${part.slug}`}
                              onClick={() => setSelectedAthlete(null)}
                              className="text-[11px] font-semibold text-[#D9A773] hover:underline inline-flex items-center gap-1"
                            >
                              <Tv className="w-3 h-3 shrink-0" />
                              <span>Telão</span>
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
