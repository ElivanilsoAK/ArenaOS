import type { Player } from '../types/player';
import {
  processDataUrlPortrait,
  type ProcessedPortraitResult,
} from './imageProcessor';

export type StudioSportKey = 'table_tennis' | 'billiards' | 'eafc';

export type UniformColorId =
  | 'vermelho_cinetico'
  | 'branco_editorial'
  | 'dourado_bronze'
  | 'grafite_obsidiana'
  | 'laranja_solar'
  | 'bordo_carmesim'
  | 'cobre_metalico'
  | 'prata_titanio';

export interface UniformColorOption {
  id: UniformColorId;
  label: string;
  shortLabel: string;
  /** Strictly composed from the 8 official Kinetic Editorial Sport tokens */
  swatchBackground: string;
  swatchBorder: string;
}

export const UNIFORM_COLOR_CATALOG: UniformColorOption[] = [
  {
    id: 'vermelho_cinetico',
    label: 'Vermelho Cinético',
    shortLabel: 'Vermelho',
    swatchBackground: '#FF4D2A',
    swatchBorder: '#F4EFE6',
  },
  {
    id: 'branco_editorial',
    label: 'Branco Editorial',
    shortLabel: 'Branco',
    swatchBackground: '#F4EFE6',
    swatchBorder: '#D9A773',
  },
  {
    id: 'dourado_bronze',
    label: 'Dourado Bronze',
    shortLabel: 'Bronze',
    swatchBackground: '#D9A773',
    swatchBorder: '#F4EFE6',
  },
  {
    id: 'grafite_obsidiana',
    label: 'Grafite Obsidiana',
    shortLabel: 'Grafite',
    swatchBackground: 'linear-gradient(135deg, #2A282D 0%, #171619 55%, #0D0D0F 100%)',
    swatchBorder: '#8E8985',
  },
  {
    id: 'laranja_solar',
    label: 'Laranja Solar',
    shortLabel: 'Laranja',
    swatchBackground: 'linear-gradient(135deg, #FF4D2A 0%, #D9A773 100%)',
    swatchBorder: '#F4EFE6',
  },
  {
    id: 'bordo_carmesim',
    label: 'Bordô Carmesim',
    shortLabel: 'Bordô',
    swatchBackground: '#E11D48',
    swatchBorder: '#F4EFE6',
  },
  {
    id: 'cobre_metalico',
    label: 'Cobre Metálico',
    shortLabel: 'Cobre',
    swatchBackground: 'linear-gradient(135deg, #D9A773 0%, #FF4D2A 65%, #171619 100%)',
    swatchBorder: '#D9A773',
  },
  {
    id: 'prata_titanio',
    label: 'Prata Titânio',
    shortLabel: 'Prata',
    swatchBackground: 'linear-gradient(135deg, #F4EFE6 0%, #8E8985 100%)',
    swatchBorder: '#F4EFE6',
  },
];

export interface SportStudioMeta {
  sportKey: StudioSportKey;
  sportLabel: string;
  attireSummary: string;
  equipmentLabel: string;
}

export function normalizeStudioSportId(sportId?: string): StudioSportKey {
  const cleaned = (sportId || '').trim().toLowerCase();
  if (cleaned === 'billiards' || cleaned === 'sinuca') return 'billiards';
  if (cleaned === 'ea-fc' || cleaned === 'eafc' || cleaned === 'fifa') return 'eafc';
  return 'table_tennis';
}

export function getSportStudioMeta(sportId?: string): SportStudioMeta {
  const key = normalizeStudioSportId(sportId);
  if (key === 'billiards') {
    return {
      sportKey: 'billiards',
      sportLabel: 'Sinuca / Bilhar',
      attireSummary: 'Polo / colete competitivo + taco oficial',
      equipmentLabel: 'taco de sinuca',
    };
  }
  if (key === 'eafc') {
    return {
      sportKey: 'eafc',
      sportLabel: 'EA FC / FIFA',
      attireSummary: 'Camisa competitiva + controle de campeonato',
      equipmentLabel: 'controle competitivo',
    };
  }
  return {
    sportKey: 'table_tennis',
    sportLabel: 'Tênis de Mesa',
    attireSummary: 'Camisa oficial de torneio + raquete em prontidão',
    equipmentLabel: 'raquete oficial',
  };
}

export function getUniformColorOption(id?: string): UniformColorOption {
  return (
    UNIFORM_COLOR_CATALOG.find((c) => c.id === id) ?? UNIFORM_COLOR_CATALOG[0]
  );
}

// -----------------------------------------------------------------------------
// Exclusive Uniform Registry (Local per Championship — Zero Firestore Schema Changes)
// -----------------------------------------------------------------------------
const STORAGE_KEY = 'arena_os_uniform_registry_v1';

type UniformRegistryMap = Record<string, Record<string, UniformColorId>>;

function readUniformRegistry(): UniformRegistryMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as UniformRegistryMap) : {};
  } catch {
    return {};
  }
}

function writeUniformRegistry(registry: UniformRegistryMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(registry));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function recordPlayerUniformColor(
  championshipId: string | undefined,
  playerKey: string | undefined,
  colorId: UniformColorId
): void {
  if (!championshipId || !playerKey) return;
  const registry = readUniformRegistry();
  const champMap = registry[championshipId] ?? {};
  champMap[playerKey] = colorId;
  registry[championshipId] = champMap;
  writeUniformRegistry(registry);
}

export function getRecordedUniformColor(
  championshipId: string | undefined,
  playerId: string | undefined
): UniformColorId | null {
  if (!championshipId || !playerId) return null;
  const registry = readUniformRegistry();
  const saved = registry[championshipId]?.[playerId];
  if (saved && UNIFORM_COLOR_CATALOG.some((c) => c.id === saved)) {
    return saved;
  }
  return null;
}

export function getUsedUniformColorIds(params: {
  championshipId?: string;
  existingPlayers?: Player[];
  excludePlayerId?: string;
}): Set<UniformColorId> {
  const { championshipId, existingPlayers = [], excludePlayerId } = params;
  const used = new Set<UniformColorId>();
  const registry = championshipId ? readUniformRegistry()[championshipId] ?? {} : {};

  const others = existingPlayers.filter((p) => p.id !== excludePlayerId);
  others.forEach((player, index) => {
    const recorded = registry[player.id];
    if (recorded && UNIFORM_COLOR_CATALOG.some((c) => c.id === recorded)) {
      used.add(recorded);
    } else if (player.photoDataUrl) {
      // Reserve a deterministic slot for already-photographed athletes so consecutive
      // competitors in the same bracket do not collide on uniform colors
      const slotIndex =
        Math.max(0, (player.seed || index + 1) - 1) % UNIFORM_COLOR_CATALOG.length;
      used.add(UNIFORM_COLOR_CATALOG[slotIndex].id);
    }
  });

  // Also include any explicitly stored draft assignments in this championship
  Object.entries(registry).forEach(([key, colorId]) => {
    if (key !== excludePlayerId && UNIFORM_COLOR_CATALOG.some((c) => c.id === colorId)) {
      used.add(colorId);
    }
  });

  return used;
}

/**
 * Automatically assigns an exclusive uniform color for a competitor inside a championship,
 * avoiding duplicate jerseys among athletes in the same bracket.
 */
export function assignUniqueUniformColor(params: {
  championshipId?: string;
  existingPlayers?: Player[];
  editingPlayerId?: string;
  seed?: number;
}): UniformColorOption {
  const { championshipId, existingPlayers = [], editingPlayerId, seed = 1 } = params;

  // Keep player's existing assigned color when editing
  const existingRecorded = getRecordedUniformColor(championshipId, editingPlayerId);
  if (existingRecorded) {
    return getUniformColorOption(existingRecorded);
  }

  const used = getUsedUniformColorIds({
    championshipId,
    existingPlayers,
    excludePlayerId: editingPlayerId,
  });

  // Prefer the first unused color starting from seed offset so distribution feels natural
  const startOffset = Math.max(0, seed - 1) % UNIFORM_COLOR_CATALOG.length;
  for (let i = 0; i < UNIFORM_COLOR_CATALOG.length; i += 1) {
    const candidate =
      UNIFORM_COLOR_CATALOG[(startOffset + i) % UNIFORM_COLOR_CATALOG.length];
    if (!used.has(candidate.id)) {
      return candidate;
    }
  }

  // If championship has more than 8 athletes, pick the least-used color deterministically
  const registry = championshipId ? readUniformRegistry()[championshipId] ?? {} : {};
  const counts = new Map<UniformColorId, number>();
  UNIFORM_COLOR_CATALOG.forEach((c) => counts.set(c.id, 0));
  Object.entries(registry).forEach(([key, colorId]) => {
    if (key !== editingPlayerId && counts.has(colorId)) {
      counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
    }
  });

  let best = UNIFORM_COLOR_CATALOG[startOffset];
  let bestCount = counts.get(best.id) ?? 0;
  for (let i = 1; i < UNIFORM_COLOR_CATALOG.length; i += 1) {
    const candidate =
      UNIFORM_COLOR_CATALOG[(startOffset + i) % UNIFORM_COLOR_CATALOG.length];
    const cCount = counts.get(candidate.id) ?? 0;
    if (cCount < bestCount) {
      best = candidate;
      bestCount = cCount;
    }
  }
  return best;
}

// -----------------------------------------------------------------------------
// Studio Generation Request + Mandatory <35KB Post-Processing Pipeline
// -----------------------------------------------------------------------------
export interface GenerateAthletePortraitRequest {
  referenceDataUrl: string;
  sportId?: string;
  uniformColorId: UniformColorId;
  signal?: AbortSignal;
}

export interface GenerateAthletePortraitResult {
  processed: ProcessedPortraitResult;
  uniformColor: UniformColorOption;
  sportMeta: SportStudioMeta;
}

interface ServerPortraitResponse {
  ok?: boolean;
  imageDataUrl?: string;
  code?: string;
  message?: string;
}

export async function generateAthleteStudioPortrait(
  params: GenerateAthletePortraitRequest
): Promise<GenerateAthletePortraitResult> {
  const sportMeta = getSportStudioMeta(params.sportId);
  const uniformColor = getUniformColorOption(params.uniformColorId);

  let response: Response;
  try {
    response = await fetch('/api/ai/athlete-portrait', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        imageDataUrl: params.referenceDataUrl,
        sportId: sportMeta.sportKey,
        uniformColorId: uniformColor.id,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      'Sem conexão com o estúdio de retratos no momento. Você pode manter a foto original normalmente.'
    );
  }

  let payload: ServerPortraitResponse = {};
  try {
    payload = (await response.json()) as ServerPortraitResponse;
  } catch {
    payload = {};
  }

  if (!response.ok || !payload.ok || typeof payload.imageDataUrl !== 'string') {
    throw new Error(
      payload.message ||
        'Não foi possível criar o retrato agora. Tente novamente ou mantenha a foto original.'
    );
  }

  // MANDATORY POST-PROCESSING: optimize to 400x400px strictly under 35 KB (< 60 KB Firestore cap)
  const processed = await processDataUrlPortrait(payload.imageDataUrl);

  return {
    processed,
    uniformColor,
    sportMeta,
  };
}
