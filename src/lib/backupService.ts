import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BLUEPRINT_LIMITS,
  createChampionship,
  sanitizeRulesConfig,
} from './championshipService';
import { createEmptyPlayerStats } from '../types/player';
import type {
  Championship,
  ChampionshipFormat,
  ChampionshipStatus,
  RulesConfig,
} from '../types/arena';
import type { Match, MatchEventSnapshot, SetScore } from '../types/match';
import type { UnlockedAchievementRecord } from '../types/achievement';
import type { MonogramStyle, Player, PlayerStats } from '../types/player';

export interface ArenaBackupPlayer {
  id: string;
  name: string;
  nickname: string;
  clubOrTeam: string;
  seed: number;
  photoDataUrl: string;
  monogramStyle: MonogramStyle;
  stats: PlayerStats;
  unlockedAchievements: UnlockedAchievementRecord[];
}

export interface ArenaBackupMatch {
  id: string;
  stage: Match['stage'];
  groupName: string | null;
  round: number;
  roundLabel: string;
  matchNumber: number;
  tableNumber: number;
  playerAId: string | null;
  playerBId: string | null;
  isBye: boolean;
  status: Match['status'];
  setsHistory: SetScore[];
  currentSetScoreA: number;
  currentSetScoreB: number;
  setsWonA: number;
  setsWonB: number;
  initialServer: 'A' | 'B';
  currentServer: 'A' | 'B';
  sidesSwapped: boolean;
  sideSwapPending: boolean;
  winnerId: string | null;
  nextMatchId: string | null;
  nextMatchSlot: 'A' | 'B' | null;
  momentumStreak: { player: 'A' | 'B' | null; count: number };
  savedMatchPointsA: number;
  savedMatchPointsB: number;
  eventLog: MatchEventSnapshot[];
}

export interface ArenaBackupPayload {
  app: 'ARENA_OS';
  version: 1;
  exportedAt: string;
  championship: {
    name: string;
    sportId: string;
    presetId: string;
    rulesConfig: RulesConfig;
    format: ChampionshipFormat;
    tablesCount: number;
    status: ChampionshipStatus;
    isPublic: boolean;
    featuredMatchId: string;
  };
  players: ArenaBackupPlayer[];
  matches: ArenaBackupMatch[];
}

const VALID_FORMATS = new Set<string>([
  'knockout',
  'single_elimination',
  'groups_knockout',
  'round_robin',
  'quick_match',
]);

const VALID_STATUSES = new Set<string>(['draft', 'live', 'completed']);
const VALID_MONOGRAMS = new Set<string>(['vermilion', 'bronze', 'alabaster', 'crimson']);
const VALID_STAGES = new Set<string>(['group', 'knockout', 'round_robin']);
const VALID_MATCH_STATUSES = new Set<string>(['pending', 'live', 'finished']);

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Generates and downloads a portable JSON backup containing the championship metadata,
 * full athletes roster (with WebP photos, stats & achievements), and matches history.
 */
export function buildChampionshipBackupPayload(
  championship: Championship,
  players: Player[],
  matches: Match[]
): ArenaBackupPayload {
  return {
    app: 'ARENA_OS',
    version: 1,
    exportedAt: new Date().toISOString(),
    championship: {
      name: championship.name,
      sportId: championship.sportId,
      presetId: championship.presetId,
      rulesConfig: sanitizeRulesConfig(championship.rulesConfig),
      format: championship.format,
      tablesCount: championship.tablesCount,
      status: championship.status,
      isPublic: championship.isPublic,
      featuredMatchId: championship.featuredMatchId || '',
    },
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      nickname: p.nickname || '',
      clubOrTeam: p.clubOrTeam || '',
      seed: p.seed,
      photoDataUrl: p.photoDataUrl || '',
      monogramStyle: p.monogramStyle || 'vermilion',
      stats: p.stats || createEmptyPlayerStats(),
      unlockedAchievements: Array.isArray(p.unlockedAchievements) ? p.unlockedAchievements : [],
    })),
    matches: matches.map((m) => ({
      id: m.id,
      stage: m.stage,
      groupName: m.groupName ?? null,
      round: m.round,
      roundLabel: m.roundLabel,
      matchNumber: m.matchNumber,
      tableNumber: m.tableNumber,
      playerAId: m.playerAId ?? null,
      playerBId: m.playerBId ?? null,
      isBye: Boolean(m.isBye),
      status: m.status,
      setsHistory: Array.isArray(m.setsHistory) ? m.setsHistory : [],
      currentSetScoreA: m.currentSetScoreA,
      currentSetScoreB: m.currentSetScoreB,
      setsWonA: m.setsWonA,
      setsWonB: m.setsWonB,
      initialServer: m.initialServer === 'B' ? 'B' : 'A',
      currentServer: m.currentServer === 'B' ? 'B' : 'A',
      sidesSwapped: Boolean(m.sidesSwapped),
      sideSwapPending: Boolean(m.sideSwapPending),
      winnerId: m.winnerId ?? null,
      nextMatchId: m.nextMatchId ?? null,
      nextMatchSlot: m.nextMatchSlot === 'A' || m.nextMatchSlot === 'B' ? m.nextMatchSlot : null,
      momentumStreak: m.momentumStreak || { player: null, count: 0 },
      savedMatchPointsA: m.savedMatchPointsA || 0,
      savedMatchPointsB: m.savedMatchPointsB || 0,
      eventLog: Array.isArray(m.eventLog) ? m.eventLog : [],
    })),
  };
}

export function downloadChampionshipBackupJson(
  championship: Championship,
  players: Player[],
  matches: Match[]
): { filename: string; sizeKb: number } {
  const payload = buildChampionshipBackupPayload(championship, players, matches);
  const serialized = JSON.stringify(payload, null, 2);
  const blob = new Blob([serialized], { type: 'application/json;charset=utf-8' });
  const filename = `arena-os-backup-${championship.slug}.json`;

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return {
    filename,
    sizeKb: Math.max(1, Math.round(blob.size / 1024)),
  };
}

/**
 * Strictly validates an uploaded JSON string before touching Firestore.
 */
export function parseAndValidateBackupJson(rawText: string): ArenaBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Arquivo inválido ou corrompido. Escolha uma cópia salva pelo ARENA OS.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('O arquivo selecionado não é uma cópia válida de torneio.');
  }

  const root = parsed as Record<string, unknown>;
  if (root.app !== 'ARENA_OS' || root.version !== 1) {
    throw new Error('Este arquivo não é uma cópia oficial salva pelo ARENA OS.');
  }

  const champ = root.championship as Record<string, unknown> | undefined;
  if (!champ || typeof champ !== 'object') {
    throw new Error('Arquivo incompleto: faltam os dados principais do campeonato.');
  }

  const name = typeof champ.name === 'string' ? champ.name.trim() : '';
  if (name.length < BLUEPRINT_LIMITS.NAME_MIN) {
    throw new Error('Nome do campeonato inválido no arquivo selecionado.');
  }

  const sportId =
    typeof champ.sportId === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(champ.sportId)
      ? champ.sportId
      : 'table-tennis';
  const presetId =
    typeof champ.presetId === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(champ.presetId)
      ? champ.presetId
      : 'ittf-official';
  const format = (
    typeof champ.format === 'string' && VALID_FORMATS.has(champ.format) ? champ.format : 'knockout'
  ) as ChampionshipFormat;
  const status = (
    typeof champ.status === 'string' && VALID_STATUSES.has(champ.status) ? champ.status : 'draft'
  ) as ChampionshipStatus;

  const rawRules = (champ.rulesConfig || {}) as Partial<RulesConfig>;
  const rulesConfig = sanitizeRulesConfig({
    pointsPerSet: clampInt(rawRules.pointsPerSet, 1, 150, 11),
    bestOfSets: clampInt(rawRules.bestOfSets, 1, 9, 5),
    winByTwo: typeof rawRules.winByTwo === 'boolean' ? rawRules.winByTwo : true,
    servesPerTurn: clampInt(rawRules.servesPerTurn, 1, 10, 2),
    deuceServesPerTurn: clampInt(rawRules.deuceServesPerTurn, 1, 5, 1),
    switchSidesOnDecidingSetAt: clampInt(rawRules.switchSidesOnDecidingSetAt, 0, 25, 5),
  });

  if (!Array.isArray(root.players) || !Array.isArray(root.matches)) {
    throw new Error('Arquivo incompleto: listas de atletas ou partidas ausentes.');
  }
  if (root.players.length > 256) {
    throw new Error('Este arquivo excede o limite de 256 atletas por campeonato.');
  }
  if (root.matches.length > 512) {
    throw new Error('Este arquivo excede o limite de 512 partidas por campeonato.');
  }

  const players: ArenaBackupPlayer[] = root.players.map((raw, idx) => {
    const p = (raw || {}) as Record<string, unknown>;
    const pName = typeof p.name === 'string' ? p.name.trim().slice(0, 120) : '';
    if (!pName) {
      throw new Error(`Atleta #${idx + 1} no arquivo está sem nome.`);
    }
    const rawStats = (p.stats || {}) as Record<string, unknown>;
    const stats: PlayerStats = {
      wins: clampInt(rawStats.wins, 0, 500, 0),
      losses: clampInt(rawStats.losses, 0, 500, 0),
      setsWon: clampInt(rawStats.setsWon, 0, 2000, 0),
      setsLost: clampInt(rawStats.setsLost, 0, 2000, 0),
      pointsFor: clampInt(rawStats.pointsFor, 0, 50000, 0),
      pointsAgainst: clampInt(rawStats.pointsAgainst, 0, 50000, 0),
      currentStreak: clampInt(rawStats.currentStreak, 0, 500, 0),
      bestStreak: clampInt(rawStats.bestStreak, 0, 500, 0),
    };

    const rawAch = Array.isArray(p.unlockedAchievements) ? p.unlockedAchievements : [];
    const unlockedAchievements: UnlockedAchievementRecord[] = rawAch
      .slice(0, 30)
      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
      .map((a) => ({
        achievementId: String(a.achievementId || '').slice(0, 64),
        unlockedAt: String(a.unlockedAt || new Date().toISOString()).slice(0, 40),
        ...(typeof a.matchId === 'string' ? { matchId: a.matchId.slice(0, 128) } : {}),
      }))
      .filter((a) => a.achievementId.length > 0);

    return {
      id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `legacy-p-${idx + 1}`,
      name: pName,
      nickname: typeof p.nickname === 'string' ? p.nickname.trim().slice(0, 60) : '',
      clubOrTeam: typeof p.clubOrTeam === 'string' ? p.clubOrTeam.trim().slice(0, 80) : '',
      seed: clampInt(p.seed, 1, 256, idx + 1),
      photoDataUrl: typeof p.photoDataUrl === 'string' ? p.photoDataUrl.slice(0, 60000) : '',
      monogramStyle: (
        typeof p.monogramStyle === 'string' && VALID_MONOGRAMS.has(p.monogramStyle)
          ? p.monogramStyle
          : 'vermilion'
      ) as MonogramStyle,
      stats,
      unlockedAchievements,
    };
  });

  const matches: ArenaBackupMatch[] = root.matches.map((raw, idx) => {
    const m = (raw || {}) as Record<string, unknown>;
    const rawMom = (m.momentumStreak || {}) as Record<string, unknown>;
    const momPlayer =
      rawMom.player === 'A' || rawMom.player === 'B' ? rawMom.player : null;

    const rawSets = Array.isArray(m.setsHistory) ? m.setsHistory.slice(0, 15) : [];
    const setsHistory: SetScore[] = rawSets
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, sIdx) => ({
        setNumber: clampInt(s.setNumber, 1, 15, sIdx + 1),
        scoreA: clampInt(s.scoreA, 0, 99, 0),
        scoreB: clampInt(s.scoreB, 0, 99, 0),
        winner: s.winner === 'B' ? 'B' : 'A',
      }));

    return {
      id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `legacy-m-${idx + 1}`,
      stage: (
        typeof m.stage === 'string' && VALID_STAGES.has(m.stage) ? m.stage : 'knockout'
      ) as Match['stage'],
      groupName: typeof m.groupName === 'string' ? m.groupName.slice(0, 40) : null,
      round: clampInt(m.round, 1, 64, 1),
      roundLabel:
        typeof m.roundLabel === 'string' && m.roundLabel.trim()
          ? m.roundLabel.trim().slice(0, 60)
          : `Rodada ${idx + 1}`,
      matchNumber: clampInt(m.matchNumber, 1, 512, idx + 1),
      tableNumber: clampInt(m.tableNumber, 1, 32, 1),
      playerAId: typeof m.playerAId === 'string' ? m.playerAId.slice(0, 128) : null,
      playerBId: typeof m.playerBId === 'string' ? m.playerBId.slice(0, 128) : null,
      isBye: Boolean(m.isBye),
      status: (
        typeof m.status === 'string' && VALID_MATCH_STATUSES.has(m.status) ? m.status : 'pending'
      ) as Match['status'],
      setsHistory,
      currentSetScoreA: clampInt(m.currentSetScoreA, 0, 99, 0),
      currentSetScoreB: clampInt(m.currentSetScoreB, 0, 99, 0),
      setsWonA: clampInt(m.setsWonA, 0, 10, 0),
      setsWonB: clampInt(m.setsWonB, 0, 10, 0),
      initialServer: m.initialServer === 'B' ? 'B' : 'A',
      currentServer: m.currentServer === 'B' ? 'B' : 'A',
      sidesSwapped: Boolean(m.sidesSwapped),
      sideSwapPending: Boolean(m.sideSwapPending),
      winnerId: typeof m.winnerId === 'string' ? m.winnerId.slice(0, 128) : null,
      nextMatchId: typeof m.nextMatchId === 'string' ? m.nextMatchId.slice(0, 128) : null,
      nextMatchSlot: m.nextMatchSlot === 'A' || m.nextMatchSlot === 'B' ? m.nextMatchSlot : null,
      momentumStreak: {
        player: momPlayer,
        count: clampInt(rawMom.count, 0, 99, 0),
      },
      savedMatchPointsA: clampInt(m.savedMatchPointsA, 0, 99, 0),
      savedMatchPointsB: clampInt(m.savedMatchPointsB, 0, 99, 0),
      eventLog: Array.isArray(m.eventLog) ? (m.eventLog.slice(0, 250) as MatchEventSnapshot[]) : [],
    };
  });

  return {
    app: 'ARENA_OS',
    version: 1,
    exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : new Date().toISOString(),
    championship: {
      name: name.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
      sportId,
      presetId,
      rulesConfig,
      format,
      tablesCount: clampInt(champ.tablesCount, 1, 32, 1),
      status,
      isPublic: typeof champ.isPublic === 'boolean' ? champ.isPublic : true,
      featuredMatchId:
        typeof champ.featuredMatchId === 'string' ? champ.featuredMatchId.slice(0, 128) : '',
    },
    players,
    matches,
  };
}

/**
 * Restores a validated ArenaBackupPayload into the currently logged-in organizer's
 * Firestore account with a fresh unique slug and remapped player/match IDs via writeBatch.
 */
export async function restoreChampionshipFromBackup(
  payload: ArenaBackupPayload,
  ownerId: string
): Promise<{ championship: Championship; playersCount: number; matchesCount: number }> {
  const stamp = Date.now().toString(36);
  const playerIdMap = new Map<string, string>();
  const matchIdMap = new Map<string, string>();

  payload.players.forEach((p, idx) => {
    const nextId = `p-${stamp}-${idx.toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    playerIdMap.set(p.id, nextId);
  });

  payload.matches.forEach((m, idx) => {
    const nextId = `m-${stamp}-${idx.toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    matchIdMap.set(m.id, nextId);
  });

  const remappedFeatured = payload.championship.featuredMatchId
    ? matchIdMap.get(payload.championship.featuredMatchId) || ''
    : '';

  const restoredName = payload.championship.name.includes('(Restaurado)')
    ? payload.championship.name
    : `${payload.championship.name} (Restaurado)`.slice(0, BLUEPRINT_LIMITS.NAME_MAX);

  const championship = await createChampionship({
    ownerId,
    name: restoredName,
    sportId: payload.championship.sportId,
    presetId: payload.championship.presetId,
    rulesConfig: payload.championship.rulesConfig,
    format: payload.championship.format,
    tablesCount: payload.championship.tablesCount,
    isPublic: payload.championship.isPublic,
    status: payload.championship.status,
    featuredMatchId: remappedFeatured,
  });

  // Restore Players in safe 200-doc writeBatch chunks
  const playersPath = `championships/${championship.id}/players`;
  try {
    for (let i = 0; i < payload.players.length; i += 200) {
      const chunk = payload.players.slice(i, i + 200);
      const batch = writeBatch(db);
      chunk.forEach((p) => {
        const newId = playerIdMap.get(p.id)!;
        const ref = doc(db, 'championships', championship.id, 'players', newId);
        const remappedAchievements = p.unlockedAchievements.map((u) => ({
          achievementId: u.achievementId,
          unlockedAt: u.unlockedAt,
          ...(u.matchId && matchIdMap.has(u.matchId)
            ? { matchId: matchIdMap.get(u.matchId) }
            : {}),
        }));

        batch.set(ref, {
          ownerId,
          name: p.name,
          nickname: p.nickname,
          clubOrTeam: p.clubOrTeam,
          seed: p.seed,
          photoDataUrl: p.photoDataUrl,
          monogramStyle: p.monogramStyle,
          stats: p.stats,
          unlockedAchievements: remappedAchievements,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, playersPath);
  }

  // Restore Matches in safe 200-doc writeBatch chunks
  const matchesPath = `championships/${championship.id}/matches`;
  try {
    for (let i = 0; i < payload.matches.length; i += 200) {
      const chunk = payload.matches.slice(i, i + 200);
      const batch = writeBatch(db);
      chunk.forEach((m) => {
        const newId = matchIdMap.get(m.id)!;
        const ref = doc(db, 'championships', championship.id, 'matches', newId);
        batch.set(ref, {
          ownerId,
          championshipId: championship.id,
          stage: m.stage,
          groupName: m.groupName,
          round: m.round,
          roundLabel: m.roundLabel,
          matchNumber: m.matchNumber,
          tableNumber: m.tableNumber,
          playerAId: m.playerAId ? playerIdMap.get(m.playerAId) ?? null : null,
          playerBId: m.playerBId ? playerIdMap.get(m.playerBId) ?? null : null,
          isBye: m.isBye,
          status: m.status,
          setsHistory: m.setsHistory,
          currentSetScoreA: m.currentSetScoreA,
          currentSetScoreB: m.currentSetScoreB,
          setsWonA: m.setsWonA,
          setsWonB: m.setsWonB,
          initialServer: m.initialServer,
          currentServer: m.currentServer,
          sidesSwapped: m.sidesSwapped,
          sideSwapPending: m.sideSwapPending,
          winnerId: m.winnerId ? playerIdMap.get(m.winnerId) ?? null : null,
          nextMatchId: m.nextMatchId ? matchIdMap.get(m.nextMatchId) ?? null : null,
          nextMatchSlot: m.nextMatchSlot,
          momentumStreak: m.momentumStreak,
          savedMatchPointsA: m.savedMatchPointsA,
          savedMatchPointsB: m.savedMatchPointsB,
          eventLog: m.eventLog,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, matchesPath);
  }

  return {
    championship,
    playersCount: payload.players.length,
    matchesCount: payload.matches.length,
  };
}
