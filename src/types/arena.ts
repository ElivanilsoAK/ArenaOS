import type { Timestamp } from 'firebase/firestore';
export type {
  AchievementDefinition,
  AchievementIconName,
  AchievementRarity,
  UnlockedAchievementRecord,
} from './achievement';
export type { MonogramStyle, Player, PlayerFormInput, PlayerStats } from './player';
export type {
  Match,
  MatchEventSnapshot,
  MatchSide,
  MatchStage,
  MatchStatus,
  MomentumStreak,
  SetScore,
} from './match';

export type ConnectionStatus = 'online' | 'syncing' | 'reconnecting';

export type ChampionshipFormat =
  | 'knockout'
  | 'single_elimination'
  | 'groups_knockout'
  | 'round_robin'
  | 'quick_match';
export type ChampionshipStatus = 'draft' | 'live' | 'completed';
export type AccentHex = '#FF4D2A' | '#D9A773' | '#E11D48' | '#F4EFE6';

export interface RulesConfig {
  pointsPerSet: number;
  bestOfSets: number;
  winByTwo: boolean;
  servesPerTurn: number;
  deuceServesPerTurn: number;
  switchSidesOnDecidingSetAt: number;
}

export interface RulePresetOption {
  id: string;
  label: string;
  subtitle: string;
  rules: RulesConfig;
}

export interface SportUiMeta {
  unitLabel: string;
  unitSingular: string;
  unitShort: string;
  periodLabel: string;
  periodPlural: string;
  hasServeIndicator: boolean;
  serveActiveLabel: string;
  serveIdleLabel: string;
  supportsSideSwap: boolean;
  manualMatchFinish?: boolean;
  venueUnitLabel: string;
  venueUnitPlural: string;
}

export interface SportPreset {
  id: string;
  name: string;
  slug: string;
  icon: 'table-tennis' | 'billiards' | 'ea-fc' | 'chess' | 'beach-tennis' | 'padel';
  isActive: boolean;
  comingSoon?: boolean;
  description: string;
  ui: SportUiMeta;
  defaultRules: RulesConfig;
  rulePresets: RulePresetOption[];
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export interface Championship {
  id: string;
  ownerId: string;
  slug: string;
  name: string;
  sportId: string;
  presetId: string;
  rulesConfig: RulesConfig;
  format: ChampionshipFormat;
  tablesCount: number;
  status: ChampionshipStatus;
  featuredMatchId: string;
  isPublic: boolean;
  isDemo?: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}
