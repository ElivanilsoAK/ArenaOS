export type AchievementRarity = 'comum' | 'raro' | 'epico' | 'lendario';

export type AchievementIconName =
  | 'shield'
  | 'flame'
  | 'zap'
  | 'swords'
  | 'crown'
  | 'trophy';

export interface AchievementDefinition {
  id: string;
  code: string;
  title: string;
  description: string;
  criteria: string;
  rarity: AchievementRarity;
  iconName: AchievementIconName;
  sportId: string;
}

export interface UnlockedAchievementRecord {
  achievementId: string;
  unlockedAt: string;
  matchId?: string;
}
