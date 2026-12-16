import React, { useMemo, useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import { getAchievementById } from '../../lib/achievementsCatalog';
import { getPlayerInitials, MONOGRAM_STYLE_CONFIG } from '../../lib/imageProcessor';
import type { Player } from '../../types/player';
import { AchievementMiniEmblem } from '../achievements/AchievementBadge';

interface PlayerCardProps {
  player: Player;
  onSelect?: (player: Player) => void;
  onEdit?: (player: Player) => void;
  onDelete?: (player: Player) => void;
  onMoveSeed?: (player: Player, direction: 'up' | 'down') => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  justForged?: boolean;
  compactPreview?: boolean;
  readOnly?: boolean;
}

export function PlayerCard({
  player,
  onSelect,
  onEdit,
  onDelete,
  onMoveSeed,
  canMoveUp = false,
  canMoveDown = false,
  justForged = false,
  compactPreview = false,
  readOnly = false,
}: PlayerCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Desktop 3D Tilt with Framer Motion Springs
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const sheenX = useMotionValue(50);
  const sheenY = useMotionValue(50);
  const sheenOpacity = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24, mass: 0.6 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24, mass: 0.6 });
  const smoothSheenOpacity = useSpring(sheenOpacity, { stiffness: 220, damping: 26 });

  const sheenBackground = useMotionTemplate`radial-gradient(circle at ${sheenX}% ${sheenY}%, rgba(217, 167, 115, 0.28) 0%, rgba(255, 77, 42, 0.14) 36%, transparent 72%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (compactPreview || !cardRef.current) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(pointer: fine)').matches) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rawRotateY.set((px - 0.5) * 14);
    rawRotateX.set((0.5 - py) * 14);
    sheenX.set(px * 100);
    sheenY.set(py * 100);
    sheenOpacity.set(1);
  };

  const handleMouseLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    sheenOpacity.set(0);
  };

  const styleCfg = MONOGRAM_STYLE_CONFIG[player.monogramStyle] || MONOGRAM_STYLE_CONFIG.vermilion;
  const totalMatches = player.stats.wins + player.stats.losses;
  const winRate =
    totalMatches > 0 ? `${Math.round((player.stats.wins / totalMatches) * 100)}%` : 'NOVO';

  const resolvedAchievements = useMemo(
    () =>
      player.unlockedAchievements
        .map((u) => getAchievementById(u.achievementId))
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [player.unlockedAchievements]
  );

  const visibleAchievements = resolvedAchievements.slice(0, 4);
  const extraAchievementsCount = Math.max(0, resolvedAchievements.length - 4);
  const showPhoto = Boolean(player.photoDataUrl) && !imgFailed;
  const initials = getPlayerInitials(player.name);

  return (
    <motion.div
      layout={!compactPreview}
      initial={justForged ? { opacity: 0, scale: 0.92, y: 14 } : false}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      style={{ perspective: 950 }}
      className="min-w-0"
    >
      <motion.article
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileTap={compactPreview ? undefined : { scale: 0.985 }}
        style={
          compactPreview
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: 'preserve-3d',
              }
        }
        onClick={() => onSelect?.(player)}
        role={onSelect ? 'button' : undefined}
        tabIndex={onSelect ? 0 : undefined}
        onKeyDown={(e) => {
          if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelect(player);
          }
        }}
        className={`group relative rounded-2xl border border-[#2A282D] bg-[#171619] overflow-hidden flex flex-col justify-between transition-colors hover:border-[#D9A773]/70 select-none min-w-0 ${
          onSelect ? 'cursor-pointer' : ''
        } ${justForged ? 'card-forge-flash' : ''}`}
      >
        {/* Dynamic Metallic Foil Sheen Overlay */}
        {!compactPreview && (
          <motion.div
            aria-hidden="true"
            style={{
              background: sheenBackground,
              opacity: smoothSheenOpacity,
            }}
            className="pointer-events-none absolute inset-0 z-20 transition-opacity"
          />
        )}

        {/* Portrait & Layered Muse Stage */}
        <div className="relative aspect-[4/4.3] w-full bg-[#0D0D0F] overflow-hidden">
          {/* Background Geometric Diagonal Accent + Seed Index Layer */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 bg-gradient-to-br ${styleCfg.gradientClass}`}
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 240 260"
            className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
            preserveAspectRatio="none"
          >
            <line x1="0" y1="220" x2="240" y2="55" stroke={styleCfg.accentHex} strokeWidth="1" />
            <line x1="0" y1="245" x2="240" y2="80" stroke="#2A282D" strokeWidth="1" />
          </svg>

          {showPhoto ? (
            <img
              src={player.photoDataUrl}
              alt={player.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="relative z-[2] w-full h-full object-cover object-top contrast-[1.06] transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            /* Editorial Typographic Monogram Portrait Fallback */
            <div className="relative z-[2] w-full h-full flex flex-col items-center justify-center p-6">
              <div
                className={`w-28 h-28 rounded-full border ${styleCfg.borderAccent} bg-[#0D0D0F]/70 flex items-center justify-center shadow-2xl`}
              >
                <span
                  className="font-editorial text-4xl font-extrabold tracking-tight"
                  style={{ color: styleCfg.accentHex }}
                >
                  {initials}
                </span>
              </div>
              <span className="mt-3 score-tabular text-[10px] tracking-[0.22em] text-[#8E8985]">
                ARENA EDITION
              </span>
            </div>
          )}

          {/* Editorial Bottom Scrim guaranteeing >= 4.5:1 contrast */}
          <div className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-[#171619] via-[#171619]/30 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-16 z-[3] bg-gradient-to-b from-[#0D0D0F]/80 to-transparent" />

          {/* Header Strip: #SEED left, WR% right */}
          <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 min-w-0">
            <span className="score-tabular text-xs font-bold text-[#F4EFE6] bg-[#0D0D0F]/85 backdrop-blur-sm border border-[#2A282D] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
              #{String(player.seed).padStart(2, '0')}
            </span>
            <span
              className="score-tabular text-[11px] font-bold bg-[#0D0D0F]/85 backdrop-blur-sm border border-[#2A282D] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0"
              style={{ color: totalMatches > 0 ? '#D9A773' : '#8E8985' }}
            >
              {totalMatches > 0 ? `WR ${winRate}` : 'ESTREIA'}
            </span>
          </div>

          {/* Streak Accent Indicator on Portrait Base */}
          {player.stats.currentStreak >= 3 && (
            <div className="absolute bottom-2.5 left-3 z-10">
              <span className="score-tabular text-[10px] font-bold text-[#FF4D2A] bg-[#0D0D0F]/90 border border-[#FF4D2A]/40 px-2 py-0.5 rounded whitespace-nowrap">
                {player.stats.currentStreak} VITÓRIAS SEGUIDAS
              </span>
            </div>
          )}
        </div>

        {/* Overflow-Proof Editorial Footer */}
        <div className="relative z-10 p-4 pt-3 space-y-3 min-w-0 overflow-hidden bg-[#171619]">
          <div className="min-w-0 space-y-0.5">
            <h3
              title={player.name}
              className="font-editorial text-sm sm:text-base font-extrabold text-[#F4EFE6] truncate"
            >
              {player.name}
            </h3>
            <p
              title={player.nickname || player.clubOrTeam}
              className="text-xs font-medium text-[#D9A773] truncate"
            >
              {player.nickname || 'Atleta Oficial'}
            </p>
            <p
              title={player.clubOrTeam}
              className="text-[11px] text-[#8E8985] truncate"
            >
              {player.clubOrTeam || 'Independente'}
            </p>
          </div>

          {/* Mini Stats Row */}
          <div className="flex items-center justify-between gap-2 text-[11px] score-tabular text-[#8E8985] pt-2 border-t border-[#2A282D] min-w-0">
            <span className="truncate">
              <strong className="text-[#F4EFE6]">{player.stats.wins}</strong>V ·{' '}
              <strong className="text-[#F4EFE6]">{player.stats.losses}</strong>D ·{' '}
              {player.stats.setsWon}–{player.stats.setsLost} SETS
            </span>
          </div>

          {/* Achievements Strip (max 4 + "+N") + Quick Admin Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 pt-0.5">
            <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
              {visibleAchievements.length === 0 ? (
                <span className="text-[11px] text-[#8E8985]/70 truncate">Sem selos ainda</span>
              ) : (
                <>
                  {visibleAchievements.map((ach) => (
                    <AchievementMiniEmblem key={ach.id} achievement={ach} />
                  ))}
                  {extraAchievementsCount > 0 && (
                    <span className="score-tabular text-[11px] font-bold text-[#D9A773] bg-[#0D0D0F] border border-[#D9A773]/40 px-1.5 py-0.5 rounded-md shrink-0">
                      +{extraAchievementsCount}
                    </span>
                  )}
                </>
              )}
            </div>

            {!readOnly && !compactPreview && (onEdit || onDelete || onMoveSeed) && (
              <div
                className="flex items-center gap-1.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                {onMoveSeed && (
                  <>
                    <button
                      type="button"
                      disabled={!canMoveUp}
                      onClick={() => onMoveSeed(player, 'up')}
                      aria-label={`Subir cabeça de chave de ${player.name}`}
                      title="Subir cabeça de chave"
                      className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] hover:border-[#8E8985]/60 disabled:opacity-30 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <ArrowUp className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      disabled={!canMoveDown}
                      onClick={() => onMoveSeed(player, 'down')}
                      aria-label={`Descer cabeça de chave de ${player.name}`}
                      title="Descer cabeça de chave"
                      className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] hover:border-[#8E8985]/60 disabled:opacity-30 flex items-center justify-center shrink-0 transition-colors"
                    >
                      <ArrowDown className="w-4 h-4 shrink-0" />
                    </button>
                  </>
                )}
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(player)}
                    aria-label={`Editar ${player.name}`}
                    title="Editar atleta"
                    className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#D9A773] hover:border-[#D9A773]/60 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Pencil className="w-4 h-4 shrink-0" />
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(player)}
                    aria-label={`Excluir ${player.name}`}
                    title="Excluir atleta"
                    className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#E11D48] hover:border-[#E11D48]/60 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.article>
    </motion.div>
  );
}
