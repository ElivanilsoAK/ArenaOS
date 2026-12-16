import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, History, Pencil, RotateCw, Sparkles, X } from 'lucide-react';
import { ACHIEVEMENTS_CATALOG } from '../../lib/achievementsCatalog';
import { soundEngine } from '../../lib/soundEngine';
import type { AchievementDefinition } from '../../types/achievement';
import type { Player } from '../../types/player';
import { AchievementBadge } from '../achievements/AchievementBadge';
import { PlayerCard } from './PlayerCard';

interface PlayerDetailModalProps {
  player: Player | null;
  onClose: () => void;
  onEdit?: (player: Player) => void;
  onGrantAchievement?: (player: Player, achievement: AchievementDefinition) => void;
  readOnly?: boolean;
}

export function PlayerDetailModal({
  player,
  onClose,
  onEdit,
  onGrantAchievement,
  readOnly = false,
}: PlayerDetailModalProps) {
  const [showBackCard, setShowBackCard] = useState(false);

  const totalMatches = player ? player.stats.wins + player.stats.losses : 0;
  const winRate =
    player && totalMatches > 0 ? Math.round((player.stats.wins / totalMatches) * 100) : 0;
  const pointsDiff = player ? player.stats.pointsFor - player.stats.pointsAgainst : 0;

  return (
    <AnimatePresence>
      {player && (
        <div
          className="fixed inset-0 z-[50] flex items-end md:items-center justify-center p-0 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="player-detail-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full md:max-w-4xl bg-[#171619] border border-[#2A282D] rounded-t-3xl md:rounded-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="md:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[#2A282D]" />
            </div>

            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0 flex-1">
                <p className="score-tabular text-xs font-semibold text-[#D9A773]">
                  CABEÇA DE CHAVE #{String(player.seed).padStart(2, '0')} · FICHA DO ATLETA
                </p>
                <h2
                  id="player-detail-title"
                  className="font-editorial text-lg sm:text-xl font-extrabold text-[#F4EFE6] truncate"
                >
                  {player.name}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!readOnly && onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      onEdit(player);
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#F4EFE6] hover:border-[#D9A773] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                    <span className="hidden sm:inline">Editar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar ficha do atleta"
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 pb-safe">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                {/* Left Column: Highlighted 3D Card with Front/Back Flip */}
                <div className="md:col-span-5 space-y-3 min-w-0">
                  <div className="max-w-[300px] mx-auto w-full">
                    {!showBackCard ? (
                      <PlayerCard player={player} readOnly />
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, rotateY: -12 }}
                        animate={{ opacity: 1, rotateY: 0 }}
                        transition={{ duration: 0.25 }}
                        className="rounded-2xl border border-[#D9A773]/60 bg-[#0D0D0F] p-5 space-y-4 min-h-[380px] flex flex-col justify-between"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="score-tabular text-[11px] text-[#D9A773]">
                            VERSO DO CARD · ARENA OS
                          </p>
                          <h3 className="font-editorial text-lg font-bold text-[#F4EFE6] break-words">
                            {player.name}
                          </h3>
                          {player.nickname && (
                            <p className="text-xs text-[#FF4D2A] break-words">
                              &ldquo;{player.nickname}&rdquo;
                            </p>
                          )}
                          <p className="text-xs text-[#8E8985] break-words">
                            {player.clubOrTeam || 'Independente'}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div className="p-3 rounded-xl bg-[#171619] border border-[#2A282D]">
                            <span className="text-[#8E8985] block">Taxa Vitória</span>
                            <span className="score-tabular text-base font-bold text-[#F4EFE6]">
                              {winRate}%
                            </span>
                          </div>
                          <div className="p-3 rounded-xl bg-[#171619] border border-[#2A282D]">
                            <span className="text-[#8E8985] block">Melhor Seq.</span>
                            <span className="score-tabular text-base font-bold text-[#D9A773]">
                              {player.stats.bestStreak}
                            </span>
                          </div>
                          <div className="p-3 rounded-xl bg-[#171619] border border-[#2A282D]">
                            <span className="text-[#8E8985] block">Pontos Pró</span>
                            <span className="score-tabular text-base font-bold text-[#F4EFE6]">
                              {player.stats.pointsFor}
                            </span>
                          </div>
                          <div className="p-3 rounded-xl bg-[#171619] border border-[#2A282D]">
                            <span className="text-[#8E8985] block">Saldo Pontos</span>
                            <span
                              className={`score-tabular text-base font-bold ${
                                pointsDiff >= 0 ? 'text-[#FF4D2A]' : 'text-[#8E8985]'
                              }`}
                            >
                              {pointsDiff >= 0 ? `+${pointsDiff}` : pointsDiff}
                            </span>
                          </div>
                        </div>

                        <p className="score-tabular text-[10px] text-[#8E8985]/70">
                          ARENA OS · FICHA OFICIAL
                        </p>
                      </motion.div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setShowBackCard((v) => !v);
                    }}
                    className="w-full max-w-[300px] mx-auto min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#F4EFE6] hover:border-[#D9A773] flex items-center justify-center gap-2 transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                    <span>{showBackCard ? 'Ver Frente do Card' : 'Girar Card (Verso)'}</span>
                  </button>
                </div>

                {/* Right Column: Stats, Achievements Vitrine & Match History */}
                <div className="md:col-span-7 space-y-6 min-w-0">
                  {/* Detailed Stats Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      ['Partidas', String(totalMatches)],
                      ['Vitórias', `${player.stats.wins} (${winRate}%)`],
                      ['Sets', `${player.stats.setsWon}–${player.stats.setsLost}`],
                      ['Sequência', `${player.stats.currentStreak} atual`],
                    ].map(([label, val]) => (
                      <div
                        key={label}
                        className="p-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] min-w-0"
                      >
                        <p className="text-[11px] text-[#8E8985] truncate">{label}</p>
                        <p className="score-tabular text-sm sm:text-base font-bold text-[#F4EFE6] mt-0.5 truncate">
                          {val}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Achievements Showcase */}
                  <div className="space-y-3 min-w-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <h3 className="font-editorial text-sm font-bold text-[#F4EFE6] inline-flex items-center gap-2 truncate">
                        <Award className="w-4 h-4 text-[#D9A773] shrink-0" />
                        <span>Vitrine de Conquistas Colecionáveis</span>
                      </h3>
                      <span className="score-tabular text-xs text-[#D9A773] whitespace-nowrap shrink-0">
                        {player.unlockedAchievements.length}/{ACHIEVEMENTS_CATALOG.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ACHIEVEMENTS_CATALOG.map((ach) => {
                        const unlocked = player.unlockedAchievements.find(
                          (u) => u.achievementId === ach.id
                        );
                        return (
                          <div key={ach.id} className="space-y-1.5 min-w-0">
                            <AchievementBadge
                              achievement={ach}
                              unlockedRecord={unlocked}
                              compact
                              onClick={() => {
                                if (!unlocked && !readOnly && onGrantAchievement) {
                                  onGrantAchievement(player, ach);
                                }
                              }}
                            />
                            {!unlocked && !readOnly && onGrantAchievement && (
                              <button
                                type="button"
                                onClick={() => onGrantAchievement(player, ach)}
                                className="w-full min-h-[44px] px-3 rounded-lg bg-[#0D0D0F] border border-[#2A282D] hover:border-[#D9A773] text-[11px] font-semibold text-[#8E8985] hover:text-[#D9A773] inline-flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Sparkles className="w-3 h-3 shrink-0" />
                                <span>Conceder Selo Manualmente</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Match History Placeholder Ready for Sprint 2 */}
                  <div className="p-4 rounded-2xl bg-[#0D0D0F] border border-[#2A282D] space-y-2">
                    <p className="text-xs font-semibold text-[#8E8985] inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#FF4D2A] shrink-0" />
                      <span>Histórico de Partidas</span>
                    </p>
                    <p className="text-xs text-[#8E8985]/70">
                      As partidas disputadas por {player.name} neste campeonato aparecerão aqui
                      automaticamente assim que as chaves forem geradas.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
