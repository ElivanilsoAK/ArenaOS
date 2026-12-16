import type { Timestamp } from 'firebase/firestore';
import type { UnlockedAchievementRecord } from './achievement';

export type MonogramStyle = 'vermilion' | 'bronze' | 'alabaster' | 'crimson';

export interface PlayerStats {
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  pointsFor: number;
  pointsAgainst: number;
  currentStreak: number;
  bestStreak: number;
}

export interface Player {
  id: string;
  ownerId: string;
  name: string;
  nickname: string;
  clubOrTeam: string;
  seed: number;
  photoDataUrl: string;
  monogramStyle: MonogramStyle;
  stats: PlayerStats;
  unlockedAchievements: UnlockedAchievementRecord[];
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface PlayerFormInput {
  name: string;
  nickname: string;
  clubOrTeam: string;
  seed: number;
  photoDataUrl: string;
  monogramStyle: MonogramStyle;
}

export function createEmptyPlayerStats(): PlayerStats {
  return {
    wins: 0,
    losses: 0,
    setsWon: 0,
    setsLost: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    currentStreak: 0,
    bestStreak: 0,
  };
}
