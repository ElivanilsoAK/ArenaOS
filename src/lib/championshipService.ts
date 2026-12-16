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
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  Championship,
  ChampionshipFormat,
  ChampionshipStatus,
  RulesConfig,
} from '../types/arena';

// Blueprint maxLength / pattern synchronization
export const BLUEPRINT_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 120,
  SLUG_MIN: 3,
  SLUG_MAX: 80,
  SLUG_REGEX: /^[a-z0-9-]+$/,
  TABLES_MIN: 1,
  TABLES_MAX: 32,
  POINTS_MIN: 3,
  POINTS_MAX: 50,
  SETS_MIN: 1,
  SETS_MAX: 9,
  SERVES_MIN: 1,
  SERVES_MAX: 10,
  DEUCE_SERVES_MIN: 1,
  DEUCE_SERVES_MAX: 5,
  SWITCH_AT_MIN: 0,
  SWITCH_AT_MAX: 25,
} as const;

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
}

export async function createChampionship(input: CreateChampionshipInput): Promise<Championship> {
  const cleanName = input.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX);
  if (cleanName.length < BLUEPRINT_LIMITS.NAME_MIN) {
    throw new Error('O nome do campeonato precisa ter pelo menos 2 caracteres.');
  }

  let slug = input.customSlug
    ? input.customSlug
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, BLUEPRINT_LIMITS.SLUG_MAX)
    : slugifyChampionshipName(cleanName);

  if (slug.length < BLUEPRINT_LIMITS.SLUG_MIN || !BLUEPRINT_LIMITS.SLUG_REGEX.test(slug)) {
    slug = slugifyChampionshipName(cleanName);
  }

  // Use sanitized slug as deterministic URL-safe document ID or unique variant if taken
  let championshipId = slug;
  const existingCheck = await getDocs(
    query(collection(db, 'championships'), where('slug', '==', slug), where('isPublic', '==', true), limit(1))
  ).catch(() => null);

  if (existingCheck && !existingCheck.empty) {
    slug = slugifyChampionshipName(cleanName);
    championshipId = slug;
  }

  const sanitizedRules = sanitizeRulesConfig(input.rulesConfig);
  const tablesCount = clampInt(
    input.tablesCount,
    BLUEPRINT_LIMITS.TABLES_MIN,
    BLUEPRINT_LIMITS.TABLES_MAX
  );

  const payload = {
    ownerId: input.ownerId,
    slug,
    name: cleanName,
    sportId: input.sportId.slice(0, 64),
    presetId: input.presetId.slice(0, 64),
    rulesConfig: sanitizedRules,
    format: input.format,
    tablesCount,
    status: 'draft' as ChampionshipStatus,
    featuredMatchId: '',
    isPublic: input.isPublic ?? true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `championships/${championshipId}`;
  try {
    await setDoc(doc(db, 'championships', championshipId), payload);
    return {
      id: championshipId,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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

export async function deleteChampionship(championshipId: string): Promise<void> {
  const path = `championships/${championshipId}`;
  try {
    await deleteDoc(doc(db, 'championships', championshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
