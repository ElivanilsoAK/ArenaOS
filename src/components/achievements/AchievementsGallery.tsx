import React from 'react';
import { Award, Sparkles } from 'lucide-react';
import {
  ACHIEVEMENTS_CATALOG,
  getAchievementsBySport,
  RARITY_THEMES,
} from '../../lib/achievementsCatalog';
import type { AchievementDefinition } from '../../types/achievement';
import type { Player } from '../../types/player';
import { AchievementIcon } from './AchievementBadge';

interface AchievementsGalleryProps {
  players: Player[];
  sportId?: string;
  onSelectPlayer?: (player: Player) => void;
  onTriggerTestUnlock?: (achievement: AchievementDefinition) => void;
}

export function AchievementsGallery({
  players,
  sportId,
  onSelectPlayer,
  onTriggerTestUnlock,
}: AchievementsGalleryProps) {
  const catalog = sportId ? getAchievementsBySport(sportId) : ACHIEVEMENTS_CATALOG;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#171619] border border-[#2A282D] rounded-2xl p-5 min-w-0">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold text-[#D9A773] inline-flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span>Galeria de Conquistas Colecionáveis</span>
          </p>
          <h2 className="font-editorial text-lg font-bold text-[#F4EFE6] truncate">
            Hall de Honra da Arena ({catalog.length} Selos)
          </h2>
        </div>

        {onTriggerTestUnlock && (
          <button
            type="button"
            onClick={() => onTriggerTestUnlock(catalog[0] ?? ACHIEVEMENTS_CATALOG[0])}
            className="min-h-[44px] px-4 rounded-xl border border-[#D9A773]/60 bg-[#0D0D0F] text-xs font-semibold text-[#D9A773] hover:bg-[#D9A773] hover:text-[#0D0D0F] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Testar Desbloqueio (Lendário)</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {catalog.map((ach) => {
          const theme = RARITY_THEMES[ach.rarity];
          const holders = players.filter((p) =>
            p.unlockedAchievements.some((u) => u.achievementId === ach.id)
          );

          return (
            <article
              key={ach.id}
              style={{ boxShadow: holders.length > 0 ? theme.glowStyle : 'none' }}
              className={`rounded-2xl border ${
                holders.length > 0 ? theme.borderClass : 'border-[#2A282D]'
              } bg-[#171619] p-5 flex flex-col justify-between gap-4 min-w-0 overflow-hidden ${
                holders.length > 0 && theme.isMetallicAnimated ? 'legendary-sheen' : ''
              }`}
            >
              <div className="space-y-3 min-w-0">
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl bg-[#0D0D0F] border ${theme.borderClass} ${theme.textClass} flex items-center justify-center shrink-0`}
                  >
                    <AchievementIcon name={ach.iconName} className="w-5 h-5" />
                  </div>
                  <div className="text-right min-w-0">
                    <span className={`text-xs font-semibold block ${theme.textClass}`}>
                      {theme.label}
                    </span>
                    <span className="score-tabular text-[11px] text-[#8E8985]">
                      {holders.length} {holders.length === 1 ? 'atleta' : 'atletas'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <h3 className="font-editorial text-base font-bold text-[#F4EFE6] truncate">
                    {ach.title}
                  </h3>
                  <p className="text-xs text-[#8E8985] leading-relaxed">{ach.description}</p>
                  <p className="text-[11px] text-[#D9A773] pt-1 break-words">
                    Critério: {ach.criteria}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#2A282D] min-w-0">
                {holders.length === 0 ? (
                  <p className="text-xs text-[#8E8985]/70">
                    Ainda não desbloqueada neste campeonato.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 min-w-0">
                    {holders.slice(0, 4).map((holder) => (
                      <button
                        key={holder.id}
                        type="button"
                        onClick={() => onSelectPlayer?.(holder)}
                        className="max-w-full min-h-[44px] px-3 py-1.5 rounded-lg bg-[#0D0D0F] border border-[#2A282D] hover:border-[#D9A773] text-xs text-[#F4EFE6] transition-colors truncate"
                      >
                        <span className="score-tabular text-[#D9A773] mr-1">
                          #{String(holder.seed).padStart(2, '0')}
                        </span>
                        {holder.name}
                      </button>
                    ))}
                    {holders.length > 4 && (
                      <span className="score-tabular text-xs text-[#8E8985] px-2 py-1">
                        +{holders.length - 4}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
