import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { postDemoSync, subscribeDemoSync } from './demoSync';
import { QA_DEMO_SLUG, QA_STRESS_CHAMPIONSHIP, QA_STRESS_PLAYERS } from '../data/sportPresets';
import {
  createEmptyPlayerStats,
  type MonogramStyle,
  type Player,
  type PlayerFormInput,
} from '../types/player';
import type { UnlockedAchievementRecord } from '../types/achievement';

export const PLAYER_LIMITS = {
  NAME_MIN: 1,
  NAME_MAX: 120,
  NICKNAME_MAX: 60,
  CLUB_MAX: 80,
  SEED_MIN: 1,
  SEED_MAX: 256,
  PHOTO_MAX_CHARS: 60000,
  MAX_ACHIEVEMENTS: 30,
} as const;

const VALID_MONOGRAMS: MonogramStyle[] = ['vermilion', 'bronze', 'alabaster', 'crimson'];

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, n));
}

function generateSafeId(prefix = 'ply'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

export function sanitizePlayerInput(input: PlayerFormInput): PlayerFormInput {
  const name = input.name.trim().slice(0, PLAYER_LIMITS.NAME_MAX);
  if (name.length < PLAYER_LIMITS.NAME_MIN) {
    throw new Error('O nome completo do atleta é obrigatório.');
  }

  const photoDataUrl = (input.photoDataUrl || '').trim();
  if (photoDataUrl.length > PLAYER_LIMITS.PHOTO_MAX_CHARS) {
    throw new Error('A foto excede o limite de 60 KB para armazenamento seguro.');
  }

  const monogramStyle: MonogramStyle = VALID_MONOGRAMS.includes(input.monogramStyle)
    ? input.monogramStyle
    : 'vermilion';

  return {
    name,
    nickname: (input.nickname || '').trim().slice(0, PLAYER_LIMITS.NICKNAME_MAX),
    clubOrTeam: (input.clubOrTeam || '').trim().slice(0, PLAYER_LIMITS.CLUB_MAX),
    seed: clampInt(input.seed, PLAYER_LIMITS.SEED_MIN, PLAYER_LIMITS.SEED_MAX),
    photoDataUrl,
    monogramStyle,
  };
}

// -----------------------------------------------------------------------------
// In-Memory Reactive Store for QA Stress Mode (/admin/demo-qa-stress <-> /live/demo-qa-stress)
// -----------------------------------------------------------------------------
type DemoListener = (players: Player[]) => void;

let demoPlayersState: Player[] = QA_STRESS_PLAYERS.map((p) => ({
  ...p,
  stats: { ...p.stats },
  unlockedAchievements: [...p.unlockedAchievements],
}));
const demoListeners = new Set<DemoListener>();

function emitDemoPlayers(broadcast = true) {
  const sorted = [...demoPlayersState].sort((a, b) => a.seed - b.seed);
  demoListeners.forEach((fn) => fn(sorted));
  if (broadcast) {
    postDemoSync({
      type: 'PLAYERS_UPDATED',
      players: sorted.map((p) => ({
        ...p,
        createdAt: null,
        updatedAt: null,
      })),
    });
  }
}

if (typeof window !== 'undefined') {
  subscribeDemoSync((msg) => {
    if (msg.type === 'PLAYERS_UPDATED') {
      demoPlayersState = msg.players;
      emitDemoPlayers(false);
    } else if (msg.type === 'REQUEST_SYNC') {
      emitDemoPlayers(true);
    }
  });
}

export function isDemoChampionshipId(championshipId: string): boolean {
  return championshipId === QA_STRESS_CHAMPIONSHIP.id || championshipId === QA_DEMO_SLUG;
}

export function resetDemoQaPlayers() {
  demoPlayersState = QA_STRESS_PLAYERS.map((p) => ({
    ...p,
    stats: { ...p.stats },
    unlockedAchievements: [...p.unlockedAchievements],
  }));
  emitDemoPlayers(true);
}

// -----------------------------------------------------------------------------
// Public Player Service API (Firestore Client SDK + Demo QA Compatibility)
// -----------------------------------------------------------------------------

export function subscribeToPlayers(
  championshipId: string,
  onData: (players: Player[], fromCache: boolean) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (isDemoChampionshipId(championshipId)) {
    const listener: DemoListener = (items) => onData(items, false);
    demoListeners.add(listener);
    onData([...demoPlayersState].sort((a, b) => a.seed - b.seed), false);
    return () => {
      demoListeners.delete(listener);
    };
  }

  const path = `championships/${championshipId}/players`;
  const q = query(
    collection(db, 'championships', championshipId, 'players'),
    orderBy('seed', 'asc'),
    limit(256)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const players: Player[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Player, 'id'>),
      }));
      onData(players, snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites);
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

export async function addPlayer(
  championshipId: string,
  ownerId: string,
  rawInput: PlayerFormInput
): Promise<Player> {
  const clean = sanitizePlayerInput(rawInput);
  const playerId = generateSafeId('ply');

  if (isDemoChampionshipId(championshipId)) {
    const created: Player = {
      id: playerId,
      ownerId: 'demo-organizer',
      ...clean,
      stats: createEmptyPlayerStats(),
      unlockedAchievements: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    demoPlayersState = [...demoPlayersState, created];
    emitDemoPlayers();
    return created;
  }

  const path = `championships/${championshipId}/players/${playerId}`;
  const payload = {
    ownerId,
    ...clean,
    stats: createEmptyPlayerStats(),
    unlockedAchievements: [] as UnlockedAchievementRecord[],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'championships', championshipId, 'players', playerId), payload);
    return {
      id: playerId,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePlayer(
  championshipId: string,
  playerId: string,
  rawInput: PlayerFormInput
): Promise<void> {
  const clean = sanitizePlayerInput(rawInput);

  if (isDemoChampionshipId(championshipId)) {
    demoPlayersState = demoPlayersState.map((p) =>
      p.id === playerId ? { ...p, ...clean, updatedAt: new Date() } : p
    );
    emitDemoPlayers();
    return;
  }

  const path = `championships/${championshipId}/players/${playerId}`;
  try {
    await updateDoc(doc(db, 'championships', championshipId, 'players', playerId), {
      name: clean.name,
      nickname: clean.nickname,
      clubOrTeam: clean.clubOrTeam,
      seed: clean.seed,
      photoDataUrl: clean.photoDataUrl,
      monogramStyle: clean.monogramStyle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removePlayer(championshipId: string, playerId: string): Promise<void> {
  if (isDemoChampionshipId(championshipId)) {
    demoPlayersState = demoPlayersState.filter((p) => p.id !== playerId);
    emitDemoPlayers();
    return;
  }

  const path = `championships/${championshipId}/players/${playerId}`;
  try {
    await deleteDoc(doc(db, 'championships', championshipId, 'players', playerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface BulkImportRow {
  name: string;
  nickname: string;
  clubOrTeam: string;
}

export function parseBulkImportText(rawText: string): BulkImportRow[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((s) => s.trim());
      return {
        name: (parts[0] || '').slice(0, PLAYER_LIMITS.NAME_MAX),
        nickname: (parts[1] || '').slice(0, PLAYER_LIMITS.NICKNAME_MAX),
        clubOrTeam: (parts[2] || '').slice(0, PLAYER_LIMITS.CLUB_MAX),
      };
    })
    .filter((row) => row.name.length >= PLAYER_LIMITS.NAME_MIN);
}

export async function bulkAddPlayers(
  championshipId: string,
  ownerId: string,
  rows: BulkImportRow[],
  startingSeed: number
): Promise<Player[]> {
  if (rows.length === 0) return [];

  const createdList: Player[] = [];
  const styles: MonogramStyle[] = ['vermilion', 'bronze', 'alabaster', 'crimson'];

  if (isDemoChampionshipId(championshipId)) {
    rows.forEach((row, idx) => {
      const seed = clampInt(startingSeed + idx, PLAYER_LIMITS.SEED_MIN, PLAYER_LIMITS.SEED_MAX);
      const p: Player = {
        id: generateSafeId(`ply${idx}`),
        ownerId: 'demo-organizer',
        name: row.name,
        nickname: row.nickname,
        clubOrTeam: row.clubOrTeam,
        seed,
        photoDataUrl: '',
        monogramStyle: styles[(startingSeed + idx) % styles.length],
        stats: createEmptyPlayerStats(),
        unlockedAchievements: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      createdList.push(p);
    });
    demoPlayersState = [...demoPlayersState, ...createdList];
    emitDemoPlayers();
    return createdList;
  }

  const path = `championships/${championshipId}/players`;
  try {
    // Firestore batch limit is 500; chunk safely at 200
    for (let offset = 0; offset < rows.length; offset += 200) {
      const chunk = rows.slice(offset, offset + 200);
      const batch = writeBatch(db);

      chunk.forEach((row, idx) => {
        const globalIdx = offset + idx;
        const playerId = generateSafeId(`ply${globalIdx}`);
        const seed = clampInt(
          startingSeed + globalIdx,
          PLAYER_LIMITS.SEED_MIN,
          PLAYER_LIMITS.SEED_MAX
        );
        const monogramStyle = styles[(startingSeed + globalIdx) % styles.length];
        const ref = doc(db, 'championships', championshipId, 'players', playerId);
        const payload = {
          ownerId,
          name: row.name.slice(0, PLAYER_LIMITS.NAME_MAX),
          nickname: row.nickname.slice(0, PLAYER_LIMITS.NICKNAME_MAX),
          clubOrTeam: row.clubOrTeam.slice(0, PLAYER_LIMITS.CLUB_MAX),
          seed,
          photoDataUrl: '',
          monogramStyle,
          stats: createEmptyPlayerStats(),
          unlockedAchievements: [] as UnlockedAchievementRecord[],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(ref, payload);
        createdList.push({
          id: playerId,
          ...payload,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      });

      await batch.commit();
    }
    return createdList;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reorderPlayerSeeds(
  championshipId: string,
  orderedPlayers: Player[]
): Promise<void> {
  if (isDemoChampionshipId(championshipId)) {
    const seedMap = new Map<string, number>();
    orderedPlayers.forEach((p, idx) => seedMap.set(p.id, idx + 1));
    demoPlayersState = demoPlayersState.map((p) => {
      const nextSeed = seedMap.get(p.id);
      return nextSeed !== undefined ? { ...p, seed: nextSeed, updatedAt: new Date() } : p;
    });
    emitDemoPlayers();
    return;
  }

  const path = `championships/${championshipId}/players`;
  try {
    const batch = writeBatch(db);
    let dirtyCount = 0;

    orderedPlayers.forEach((player, idx) => {
      const targetSeed = clampInt(idx + 1, PLAYER_LIMITS.SEED_MIN, PLAYER_LIMITS.SEED_MAX);
      if (player.seed !== targetSeed) {
        const ref = doc(db, 'championships', championshipId, 'players', player.id);
        batch.update(ref, {
          seed: targetSeed,
          updatedAt: serverTimestamp(),
        });
        dirtyCount++;
      }
    });

    if (dirtyCount > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function grantAchievementToPlayer(
  championshipId: string,
  player: Player,
  achievementId: string,
  matchId?: string
): Promise<boolean> {
  const alreadyHas = player.unlockedAchievements.some(
    (entry) => entry.achievementId === achievementId
  );
  if (alreadyHas) return false;
  if (player.unlockedAchievements.length >= PLAYER_LIMITS.MAX_ACHIEVEMENTS) return false;

  const newRecord: UnlockedAchievementRecord = {
    achievementId,
    unlockedAt: new Date().toISOString(),
    ...(matchId ? { matchId } : {}),
  };
  const updatedList = [...player.unlockedAchievements, newRecord];

  if (isDemoChampionshipId(championshipId)) {
    demoPlayersState = demoPlayersState.map((p) =>
      p.id === player.id
        ? { ...p, unlockedAchievements: updatedList, updatedAt: new Date() }
        : p
    );
    emitDemoPlayers();
    return true;
  }

  const path = `championships/${championshipId}/players/${player.id}`;
  try {
    await updateDoc(doc(db, 'championships', championshipId, 'players', player.id), {
      unlockedAchievements: updatedList,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface PlayerMatchStatsDelta {
  won: boolean;
  setsWon: number;
  setsLost: number;
  pointsFor: number;
  pointsAgainst: number;
}

export async function recordPlayerMatchResult(
  championshipId: string,
  player: Player,
  delta: PlayerMatchStatsDelta
): Promise<void> {
  const nextStreak = delta.won ? player.stats.currentStreak + 1 : 0;
  const nextStats = {
    wins: player.stats.wins + (delta.won ? 1 : 0),
    losses: player.stats.losses + (delta.won ? 0 : 1),
    setsWon: player.stats.setsWon + Math.max(0, delta.setsWon),
    setsLost: player.stats.setsLost + Math.max(0, delta.setsLost),
    pointsFor: player.stats.pointsFor + Math.max(0, delta.pointsFor),
    pointsAgainst: player.stats.pointsAgainst + Math.max(0, delta.pointsAgainst),
    currentStreak: nextStreak,
    bestStreak: Math.max(player.stats.bestStreak, nextStreak),
  };

  if (isDemoChampionshipId(championshipId)) {
    demoPlayersState = demoPlayersState.map((p) =>
      p.id === player.id ? { ...p, stats: nextStats, updatedAt: new Date() } : p
    );
    emitDemoPlayers();
    return;
  }

  const path = `championships/${championshipId}/players/${player.id}`;
  try {
    await updateDoc(doc(db, 'championships', championshipId, 'players', player.id), {
      stats: nextStats,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function computeBracketPowerInfo(count: number): {
  nextPowerOfTwo: number;
  byesCount: number;
} {
  if (count <= 2) return { nextPowerOfTwo: 2, byesCount: Math.max(0, 2 - count) };
  let pow = 2;
  while (pow < count) {
    pow *= 2;
  }
  return {
    nextPowerOfTwo: pow,
    byesCount: pow - count,
  };
}
