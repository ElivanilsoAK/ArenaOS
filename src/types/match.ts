import type { Timestamp } from 'firebase/firestore';

export type MatchStage = 'group' | 'knockout' | 'round_robin';
export type MatchStatus = 'pending' | 'live' | 'finished';
export type MatchSide = 'A' | 'B';

export interface SetScore {
  setNumber: number;
  scoreA: number;
  scoreB: number;
  winner: MatchSide;
}

export interface MomentumStreak {
  player: MatchSide | null;
  count: number;
}

export interface MatchEventSnapshot {
  scoreA: number;
  scoreB: number;
  setsWonA: number;
  setsWonB: number;
  setsHistory: SetScore[];
  currentServer: MatchSide;
  sidesSwapped: boolean;
  sideSwapPending: boolean;
  momentumStreak: MomentumStreak;
  savedMatchPointsA: number;
  savedMatchPointsB: number;
}

export interface Match {
  id: string;
  ownerId: string;
  championshipId: string;
  stage: MatchStage;
  groupName: string | null;
  round: number;
  roundLabel: string;
  matchNumber: number;
  tableNumber: number;
  playerAId: string | null;
  playerBId: string | null;
  isBye: boolean;
  status: MatchStatus;
  setsHistory: SetScore[];
  currentSetScoreA: number;
  currentSetScoreB: number;
  setsWonA: number;
  setsWonB: number;
  initialServer: MatchSide;
  currentServer: MatchSide;
  sidesSwapped: boolean;
  sideSwapPending: boolean;
  winnerId: string | null;
  nextMatchId: string | null;
  nextMatchSlot: MatchSide | null;
  momentumStreak: MomentumStreak;
  savedMatchPointsA: number;
  savedMatchPointsB: number;
  eventLog: MatchEventSnapshot[];
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}
