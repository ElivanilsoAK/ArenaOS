import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { postDemoSync, subscribeDemoSync } from './demoSync';
import { updateFeaturedMatch } from './championshipService';
import {
  grantAchievementToPlayer,
  isDemoChampionshipId,
  recordPlayerMatchResult,
} from './playerService';
import { evaluateMatchAchievements } from './rulesEngine';
import { createInitialQaStressMatches } from '../data/sportPresets';
import type { Championship, RulesConfig } from '../types/arena';
import type { Match, MatchSide } from '../types/match';
import type { Player } from '../types/player';

function sortMatchesDeterministically(list: Match[]): Match[] {
  return [...list].sort((a, b) => {
    if (a.round !== b.round) return a.round - b.round;
    if (a.matchNumber !== b.matchNumber) return a.matchNumber - b.matchNumber;
    return a.id.localeCompare(b.id);
  });
}

function serializeMatchForFirestore(match: Match) {
  return {
    ownerId: match.ownerId,
    championshipId: match.championshipId,
    stage: match.stage,
    groupName: match.groupName ?? null,
    round: Math.max(1, Math.min(64, Math.round(match.round))),
    roundLabel: match.roundLabel.slice(0, 60),
    matchNumber: Math.max(1, Math.min(512, Math.round(match.matchNumber))),
    tableNumber: Math.max(1, Math.min(32, Math.round(match.tableNumber))),
    playerAId: match.playerAId ?? null,
    playerBId: match.playerBId ?? null,
    isBye: Boolean(match.isBye),
    status: match.status,
    setsHistory: match.setsHistory.slice(0, 15).map((s) => ({
      setNumber: s.setNumber,
      scoreA: s.scoreA,
      scoreB: s.scoreB,
      winner: s.winner,
    })),
    currentSetScoreA: Math.max(0, Math.min(99, Math.round(match.currentSetScoreA))),
    currentSetScoreB: Math.max(0, Math.min(99, Math.round(match.currentSetScoreB))),
    setsWonA: Math.max(0, Math.min(10, Math.round(match.setsWonA))),
    setsWonB: Math.max(0, Math.min(10, Math.round(match.setsWonB))),
    initialServer: match.initialServer,
    currentServer: match.currentServer,
    sidesSwapped: Boolean(match.sidesSwapped),
    sideSwapPending: Boolean(match.sideSwapPending),
    winnerId: match.winnerId ?? null,
    nextMatchId: match.nextMatchId ?? null,
    nextMatchSlot: match.nextMatchSlot ?? null,
    momentumStreak: {
      player: match.momentumStreak.player ?? null,
      count: Math.max(0, Math.min(99, Math.round(match.momentumStreak.count))),
    },
    savedMatchPointsA: Math.max(0, Math.min(99, Math.round(match.savedMatchPointsA))),
    savedMatchPointsB: Math.max(0, Math.min(99, Math.round(match.savedMatchPointsB))),
    eventLog: match.eventLog.slice(-240),
  };
}

// -----------------------------------------------------------------------------
// In-Memory Reactive Store for QA Stress Mode (/admin/demo-qa-stress <-> /live/demo-qa-stress)
// -----------------------------------------------------------------------------
type DemoMatchListener = (matches: Match[]) => void;

let demoMatchesState: Match[] = createInitialQaStressMatches();
const demoMatchListeners = new Set<DemoMatchListener>();

function emitDemoMatches(broadcast = true) {
  const sorted = sortMatchesDeterministically(demoMatchesState);
  demoMatchListeners.forEach((fn) => fn(sorted));
  if (broadcast) {
    postDemoSync({
      type: 'MATCHES_UPDATED',
      matches: sorted.map((m) => ({
        ...m,
        createdAt: null,
        updatedAt: null,
      })),
    });
  }
}

if (typeof window !== 'undefined') {
  subscribeDemoSync((msg) => {
    if (msg.type === 'MATCHES_UPDATED') {
      demoMatchesState = msg.matches;
      emitDemoMatches(false);
    } else if (msg.type === 'REQUEST_SYNC') {
      emitDemoMatches(true);
    }
  });
}

export function resetDemoQaMatches() {
  demoMatchesState = createInitialQaStressMatches();
  emitDemoMatches(true);
}

/**
 * Resets in-progress live demo matches to a valid, active scoreboard compatible
 * with the newly selected sport & rules when toggling modalities in simulator mode.
 */
export function normalizeDemoMatchesForSport(sportId: string, rulesConfig: RulesConfig) {
  const setsToWin = Math.ceil(Math.max(1, rulesConfig.bestOfSets) / 2);
  let liveIndex = 0;

  demoMatchesState = demoMatchesState.map((m) => {
    if (m.status !== 'live') return m;
    const isPrimary = liveIndex === 0;
    liveIndex += 1;

    if (sportId === 'ea-fc') {
      return {
        ...m,
        setsWonA: 0,
        setsWonB: 0,
        setsHistory: [],
        currentSetScoreA: isPrimary ? 2 : 1,
        currentSetScoreB: isPrimary ? 1 : 1,
        sidesSwapped: false,
        sideSwapPending: false,
        winnerId: null,
        momentumStreak: { player: null, count: 0 },
        savedMatchPointsA: 0,
        savedMatchPointsB: 0,
        eventLog: [],
      };
    }

    if (sportId === 'billiards') {
      const targetFrames = Math.max(0, Math.min(1, setsToWin - 1));
      const frameHistory =
        targetFrames >= 1
          ? [
              { setNumber: 1, scoreA: 1, scoreB: 0, winner: 'A' as const },
              { setNumber: 2, scoreA: 0, scoreB: 1, winner: 'B' as const },
            ]
          : [];
      return {
        ...m,
        setsWonA: targetFrames,
        setsWonB: targetFrames,
        setsHistory: frameHistory,
        currentSetScoreA: 0,
        currentSetScoreB: 0,
        sidesSwapped: false,
        sideSwapPending: false,
        winnerId: null,
        momentumStreak: { player: null, count: 0 },
        savedMatchPointsA: 0,
        savedMatchPointsB: 0,
        eventLog: [],
      };
    }

    // Standard points-per-set sport (e.g. Table Tennis)
    const maxSafeSets = Math.max(0, setsToWin - 1);
    const maxSafePoints = Math.max(0, rulesConfig.pointsPerSet - 1);
    const setsEach = isPrimary ? Math.min(2, maxSafeSets) : Math.min(1, maxSafeSets);
    const sampleHistory =
      setsEach === 2
        ? [
            { setNumber: 1, scoreA: rulesConfig.pointsPerSet, scoreB: Math.max(0, rulesConfig.pointsPerSet - 3), winner: 'A' as const },
            { setNumber: 2, scoreA: Math.max(0, rulesConfig.pointsPerSet - 2), scoreB: rulesConfig.pointsPerSet, winner: 'B' as const },
            { setNumber: 3, scoreA: rulesConfig.pointsPerSet, scoreB: Math.max(0, rulesConfig.pointsPerSet - 4), winner: 'A' as const },
            { setNumber: 4, scoreA: Math.max(0, rulesConfig.pointsPerSet - 2), scoreB: rulesConfig.pointsPerSet, winner: 'B' as const },
          ]
        : setsEach === 1
          ? [
              { setNumber: 1, scoreA: rulesConfig.pointsPerSet, scoreB: Math.max(0, rulesConfig.pointsPerSet - 3), winner: 'A' as const },
              { setNumber: 2, scoreA: Math.max(0, rulesConfig.pointsPerSet - 4), scoreB: rulesConfig.pointsPerSet, winner: 'B' as const },
            ]
          : [];

    return {
      ...m,
      setsWonA: setsEach,
      setsWonB: setsEach,
      setsHistory: sampleHistory,
      currentSetScoreA: isPrimary ? Math.min(10, maxSafePoints) : Math.min(6, maxSafePoints),
      currentSetScoreB: isPrimary ? Math.min(10, maxSafePoints) : Math.min(5, maxSafePoints),
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: null,
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    };
  });

  emitDemoMatches(true);
}

// -----------------------------------------------------------------------------
// Public Match Service API (Firestore Client SDK + Demo QA Compatibility)
// -----------------------------------------------------------------------------

export function subscribeToMatches(
  championshipId: string,
  onData: (matches: Match[], fromCache: boolean) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (isDemoChampionshipId(championshipId)) {
    const listener: DemoMatchListener = (items) => onData(items, false);
    demoMatchListeners.add(listener);
    onData(sortMatchesDeterministically(demoMatchesState), false);
    return () => {
      demoMatchListeners.delete(listener);
    };
  }

  const path = `championships/${championshipId}/matches`;
  // Query with bounded limit and deterministic JS sorting (avoids composite index failures)
  const q = query(collection(db, 'championships', championshipId, 'matches'), limit(300));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: Match[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Match, 'id'>),
      }));
      onData(
        sortMatchesDeterministically(items),
        snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Replaces all matches of a championship cleanly using writeBatch (used after Animated Draw).
 */
export async function saveGeneratedMatches(
  championshipId: string,
  matches: Match[]
): Promise<void> {
  if (isDemoChampionshipId(championshipId)) {
    demoMatchesState = matches.map((m) => ({ ...m }));
    emitDemoMatches();
    return;
  }

  const path = `championships/${championshipId}/matches`;
  try {
    // Delete any existing matches first in safe chunks
    const existingSnap = await getDocs(
      query(collection(db, 'championships', championshipId, 'matches'), limit(300))
    );
    if (!existingSnap.empty) {
      const docs = existingSnap.docs;
      for (let i = 0; i < docs.length; i += 200) {
        const delBatch = writeBatch(db);
        docs.slice(i, i + 200).forEach((d) => delBatch.delete(d.ref));
        await delBatch.commit();
      }
    }

    // Write generated matches in safe chunks
    for (let i = 0; i < matches.length; i += 200) {
      const chunk = matches.slice(i, i + 200);
      const batch = writeBatch(db);
      chunk.forEach((m) => {
        const ref = doc(db, 'championships', championshipId, 'matches', m.id);
        batch.set(ref, {
          ...serializeMatchForFirestore(m),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Appends new matches (e.g., Knockout Playoffs generated after Group Stage completion).
 */
export async function appendMatches(
  championshipId: string,
  newMatches: Match[]
): Promise<void> {
  if (newMatches.length === 0) return;

  if (isDemoChampionshipId(championshipId)) {
    demoMatchesState = [...demoMatchesState, ...newMatches.map((m) => ({ ...m }))];
    emitDemoMatches();
    return;
  }

  const path = `championships/${championshipId}/matches`;
  try {
    for (let i = 0; i < newMatches.length; i += 200) {
      const chunk = newMatches.slice(i, i + 200);
      const batch = writeBatch(db);
      chunk.forEach((m) => {
        const ref = doc(db, 'championships', championshipId, 'matches', m.id);
        batch.set(ref, {
          ...serializeMatchForFirestore(m),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates mutable scoring/table fields on a single match in real time.
 */
export async function updateMatchState(
  championshipId: string,
  matchId: string,
  partial: Partial<
    Pick<
      Match,
      | 'tableNumber'
      | 'status'
      | 'setsHistory'
      | 'currentSetScoreA'
      | 'currentSetScoreB'
      | 'setsWonA'
      | 'setsWonB'
      | 'initialServer'
      | 'currentServer'
      | 'sidesSwapped'
      | 'sideSwapPending'
      | 'winnerId'
      | 'playerAId'
      | 'playerBId'
      | 'momentumStreak'
      | 'savedMatchPointsA'
      | 'savedMatchPointsB'
      | 'eventLog'
    >
  >
): Promise<void> {
  if (isDemoChampionshipId(championshipId)) {
    demoMatchesState = demoMatchesState.map((m) =>
      m.id === matchId ? { ...m, ...partial, updatedAt: new Date() } : m
    );
    emitDemoMatches();
    return;
  }

  const path = `championships/${championshipId}/matches/${matchId}`;
  // Strip any accidental undefined properties before calling Firestore updateDoc
  const cleanPayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  Object.entries(partial).forEach(([key, value]) => {
    if (value !== undefined) {
      cleanPayload[key] = value;
    }
  });

  try {
    await updateDoc(doc(db, 'championships', championshipId, 'matches', matchId), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface FinalizeMatchResult {
  winnerId: string;
  winnerSide: MatchSide;
  newlyUnlocked: { achievementId: string; playerName: string }[];
  nextFeaturedMatchId: string | null;
}

/**
 * Finalizes a match, advances the winner into nextMatchId (if knockout),
 * updates both competitors' career stats, evaluates & grants achievements,
 * and suggests the next featured match.
 */
export async function finalizeMatchAndAdvance(params: {
  championship: Championship;
  match: Match;
  allMatches: Match[];
  players: Player[];
}): Promise<FinalizeMatchResult> {
  const { championship, match, allMatches, players } = params;
  const championshipId = championship.id;

  const winnerSide: MatchSide = match.setsWonA >= match.setsWonB ? 'A' : 'B';
  const winnerId = winnerSide === 'A' ? match.playerAId : match.playerBId;
  const loserId = winnerSide === 'A' ? match.playerBId : match.playerAId;

  if (!winnerId) {
    throw new Error('Não foi possível identificar o vencedor da partida.');
  }

  const playerA = players.find((p) => p.id === match.playerAId) || null;
  const playerB = players.find((p) => p.id === match.playerBId) || null;
  const winnerPlayer = winnerSide === 'A' ? playerA : playerB;

  // 1. Mark current match finished + advance winner to nextMatchId if applicable
  if (isDemoChampionshipId(championshipId)) {
    demoMatchesState = demoMatchesState.map((m) => {
      if (m.id === match.id) {
        return {
          ...match,
          status: 'finished',
          winnerId,
          sideSwapPending: false,
          updatedAt: new Date(),
        };
      }
      if (match.nextMatchId && m.id === match.nextMatchId && match.nextMatchSlot) {
        return {
          ...m,
          playerAId: match.nextMatchSlot === 'A' ? winnerId : m.playerAId,
          playerBId: match.nextMatchSlot === 'B' ? winnerId : m.playerBId,
          updatedAt: new Date(),
        };
      }
      return m;
    });
    emitDemoMatches();
  } else {
    const path = `championships/${championshipId}/matches/${match.id}`;
    try {
      const batch = writeBatch(db);
      const currentRef = doc(db, 'championships', championshipId, 'matches', match.id);
      batch.update(currentRef, {
        status: 'finished',
        winnerId,
        setsHistory: match.setsHistory,
        currentSetScoreA: match.currentSetScoreA,
        currentSetScoreB: match.currentSetScoreB,
        setsWonA: match.setsWonA,
        setsWonB: match.setsWonB,
        sideSwapPending: false,
        savedMatchPointsA: match.savedMatchPointsA,
        savedMatchPointsB: match.savedMatchPointsB,
        eventLog: match.eventLog.slice(-240),
        updatedAt: serverTimestamp(),
      });

      if (match.nextMatchId && match.nextMatchSlot) {
        const nextRef = doc(db, 'championships', championshipId, 'matches', match.nextMatchId);
        const slotField = match.nextMatchSlot === 'A' ? 'playerAId' : 'playerBId';
        batch.update(nextRef, {
          [slotField]: winnerId,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  // 2. Compute total points & update both players' career stats
  let totalPtsA = 0;
  let totalPtsB = 0;
  match.setsHistory.forEach((s) => {
    totalPtsA += s.scoreA;
    totalPtsB += s.scoreB;
  });

  if (playerA && match.playerAId) {
    await recordPlayerMatchResult(championshipId, playerA, {
      won: winnerSide === 'A',
      setsWon: match.setsWonA,
      setsLost: match.setsWonB,
      pointsFor: totalPtsA,
      pointsAgainst: totalPtsB,
    });
  }
  if (playerB && match.playerBId && loserId) {
    await recordPlayerMatchResult(championshipId, playerB, {
      won: winnerSide === 'B',
      setsWon: match.setsWonB,
      setsLost: match.setsWonA,
      pointsFor: totalPtsB,
      pointsAgainst: totalPtsA,
    });
  }

  // 3. Evaluate & grant automatic achievements for the winner
  const isTournamentFinal =
    match.stage === 'knockout' && !match.nextMatchId && match.roundLabel === 'Final';
  const newlyUnlocked: { achievementId: string; playerName: string }[] = [];

  if (winnerPlayer) {
    const earnedIds = evaluateMatchAchievements({
      match,
      winnerSide,
      winnerPlayer,
      rules: championship.rulesConfig,
      isTournamentFinal,
      sportId: championship.sportId,
    });

    let workingPlayer = winnerPlayer;
    for (const achId of earnedIds) {
      const granted = await grantAchievementToPlayer(
        championshipId,
        workingPlayer,
        achId,
        match.id
      );
      if (granted) {
        newlyUnlocked.push({ achievementId: achId, playerName: workingPlayer.name });
        workingPlayer = {
          ...workingPlayer,
          unlockedAchievements: [
            ...workingPlayer.unlockedAchievements,
            { achievementId: achId, unlockedAt: new Date().toISOString(), matchId: match.id },
          ],
        };
      }
    }
  }

  // 4. Pick next featured match if the finished match was the featured one
  const remaining = allMatches.filter((m) => m.id !== match.id && m.status !== 'finished');
  const nextCandidate =
    remaining.find((m) => m.status === 'live') ||
    remaining.find((m) => m.playerAId && m.playerBId) ||
    null;

  if (
    !isDemoChampionshipId(championshipId) &&
    championship.featuredMatchId === match.id &&
    nextCandidate
  ) {
    await updateFeaturedMatch(championshipId, nextCandidate.id).catch(() => {});
  }

  return {
    winnerId,
    winnerSide,
    newlyUnlocked,
    nextFeaturedMatchId: nextCandidate?.id ?? null,
  };
}
