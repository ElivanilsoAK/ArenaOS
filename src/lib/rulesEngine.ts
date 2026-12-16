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
  isDirectPeriodMode: boolean;
  isManualPeriodMode: boolean;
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
 * Direct-period scoring (e.g., Sinuca "+1 Frame" where pointsPerSet === 1).
 */
export function isDirectPeriodScoring(rules: RulesConfig, sportId = 'table-tennis'): boolean {
  return sportId === 'billiards' && rules.pointsPerSet === 1;
}

/**
 * Manual-close goals mode (e.g., EA FC / FIFA open goals match where pointsPerSet >= 50).
 */
export function isManualMatchScoring(rules: RulesConfig, sportId = 'table-tennis'): boolean {
  return sportId === 'ea-fc' && rules.pointsPerSet >= 50;
}

/**
 * Computes current server / break starter following sport rules:
 * - Table Tennis: Set 1 initialServer, alternates starter every set; switches every servesPerTurn (or deuceServesPerTurn in deuce).
 * - Sinuca / Bilhar: Alternates initial break starter every frame cleanly.
 * - EA FC / FIFA: Keeps initialServer (indicator hidden in UI).
 */
export function computeCurrentServer(
  initialServer: MatchSide,
  setNumber: number,
  scoreA: number,
  scoreB: number,
  rules: RulesConfig,
  sportId = 'table-tennis'
): MatchSide {
  const setStarter: MatchSide =
    setNumber % 2 === 1 ? initialServer : initialServer === 'A' ? 'B' : 'A';

  if (sportId === 'billiards') {
    return setStarter;
  }

  if (sportId === 'ea-fc') {
    return initialServer;
  }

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
  rules: RulesConfig,
  sportId = 'table-tennis'
): MatchSide | null {
  if (isManualMatchScoring(rules, sportId)) {
    return null;
  }

  const target = Math.max(1, rules.pointsPerSet);
  const minDiff = rules.winByTwo ? 2 : 1;

  if (scoreA >= target && scoreA - scoreB >= minDiff) return 'A';
  if (scoreB >= target && scoreB - scoreA >= minDiff) return 'B';
  return null;
}

export function analyzeMatchState(
  match: Match,
  rules: RulesConfig,
  sportId = 'table-tennis'
): MatchLiveAnalysis {
  const setsToWin = getSetsToWin(rules);
  const isDirectPeriodMode = isDirectPeriodScoring(rules, sportId);
  const isManualPeriodMode = isManualMatchScoring(rules, sportId);
  const currentSetNumber = match.setsHistory.length + 1;
  const isDecidingSet =
    rules.bestOfSets > 1 &&
    match.setsWonA === setsToWin - 1 &&
    match.setsWonB === setsToWin - 1;

  const target = Math.max(1, rules.pointsPerSet);
  const threshold = Math.max(1, target - 1);
  const isDeuce =
    !isDirectPeriodMode &&
    !isManualPeriodMode &&
    rules.winByTwo &&
    target >= 3 &&
    match.currentSetScoreA >= threshold &&
    match.currentSetScoreB >= threshold &&
    Math.abs(match.currentSetScoreA - match.currentSetScoreB) <= 1;

  let setPointFor: MatchSide | null = null;
  let matchPointFor: MatchSide | null = null;

  if (isDirectPeriodMode) {
    // In direct-frame snooker, reaching setsToWin - 1 means the player is on Frame/Match Point!
    if (match.setsWonA === setsToWin - 1 && match.setsWonB < setsToWin) {
      matchPointFor = 'A';
      setPointFor = 'A';
    } else if (match.setsWonB === setsToWin - 1 && match.setsWonA < setsToWin) {
      matchPointFor = 'B';
      setPointFor = 'B';
    }
    // If both are on deciding frame (e.g. 2-2 in MD5), highlight deciding frame rather than single side
    if (match.setsWonA === setsToWin - 1 && match.setsWonB === setsToWin - 1) {
      matchPointFor = null;
      setPointFor = null;
    }
  } else if (!isManualPeriodMode) {
    const aWinsOnNext =
      isSetWon(match.currentSetScoreA + 1, match.currentSetScoreB, rules, sportId) === 'A';
    const bWinsOnNext =
      isSetWon(match.currentSetScoreA, match.currentSetScoreB + 1, rules, sportId) === 'B';

    if (aWinsOnNext && !bWinsOnNext) setPointFor = 'A';
    else if (bWinsOnNext && !aWinsOnNext) setPointFor = 'B';

    if (setPointFor === 'A' && match.setsWonA + 1 >= setsToWin) {
      matchPointFor = 'A';
    } else if (setPointFor === 'B' && match.setsWonB + 1 >= setsToWin) {
      matchPointFor = 'B';
    }
  }

  const leadingWinnerSide: MatchSide | null =
    match.setsWonA >= setsToWin && match.setsWonA > match.setsWonB
      ? 'A'
      : match.setsWonB >= setsToWin && match.setsWonB > match.setsWonA
        ? 'B'
        : null;

  const matchReadyToFinish = leadingWinnerSide !== null;

  const nextServer = computeCurrentServer(
    match.initialServer,
    currentSetNumber,
    match.currentSetScoreA,
    match.currentSetScoreB,
    rules,
    sportId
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
    isDirectPeriodMode,
    isManualPeriodMode,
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
 * Scores +1 point / frame / goal for side 'A' or 'B' using the multi-sport rules engine.
 */
export function applyPointScored(
  match: Match,
  side: MatchSide,
  rules: RulesConfig,
  sportId = 'table-tennis'
): PointMutationResult {
  const beforeAnalysis = analyzeMatchState(match, rules, sportId);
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

  let savedMatchPointsA = match.savedMatchPointsA;
  let savedMatchPointsB = match.savedMatchPointsB;
  if (beforeAnalysis.matchPointFor === 'B' && side === 'A') {
    savedMatchPointsA += 1;
  } else if (beforeAnalysis.matchPointFor === 'A' && side === 'B') {
    savedMatchPointsB += 1;
  }

  const nextMomentum =
    match.momentumStreak.player === side
      ? { player: side, count: match.momentumStreak.count + 1 }
      : { player: side, count: 1 };

  const unlockedCandidates: { side: MatchSide; achievementId: string }[] = [];

  // Direct-period scoring (Snooker "+1 Frame")
  if (beforeAnalysis.isDirectPeriodMode) {
    const completedFrame: SetScore = {
      setNumber: match.setsHistory.length + 1,
      scoreA: side === 'A' ? 1 : 0,
      scoreB: side === 'B' ? 1 : 0,
      winner: side,
    };
    const setsHistory = [...match.setsHistory, completedFrame];
    const setsWonA = match.setsWonA + (side === 'A' ? 1 : 0);
    const setsWonB = match.setsWonB + (side === 'B' ? 1 : 0);
    const nextFrameNum = setsHistory.length + 1;
    const nextServer = computeCurrentServer(
      match.initialServer,
      nextFrameNum,
      0,
      0,
      rules,
      sportId
    );

    const nextMatch: Match = {
      ...match,
      status: 'live',
      setsHistory,
      currentSetScoreA: 0,
      currentSetScoreB: 0,
      setsWonA,
      setsWonB,
      currentServer: nextServer,
      sideSwapPending: false,
      momentumStreak: nextMomentum,
      savedMatchPointsA,
      savedMatchPointsB,
      eventLog: nextEventLog,
    };

    const afterAnalysis = analyzeMatchState(nextMatch, rules, sportId);
    return {
      nextMatch,
      setClosed: completedFrame,
      serveChanged: nextServer !== match.currentServer,
      enteredCritical: afterAnalysis.matchPointFor ? 'match_point' : null,
      sideSwapTriggered: false,
      matchReadyToFinish: afterAnalysis.matchReadyToFinish,
      unlockedCandidates,
    };
  }

  const nextScoreA = side === 'A' ? match.currentSetScoreA + 1 : match.currentSetScoreA;
  const nextScoreB = side === 'B' ? match.currentSetScoreB + 1 : match.currentSetScoreB;

  // Sequência Letal (5+ consecutive points in table tennis / points modes)
  if (sportId === 'table-tennis' && nextMomentum.count === 5) {
    unlockedCandidates.push({ side, achievementId: 'sequencia_letal' });
  }

  const setWinner = isSetWon(nextScoreA, nextScoreB, rules, sportId);
  let setsHistory = [...match.setsHistory];
  let setsWonA = match.setsWonA;
  let setsWonB = match.setsWonB;
  let finalScoreA = nextScoreA;
  let finalScoreB = nextScoreB;
  let setClosed: SetScore | null = null;
  let sideSwapPending = match.sideSwapPending;
  let sideSwapTriggered = false;

  const setsToWin = getSetsToWin(rules);
  const supportsSideSwap = sportId === 'table-tennis';
  const switchAt =
    supportsSideSwap && rules.switchSidesOnDecidingSetAt > 0
      ? rules.switchSidesOnDecidingSetAt
      : supportsSideSwap
        ? Math.floor(rules.pointsPerSet / 2)
        : 0;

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

    const winnerPts = setWinner === 'A' ? nextScoreA : nextScoreB;
    const loserPts = setWinner === 'A' ? nextScoreB : nextScoreA;

    if (sportId === 'table-tennis') {
      if (winnerPts === rules.pointsPerSet && loserPts === 0) {
        unlockedCandidates.push({ side: setWinner, achievementId: 'muralha' });
      }
      if (
        rules.winByTwo &&
        winnerPts >= rules.pointsPerSet + 3 &&
        loserPts >= rules.pointsPerSet + 1
      ) {
        unlockedCandidates.push({ side: setWinner, achievementId: 'sobrevivente_deuce' });
      }
    }

    const matchFinishedNow = setsWonA >= setsToWin || setsWonB >= setsToWin;
    if (!matchFinishedNow) {
      finalScoreA = 0;
      finalScoreB = 0;
      if (supportsSideSwap) {
        sideSwapPending = true;
        sideSwapTriggered = true;
      }
    }
  } else if (supportsSideSwap) {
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
    rules,
    sportId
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

  const afterAnalysis = analyzeMatchState(nextMatch, rules, sportId);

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
 * Closes a manual-finish match/period (EA FC / FIFA) with current goals score.
 * When tied in a knockout/series, winnerOverride determines the Extra Time / Penalties winner.
 */
export function applyCloseManualPeriod(
  match: Match,
  rules: RulesConfig,
  winnerOverride?: MatchSide
): { nextMatch: Match; matchReadyToFinish: boolean; resolvedWinnerSide: MatchSide | null } {
  const scoreA = match.currentSetScoreA;
  const scoreB = match.currentSetScoreB;
  const winnerSide: MatchSide | null =
    scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : (winnerOverride ?? null);

  if (!winnerSide) {
    return { nextMatch: match, matchReadyToFinish: false, resolvedWinnerSide: null };
  }

  const snapshot = createSnapshot(match);
  const completedPeriod: SetScore = {
    setNumber: match.setsHistory.length + 1,
    scoreA,
    scoreB,
    winner: winnerSide,
  };
  const setsHistory = [...match.setsHistory, completedPeriod];
  const setsWonA = match.setsWonA + (winnerSide === 'A' ? 1 : 0);
  const setsWonB = match.setsWonB + (winnerSide === 'B' ? 1 : 0);
  const setsToWin = getSetsToWin(rules);
  const matchReadyToFinish = setsWonA >= setsToWin || setsWonB >= setsToWin;

  const nextMatch: Match = {
    ...match,
    status: 'live',
    setsHistory,
    currentSetScoreA: matchReadyToFinish ? scoreA : 0,
    currentSetScoreB: matchReadyToFinish ? scoreB : 0,
    setsWonA,
    setsWonB,
    eventLog: [...match.eventLog.slice(-(MAX_UNDO_LOG - 1)), snapshot],
  };

  return {
    nextMatch,
    matchReadyToFinish,
    resolvedWinnerSide: setsWonA >= setsToWin ? 'A' : setsWonB >= setsToWin ? 'B' : null,
  };
}

/**
 * Manual -1 adjustment for quick correction on the current set/frame/goals.
 */
export function applyPointDecrement(
  match: Match,
  side: MatchSide,
  rules: RulesConfig,
  sportId = 'table-tennis'
): Match {
  if (isDirectPeriodScoring(rules, sportId)) {
    const setsWon = side === 'A' ? match.setsWonA : match.setsWonB;
    if (setsWon <= 0) return match;
    const idx = [...match.setsHistory].reverse().findIndex((s) => s.winner === side);
    if (idx === -1) return match;
    const removeAt = match.setsHistory.length - 1 - idx;
    const snapshot = createSnapshot(match);
    const nextHistory = match.setsHistory
      .filter((_, i) => i !== removeAt)
      .map((s, i) => ({ ...s, setNumber: i + 1 }));
    const nextSetsWonA = nextHistory.filter((s) => s.winner === 'A').length;
    const nextSetsWonB = nextHistory.filter((s) => s.winner === 'B').length;
    const nextServer = computeCurrentServer(
      match.initialServer,
      nextHistory.length + 1,
      0,
      0,
      rules,
      sportId
    );
    return {
      ...match,
      setsHistory: nextHistory,
      setsWonA: nextSetsWonA,
      setsWonB: nextSetsWonB,
      currentServer: nextServer,
      momentumStreak: { player: null, count: 0 },
      eventLog: [...match.eventLog.slice(-(MAX_UNDO_LOG - 1)), snapshot],
    };
  }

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
    rules,
    sportId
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
 * Evaluates full match-end achievements across all active sports:
 * - Table Tennis: Muralha, Sobrevivente do Vai a 2, Fênix
 * - Sinuca / Bilhar: Tacada Limpa (clean sweep without losing a frame)
 * - EA FC / FIFA: Goleada (5+ goal difference), Baliza Zero (clean sheet)
 * - Universal Final: Rei da Arena, Imbatível
 */
export function evaluateMatchAchievements(params: {
  match: Match;
  winnerSide: MatchSide;
  winnerPlayer: Player;
  rules: RulesConfig;
  isTournamentFinal: boolean;
  sportId?: string;
}): string[] {
  const {
    match,
    winnerSide,
    winnerPlayer,
    rules,
    isTournamentFinal,
    sportId = 'table-tennis',
  } = params;
  const earned = new Set<string>();

  if (sportId === 'ea-fc') {
    const historyToCheck =
      match.setsHistory.length > 0
        ? match.setsHistory
        : [
            {
              setNumber: 1,
              scoreA: match.currentSetScoreA,
              scoreB: match.currentSetScoreB,
              winner: winnerSide,
            },
          ];

    for (const game of historyToCheck) {
      if (game.winner !== winnerSide) continue;
      const wGoals = winnerSide === 'A' ? game.scoreA : game.scoreB;
      const lGoals = winnerSide === 'A' ? game.scoreB : game.scoreA;

      if (wGoals - lGoals >= 5) {
        earned.add('goleada');
      }
      if (lGoals === 0 && wGoals >= 1) {
        earned.add('muralha_fc');
      }
    }
  } else if (sportId === 'billiards') {
    const winnerFrames = winnerSide === 'A' ? match.setsWonA : match.setsWonB;
    const loserFrames = winnerSide === 'A' ? match.setsWonB : match.setsWonA;
    if (loserFrames === 0 && winnerFrames >= 2) {
      earned.add('tacada_limpa');
    }
  } else {
    // Table tennis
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

    const savedMps =
      winnerSide === 'A' ? match.savedMatchPointsA : match.savedMatchPointsB;
    if (lostFirstTwo || savedMps >= 2) {
      earned.add('fenix');
    }
  }

  if (isTournamentFinal) {
    earned.add('rei_da_mesa');
    if (winnerPlayer.stats.losses === 0) {
      earned.add('imbativel');
    }
  }

  return Array.from(earned);
}
