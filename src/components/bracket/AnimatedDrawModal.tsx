import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Dices,
  Loader2,
  ShieldCheck,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import { generateChampionshipMatches } from '../../lib/bracketGenerator';
import { FORMAT_OPTIONS, getSportPreset } from '../../data/sportPresets';
import { soundEngine } from '../../lib/soundEngine';
import type { Championship } from '../../types/arena';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';

interface AnimatedDrawModalProps {
  open: boolean;
  onClose: () => void;
  championship: Championship;
  ownerId: string;
  players: Player[];
  hasExistingMatches: boolean;
  onConfirmMatches: (matches: Match[]) => Promise<void>;
}

function fisherYatesShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function AnimatedDrawModal({
  open,
  onClose,
  championship,
  ownerId,
  players,
  hasExistingMatches,
  onConfirmMatches,
}: AnimatedDrawModalProps) {
  const [drawMode, setDrawMode] = useState<'seeded' | 'random'>('seeded');
  const [orderedPlayers, setOrderedPlayers] = useState<Player[]>([]);
  const [isShuffling, setIsShuffling] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [swapSelectionId, setSwapSelectionId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const shuffleIntervalRef = useRef<number | null>(null);
  const shuffleTimeoutRef = useRef<number | null>(null);

  const sortedBySeed = useMemo(
    () => [...players].sort((a, b) => a.seed - b.seed),
    [players]
  );

  useEffect(() => {
    if (open) {
      setOrderedPlayers(sortedBySeed);
      setHasDrawn(false);
      setIsShuffling(false);
      setSwapSelectionId(null);
      setSaving(false);
    }
    return () => {
      if (shuffleIntervalRef.current) window.clearInterval(shuffleIntervalRef.current);
      if (shuffleTimeoutRef.current) window.clearTimeout(shuffleTimeoutRef.current);
    };
  }, [open, sortedBySeed]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  const previewMatches = useMemo(() => {
    if (orderedPlayers.length < 2) return [];
    return generateChampionshipMatches({
      championshipId: championship.id,
      ownerId,
      format: championship.format,
      orderedPlayers,
      tablesCount: championship.tablesCount,
    });
  }, [championship.id, championship.format, championship.tablesCount, ownerId, orderedPlayers]);

  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const previewRound1 = useMemo(() => {
    if (championship.format === 'knockout' || championship.format === 'single_elimination') {
      return previewMatches.filter((m) => m.round === 1);
    }
    return previewMatches.slice(0, 12);
  }, [championship.format, previewMatches]);

  const runAnimatedDraw = () => {
    if (players.length < 2 || isShuffling) return;
    setIsShuffling(true);
    setSwapSelectionId(null);
    soundEngine.playClick();

    // 1.8s kinetic card shuffle with subtle audio ticks
    if (shuffleIntervalRef.current) window.clearInterval(shuffleIntervalRef.current);
    if (shuffleTimeoutRef.current) window.clearTimeout(shuffleTimeoutRef.current);

    shuffleIntervalRef.current = window.setInterval(() => {
      setOrderedPlayers((prev) => fisherYatesShuffle(prev));
      soundEngine.playClick();
    }, 150);

    shuffleTimeoutRef.current = window.setTimeout(() => {
      if (shuffleIntervalRef.current) {
        window.clearInterval(shuffleIntervalRef.current);
        shuffleIntervalRef.current = null;
      }

      if (drawMode === 'seeded') {
        // Respect top seeds (top 2 or top 4 protected), shuffle remaining brackets fairly
        const protectedCount = sortedBySeed.length >= 8 ? 4 : 2;
        const protectedSeeds = sortedBySeed.slice(0, protectedCount);
        const restShuffled = fisherYatesShuffle(sortedBySeed.slice(protectedCount));
        setOrderedPlayers([...protectedSeeds, ...restShuffled]);
      } else {
        setOrderedPlayers(fisherYatesShuffle(sortedBySeed));
      }

      setIsShuffling(false);
      setHasDrawn(true);
      soundEngine.playVictoryChord();
    }, 1800);
  };

  const handlePlayerSlotClick = (playerId: string | null) => {
    if (!playerId || isShuffling) return;
    soundEngine.playClick();

    if (!swapSelectionId) {
      setSwapSelectionId(playerId);
      return;
    }
    if (swapSelectionId === playerId) {
      setSwapSelectionId(null);
      return;
    }

    setOrderedPlayers((prev) => {
      const idxA = prev.findIndex((p) => p.id === swapSelectionId);
      const idxB = prev.findIndex((p) => p.id === playerId);
      if (idxA === -1 || idxB === -1) return prev;
      const next = [...prev];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return next;
    });
    setSwapSelectionId(null);
  };

  const handleConfirm = async () => {
    if (previewMatches.length === 0 || saving || isShuffling) return;
    setSaving(true);
    soundEngine.playClick();
    try {
      await onConfirmMatches(previewMatches);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const sport = useMemo(() => getSportPreset(championship.sportId), [championship.sportId]);
  const formatLabel =
    FORMAT_OPTIONS.find((f) => f.id === championship.format)?.label || 'Mata-Mata';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="animated-draw-title"
          className="fixed inset-0 z-[50] bg-[#0D0D0F]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-[#171619] border border-[#2A282D] rounded-3xl overflow-hidden shadow-2xl my-auto flex flex-col max-h-[92vh]"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-[#2A282D] flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FF4D2A]">
                  Sorteio Oficial · {formatLabel}
                </p>
                <h2
                  id="animated-draw-title"
                  className="font-editorial text-lg sm:text-xl font-extrabold text-[#F4EFE6] truncate"
                >
                  Gerador Animado de Confrontos
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar modal de sorteio"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {players.length < 2 ? (
                <div className="rounded-2xl bg-[#0D0D0F] border border-[#2A282D] p-8 text-center space-y-2">
                  <p className="font-editorial text-base font-bold text-[#F4EFE6]">
                    Cadastre pelo menos 2 competidores
                  </p>
                  <p className="text-xs text-[#8E8985]">
                    Vá até a aba Competidores para adicionar atletas antes de sortear a chave.
                  </p>
                </div>
              ) : (
                <>
                  {hasExistingMatches && (
                    <div className="rounded-2xl bg-[#E11D48]/10 border border-[#E11D48]/40 px-4 py-3 flex items-start gap-3">
                      <AlertTriangle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                      <p className="text-xs text-[#F4EFE6]">
                        Já existe uma chave ativa neste campeonato. Confirmar um novo sorteio
                        substituirá todas as partidas anteriores.
                      </p>
                    </div>
                  )}

                  {/* Draw Mode Toggle + Shuffle Trigger */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#0D0D0F] border border-[#2A282D] rounded-2xl p-3.5">
                    <div className="grid grid-cols-2 gap-1.5 flex-1 min-w-0">
                      <button
                        type="button"
                        disabled={isShuffling}
                        onClick={() => {
                          soundEngine.playClick();
                          setDrawMode('seeded');
                          setOrderedPlayers(sortedBySeed);
                        }}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                          drawMode === 'seeded'
                            ? 'bg-[#D9A773] text-[#0D0D0F]'
                            : 'bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6]'
                        }`}
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span className="truncate">Respeitar Cabeças de Chave</span>
                      </button>

                      <button
                        type="button"
                        disabled={isShuffling}
                        onClick={() => {
                          soundEngine.playClick();
                          setDrawMode('random');
                        }}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                          drawMode === 'random'
                            ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                            : 'bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6]'
                        }`}
                      >
                        <Dices className="w-4 h-4 shrink-0" />
                        <span className="truncate">Aleatório Completo</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isShuffling}
                      onClick={runAnimatedDraw}
                      className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs font-extrabold tracking-wide inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 whitespace-nowrap shrink-0 transition"
                    >
                      {isShuffling ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Shuffle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{isShuffling ? 'Embaralhando...' : 'Sortear Confrontos'}</span>
                    </button>
                  </div>

                  {/* Manual Swap Helper Hint */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8E8985]">
                    <span className="inline-flex items-center gap-1.5">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                      <span>
                        {swapSelectionId
                          ? 'Selecione o segundo atleta para trocar de posição.'
                          : 'Ajuste manual: toque em dois atletas para trocar seus lugares antes de confirmar.'}
                      </span>
                    </span>
                    <span className="score-tabular text-[#D9A773] font-semibold">
                      {previewMatches.length} partidas · {championship.tablesCount}{' '}
                      {championship.tablesCount === 1
                        ? sport.ui.venueUnitLabel.toLowerCase()
                        : sport.ui.venueUnitPlural.toLowerCase()}
                    </span>
                  </div>

                  {/* Pairings Preview Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {previewRound1.map((match) => {
                      const pA = match.playerAId ? playerMap.get(match.playerAId) : null;
                      const pB = match.playerBId ? playerMap.get(match.playerBId) : null;

                      return (
                        <motion.div
                          key={`${match.round}-${match.matchNumber}`}
                          layout
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className={`rounded-2xl bg-[#0D0D0F] border p-3.5 space-y-2.5 min-w-0 ${
                            isShuffling
                              ? 'border-[#FF4D2A]/50'
                              : hasDrawn
                                ? 'border-[#D9A773]/40'
                                : 'border-[#2A282D]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[#8E8985] font-medium truncate">
                              {match.roundLabel} · Jogo #{match.matchNumber}
                            </span>
                            <span className="score-tabular font-semibold text-[#D9A773] shrink-0">
                              {match.isBye
                                ? 'AVANÇO DIRETO'
                                : `${sport.ui.venueUnitLabel} ${String(match.tableNumber).padStart(2, '0')}`}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {[
                              { slot: 'A', player: pA },
                              { slot: 'B', player: pB },
                            ].map(({ slot, player }) => {
                              const isSelected = Boolean(player && swapSelectionId === player.id);
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  disabled={!player || isShuffling}
                                  onClick={() => handlePlayerSlotClick(player?.id ?? null)}
                                  className={`w-full min-h-[44px] px-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all min-w-0 ${
                                    isSelected
                                      ? 'bg-[#FF4D2A]/15 border-[#FF4D2A] text-[#F4EFE6]'
                                      : player
                                        ? 'bg-[#171619] border-[#2A282D] hover:border-[#D9A773] text-[#F4EFE6]'
                                        : 'bg-[#171619]/40 border-[#2A282D]/60 text-[#8E8985]/70 cursor-default'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <span className="score-tabular text-[11px] font-bold text-[#D9A773] w-7 shrink-0">
                                      {player ? `#${player.seed}` : '—'}
                                    </span>
                                    <span className="text-xs sm:text-sm font-semibold truncate">
                                      {player
                                        ? player.name
                                        : 'Avanço Direto · Passa direto para a próxima fase'}
                                    </span>
                                  </div>
                                  {isSelected && (
                                    <span className="text-[10px] font-bold uppercase text-[#FF4D2A] shrink-0">
                                      Trocar
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>

                  {previewMatches.length > previewRound1.length && (
                    <p className="text-[11px] text-[#8E8985] text-center score-tabular">
                      + {previewMatches.length - previewRound1.length} confrontos subsequentes serão
                      criados automaticamente.
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-4 border-t border-[#2A282D] bg-[#0D0D0F]/70 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 shrink-0 pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#171619] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] transition-colors"
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={players.length < 2 || isShuffling || saving}
                onClick={handleConfirm}
                className="min-h-[46px] px-6 rounded-xl bg-[#D9A773] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 transition"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : hasDrawn ? (
                  <Sparkles className="w-4 h-4 shrink-0" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" />
                )}
                <span>{saving ? 'Salvando Chave...' : 'Confirmar e Gerar Chave'}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
