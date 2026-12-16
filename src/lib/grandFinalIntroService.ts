import { getSportPreset } from '../data/sportPresets';
import type { Championship } from '../types/arena';
import type { Match } from '../types/match';
import type { Player } from '../types/player';

export interface GrandFinalScript {
  headline: string;
  subheadline: string;
  introA: string;
  introB: string;
  climaxCallout: string;
  preparedAt: string;
}

const STORAGE_KEY = 'arena_os_grand_final_intro_v1';
const REQUEST_TIMEOUT_MS = 2400;

/**
 * Identifies whether a match roundLabel represents the Championship Grand Final
 * (excluding Semifinal, Quartas de Final, Oitavas de Final).
 */
export function isFinalRoundLabel(roundLabel?: string | null): boolean {
  if (!roundLabel) return false;
  const normalized = roundLabel.trim().toLowerCase();
  if (
    normalized.includes('semi') ||
    normalized.includes('quarta') ||
    normalized.includes('oitava') ||
    normalized.includes('3º') ||
    normalized.includes('terceiro')
  ) {
    return false;
  }
  return normalized === 'final' || normalized.includes('grande final') || normalized.includes('decisão');
}

export function findGrandFinalMatch(matches: Match[]): Match | null {
  const exactKnockoutFinal = matches.find(
    (m) => !m.isBye && m.stage === 'knockout' && !m.nextMatchId && isFinalRoundLabel(m.roundLabel)
  );
  if (exactKnockoutFinal) return exactKnockoutFinal;

  return matches.find((m) => !m.isBye && isFinalRoundLabel(m.roundLabel)) ?? null;
}

function formatWinRate(p: Player): number {
  const total = p.stats.wins + p.stats.losses;
  if (total === 0) return 0;
  return Math.round((p.stats.wins / total) * 100);
}

export function buildFallbackFinalScript(
  championship: Championship,
  playerA: Player,
  playerB: Player
): GrandFinalScript {
  const sport = getSportPreset(championship.sportId);
  const wrA = formatWinRate(playerA);
  const wrB = formatWinRate(playerB);

  const introA =
    playerA.stats.wins > 0
      ? `${playerA.stats.wins} vitórias na campanha com ${wrA}% de aproveitamento.`
      : `Cabeça #${String(playerA.seed).padStart(2, '0')} pronto para fazer história na decisão.`;

  const introB =
    playerB.stats.wins > 0
      ? `${playerB.stats.wins} vitórias na campanha com ${wrB}% de aproveitamento.`
      : `Cabeça #${String(playerB.seed).padStart(2, '0')} determinado a levantar o troféu.`;

  return {
    headline: 'A GRANDE FINAL DA ARENA',
    subheadline: `${sport.name} · Dois finalistas frente a frente pelo título oficial.`,
    introA,
    introB,
    climaxCallout: 'VALE O TÍTULO!',
    preparedAt: new Date().toISOString(),
  };
}

export function savePreparedFinalScript(
  championshipId: string,
  script: GrandFinalScript
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, GrandFinalScript>) : {};
    map[championshipId] = script;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadPreparedFinalScript(
  championshipId: string
): GrandFinalScript | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, GrandFinalScript>;
    const found = map[championshipId];
    return found && typeof found.headline === 'string' ? found : null;
  } catch {
    return null;
  }
}

/**
 * Prepares the Grand Final intro script. Attempts server enrichment with a strict 2.4s timeout
 * and falls back silently and instantaneously when offline or slow so match start is never delayed.
 */
export async function prepareGrandFinalIntro(params: {
  championship: Championship;
  playerA: Player;
  playerB: Player;
}): Promise<{ script: GrandFinalScript; usedFallback: boolean }> {
  const { championship, playerA, playerB } = params;
  const fallbackScript = buildFallbackFinalScript(championship, playerA, playerB);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    savePreparedFinalScript(championship.id, fallbackScript);
    return { script: fallbackScript, usedFallback: true };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const sport = getSportPreset(championship.sportId);
    const res = await fetch('/api/ai/grand-final-intro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        championshipName: championship.name,
        sportName: sport.name,
        playerA: {
          name: playerA.name,
          wins: playerA.stats.wins,
          losses: playerA.stats.losses,
          seed: playerA.seed,
          streak: playerA.stats.bestStreak,
        },
        playerB: {
          name: playerB.name,
          wins: playerB.stats.wins,
          losses: playerB.stats.losses,
          seed: playerB.seed,
          streak: playerB.stats.bestStreak,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      savePreparedFinalScript(championship.id, fallbackScript);
      return { script: fallbackScript, usedFallback: true };
    }

    const data = (await res.json()) as {
      ok?: boolean;
      script?: Omit<GrandFinalScript, 'preparedAt'>;
    };

    if (!data.ok || !data.script) {
      savePreparedFinalScript(championship.id, fallbackScript);
      return { script: fallbackScript, usedFallback: true };
    }

    const enriched: GrandFinalScript = {
      ...data.script,
      preparedAt: new Date().toISOString(),
    };
    savePreparedFinalScript(championship.id, enriched);
    return { script: enriched, usedFallback: false };
  } catch {
    savePreparedFinalScript(championship.id, fallbackScript);
    return { script: fallbackScript, usedFallback: true };
  } finally {
    window.clearTimeout(timeout);
  }
}
