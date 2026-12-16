import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Eye,
  FileText,
  Filter,
  GitBranch,
  Play,
  Radio,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Tv,
  X,
  Zap,
} from 'lucide-react';
import {
  computeStandings,
  generatePlayoffsFromGroups,
} from '../../lib/bracketGenerator';
import {
  appendMatches,
  resetDemoQaMatches,
  saveGeneratedMatches,
  updateMatchState,
} from '../../lib/matchService';
import { soundEngine } from '../../lib/soundEngine';
import { toFriendlyErrorMessage } from '../../lib/friendlyError';
import type { Championship } from '../../types/arena';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';
import { AnimatedDrawModal } from './AnimatedDrawModal';
import { useToast } from '../ToastProvider';

interface InteractiveBracketProps {
  championship: Championship;
  ownerId?: string;
  isDemo?: boolean;
  debugMode?: boolean;
  readOnly?: boolean;
  players: Player[];
  matches: Match[];
  featuredMatchId: string;
  onOpenUmpire?: (matchId: string) => void;
  onFeatureMatch?: (matchId: string) => Promise<void>;
  onWatchMatch?: (matchId: string) => void;
  onSelectPlayer?: (player: Player) => void;
}

export function InteractiveBracket({
  championship,
  ownerId = '',
  isDemo = false,
  debugMode = false,
  readOnly = false,
  players,
  matches,
  featuredMatchId,
  onOpenUmpire,
  onFeatureMatch,
  onWatchMatch,
  onSelectPlayer,
}: InteractiveBracketProps) {
  const { pushToast } = useToast();
  const [drawOpen, setDrawOpen] = useState(false);
  const [summaryMatch, setSummaryMatch] = useState<Match | null>(null);
  const [selectedMobileRound, setSelectedMobileRound] = useState<number | null>(null);
  const [activeGroupTab, setActiveGroupTab] = useState<string>('ALL');
  const [filterRound, setFilterRound] = useState<string>('ALL');
  const [filterTable, setFilterTable] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'live' | 'pending' | 'finished'>('ALL');
  const [generatingPlayoffs, setGeneratingPlayoffs] = useState(false);

  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const knockoutMatches = useMemo(
    () => matches.filter((m) => m.stage === 'knockout'),
    [matches]
  );

  const groupOrRrMatches = useMemo(
    () => matches.filter((m) => m.stage === 'group' || m.stage === 'round_robin'),
    [matches]
  );

  const groupNames = useMemo(
    () =>
      Array.from(
        new Set(
          groupOrRrMatches
            .map((m) => m.groupName)
            .filter((g): g is string => Boolean(g))
        )
      ).sort(),
    [groupOrRrMatches]
  );

  const knockoutRounds = useMemo(() => {
    const map = new Map<number, { round: number; label: string; items: Match[] }>();
    knockoutMatches.forEach((m) => {
      const existing = map.get(m.round);
      if (existing) {
        existing.items.push(m);
      } else {
        map.set(m.round, { round: m.round, label: m.roundLabel, items: [m] });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.round - b.round);
  }, [knockoutMatches]);

  const effectiveMobileRound = useMemo(() => {
    if (selectedMobileRound !== null && knockoutRounds.some((r) => r.round === selectedMobileRound)) {
      return selectedMobileRound;
    }
    const liveRound = knockoutRounds.find((r) => r.items.some((m) => m.status === 'live'));
    return liveRound?.round ?? knockoutRounds[0]?.round ?? 1;
  }, [selectedMobileRound, knockoutRounds]);

  // Can generate Knockout Playoffs from completed Groups?
  const canGeneratePlayoffs = useMemo(() => {
    if (championship.format !== 'groups_knockout') return false;
    if (groupOrRrMatches.length === 0 || knockoutMatches.length > 0) return false;
    return groupOrRrMatches.every((m) => m.status === 'finished');
  }, [championship.format, groupOrRrMatches, knockoutMatches]);

  const stats = useMemo(() => {
    const playable = matches.filter((m) => !m.isBye);
    return {
      total: playable.length,
      live: playable.filter((m) => m.status === 'live').length,
      pending: playable.filter((m) => m.status === 'pending').length,
      finished: playable.filter((m) => m.status === 'finished').length,
    };
  }, [matches]);

  const handleConfirmDraw = async (generated: Match[]) => {
    try {
      await saveGeneratedMatches(championship.id, generated);
      const firstPlayable = generated.find((m) => !m.isBye && m.playerAId && m.playerBId);
      if (firstPlayable && onFeatureMatch) {
        await onFeatureMatch(firstPlayable.id);
      }
      pushToast(
        'Chave oficial gerada',
        `${generated.length} confrontos sincronizados em tempo real.`,
        'bronze'
      );
    } catch (err) {
      pushToast(
        'Não foi possível salvar a chave',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const handleGeneratePlayoffs = async () => {
    if (generatingPlayoffs) return;
    setGeneratingPlayoffs(true);
    soundEngine.playClick();
    try {
      const playoffs = generatePlayoffsFromGroups({
        championshipId: championship.id,
        ownerId,
        existingMatches: matches,
        players,
        tablesCount: championship.tablesCount,
      });
      if (playoffs.length === 0) {
        pushToast('Sem classificados suficientes', 'Finalize os grupos primeiro.', 'critical');
        return;
      }
      await appendMatches(championship.id, playoffs);
      soundEngine.playVictoryChord();
      pushToast(
        'Mata-Mata gerado (Top 2 de cada grupo)',
        `${playoffs.length} confrontos eliminatórios prontos.`,
        'bronze'
      );
    } catch (err) {
      pushToast(
        'Não foi possível gerar o mata-mata',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    } finally {
      setGeneratingPlayoffs(false);
    }
  };

  const handleTableChange = async (match: Match, nextTable: number) => {
    soundEngine.playClick();
    try {
      await updateMatchState(championship.id, match.id, { tableNumber: nextTable });
      pushToast('Mesa atualizada', `Jogo #${match.matchNumber} alocado na Mesa ${nextTable}.`, 'accent');
    } catch (err) {
      pushToast(
        'Não foi possível trocar a mesa',
        toFriendlyErrorMessage(err, 'Tente novamente em instantes.'),
        'critical'
      );
    }
  };

  const tableOptions = useMemo(
    () => Array.from({ length: Math.max(1, championship.tablesCount) }, (_, i) => i + 1),
    [championship.tablesCount]
  );

  const filteredGroupMatches = useMemo(() => {
    return groupOrRrMatches.filter((m) => {
      if (activeGroupTab !== 'ALL' && m.groupName !== activeGroupTab) return false;
      if (filterRound !== 'ALL' && String(m.round) !== filterRound) return false;
      if (filterTable !== 'ALL' && String(m.tableNumber) !== filterTable) return false;
      if (filterStatus !== 'ALL' && m.status !== filterStatus) return false;
      return true;
    });
  }, [groupOrRrMatches, activeGroupTab, filterRound, filterTable, filterStatus]);

  const uniqueGroupRounds = useMemo(
    () => Array.from(new Set(groupOrRrMatches.map((m) => m.round))).sort((a, b) => a - b),
    [groupOrRrMatches]
  );

  const renderMatchCard = (match: Match, compact = false) => {
    const pA = match.playerAId ? playerMap.get(match.playerAId) : null;
    const pB = match.playerBId ? playerMap.get(match.playerBId) : null;
    const isLive = match.status === 'live';
    const isFinished = match.status === 'finished';
    const isFeatured = featuredMatchId === match.id;
    const isPlayable = !match.isBye && Boolean(match.playerAId && match.playerBId);
    const aWon = isFinished && match.winnerId && match.winnerId === match.playerAId;
    const bWon = isFinished && match.winnerId && match.winnerId === match.playerBId;

    return (
      <article
        key={match.id}
        className={`rounded-2xl bg-[#171619] border transition-colors min-w-0 ${
          isLive
            ? 'border-[#FF4D2A] shadow-[0_0_24px_rgba(255,77,42,0.14)]'
            : isFinished && !match.isBye
              ? 'border-[#D9A773]/40'
              : 'border-[#2A282D]'
        } ${compact ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3'}`}
      >
        {/* Top Metadata Row */}
        <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="score-tabular font-semibold text-[#D9A773] shrink-0">
              {match.isBye
                ? 'AVANÇO DIRETO'
                : `M${String(match.tableNumber).padStart(2, '0')}`}
            </span>
            <span className="text-[#8E8985]/70">·</span>
            <span className="text-[#8E8985] truncate">
              {match.groupName ? `${match.groupName} · R${match.round}` : `Jogo #${match.matchNumber}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isLive && (
              <span className="inline-flex items-center gap-1 text-[#E11D48] font-bold">
                <Radio className="w-3 h-3 animate-pulse shrink-0" />
                <span>AO VIVO</span>
              </span>
            )}
            {isFinished && !match.isBye && (
              <span className="inline-flex items-center gap-1 text-[#D9A773] font-semibold">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>Final</span>
              </span>
            )}
            {match.status === 'pending' && (
              <span className="text-[#8E8985] font-medium">Pendente</span>
            )}
          </div>
        </div>

        {/* Competitors Rows */}
        <div className="space-y-1.5">
          {[
            {
              side: 'A' as const,
              player: pA,
              sets: match.setsWonA,
              pts: match.currentSetScoreA,
              won: Boolean(aWon),
              serving: isLive && match.currentServer === 'A',
            },
            {
              side: 'B' as const,
              player: pB,
              sets: match.setsWonB,
              pts: match.currentSetScoreB,
              won: Boolean(bWon),
              serving: isLive && match.currentServer === 'B',
            },
          ].map((row) => (
            <div
              key={row.side}
              className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 min-w-0 ${
                row.won
                  ? 'bg-[#D9A773]/10 border-[#D9A773]/50'
                  : 'bg-[#0D0D0F] border-[#2A282D]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {row.serving ? (
                  <span
                    className="w-2 h-2 rounded-full bg-[#FF4D2A] shrink-0"
                    title="No saque"
                  />
                ) : (
                  <span className="score-tabular text-[10px] text-[#8E8985]/70 w-4 shrink-0">
                    {row.player ? `#${row.player.seed}` : '—'}
                  </span>
                )}
                {row.player && onSelectPlayer ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onSelectPlayer(row.player!);
                    }}
                    className={`text-xs sm:text-sm font-semibold truncate text-left hover:underline ${
                      row.won ? 'text-[#D9A773]' : 'text-[#F4EFE6]'
                    }`}
                  >
                    {row.player.name}
                  </button>
                ) : (
                  <span
                    className={`text-xs sm:text-sm font-semibold truncate ${
                      row.won
                        ? 'text-[#D9A773]'
                        : row.player
                          ? 'text-[#F4EFE6]'
                          : 'text-[#8E8985]/70 italic'
                    }`}
                  >
                    {row.player
                      ? row.player.name
                      : match.isBye
                        ? 'Avanço Direto · Passa direto para a próxima fase'
                        : 'A definir'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 score-tabular">
                {isLive && (
                  <span className="text-xs font-bold text-[#8E8985]">{row.pts}</span>
                )}
                <span
                  className={`text-sm font-extrabold min-w-[20px] text-right ${
                    row.won
                      ? 'text-[#D9A773]'
                      : isLive
                        ? 'text-[#FF4D2A]'
                        : 'text-[#F4EFE6]'
                  }`}
                >
                  {match.isBye ? (row.player ? 'W' : '—') : row.sets}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Direct Actions Row */}
        {!match.isBye && !readOnly && (
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {!isFinished && (
                <select
                  aria-label="Selecionar mesa"
                  value={match.tableNumber}
                  onChange={(e) => handleTableChange(match, Number(e.target.value))}
                  className="min-h-[34px] px-2 rounded-lg bg-[#0D0D0F] border border-[#2A282D] text-[11px] font-semibold text-[#8E8985] hover:text-[#F4EFE6] score-tabular focus:outline-none focus:border-[#D9A773]"
                >
                  {tableOptions.map((t) => (
                    <option key={t} value={t}>
                      Mesa {t}
                    </option>
                  ))}
                </select>
              )}

              {isPlayable && onFeatureMatch && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onFeatureMatch(match.id);
                  }}
                  title="Destacar esta partida no Telão Público"
                  className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                    isFeatured
                      ? 'bg-[#FF4D2A]/15 border-[#FF4D2A] text-[#FF4D2A]'
                      : 'bg-[#0D0D0F] border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6]'
                  }`}
                >
                  <Tv className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">{isFeatured ? 'No Telão' : 'Telão'}</span>
                </button>
              )}
            </div>

            {isPlayable && onOpenUmpire && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenUmpire(match.id);
                }}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  isLive
                    ? 'bg-[#FF4D2A] text-[#0D0D0F] hover:brightness-110'
                    : isFinished
                      ? 'bg-[#0D0D0F] border border-[#2A282D] text-[#D9A773] hover:border-[#D9A773]'
                      : 'bg-[#F4EFE6] text-[#0D0D0F] hover:brightness-95'
                }`}
              >
                {isLive ? (
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Play className="w-3 h-3 shrink-0" />
                )}
                <span>{isFinished ? 'Ver Súmula' : 'Abrir Mesário'}</span>
              </button>
            )}
          </div>
        )}

        {/* Read-Only Public Spectator Actions */}
        {!match.isBye && readOnly && isPlayable && (
          <div className="pt-1 flex items-center justify-between gap-2">
            {isLive && onWatchMatch ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onWatchMatch(match.id);
                }}
                className="w-full min-h-[34px] px-3 rounded-lg bg-[#FF4D2A] text-[#0D0D0F] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Assistir no Palco</span>
              </button>
            ) : isFinished ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSummaryMatch(match);
                }}
                className="w-full min-h-[34px] px-3 rounded-lg bg-[#0D0D0F] border border-[#2A282D] hover:border-[#D9A773] text-[11px] font-semibold text-[#D9A773] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Ver Parciais & Súmula</span>
              </button>
            ) : (
              <span className="text-[11px] text-[#8E8985]/70">
                Previsto para Mesa {String(match.tableNumber).padStart(2, '0')}
              </span>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Command Bar */}
      <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-semibold text-[#FF4D2A] inline-flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span>Chaveamento & Mesas em Tempo Real</span>
            </span>
            <span className="text-[#8E8985]/70">·</span>
            <span className="score-tabular text-[#E11D48] font-semibold">
              {stats.live} ao vivo
            </span>
            <span className="text-[#8E8985]/70">·</span>
            <span className="score-tabular text-[#8E8985]">{stats.pending} pendentes</span>
            <span className="text-[#8E8985]/70">·</span>
            <span className="score-tabular text-[#D9A773]">{stats.finished} finalizadas</span>
          </div>
          <p className="text-xs text-[#8E8985]">
            {readOnly
              ? 'Toque em qualquer partida encerrada para abrir a súmula completa ou em um atleta para ver seu Card 3D.'
              : 'Clique em Abrir Mesário em qualquer confronto para pontuar ao vivo e avançar vencedores automaticamente.'}
          </p>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isDemo && debugMode && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  resetDemoQaMatches();
                  onFeatureMatch?.('qa-q1');
                  pushToast('Chave restaurada', 'Quartas de Final 10 × 10 pronta para novo teste.', 'bronze');
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Restaurar Chave de Exemplo</span>
              </button>
            )}

            {canGeneratePlayoffs && (
              <button
                type="button"
                disabled={generatingPlayoffs}
                onClick={handleGeneratePlayoffs}
                className="min-h-[44px] px-4 rounded-xl bg-[#D9A773] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center gap-2 hover:brightness-110 whitespace-nowrap transition"
              >
                <Trophy className="w-4 h-4 shrink-0" />
                <span>Gerar Mata-Mata (Top 2)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setDrawOpen(true);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs font-extrabold inline-flex items-center gap-2 hover:brightness-110 whitespace-nowrap transition"
            >
              <Shuffle className="w-4 h-4 shrink-0" />
              <span>{matches.length > 0 ? 'Novo Sorteio' : 'Sortear / Gerar Chaves'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {matches.length === 0 ? (
        <div className="rounded-3xl bg-[#171619] border border-dashed border-[#2A282D] p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FF4D2A]/15 border border-[#FF4D2A]/30 text-[#FF4D2A] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6 shrink-0" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="font-editorial text-lg font-bold text-[#F4EFE6]">
              {readOnly ? 'Aguardando sorteio oficial das chaves' : 'Nenhuma chave gerada ainda'}
            </h3>
            <p className="text-xs text-[#8E8985]">
              {readOnly
                ? 'Assim que o organizador gerar os confrontos, a chave aparecerá automaticamente em tempo real.'
                : `Você tem ${players.length} competidores cadastrados. Execute o sorteio animado para criar confrontos e alocar as ${championship.tablesCount} mesas automaticamente.`}
            </p>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setDrawOpen(true);
              }}
              className="min-h-[46px] px-6 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 hover:brightness-110 transition"
            >
              <Shuffle className="w-4 h-4 shrink-0" />
              <span>Abrir Sorteio Animado</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* SECTION A: GROUPS / ROUND ROBIN STANDINGS & MATCH LIST */}
          {groupOrRrMatches.length > 0 && (
            <section className="space-y-5">
              {/* Prominent Editorial Banner when all Group matches are completed */}
              {canGeneratePlayoffs && !readOnly && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl bg-[#171619] border border-[#D9A773] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_0_28px_rgba(217,167,115,0.14)]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#D9A773]/15 border border-[#D9A773]/50 text-[#D9A773] flex items-center justify-center shrink-0">
                      <Trophy className="w-5 h-5 shrink-0" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                        Fase de Grupos 100% Concluída
                      </p>
                      <h3 className="font-editorial text-base font-extrabold text-[#F4EFE6]">
                        Classificados prontos para o cruzamento eliminatório (1º A × 2º B)
                      </h3>
                      <p className="text-xs text-[#8E8985] mt-0.5">
                        Os 2 melhores de cada grupo avançam automaticamente para a chave de Mata-Mata.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={generatingPlayoffs}
                    onClick={handleGeneratePlayoffs}
                    className="min-h-[46px] px-5 rounded-xl bg-[#D9A773] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 whitespace-nowrap shrink-0 transition"
                  >
                    <Trophy className="w-4 h-4 shrink-0" />
                    <span>
                      {generatingPlayoffs
                        ? 'Gerando Mata-Mata...'
                        : 'Avançar Classificados para o Mata-Mata'}
                    </span>
                  </button>
                </motion.div>
              )}

              {/* Group selector pills (only if multiple groups) */}
              {groupNames.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setActiveGroupTab('ALL');
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      activeGroupTab === 'ALL'
                        ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                        : 'bg-[#171619] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6]'
                    }`}
                  >
                    Todos os Grupos
                  </button>
                  {groupNames.map((gName) => (
                    <button
                      key={gName}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveGroupTab(gName);
                      }}
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                        activeGroupTab === gName
                          ? 'bg-[#D9A773] text-[#0D0D0F]'
                          : 'bg-[#171619] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6]'
                      }`}
                    >
                      {gName}
                    </button>
                  ))}
                </div>
              )}

              {/* Standings Table(s) */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {(groupNames.length > 0
                  ? activeGroupTab === 'ALL'
                    ? groupNames
                    : [activeGroupTab]
                  : ['Classificação Geral']
                ).map((tableTitle) => {
                  const groupFilter = groupNames.length > 0 ? tableTitle : undefined;
                  const rows = computeStandings(matches, players, groupFilter);
                  const showCutoff = championship.format === 'groups_knockout';

                  return (
                    <div
                      key={tableTitle}
                      className="bg-[#171619] border border-[#2A282D] rounded-2xl overflow-hidden min-w-0"
                    >
                      <div className="px-4 py-3 border-b border-[#2A282D] flex items-center justify-between gap-2">
                        <h3 className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
                          {tableTitle}
                        </h3>
                        {showCutoff && (
                          <span className="text-[10px] font-semibold text-[#D9A773] shrink-0">
                            Top 2 avançam
                          </span>
                        )}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[#2A282D] text-[10px] uppercase tracking-wider text-[#8E8985] score-tabular">
                              <th className="py-2.5 pl-4 pr-2 w-9">#</th>
                              <th className="py-2.5 px-2">Atleta</th>
                              <th className="py-2.5 px-2 text-right">J</th>
                              <th className="py-2.5 px-2 text-right">V</th>
                              <th className="py-2.5 px-2 text-right">D</th>
                              <th className="py-2.5 px-2 text-right">Sets</th>
                              <th className="py-2.5 px-2 text-right">Saldo</th>
                              <th className="py-2.5 pl-2 pr-4 text-right text-[#D9A773]">Pts</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#2A282D]/60 text-xs">
                            {rows.map((row, idx) => {
                              const p = playerMap.get(row.playerId);
                              const qualifies = showCutoff && idx < 2;
                              const isCutoffLine = showCutoff && idx === 1 && rows.length > 2;
                              return (
                                <tr
                                  key={row.playerId}
                                  className={`${
                                    qualifies ? 'bg-[#D9A773]/5' : ''
                                  } ${isCutoffLine ? 'border-b-2 border-b-[#D9A773]' : ''}`}
                                >
                                  <td className="py-2.5 pl-4 pr-2 score-tabular font-bold text-[#D9A773]">
                                    {idx + 1}º
                                  </td>
                                  <td className="py-2.5 px-2 font-semibold text-[#F4EFE6] max-w-[180px] truncate">
                                    {p?.name || 'Atleta'}
                                  </td>
                                  <td className="py-2.5 px-2 text-right score-tabular text-[#8E8985]">
                                    {row.played}
                                  </td>
                                  <td className="py-2.5 px-2 text-right score-tabular font-bold text-[#F4EFE6]">
                                    {row.wins}
                                  </td>
                                  <td className="py-2.5 px-2 text-right score-tabular text-[#8E8985]">
                                    {row.losses}
                                  </td>
                                  <td className="py-2.5 px-2 text-right score-tabular text-[#8E8985]">
                                    {row.setsWon}:{row.setsLost}
                                  </td>
                                  <td className="py-2.5 px-2 text-right score-tabular text-[#8E8985]">
                                    {row.pointsDiff > 0 ? `+${row.pointsDiff}` : row.pointsDiff}
                                  </td>
                                  <td className="py-2.5 pl-2 pr-4 text-right score-tabular font-extrabold text-[#D9A773]">
                                    {row.tablePoints}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Filter Bar for Group / Round Robin Matches */}
              <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8E8985] mr-1">
                  <Filter className="w-3.5 h-3.5 shrink-0" />
                  <span>Filtros:</span>
                </span>

                <select
                  aria-label="Filtrar por rodada"
                  value={filterRound}
                  onChange={(e) => setFilterRound(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs text-[#F4EFE6]"
                >
                  <option value="ALL">Todas Rodadas</option>
                  {uniqueGroupRounds.map((r) => (
                    <option key={r} value={String(r)}>
                      Rodada {r}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por mesa"
                  value={filterTable}
                  onChange={(e) => setFilterTable(e.target.value)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs text-[#F4EFE6]"
                >
                  <option value="ALL">Todas Mesas</option>
                  {tableOptions.map((t) => (
                    <option key={t} value={String(t)}>
                      Mesa {t}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por status"
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(e.target.value as 'ALL' | 'live' | 'pending' | 'finished')
                  }
                  className="min-h-[38px] px-3 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs text-[#F4EFE6]"
                >
                  <option value="ALL">Todos Status</option>
                  <option value="live">Ao Vivo</option>
                  <option value="pending">Pendentes</option>
                  <option value="finished">Finalizados</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredGroupMatches.map((m) => renderMatchCard(m))}
              </div>
            </section>
          )}

          {/* SECTION B: KNOCKOUT ELIMINATION TREE */}
          {knockoutRounds.length > 0 && (
            <section className="space-y-4">
              {groupOrRrMatches.length > 0 && (
                <div className="flex items-center gap-2 pt-2">
                  <Trophy className="w-4 h-4 text-[#D9A773] shrink-0" />
                  <h3 className="font-editorial text-base font-extrabold text-[#F4EFE6]">
                    Fase Eliminatória (Mata-Mata)
                  </h3>
                </div>
              )}

              {/* Mobile Phase Selector (<1024px) */}
              <div className="lg:hidden space-y-4">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {knockoutRounds.map((col) => {
                    const active = col.round === effectiveMobileRound;
                    const hasLive = col.items.some((m) => m.status === 'live');
                    return (
                      <button
                        key={col.round}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setSelectedMobileRound(col.round);
                        }}
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                            : 'bg-[#171619] border border-[#2A282D] text-[#8E8985]'
                        }`}
                      >
                        <span>{col.label}</span>
                        {hasLive && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              active ? 'bg-[#0D0D0F]' : 'bg-[#E11D48]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3">
                  {knockoutRounds
                    .find((r) => r.round === effectiveMobileRound)
                    ?.items.map((m) => renderMatchCard(m))}
                </div>
              </div>

              {/* Desktop Side-by-Side Bracket Columns (>=1024px) */}
              <div className="hidden lg:block overflow-x-auto pb-4">
                <div className="flex items-stretch gap-6 min-w-max">
                  {knockoutRounds.map((col, colIdx) => {
                    const isLastRound = colIdx === knockoutRounds.length - 1;
                    return (
                      <div
                        key={col.round}
                        className="w-[320px] flex flex-col shrink-0"
                      >
                        <div className="mb-3 px-3 py-2 rounded-xl bg-[#171619] border border-[#2A282D] flex items-center justify-between gap-2">
                          <span className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#F4EFE6] truncate">
                            {col.label}
                          </span>
                          <span className="score-tabular text-[11px] text-[#D9A773] shrink-0">
                            {col.items.length} {col.items.length === 1 ? 'jogo' : 'jogos'}
                          </span>
                        </div>

                        <div className="flex-1 flex flex-col justify-around gap-4">
                          {col.items.map((match) => (
                            <div key={match.id} className="relative flex items-center">
                              <div className="flex-1 min-w-0">{renderMatchCard(match, true)}</div>
                              {!isLastRound && (
                                <div
                                  aria-hidden="true"
                                  className={`w-6 h-[2px] shrink-0 ${
                                    match.status === 'finished'
                                      ? 'bg-[#D9A773]/70'
                                      : 'bg-[#2A282D]'
                                  }`}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {!readOnly && (
        <AnimatedDrawModal
          open={drawOpen}
          onClose={() => setDrawOpen(false)}
          championship={championship}
          ownerId={ownerId}
          players={players}
          hasExistingMatches={matches.length > 0}
          onConfirmMatches={handleConfirmDraw}
        />
      )}

      {/* Read-Only Match Set-by-Set Summary Modal (Spectators) */}
      <AnimatePresence>
        {summaryMatch && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSummaryMatch(null)}
            className="fixed inset-0 z-[55] bg-[#0D0D0F]/85 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl bg-[#171619] border border-[#2A282D] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9A773]">
                    Súmula Oficial · {summaryMatch.roundLabel} · Mesa{' '}
                    {String(summaryMatch.tableNumber).padStart(2, '0')}
                  </p>
                  <h3 className="font-editorial text-lg font-extrabold text-[#F4EFE6] mt-0.5 truncate">
                    Resultado Set a Set
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSummaryMatch(null)}
                  aria-label="Fechar súmula"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {(() => {
                const pA = summaryMatch.playerAId ? playerMap.get(summaryMatch.playerAId) : null;
                const pB = summaryMatch.playerBId ? playerMap.get(summaryMatch.playerBId) : null;
                const totalPtsA = summaryMatch.setsHistory.reduce((acc, s) => acc + s.scoreA, 0);
                const totalPtsB = summaryMatch.setsHistory.reduce((acc, s) => acc + s.scoreB, 0);
                const aWon = summaryMatch.winnerId === summaryMatch.playerAId;
                const bWon = summaryMatch.winnerId === summaryMatch.playerBId;

                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 bg-[#0D0D0F] border border-[#2A282D] rounded-2xl p-4">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-[#8E8985]">
                          {aWon ? 'Vencedor' : 'Atleta A'}
                        </p>
                        <p
                          className={`font-editorial text-sm font-bold truncate ${
                            aWon ? 'text-[#D9A773]' : 'text-[#F4EFE6]'
                          }`}
                        >
                          {pA?.name || 'Atleta A'}
                        </p>
                        <p className="score-tabular text-[11px] text-[#8E8985] mt-0.5">
                          {totalPtsA} pts totais
                        </p>
                      </div>

                      <div className="score-tabular text-2xl font-extrabold text-[#F4EFE6] px-2 shrink-0">
                        <span className={aWon ? 'text-[#D9A773]' : ''}>{summaryMatch.setsWonA}</span>
                        <span className="text-[#8E8985]/70 mx-1.5">×</span>
                        <span className={bWon ? 'text-[#D9A773]' : ''}>{summaryMatch.setsWonB}</span>
                      </div>

                      <div className="min-w-0 text-right">
                        <p className="text-[10px] font-bold uppercase text-[#8E8985]">
                          {bWon ? 'Vencedor' : 'Atleta B'}
                        </p>
                        <p
                          className={`font-editorial text-sm font-bold truncate ${
                            bWon ? 'text-[#D9A773]' : 'text-[#F4EFE6]'
                          }`}
                        >
                          {pB?.name || 'Atleta B'}
                        </p>
                        <p className="score-tabular text-[11px] text-[#8E8985] mt-0.5">
                          {totalPtsB} pts totais
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-[#8E8985] uppercase tracking-wider">
                        Histórico de Sets
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {summaryMatch.setsHistory.map((s) => (
                          <div
                            key={s.setNumber}
                            className="px-3 py-2.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-between score-tabular text-xs"
                          >
                            <span className="text-[#8E8985]">Set {s.setNumber}</span>
                            <span className="font-bold">
                              <span className={s.winner === 'A' ? 'text-[#FF4D2A]' : 'text-[#F4EFE6]'}>
                                {s.scoreA}
                              </span>
                              <span className="text-[#8E8985]/70 mx-1">–</span>
                              <span className={s.winner === 'B' ? 'text-[#D9A773]' : 'text-[#F4EFE6]'}>
                                {s.scoreB}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
