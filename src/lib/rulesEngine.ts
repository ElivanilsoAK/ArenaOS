import type { RulesConfig } from '../types/arena';
import type { Match, MatchEventSnapshot, MatchSide, SetScore } from '../types/match';
import type { Player } from '../types/player';

export interface MatchLiveAnalysis {
  setsToWin: number;
  currentSetNumber: number;
  isDecidingSet: boolean;
  isDeuce: boolean;
  setPointFor: MatchSide | null;
  matchPointFor: MatchSide | null;
  matchReadyToFinish: boolean;
  leadingWinnerSide: MatchSide | null;
  nextServer: MatchSide;
}

export interface PointMutationResult {
  nextMatch: Match;
  setClosed: SetScore | null;
  serveChanged: boolean;
  enteredCritical: 'match_point' | 'set_point' | 'deuce' | null;
  sideSwapTriggered: boolean;
  matchReadyToFinish: boolean;
  unlockedCandidates: { side: MatchSide; achievementId: string }[];
}

const MAX_UNDO_LOG = 240;

export function getSetsToWin(rules: RulesConfig): number {
  return Math.ceil(Math.max(1, rules.bestOfSets) / 2);
}

/**
 * Computes current server strictly following ITTF rules + custom rulesConfig:
 * - Set 1 starts with initialServer; Set 2 swaps; Set 3 returns to initialServer, etc.
 * - Normal points: alternates every servesPerTurn points.
 * - Deuce (winByTwo && both >= pointsPerSet - 1): alternates every deuceServesPerTurn (default 1) point.
 */
export function computeCurrentServer(
  initialServer: MatchSide,
  setNumber: number,
  scoreA: number,
  scoreB: number,
  rules: RulesConfig
): MatchSide {
  const setStarter: MatchSide =
    setNumber % 2 === 1 ? initialServer : initialServer === 'A' ? 'B' : 'A';

  const threshold = Math.max(1, rules.pointsPerSet - 1);
  const servesPerTurn = Math.max(1, rules.servesPerTurn || 2);
  const deuceServes = Math.max(1, rules.deuceServesPerTurn || 1);

  let flips = 0;
  if (rules.winByTwo && scoreA >= threshold && scoreB >= threshold) {
    const basePoints = threshold * 2;
    const baseFlips = Math.floor(basePoints / servesPerTurn);
    const deucePoints = scoreA + scoreB - basePoints;
    const deuceFlips = Math.floor(deucePoints / deuceServes);
    flips = baseFlips + deuceFlips;
  } else {
    flips = Math.floor((scoreA + scoreB) / servesPerTurn);
  }

  return flips % 2 === 0 ? setStarter : setStarter === 'A' ? 'B' : 'A';
}

export function isSetWon(
  scoreA: number,
  scoreB: number,
  rules: RulesConfig
): MatchSide | null {
  const target = Math.max(3, rules.pointsPerSet);
  const minDiff = rules.winByTwo ? 2 : 1;

  if (scoreA >= target && scoreA - scoreB >= minDiff) return 'A';
  if (scoreB >= target && scoreB - scoreA >= minDiff) return 'B';
  return null;
}

export function analyzeMatchState(
  match: Match,
  rules: RulesConfig
): MatchLiveAnalysis {
  const setsToWin = getSetsToWin(rules);
  const currentSetNumber = match.setsHistory.length + 1;
  const isDecidingSet =
    rules.bestOfSets > 1 &&
    match.setsWonA === setsToWin - 1 &&
    match.setsWonB === setsToWin - 1;

  const target = Math.max(3, rules.pointsPerSet);
  const threshold = target - 1;
  const isDeuce =
    rules.winByTwo &&
    match.currentSetScoreA >= threshold &&
    match.currentSetScoreB >= threshold &&
    Math.abs(match.currentSetScoreA - match.currentSetScoreB) <= 1;

  // Check if A or B would close the current set with +1 point
  const aWinsOnNext = isSetWon(match.currentSetScoreA + 1, match.currentSetScoreB, rules) === 'A';
  const bWinsOnNext = isSetWon(match.currentSetScoreA, match.currentSetScoreB + 1, rules) === 'B';

  let setPointFor: MatchSide | null = null;
  if (aWinsOnNext && !bWinsOnNext) setPointFor = 'A';
  else if (bWinsOnNext && !aWinsOnNext) setPointFor = 'B';

  let matchPointFor: MatchSide | null = null;
  if (setPointFor === 'A' && match.setsWonA + 1 >= setsToWin) {
    matchPointFor = 'A';
  } else if (setPointFor === 'B' && match.setsWonB + 1 >= setsToWin) {
    matchPointFor = 'B';
  }

  const leadingWinnerSide: MatchSide | null =
    match.setsWonA >= setsToWin
      ? 'A'
      : match.setsWonB >= setsToWin
        ? 'B'
        : null;

  const matchReadyToFinish = leadingWinnerSide !== null;

  const nextServer = computeCurrentServer(
    match.initialServer,
    currentSetNumber,
    match.currentSetScoreA,
    match.currentSetScoreB,
    rules
  );

  return {
    setsToWin,
    currentSetNumber,
    isDecidingSet,
    isDeuce,
    setPointFor,
    matchPointFor,
    matchReadyToFinish,
    leadingWinnerSide,
    nextServer,
  };
}

function createSnapshot(match: Match): MatchEventSnapshot {
  return {
    scoreA: match.currentSetScoreA,
    scoreB: match.currentSetScoreB,
    setsWonA: match.setsWonA,
    setsWonB: match.setsWonB,
    setsHistory: match.setsHistory.map((s) => ({ ...s })),
    currentServer: match.currentServer,
    sidesSwapped: match.sidesSwapped,
    sideSwapPending: match.sideSwapPending,
    momentumStreak: { ...match.momentumStreak },
    savedMatchPointsA: match.savedMatchPointsA,
    savedMatchPointsB: match.savedMatchPointsB,
  };
}

/**
 * Scores +1 point for side 'A' or 'B' using the sport rules engine (currently table-tennis).
 */
export function applyPointScored(
  match: Match,
  side: MatchSide,
  rules: RulesConfig,
  _sportId = 'table-tennis'
): PointMutationResult {
  const beforeAnalysis = analyzeMatchState(match, rules);
  if (beforeAnalysis.matchReadyToFinish || match.status === 'finished') {
    return {
      nextMatch: match,
      setClosed: null,
      serveChanged: false,
      enteredCritical: null,
      sideSwapTriggered: false,
      matchReadyToFinish: true,
      unlockedCandidates: [],
    };
  }

  const snapshot = createSnapshot(match);
  const nextEventLog = [...match.eventLog.slice(-(MAX_UNDO_LOG - 1)), snapshot];

  // Track saved match points: if opponent had match point and this side scored!
  let savedMatchPointsA = match.savedMatchPointsA;
  let savedMatchPointsB = match.savedMatchPointsB;
  if (beforeAnalysis.matchPointFor === 'B' && side === 'A') {
    savedMatchPointsA += 1;
  } else if (beforeAnalysis.matchPointFor === 'A' && side === 'B') {
    savedMatchPointsB += 1;
  }

  const nextScoreA = side === 'A' ? match.currentSetScoreA + 1 : match.currentSetScoreA;
  const nextScoreB = side === 'B' ? match.currentSetScoreB + 1 : match.currentSetScoreB;

  const nextMomentum =
    match.momentumStreak.player === side
      ? { player: side, count: match.momentumStreak.count + 1 }
      : { player: side, count: 1 };

  const unlockedCandidates: { side: MatchSide; achievementId: string }[] = [];

  // Sequência Letal (5+ consecutive points)
  if (nextMomentum.count === 5) {
    unlockedCandidates.push({ side, achievementId: 'sequencia_letal' });
  }

  const setWinner = isSetWon(nextScoreA, nextScoreB, rules);
  let setsHistory = [...match.setsHistory];
  let setsWonA = match.setsWonA;
  let setsWonB = match.setsWonB;
  let finalScoreA = nextScoreA;
  let finalScoreB = nextScoreB;
  let setClosed: SetScore | null = null;
  let sideSwapPending = match.sideSwapPending;
  let sideSwapTriggered = false;

  const setsToWin = getSetsToWin(rules);
  const switchAt =
    rules.switchSidesOnDecidingSetAt > 0
      ? rules.switchSidesOnDecidingSetAt
      : Math.floor(rules.pointsPerSet / 2);

  if (setWinner) {
    const completedSet: SetScore = {
      setNumber: setsHistory.length + 1,
      scoreA: nextScoreA,
      scoreB: nextScoreB,
      winner: setWinner,
    };
    setClosed = completedSet;
    setsHistory = [...setsHistory, completedSet];

    if (setWinner === 'A') setsWonA += 1;
    else setsWonB += 1;

    // Evaluate Set-Level Achievements
    const winnerPts = setWinner === 'A' ? nextScoreA : nextScoreB;
    const loserPts = setWinner === 'A' ? nextScoreB : nextScoreA;

    // Muralha: pointsPerSet - 0 (e.g. 11-0)
    if (winnerPts === rules.pointsPerSet && loserPts === 0) {
      unlockedCandidates.push({ side: setWinner, achievementId: 'muralha' });
    }

    // Sobrevivente do Vai a 2: >= (pointsPerSet + 3) - (pointsPerSet + 1) (e.g. 14-12)
    if (
      rules.winByTwo &&
      winnerPts >= rules.pointsPerSet + 3 &&
      loserPts >= rules.pointsPerSet + 1
    ) {
      unlockedCandidates.push({ side: setWinner, achievementId: 'sobrevivente_deuce' });
    }

    const matchFinishedNow = setsWonA >= setsToWin || setsWonB >= setsToWin;
    if (!matchFinishedNow) {
      finalScoreA = 0;
      finalScoreB = 0;
      sideSwapPending = true;
      sideSwapTriggered = true;
    }
  } else {
    // Check deciding set mid-set side swap (e.g. first to reach 5 points in set 5)
    const maxBefore = Math.max(match.currentSetScoreA, match.currentSetScoreB);
    const maxAfter = Math.max(nextScoreA, nextScoreB);
    if (
      beforeAnalysis.isDecidingSet &&
      switchAt > 0 &&
      maxBefore < switchAt &&
      maxAfter >= switchAt
    ) {
      sideSwapPending = true;
      sideSwapTriggered = true;
    }
  }

  const nextSetNum = setsHistory.length + 1;
  const nextServer = computeCurrentServer(
    match.initialServer,
    nextSetNum,
    finalScoreA,
    finalScoreB,
    rules
  );

  const nextMatch: Match = {
    ...match,
    status: 'live',
    setsHistory,
    currentSetScoreA: finalScoreA,
    currentSetScoreB: finalScoreB,
    setsWonA,
    setsWonB,
    currentServer: nextServer,
    sideSwapPending,
    momentumStreak: setClosed ? { player: null, count: 0 } : nextMomentum,
    savedMatchPointsA,
    savedMatchPointsB,
    eventLog: nextEventLog,
  };

  const afterAnalysis = analyzeMatchState(nextMatch, rules);

  let enteredCritical: PointMutationResult['enteredCritical'] = null;
  if (afterAnalysis.matchPointFor) {
    enteredCritical = 'match_point';
  } else if (afterAnalysis.setPointFor) {
    enteredCritical = 'set_point';
  } else if (afterAnalysis.isDeuce && !beforeAnalysis.isDeuce) {
    enteredCritical = 'deuce';
  }

  return {
    nextMatch,
    setClosed,
    serveChanged: nextServer !== match.currentServer,
    enteredCritical,
    sideSwapTriggered,
    matchReadyToFinish: afterAnalysis.matchReadyToFinish,
    unlockedCandidates,
  };
}

/**
 * Manual -1 point adjustment for quick correction on the current set.
 */
export function applyPointDecrement(
  match: Match,
  side: MatchSide,
  rules: RulesConfig
): Match {
  const currentScore = side === 'A' ? match.currentSetScoreA : match.currentSetScoreB;
  if (currentScore <= 0) return match;

  const snapshot = createSnapshot(match);
  const nextScoreA = side === 'A' ? match.currentSetScoreA - 1 : match.currentSetScoreA;
  const nextScoreB = side === 'B' ? match.currentSetScoreB - 1 : match.currentSetScoreB;
  const setNumber = match.setsHistory.length + 1;
  const nextServer = computeCurrentServer(
    match.initialServer,
    setNumber,
    nextScoreA,
    nextScoreB,
    rules
  );

  return {
    ...match,
    currentSetScoreA: nextScoreA,
    currentSetScoreB: nextScoreB,
    currentServer: nextServer,
    momentumStreak: { player: null, count: 0 },
    eventLog: [...match.eventLog.slice(-(MAX_UNDO_LOG - 1)), snapshot],
  };
}

/**
 * Multi-level exact Undo restoring previous MatchEventSnapshot.
 */
export function applyUndoLastEvent(match: Match): Match | null {
  if (match.eventLog.length === 0) return null;
  const prev = match.eventLog[match.eventLog.length - 1];
  const remaining = match.eventLog.slice(0, -1);

  return {
    ...match,
    currentSetScoreA: prev.scoreA,
    currentSetScoreB: prev.scoreB,
    setsWonA: prev.setsWonA,
    setsWonB: prev.setsWonB,
    setsHistory: prev.setsHistory,
    currentServer: prev.currentServer,
    sidesSwapped: prev.sidesSwapped,
    sideSwapPending: prev.sideSwapPending,
    momentumStreak: prev.momentumStreak,
    savedMatchPointsA: prev.savedMatchPointsA,
    savedMatchPointsB: prev.savedMatchPointsB,
    eventLog: remaining,
  };
}

/**
 * Evaluates full match-end achievements (Fênix, Muralha, Sobrevivente, Rei da Mesa, Imbatível).
 */
export function evaluateMatchAchievements(params: {
  match: Match;
  winnerSide: MatchSide;
  winnerPlayer: Player;
  rules: RulesConfig;
  isTournamentFinal: boolean;
}): string[] {
  const { match, winnerSide, winnerPlayer, rules, isTournamentFinal } = params;
  const earned = new Set<string>();

  // Check sets history for Muralha & Sobrevivente do Vai a 2
  let lostFirstTwo = false;
  if (match.setsHistory.length >= 3) {
    const first = match.setsHistory[0];
    const second = match.setsHistory[1];
    if (first.winner !== winnerSide && second.winner !== winnerSide) {
      lostFirstTwo = true;
    }
  }

  for (const s of match.setsHistory) {
    if (s.winner !== winnerSide) continue;
    const wPts = winnerSide === 'A' ? s.scoreA : s.scoreB;
    const lPts = winnerSide === 'A' ? s.scoreB : s.scoreA;

    if (wPts === rules.pointsPerSet && lPts === 0) {
      earned.add('muralha');
    }
    if (
      rules.winByTwo &&
      wPts >= rules.pointsPerSet + 3 &&
      lPts >= rules.pointsPerSet + 1
    ) {
      earned.add('sobrevivente_deuce');
    }
  }

  // Fênix: 0-2 comeback OR saved 2+ match points
  const savedMps =
    winnerSide === 'A' ? match.savedMatchPointsA : match.savedMatchPointsB;
  if (lostFirstTwo || savedMps >= 2) {
    earned.add('fenix');
  }

  // Rei da Mesa & Imbatível on Tournament Final
  if (isTournamentFinal) {
    earned.add('rei_da_mesa');
    if (winnerPlayer.stats.losses === 0) {
      earned.add('imbativel');
    }
  }

  return Array.from(earned);
}
