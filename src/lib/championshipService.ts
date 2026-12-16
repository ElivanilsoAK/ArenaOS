import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { QA_STRESS_PLAYERS } from '../data/sportPresets';
import { createEmptyPlayerStats } from '../types/player';
import type {
  Championship,
  ChampionshipFormat,
  ChampionshipStatus,
  RulesConfig,
} from '../types/arena';
import type { MonogramStyle, Player } from '../types/player';

// Blueprint maxLength / pattern synchronization
export const BLUEPRINT_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 120,
  SLUG_MIN: 3,
  SLUG_MAX: 80,
  SLUG_REGEX: /^[a-z0-9-]+$/,
  TABLES_MIN: 1,
  TABLES_MAX: 32,
  POINTS_MIN: 1,
  POINTS_MAX: 150,
  SETS_MIN: 1,
  SETS_MAX: 9,
  SERVES_MIN: 1,
  SERVES_MAX: 10,
  DEUCE_SERVES_MIN: 1,
  DEUCE_SERVES_MAX: 5,
  SWITCH_AT_MIN: 0,
  SWITCH_AT_MAX: 25,
} as const;

export function normalizeSlugInput(raw: string): string {
  const trimmed = raw.trim();
  // Support pasting full URLs like https://.../live/my-slug or /live/my-slug
  const liveMatch = trimmed.match(/\/live\/([^/?#\s]+)/i);
  const candidate = liveMatch ? liveMatch[1] : trimmed;
  return candidate
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BLUEPRINT_LIMITS.SLUG_MAX);
}

export function slugifyChampionshipName(rawName: string): string {
  const base = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  const safeBase = base.length >= 3 ? base : `arena-${base || 'torneio'}`;
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${safeBase}-${suffix}`.slice(0, BLUEPRINT_LIMITS.SLUG_MAX);
}

function clampInt(value: number, min: number, max: number): number {
  const n = Math.round(Number.isFinite(value) ? value : min);
  return Math.max(min, Math.min(max, n));
}

export function sanitizeRulesConfig(rules: RulesConfig): RulesConfig {
  return {
    pointsPerSet: clampInt(
      rules.pointsPerSet,
      BLUEPRINT_LIMITS.POINTS_MIN,
      BLUEPRINT_LIMITS.POINTS_MAX
    ),
    bestOfSets: clampInt(rules.bestOfSets, BLUEPRINT_LIMITS.SETS_MIN, BLUEPRINT_LIMITS.SETS_MAX),
    winByTwo: Boolean(rules.winByTwo),
    servesPerTurn: clampInt(
      rules.servesPerTurn,
      BLUEPRINT_LIMITS.SERVES_MIN,
      BLUEPRINT_LIMITS.SERVES_MAX
    ),
    deuceServesPerTurn: clampInt(
      rules.deuceServesPerTurn,
      BLUEPRINT_LIMITS.DEUCE_SERVES_MIN,
      BLUEPRINT_LIMITS.DEUCE_SERVES_MAX
    ),
    switchSidesOnDecidingSetAt: clampInt(
      rules.switchSidesOnDecidingSetAt,
      BLUEPRINT_LIMITS.SWITCH_AT_MIN,
      BLUEPRINT_LIMITS.SWITCH_AT_MAX
    ),
  };
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Organizador')
    .trim()
    .slice(0, 120);
  const email = (user.email || 'unknown@arena.os').trim().slice(0, 254);
  const photoURL = (user.photoURL || '').trim().slice(0, 500);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateChampionshipInput {
  ownerId: string;
  name: string;
  customSlug?: string;
  sportId: string;
  presetId: string;
  rulesConfig: RulesConfig;
  format: ChampionshipFormat;
  tablesCount: number;
  isPublic?: boolean;
  status?: ChampionshipStatus;
  featuredMatchId?: string;
}

function appendShortRandomSuffix(baseSlug: string): string {
  const cleanBase = baseSlug.replace(/-+$/g, '').slice(0, BLUEPRINT_LIMITS.SLUG_MAX - 5);
  const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, 'x');
  return `${cleanBase || 'arena-torneio'}-${suffix}`.slice(0, BLUEPRINT_LIMITS.SLUG_MAX);
}

function isSlugCollisionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const msg = 'message' in error ? String((error as { message?: unknown }).message || '') : '';
  return (
    code.includes('permission-denied') ||
    code.includes('already-exists') ||
    /permission|already exists/i.test(msg)
  );
}

export async function createChampionship(input: CreateChampionshipInput): Promise<Championship> {
  const cleanName = input.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX);
  if (cleanName.length < BLUEPRINT_LIMITS.NAME_MIN) {
    throw new Error('O nome do campeonato precisa ter pelo menos 2 caracteres.');
  }

  const hasCustomSlug = Boolean(input.customSlug && input.customSlug.trim().length > 0);
  let baseSlug = hasCustomSlug
    ? normalizeSlugInput(input.customSlug!)
    : slugifyChampionshipName(cleanName);

  if (baseSlug.length < BLUEPRINT_LIMITS.SLUG_MIN || !BLUEPRINT_LIMITS.SLUG_REGEX.test(baseSlug)) {
    baseSlug = slugifyChampionshipName(cleanName);
  }

  let slug = baseSlug;

  // Check visible duplicates (public tournaments and the organizer's own private tournaments)
  const [publicCheck, ownerCheck] = await Promise.all([
    getDocs(
      query(
        collection(db, 'championships'),
        where('slug', '==', slug),
        where('isPublic', '==', true),
        limit(1)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'championships'),
        where('slug', '==', slug),
        where('ownerId', '==', input.ownerId),
        limit(1)
      )
    ).catch(() => null),
  ]);

  if ((publicCheck && !publicCheck.empty) || (ownerCheck && !ownerCheck.empty)) {
    slug = appendShortRandomSuffix(baseSlug);
  }

  const sanitizedRules = sanitizeRulesConfig(input.rulesConfig);
  const tablesCount = clampInt(
    input.tablesCount,
    BLUEPRINT_LIMITS.TABLES_MIN,
    BLUEPRINT_LIMITS.TABLES_MAX
  );

  // Retry with a fresh random suffix if another organizer owns a private tournament with the same doc ID
  const maxAttempts = 4;
  let lastError: unknown = null;
  let lastPath = `championships/${slug}`;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidateSlug = attempt === 0 ? slug : appendShortRandomSuffix(baseSlug);
    const championshipId = candidateSlug;
    const path = `championships/${championshipId}`;
    lastPath = path;

    const payload = {
      ownerId: input.ownerId,
      slug: candidateSlug,
      name: cleanName,
      sportId: input.sportId.slice(0, 64),
      presetId: input.presetId.slice(0, 64),
      rulesConfig: sanitizedRules,
      format: input.format,
      tablesCount,
      status: (input.status ?? 'draft') as ChampionshipStatus,
      featuredMatchId: (input.featuredMatchId ?? '').slice(0, 128),
      isPublic: input.isPublic ?? true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'championships', championshipId), payload);
      return {
        id: championshipId,
        ...payload,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts - 1 && isSlugCollisionError(error)) {
        continue;
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  handleFirestoreError(lastError, OperationType.CREATE, lastPath);
}

export function subscribeOwnerChampionships(
  ownerId: string,
  onData: (championships: Championship[], fromCache: boolean) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'championships';
  const q = query(
    collection(db, path),
    where('ownerId', '==', ownerId),
    limit(50)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: Championship[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Championship, 'id'>),
      }));
      items.sort((a, b) => {
        const aTime =
          a.updatedAt && typeof (a.updatedAt as { toMillis?: () => number }).toMillis === 'function'
            ? (a.updatedAt as { toMillis: () => number }).toMillis()
            : 0;
        const bTime =
          b.updatedAt && typeof (b.updatedAt as { toMillis?: () => number }).toMillis === 'function'
            ? (b.updatedAt as { toMillis: () => number }).toMillis()
            : 0;
        return bTime - aTime;
      });
      onData(items, snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites);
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

export function subscribeChampionshipBySlug(
  slug: string,
  mode: 'owner' | 'public',
  ownerId: string | undefined,
  onData: (championship: Championship | null, fromCache: boolean) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `championships`;
  const constraints =
    mode === 'owner' && ownerId
      ? [where('slug', '==', slug), where('ownerId', '==', ownerId), limit(1)]
      : [where('slug', '==', slug), where('isPublic', '==', true), limit(1)];

  const q = query(collection(db, path), ...constraints);

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.empty) {
        onData(null, snapshot.metadata.fromCache);
        return;
      }
      const d = snapshot.docs[0];
      onData(
        { id: d.id, ...(d.data() as Omit<Championship, 'id'>) },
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

export async function updateChampionshipStatus(
  championshipId: string,
  status: ChampionshipStatus
): Promise<void> {
  const path = `championships/${championshipId}`;
  try {
    await updateDoc(doc(db, 'championships', championshipId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFeaturedMatch(
  championshipId: string,
  featuredMatchId: string
): Promise<void> {
  const path = `championships/${championshipId}`;
  try {
    await updateDoc(doc(db, 'championships', championshipId), {
      featuredMatchId: featuredMatchId.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChampionshipDetails(
  championshipId: string,
  details: { name: string; tablesCount: number }
): Promise<void> {
  const cleanName = details.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX);
  if (cleanName.length < BLUEPRINT_LIMITS.NAME_MIN) {
    throw new Error('O nome do campeonato precisa ter pelo menos 2 caracteres.');
  }
  const tablesCount = clampInt(
    details.tablesCount,
    BLUEPRINT_LIMITS.TABLES_MIN,
    BLUEPRINT_LIMITS.TABLES_MAX
  );

  const path = `championships/${championshipId}`;
  try {
    await updateDoc(doc(db, 'championships', championshipId), {
      name: cleanName,
      tablesCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface DuplicateChampionshipInput {
  source: Championship;
  ownerId: string;
  newName: string;
  copyPlayers: boolean;
}

/**
 * Clones an existing championship (rules, format, sport, tables) into a fresh 'draft' edition
 * with a unique slug, optionally copying athletes (WebP photos & seeds) with zeroed stats.
 */
export async function duplicateChampionship(
  input: DuplicateChampionshipInput
): Promise<{ championship: Championship; copiedPlayersCount: number }> {
  const created = await createChampionship({
    ownerId: input.ownerId,
    name: input.newName,
    sportId: input.source.sportId,
    presetId: input.source.presetId,
    rulesConfig: input.source.rulesConfig,
    format: input.source.format,
    tablesCount: input.source.tablesCount,
    isPublic: input.source.isPublic,
  });

  let copiedPlayersCount = 0;

  if (input.copyPlayers) {
    let sourcePlayers: Player[] = [];
    if (input.source.isDemo) {
      sourcePlayers = QA_STRESS_PLAYERS;
    } else {
      const snap = await getDocs(
        query(collection(db, 'championships', input.source.id, 'players'), limit(256))
      );
      sourcePlayers = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Player, 'id'>),
      }));
    }

    sourcePlayers.sort((a, b) => a.seed - b.seed);

    const path = `championships/${created.id}/players`;
    try {
      for (let i = 0; i < sourcePlayers.length; i += 200) {
        const chunk = sourcePlayers.slice(i, i + 200);
        const batch = writeBatch(db);
        chunk.forEach((p, idx) => {
          const newId = `p-${Date.now().toString(36)}-${(i + idx).toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 6)}`;
          const ref = doc(db, 'championships', created.id, 'players', newId);
          batch.set(ref, {
            ownerId: input.ownerId,
            name: p.name.trim().slice(0, 120),
            nickname: (p.nickname || '').trim().slice(0, 60),
            clubOrTeam: (p.clubOrTeam || '').trim().slice(0, 80),
            seed: Math.max(1, Math.min(256, Math.round(p.seed || i + idx + 1))),
            photoDataUrl: (p.photoDataUrl || '').slice(0, 60000),
            monogramStyle: p.monogramStyle || 'vermilion',
            stats: createEmptyPlayerStats(),
            unlockedAchievements: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
      copiedPlayersCount = sourcePlayers.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  return { championship: created, copiedPlayersCount };
}

export async function deleteChampionship(championshipId: string): Promise<void> {
  const path = `championships/${championshipId}`;
  try {
    await deleteDoc(doc(db, 'championships', championshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Deletes players and matches subcollections in safe 200-doc batches BEFORE deleting
 * the parent championship document (ensuring ownsChampionship(championshipId) passes).
 */
export async function deleteChampionshipWithSubcollections(
  championshipId: string
): Promise<void> {
  const path = `championships/${championshipId}`;
  try {
    const subcollections = ['matches', 'players'] as const;
    for (const sub of subcollections) {
      const snap = await getDocs(
        query(collection(db, 'championships', championshipId, sub), limit(500))
      );
      if (!snap.empty) {
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += 200) {
          const batch = writeBatch(db);
          docs.slice(i, i + 200).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    }

    await deleteDoc(doc(db, 'championships', championshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Lightweight public lookup used by the Landing Page Spectator Portal
 * to verify if a championship slug exists before navigating.
 */
export async function checkPublicChampionshipBySlug(
  rawSlug: string
): Promise<Championship | null> {
  const slug = normalizeSlugInput(rawSlug);
  if (slug.length < BLUEPRINT_LIMITS.SLUG_MIN) return null;

  try {
    const snap = await getDocs(
      query(
        collection(db, 'championships'),
        where('slug', '==', slug),
        where('isPublic', '==', true),
        limit(1)
      )
    );
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<Championship, 'id'>) };
  } catch {
    return null;
  }
}

/**
 * Lightweight client-side query fetching up to `maxCount` (default 4) recent public
 * championships currently marked as `live`, without requiring composite indexes.
 */
export async function fetchRecentPublicLiveChampionships(
  maxCount = 4
): Promise<Championship[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'championships'),
        where('isPublic', '==', true),
        where('status', '==', 'live'),
        limit(16)
      )
    );
    const items: Championship[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Championship, 'id'>),
    }));
    items.sort((a, b) => {
      const aMs =
        a.updatedAt && typeof (a.updatedAt as { toMillis?: () => number }).toMillis === 'function'
          ? (a.updatedAt as { toMillis: () => number }).toMillis()
          : 0;
      const bMs =
        b.updatedAt && typeof (b.updatedAt as { toMillis?: () => number }).toMillis === 'function'
          ? (b.updatedAt as { toMillis: () => number }).toMillis()
          : 0;
      return bMs - aMs;
    });
    return items.slice(0, maxCount);
  } catch {
    return [];
  }
}

export interface QuickMatchPlayerInput {
  name: string;
  nickname?: string;
  photoDataUrl?: string;
  monogramStyle?: MonogramStyle;
}

export interface CreateQuickMatchInput {
  ownerId: string;
  sportId: string;
  presetId: string;
  rulesConfig: RulesConfig;
  playerA: QuickMatchPlayerInput;
  playerB: QuickMatchPlayerInput;
}

/**
 * Creates a standalone 1v1 Quick Match ("Desafio X1") in Firestore:
 * - Championship with format: 'quick_match', status: 'live', tablesCount: 1, featuredMatchId: matchId
 * - 2 Players (seed 1 & 2) with optional WebP portraits
 * - 1 Live Match ready for immediate Umpire Console scoring
 */
export async function createQuickMatchChampionship(
  input: CreateQuickMatchInput
): Promise<{ championship: Championship; matchId: string }> {
  const nameA = input.playerA.name.trim().slice(0, 120);
  const nameB = input.playerB.name.trim().slice(0, 120);
  if (nameA.length < 1 || nameB.length < 1) {
    throw new Error('Informe os nomes dos dois competidores para iniciar o Desafio X1.');
  }

  const shortA = nameA.split(/\s+/)[0] || nameA;
  const shortB = nameB.split(/\s+/)[0] || nameB;
  const title = `Desafio X1: ${shortA} vs ${shortB}`.slice(0, BLUEPRINT_LIMITS.NAME_MAX);

  const matchId = `m-x1-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const playerAId = `p-x1a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const playerBId = `p-x1b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  const championship = await createChampionship({
    ownerId: input.ownerId,
    name: title,
    sportId: input.sportId,
    presetId: input.presetId,
    rulesConfig: input.rulesConfig,
    format: 'quick_match',
    tablesCount: 1,
    isPublic: true,
    status: 'live',
    featuredMatchId: matchId,
  });

  const batchPath = `championships/${championship.id}/matches/${matchId}`;
  try {
    const batch = writeBatch(db);
    const pARef = doc(db, 'championships', championship.id, 'players', playerAId);
    const pBRef = doc(db, 'championships', championship.id, 'players', playerBId);
    const matchRef = doc(db, 'championships', championship.id, 'matches', matchId);

    batch.set(pARef, {
      ownerId: input.ownerId,
      name: nameA,
      nickname: (input.playerA.nickname || '').trim().slice(0, 60),
      clubOrTeam: 'Desafio X1',
      seed: 1,
      photoDataUrl: (input.playerA.photoDataUrl || '').slice(0, 60000),
      monogramStyle: input.playerA.monogramStyle || 'vermilion',
      stats: createEmptyPlayerStats(),
      unlockedAchievements: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(pBRef, {
      ownerId: input.ownerId,
      name: nameB,
      nickname: (input.playerB.nickname || '').trim().slice(0, 60),
      clubOrTeam: 'Desafio X1',
      seed: 2,
      photoDataUrl: (input.playerB.photoDataUrl || '').slice(0, 60000),
      monogramStyle: input.playerB.monogramStyle || 'bronze',
      stats: createEmptyPlayerStats(),
      unlockedAchievements: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(matchRef, {
      ownerId: input.ownerId,
      championshipId: championship.id,
      stage: 'knockout',
      groupName: null,
      round: 1,
      roundLabel: 'Desafio X1',
      matchNumber: 1,
      tableNumber: 1,
      playerAId,
      playerBId,
      isBye: false,
      status: 'live',
      setsHistory: [],
      currentSetScoreA: 0,
      currentSetScoreB: 0,
      setsWonA: 0,
      setsWonB: 0,
      initialServer: 'A',
      currentServer: 'A',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: null,
      nextMatchId: null,
      nextMatchSlot: null,
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { championship, matchId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, batchPath);
  }
}
