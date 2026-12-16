import React from 'react';
import { Crown, Flame, Lock, Shield, Swords, Trophy, Zap } from 'lucide-react';
import { RARITY_THEMES } from '../../lib/achievementsCatalog';
import type {
  AchievementDefinition,
  AchievementIconName,
  UnlockedAchievementRecord,
} from '../../types/achievement';

export function AchievementIcon({
  name,
  className = 'w-4 h-4',
}: {
  name: AchievementIconName;
  className?: string;
}) {
  const cls = `${className} shrink-0`;
  switch (name) {
    case 'shield':
      return <Shield className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'swords':
      return <Swords className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'trophy':
    default:
      return <Trophy className={cls} />;
  }
}

interface AchievementBadgeProps {
  achievement: AchievementDefinition;
  unlockedRecord?: UnlockedAchievementRecord;
  onClick?: () => void;
  compact?: boolean;
}

export function AchievementBadge({
  achievement,
  unlockedRecord,
  onClick,
  compact = false,
}: AchievementBadgeProps) {
  const isUnlocked = Boolean(unlockedRecord);
  const theme = RARITY_THEMES[achievement.rarity];

  if (!isUnlocked) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full text-left rounded-2xl border border-[#2A282D] bg-[#171619]/75 ${
          compact ? 'p-3' : 'p-4'
        } flex items-start gap-3 transition-colors hover:border-[#8E8985]/60 min-w-0 overflow-hidden`}
      >
        <div className="w-10 h-10 rounded-xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-center text-[#8E8985]/70 shrink-0">
          <Lock className="w-4 h-4 shrink-0" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="font-editorial text-sm font-bold text-[#8E8985] truncate">
              {achievement.title}
            </span>
            <span className="text-[11px] font-medium text-[#8E8985]/70 whitespace-nowrap shrink-0">
              {theme.label}
            </span>
          </div>
          <p className="text-xs text-[#8E8985]/70 line-clamp-2 break-words">
            {achievement.criteria}
          </p>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ boxShadow: theme.glowStyle }}
      className={`w-full text-left rounded-2xl border ${theme.borderClass} ${theme.bgClass} ${
        theme.isMetallicAnimated ? 'legendary-sheen ring-1 ring-inset ring-[#D9A773]/40' : ''
      } ${compact ? 'p-3' : 'p-4'} flex items-start gap-3 transition-transform active:scale-[0.99] min-w-0 overflow-hidden`}
    >
      <div
        className={`w-10 h-10 rounded-xl bg-[#0D0D0F] border ${theme.borderClass} flex items-center justify-center shrink-0 ${theme.textClass}`}
      >
        <AchievementIcon name={achievement.iconName} className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
            {achievement.title}
          </span>
          <span className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${theme.textClass}`}>
            {theme.label}
          </span>
        </div>
        <p className="text-xs text-[#8E8985] line-clamp-2 break-words">
          {achievement.criteria}
        </p>
      </div>
    </button>
  );
}

/** Compact icon emblem for the horizontal strip inside PlayerCard (max 4 + "+N") */
export function AchievementMiniEmblem({
  achievement,
}: {
  achievement: AchievementDefinition;
}) {
  const theme = RARITY_THEMES[achievement.rarity];
  return (
    <span
      title={`${achievement.title} (${theme.label}) — ${achievement.criteria}`}
      className={`w-6 h-6 rounded-lg bg-[#0D0D0F]/90 border ${theme.borderClass} ${theme.textClass} inline-flex items-center justify-center shrink-0 ${
        theme.isMetallicAnimated ? 'legendary-sheen' : ''
      }`}
    >
      <AchievementIcon name={achievement.iconName} className="w-3.5 h-3.5" />
    </span>
  );
}
