import type { ChampionshipFormat } from '../types/arena';
import type { Match, MatchStage } from '../types/match';
import type { Player } from '../types/player';

export interface StandingRow {
  playerId: string;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  setsDiff: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsDiff: number;
  tablePoints: number; // 2 pts per win, 1 pt per loss played (ITTF standard)
}

function makeMatchId(prefix: string, round: number, num: number): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-r${round}-m${num}-${rand}`;
}

export function getKnockoutRoundLabel(
  roundIndex: number,
  totalRounds: number
): string {
  const remainingFromEnd = totalRounds - roundIndex;
  if (remainingFromEnd === 0) return 'Final';
  if (remainingFromEnd === 1) return 'Semifinal';
  if (remainingFromEnd === 2) return 'Quartas de Final';
  if (remainingFromEnd === 3) return 'Oitavas de Final';
  return `Rodada ${roundIndex}`;
}

/**
 * Generates standard tournament seeding order for power-of-2 bracket (e.g. 8 -> [1,8,4,5,2,7,3,6]).
 */
function buildSeedingOrder(size: number): number[] {
  let slots = [1, 2];
  while (slots.length < size) {
    const nextSize = slots.length * 2;
    const expanded: number[] = [];
    for (const s of slots) {
      expanded.push(s, nextSize + 1 - s);
    }
    slots = expanded;
  }
  return slots;
}

function buildBaseMatch(params: {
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
  isBye?: boolean;
  winnerId?: string | null;
  nextMatchId?: string | null;
  nextMatchSlot?: 'A' | 'B' | null;
}): Match {
  const isBye = Boolean(params.isBye);
  return {
    id: params.id,
    ownerId: params.ownerId,
    championshipId: params.championshipId,
    stage: params.stage,
    groupName: params.groupName,
    round: params.round,
    roundLabel: params.roundLabel,
    matchNumber: params.matchNumber,
    tableNumber: params.tableNumber,
    playerAId: params.playerAId,
    playerBId: params.playerBId,
    isBye,
    status: isBye ? 'finished' : 'pending',
    setsHistory: [],
    currentSetScoreA: 0,
    currentSetScoreB: 0,
    setsWonA: 0,
    setsWonB: 0,
    initialServer: 'A',
    currentServer: 'A',
    sidesSwapped: false,
    sideSwapPending: false,
    winnerId: params.winnerId ?? null,
    nextMatchId: params.nextMatchId ?? null,
    nextMatchSlot: params.nextMatchSlot ?? null,
    momentumStreak: { player: null, count: 0 },
    savedMatchPointsA: 0,
    savedMatchPointsB: 0,
    eventLog: [],
  };
}

/**
 * 1) Single Elimination Bracket (Power of 2 with automatic BYE advancement to Round 2)
 */
export function generateSingleEliminationMatches(params: {
  championshipId: string;
  ownerId: string;
  orderedPlayers: Player[];
  tablesCount: number;
  startingRound?: number;
  idPrefix?: string;
}): Match[] {
  const {
    championshipId,
    ownerId,
    orderedPlayers,
    tablesCount,
    startingRound = 1,
    idPrefix = 'ko',
  } = params;
  const n = orderedPlayers.length;
  if (n < 2) return [];

  let bracketSize = 2;
  while (bracketSize < n) bracketSize *= 2;
  const totalKnockoutRounds = Math.log2(bracketSize);

  // Create match ID matrix by knockout round (1..totalKnockoutRounds)
  const roundIds: string[][] = [];
  for (let r = 1; r <= totalKnockoutRounds; r++) {
    const count = bracketSize / Math.pow(2, r);
    const ids: string[] = [];
    for (let m = 1; m <= count; m++) {
      ids.push(makeMatchId(idPrefix, startingRound + r - 1, m));
    }
    roundIds.push(ids);
  }

  const seedSlots = buildSeedingOrder(bracketSize);
  const allMatches: Match[] = [];
  const safeTables = Math.max(1, tablesCount);
  let tableCursor = 0;

  // Build Round 1
  const r1Count = bracketSize / 2;
  const r2Prefill = new Map<string, { A: string | null; B: string | null }>();

  for (let i = 0; i < r1Count; i++) {
    const seedA = seedSlots[i * 2];
    const seedB = seedSlots[i * 2 + 1];
    const pA = seedA <= n ? orderedPlayers[seedA - 1] : null;
    const pB = seedB <= n ? orderedPlayers[seedB - 1] : null;

    const nextMatchId =
      totalKnockoutRounds > 1 ? roundIds[1][Math.floor(i / 2)] : null;
    const nextMatchSlot: 'A' | 'B' | null =
      totalKnockoutRounds > 1 ? (i % 2 === 0 ? 'A' : 'B') : null;

    const isBye = Boolean((pA && !pB) || (!pA && pB));
    const winnerId = isBye ? (pA?.id ?? pB?.id ?? null) : null;

    if (isBye && winnerId && nextMatchId && nextMatchSlot) {
      const slotObj = r2Prefill.get(nextMatchId) || { A: null, B: null };
      slotObj[nextMatchSlot] = winnerId;
      r2Prefill.set(nextMatchId, slotObj);
    }

    const match = buildBaseMatch({
      id: roundIds[0][i],
      ownerId,
      championshipId,
      stage: 'knockout',
      groupName: null,
      round: startingRound,
      roundLabel: getKnockoutRoundLabel(1, totalKnockoutRounds),
      matchNumber: i + 1,
      tableNumber: (tableCursor++ % safeTables) + 1,
      playerAId: pA?.id ?? null,
      playerBId: pB?.id ?? null,
      isBye,
      winnerId,
      nextMatchId,
      nextMatchSlot,
    });
    allMatches.push(match);
  }

  // Build Rounds 2..Final
  for (let r = 2; r <= totalKnockoutRounds; r++) {
    const ids = roundIds[r - 1];
    const label = getKnockoutRoundLabel(r, totalKnockoutRounds);
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const nextMatchId =
        r < totalKnockoutRounds ? roundIds[r][Math.floor(i / 2)] : null;
      const nextMatchSlot: 'A' | 'B' | null =
        r < totalKnockoutRounds ? (i % 2 === 0 ? 'A' : 'B') : null;
      const pre = r === 2 ? r2Prefill.get(id) : undefined;

      allMatches.push(
        buildBaseMatch({
          id,
          ownerId,
          championshipId,
          stage: 'knockout',
          groupName: null,
          round: startingRound + r - 1,
          roundLabel: label,
          matchNumber: i + 1,
          tableNumber: (tableCursor++ % safeTables) + 1,
          playerAId: pre?.A ?? null,
          playerBId: pre?.B ?? null,
          isBye: false,
          winnerId: null,
          nextMatchId,
          nextMatchSlot,
        })
      );
    }
  }

  return allMatches;
}

/**
 * 2) Round Robin (Circle Method: every player faces every other exactly once)
 */
export function generateRoundRobinMatches(params: {
  championshipId: string;
  ownerId: string;
  orderedPlayers: Player[];
  tablesCount: number;
  stage?: MatchStage;
  groupName?: string | null;
  idPrefix?: string;
}): Match[] {
  const {
    championshipId,
    ownerId,
    orderedPlayers,
    tablesCount,
    stage = 'round_robin',
    groupName = null,
    idPrefix = 'rr',
  } = params;

  if (orderedPlayers.length < 2) return [];

  const list: (Player | null)[] = [...orderedPlayers];
  if (list.length % 2 !== 0) {
    list.push(null); // Ghost bye slot for odd counts
  }

  const totalSlots = list.length;
  const totalRounds = totalSlots - 1;
  const half = totalSlots / 2;
  const safeTables = Math.max(1, tablesCount);
  const matches: Match[] = [];

  const rotating = list.slice(1);
  let matchCounter = 1;

  for (let r = 1; r <= totalRounds; r++) {
    const roundPlayers = [list[0], ...rotating];
    for (let i = 0; i < half; i++) {
      const pA = roundPlayers[i];
      const pB = roundPlayers[totalSlots - 1 - i];
      if (!pA || !pB) continue;

      const swapHome = r % 2 === 0 && i === 0;
      const playerA = swapHome ? pB : pA;
      const playerB = swapHome ? pA : pB;

      matches.push(
        buildBaseMatch({
          id: makeMatchId(idPrefix, r, matchCounter),
          ownerId,
          championshipId,
          stage,
          groupName,
          round: r,
          roundLabel: groupName ? `${groupName} · Rodada ${r}` : `Rodada ${r}`,
          matchNumber: matchCounter,
          tableNumber: ((matchCounter - 1) % safeTables) + 1,
          playerAId: playerA.id,
          playerBId: playerB.id,
        })
      );
      matchCounter++;
    }
    // Rotate clockwise
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  return matches;
}

/**
 * 3) Groups + Knockout (Snake-seeded balanced groups of 3–4 athletes)
 */
export function generateGroupsMatches(params: {
  championshipId: string;
  ownerId: string;
  orderedPlayers: Player[];
  tablesCount: number;
}): Match[] {
  const { championshipId, ownerId, orderedPlayers, tablesCount } = params;
  const n = orderedPlayers.length;
  if (n < 4) {
    // Fallback cleanly to round robin group A if < 4 athletes
    return generateRoundRobinMatches({
      championshipId,
      ownerId,
      orderedPlayers,
      tablesCount,
      stage: 'group',
      groupName: 'Grupo A',
      idPrefix: 'grpA',
    });
  }

  const groupCount = n >= 24 ? 8 : n >= 12 ? 4 : 2;
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const groups: Player[][] = Array.from({ length: groupCount }, () => []);

  // Snake seeding (1->A, 2->B, 3->B, 4->A...) for fair seed balance
  orderedPlayers.forEach((player, idx) => {
    const block = Math.floor(idx / groupCount);
    const pos = idx % groupCount;
    const targetGroup = block % 2 === 0 ? pos : groupCount - 1 - pos;
    groups[targetGroup].push(player);
  });

  const allMatches: Match[] = [];
  groups.forEach((groupPlayers, gIdx) => {
    const label = `Grupo ${letters[gIdx] || gIdx + 1}`;
    const groupMatches = generateRoundRobinMatches({
      championshipId,
      ownerId,
      orderedPlayers: groupPlayers,
      tablesCount,
      stage: 'group',
      groupName: label,
      idPrefix: `grp${letters[gIdx] || gIdx + 1}`,
    });
    allMatches.push(...groupMatches);
  });

  // Renumber matchNumbers cleanly within each round
  const byRound = new Map<number, Match[]>();
  allMatches.forEach((m) => {
    const arr = byRound.get(m.round) || [];
    arr.push(m);
    byRound.set(m.round, arr);
  });

  const safeTables = Math.max(1, tablesCount);
  const normalized: Match[] = [];
  Array.from(byRound.keys())
    .sort((a, b) => a - b)
    .forEach((r) => {
      const arr = byRound.get(r) || [];
      arr.forEach((m, idx) => {
        normalized.push({
          ...m,
          matchNumber: idx + 1,
          tableNumber: (idx % safeTables) + 1,
        });
      });
    });

  return normalized;
}

/**
 * Dispatcher for all 3 tournament formats.
 */
export function generateChampionshipMatches(params: {
  championshipId: string;
  ownerId: string;
  format: ChampionshipFormat;
  orderedPlayers: Player[];
  tablesCount: number;
}): Match[] {
  const { championshipId, ownerId, format, orderedPlayers, tablesCount } = params;

  if (format === 'round_robin') {
    return generateRoundRobinMatches({
      championshipId,
      ownerId,
      orderedPlayers,
      tablesCount,
    });
  }

  if (format === 'groups_knockout') {
    return generateGroupsMatches({
      championshipId,
      ownerId,
      orderedPlayers,
      tablesCount,
    });
  }

  // 'knockout' or 'single_elimination'
  return generateSingleEliminationMatches({
    championshipId,
    ownerId,
    orderedPlayers,
    tablesCount,
  });
}

/**
 * Computes ITTF-style standings table for Round Robin or a specific Group.
 */
export function computeStandings(
  matches: Match[],
  players: Player[],
  groupFilter?: string
): StandingRow[] {
  const relevantMatches = groupFilter
    ? matches.filter((m) => m.groupName === groupFilter)
    : matches.filter((m) => m.stage === 'round_robin' || m.stage === 'group');

  const participantIds = new Set<string>();
  relevantMatches.forEach((m) => {
    if (m.playerAId) participantIds.add(m.playerAId);
    if (m.playerBId) participantIds.add(m.playerBId);
  });

  // If no matches exist yet, show all players
  if (participantIds.size === 0 && !groupFilter) {
    players.forEach((p) => participantIds.add(p.id));
  }

  const map = new Map<string, StandingRow>();
  participantIds.forEach((pid) => {
    map.set(pid, {
      playerId: pid,
      played: 0,
      wins: 0,
      losses: 0,
      setsWon: 0,
      setsLost: 0,
      setsDiff: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointsDiff: 0,
      tablePoints: 0,
    });
  });

  relevantMatches
    .filter((m) => m.status === 'finished' && !m.isBye && m.playerAId && m.playerBId)
    .forEach((m) => {
      const rowA = map.get(m.playerAId!);
      const rowB = map.get(m.playerBId!);
      if (!rowA || !rowB) return;

      rowA.played += 1;
      rowB.played += 1;
      rowA.setsWon += m.setsWonA;
      rowA.setsLost += m.setsWonB;
      rowB.setsWon += m.setsWonB;
      rowB.setsLost += m.setsWonA;

      let ptsA = 0;
      let ptsB = 0;
      m.setsHistory.forEach((s) => {
        ptsA += s.scoreA;
        ptsB += s.scoreB;
      });
      rowA.pointsFor += ptsA;
      rowA.pointsAgainst += ptsB;
      rowB.pointsFor += ptsB;
      rowB.pointsAgainst += ptsA;

      if (m.winnerId === m.playerAId) {
        rowA.wins += 1;
        rowA.tablePoints += 2;
        rowB.losses += 1;
        rowB.tablePoints += 1;
      } else if (m.winnerId === m.playerBId) {
        rowB.wins += 1;
        rowB.tablePoints += 2;
        rowA.losses += 1;
        rowA.tablePoints += 1;
      }
    });

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    setsDiff: r.setsWon - r.setsLost,
    pointsDiff: r.pointsFor - r.pointsAgainst,
  }));

  rows.sort((a, b) => {
    if (b.tablePoints !== a.tablePoints) return b.tablePoints - a.tablePoints;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.setsDiff !== a.setsDiff) return b.setsDiff - a.setsDiff;
    return b.pointsDiff - a.pointsDiff;
  });

  return rows;
}

/**
 * Generates Knockout Playoffs taking the Top 2 athletes from each completed group (cross-paired A1 vs B2, B1 vs A2).
 */
export function generatePlayoffsFromGroups(params: {
  championshipId: string;
  ownerId: string;
  existingMatches: Match[];
  players: Player[];
  tablesCount: number;
}): Match[] {
  const { championshipId, ownerId, existingMatches, players, tablesCount } = params;
  const groupNames = Array.from(
    new Set(
      existingMatches
        .filter((m) => m.stage === 'group' && m.groupName)
        .map((m) => m.groupName!)
    )
  ).sort();

  if (groupNames.length === 0) return [];

  const firstPlace: Player[] = [];
  const secondPlace: Player[] = [];
  const playerMap = new Map(players.map((p) => [p.id, p]));

  groupNames.forEach((gName) => {
    const standings = computeStandings(existingMatches, players, gName);
    if (standings[0]) {
      const p1 = playerMap.get(standings[0].playerId);
      if (p1) firstPlace.push(p1);
    }
    if (standings[1]) {
      const p2 = playerMap.get(standings[1].playerId);
      if (p2) secondPlace.push(p2);
    }
  });

  // Cross-seed: winners placed first, runners-up reversed so A1 faces B2 on opposite halves
  const qualifiers = [...firstPlace, ...secondPlace.reverse()];
  const maxGroupRound = existingMatches.reduce(
    (max, m) => Math.max(max, m.round),
    1
  );

  return generateSingleEliminationMatches({
    championshipId,
    ownerId,
    orderedPlayers: qualifiers,
    tablesCount,
    startingRound: maxGroupRound + 1,
    idPrefix: 'playoff',
  });
}
