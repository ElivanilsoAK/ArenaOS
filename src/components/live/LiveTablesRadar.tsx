import React, { useMemo } from 'react';
import { Bell, Clock, Eye, Radio, Table2 } from 'lucide-react';
import { soundEngine } from '../../lib/soundEngine';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';

interface LiveTablesRadarProps {
  tablesCount: number;
  matches: Match[];
  players: Player[];
  focusedMatchId: string | null;
  followedIds: string[];
  onWatchMatch: (matchId: string) => void;
  onToggleFollow: (playerId: string, playerName: string) => void;
  onSelectPlayer: (player: Player) => void;
}

export function LiveTablesRadar({
  tablesCount,
  matches,
  players,
  focusedMatchId,
  followedIds,
  onWatchMatch,
  onToggleFollow,
  onSelectPlayer,
}: LiveTablesRadarProps) {
  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  // Build table cards 1..tablesCount
  const tableSlots = useMemo(() => {
    const count = Math.max(1, tablesCount);
    return Array.from({ length: count }, (_, idx) => {
      const tableNumber = idx + 1;
      const tableMatches = matches.filter(
        (m) => !m.isBye && m.tableNumber === tableNumber && m.status !== 'finished'
      );
      const liveMatch = tableMatches.find((m) => m.status === 'live') || null;
      const readyPending =
        tableMatches.find((m) => m.status === 'pending' && m.playerAId && m.playerBId) || null;
      return {
        tableNumber,
        match: liveMatch || readyPending,
        state: liveMatch ? ('live' as const) : readyPending ? ('waiting' as const) : ('free' as const),
      };
    });
  }, [tablesCount, matches]);

  // Next Up ("A Seguir") queue: pending matches with both players already known
  const upNextQueue = useMemo(() => {
    return matches
      .filter((m) => !m.isBye && m.status === 'pending' && m.playerAId && m.playerBId)
      .sort((a, b) => {
        if (a.round !== b.round) return a.round - b.round;
        if (a.tableNumber !== b.tableNumber) return a.tableNumber - b.tableNumber;
        return a.matchNumber - b.matchNumber;
      });
  }, [matches]);

  return (
    <div className="space-y-6">
      {/* Simultaneous Tables Radar */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Table2 className="w-4 h-4 text-[#FF4D2A] shrink-0" />
            <h3 className="font-editorial text-base sm:text-lg font-extrabold text-[#F4EFE6] truncate">
              Radar de Mesas Simultâneas
            </h3>
          </div>
          <span className="text-xs text-[#8E8985]">
            Toque em <strong className="text-[#F4EFE6]">Assistir no Palco</strong> para focar uma
            mesa localmente
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {tableSlots.map(({ tableNumber, match, state }) => {
            const pA = match?.playerAId ? playerMap.get(match.playerAId) || null : null;
            const pB = match?.playerBId ? playerMap.get(match.playerBId) || null : null;
            const isFocused = Boolean(match && focusedMatchId === match.id);

            return (
              <article
                key={tableNumber}
                className={`rounded-2xl bg-[#171619] border p-4 flex flex-col justify-between gap-3.5 min-w-0 transition-colors ${
                  state === 'live'
                    ? 'border-[#FF4D2A]/70'
                    : isFocused
                      ? 'border-[#D9A773]'
                      : 'border-[#2A282D]'
                }`}
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="score-tabular font-extrabold text-[#D9A773] shrink-0">
                    MESA {String(tableNumber).padStart(2, '0')}
                  </span>

                  {state === 'live' ? (
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#E11D48] shrink-0">
                      <Radio className="w-3 h-3 animate-pulse shrink-0" />
                      <span>AO VIVO</span>
                    </span>
                  ) : state === 'waiting' ? (
                    <span className="font-bold text-[#D9A773] shrink-0">AGUARDANDO</span>
                  ) : (
                    <span className="font-semibold text-[#8E8985]/70 shrink-0">LIVRE</span>
                  )}
                </div>

                {/* Body */}
                {match ? (
                  <div className="space-y-2 min-w-0">
                    <p className="text-[11px] text-[#8E8985] truncate">{match.roundLabel}</p>

                    {[
                      {
                        player: pA,
                        sets: match.setsWonA,
                        pts: match.currentSetScoreA,
                        serving: state === 'live' && match.currentServer === 'A',
                        accent: '#FF4D2A',
                      },
                      {
                        player: pB,
                        sets: match.setsWonB,
                        pts: match.currentSetScoreB,
                        serving: state === 'live' && match.currentServer === 'B',
                        accent: '#F4EFE6',
                      },
                    ].map((row, rIdx) => (
                      <div
                        key={rIdx}
                        className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] px-3 py-2 flex items-center justify-between gap-2 min-w-0"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          {row.serving && (
                            <span className="w-2 h-2 rounded-full bg-[#FF4D2A] shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-[#F4EFE6] truncate">
                            {row.player?.name || 'A definir'}
                          </span>
                        </div>
                        <div className="score-tabular flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-[#8E8985]">{row.sets}s</span>
                          <span
                            className="text-sm font-extrabold min-w-[20px] text-right"
                            style={{ color: row.accent }}
                          >
                            {row.pts}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-5 text-center rounded-xl bg-[#0D0D0F]/60 border border-dashed border-[#2A282D]">
                    <p className="text-xs text-[#8E8985]/70">Mesa disponível no momento</p>
                  </div>
                )}

                {/* Footer Action */}
                {match && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onWatchMatch(match.id);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                      isFocused
                        ? 'bg-[#D9A773]/15 border border-[#D9A773] text-[#D9A773]'
                        : state === 'live'
                          ? 'bg-[#FF4D2A] text-[#0D0D0F] hover:brightness-110'
                          : 'bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6] hover:border-[#FF4D2A]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>{isFocused ? 'Exibindo no Palco' : 'Assistir no Palco'}</span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Up Next ("A Seguir") Queue */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-[#D9A773] shrink-0" />
            <h3 className="font-editorial text-base sm:text-lg font-extrabold text-[#F4EFE6] truncate">
              Fila &ldquo;A Seguir&rdquo;
            </h3>
          </div>
          <span className="score-tabular text-xs text-[#8E8985] shrink-0">
            {upNextQueue.length} {upNextQueue.length === 1 ? 'jogo' : 'jogos'}
          </span>
        </div>

        {upNextQueue.length === 0 ? (
          <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-6 text-center text-xs text-[#8E8985]">
            Nenhum confronto pendente na fila imediata.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {upNextQueue.slice(0, 8).map((match) => {
              const pA = match.playerAId ? playerMap.get(match.playerAId) || null : null;
              const pB = match.playerBId ? playerMap.get(match.playerBId) || null : null;

              return (
                <div
                  key={match.id}
                  className="rounded-2xl bg-[#171619] border border-[#2A282D] p-4 space-y-3 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="score-tabular font-bold text-[#D9A773] shrink-0">
                      Mesa {String(match.tableNumber).padStart(2, '0')} prevista
                    </span>
                    <span className="text-[#8E8985] truncate">{match.roundLabel}</span>
                  </div>

                  <div className="space-y-2">
                    {[pA, pB].map((p, idx) => {
                      if (!p) return null;
                      const following = followedIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] px-3 py-2 flex items-center justify-between gap-2 min-w-0"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onSelectPlayer(p);
                            }}
                            className="min-h-[44px] flex items-center gap-2 min-w-0 flex-1 text-left hover:underline"
                          >
                            <span
                              className={`score-tabular text-[10px] font-bold shrink-0 ${
                                idx === 0 ? 'text-[#FF4D2A]' : 'text-[#D9A773]'
                              }`}
                            >
                              #{p.seed}
                            </span>
                            <span className="text-xs sm:text-sm font-semibold text-[#F4EFE6] truncate">
                              {p.name}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleFollow(p.id, p.name)}
                            aria-label={following ? `Deixar de acompanhar ${p.name}` : `Acompanhar ${p.name}`}
                            className={`min-h-[44px] px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                              following
                                ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                                : 'bg-[#171619] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] hover:border-[#FF4D2A]'
                            }`}
                          >
                            <Bell className="w-3 h-3 shrink-0" />
                            <span>{following ? 'Seguindo' : 'Avisar'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
