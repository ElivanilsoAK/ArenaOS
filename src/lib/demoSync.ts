import type { ChampionshipStatus, RulesConfig } from '../types/arena';
import type { Match } from '../types/match';
import type { Player } from '../types/player';

export const DEMO_SYNC_CHANNEL_NAME = 'arena-os-demo-sync';

export type DemoSyncMessage =
  | { type: 'PLAYERS_UPDATED'; players: Player[]; senderId: string }
  | { type: 'MATCHES_UPDATED'; matches: Match[]; senderId: string }
  | { type: 'FEATURED_MATCH_UPDATED'; featuredMatchId: string; senderId: string }
  | { type: 'CHAMPIONSHIP_STATUS_UPDATED'; status: ChampionshipStatus; senderId: string }
  | {
      type: 'SPORT_PRESET_UPDATED';
      sportId: string;
      presetId: string;
      rulesConfig: RulesConfig;
      senderId: string;
    }
  | { type: 'GRAND_FINAL_INTRO_READY'; matchId: string; senderId: string }
  | { type: 'REQUEST_SYNC'; senderId: string };

const TAB_SENDER_ID = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

let sharedChannel: BroadcastChannel | null = null;
const subscribers = new Set<(msg: DemoSyncMessage) => void>();

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(DEMO_SYNC_CHANNEL_NAME);
    sharedChannel.onmessage = (event: MessageEvent<DemoSyncMessage>) => {
      const data = event.data;
      if (!data || data.senderId === TAB_SENDER_ID) return;
      subscribers.forEach((fn) => fn(data));
    };
  }
  return sharedChannel;
}

export function postDemoSync(
  payload:
    | { type: 'PLAYERS_UPDATED'; players: Player[] }
    | { type: 'MATCHES_UPDATED'; matches: Match[] }
    | { type: 'FEATURED_MATCH_UPDATED'; featuredMatchId: string }
    | { type: 'CHAMPIONSHIP_STATUS_UPDATED'; status: ChampionshipStatus }
    | {
        type: 'SPORT_PRESET_UPDATED';
        sportId: string;
        presetId: string;
        rulesConfig: RulesConfig;
      }
    | { type: 'GRAND_FINAL_INTRO_READY'; matchId: string }
    | { type: 'REQUEST_SYNC' }
): void {
  const ch = getChannel();
  if (!ch) return;
  try {
    ch.postMessage({ ...payload, senderId: TAB_SENDER_ID } as DemoSyncMessage);
  } catch {
    // Silent fallback if structured clone fails on non-cloneable fields
  }
}

export function subscribeDemoSync(handler: (msg: DemoSyncMessage) => void): () => void {
  getChannel();
  subscribers.add(handler);
  return () => {
    subscribers.delete(handler);
  };
}
