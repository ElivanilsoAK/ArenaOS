import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, Eye, X } from 'lucide-react';
import { soundEngine } from '../../lib/soundEngine';
import type { Match } from '../../types/match';
import type { Player } from '../../types/player';

export const MAX_FOLLOWED_ATHLETES = 3;

export interface FollowAlertEvent {
  id: string;
  playerId: string;
  playerName: string;
  matchId: string;
  tableNumber: number;
  kind: 'live' | 'up_next';
}

function readStoredFollows(storageKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_FOLLOWED_ATHLETES);
  } catch {
    return [];
  }
}

export function useFollowAthletes(params: {
  slug: string;
  matches: Match[];
  players: Player[];
  onNotifyToast: (title: string, message?: string, tone?: 'accent' | 'bronze' | 'critical') => void;
}) {
  const { slug, matches, players, onNotifyToast } = params;
  const storageKey = `arena_os_follow_${slug || 'default'}`;

  const [followedIds, setFollowedIds] = useState<string[]>(() => readStoredFollows(storageKey));
  const [activeAlert, setActiveAlert] = useState<FollowAlertEvent | null>(null);

  // Track previous statuses so we only alert on meaningful transitions
  const alertedKeysRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    setFollowedIds(readStoredFollows(storageKey));
    alertedKeysRef.current.clear();
    initializedRef.current = false;
  }, [storageKey]);

  const persistFollows = useCallback(
    (next: string[]) => {
      setFollowedIds(next);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [storageKey]
  );

  const toggleFollow = useCallback(
    (playerId: string, playerName: string) => {
      soundEngine.playClick();
      const exists = followedIds.includes(playerId);

      if (exists) {
        persistFollows(followedIds.filter((id) => id !== playerId));
        onNotifyToast('Alerta desativado', playerName, 'accent');
        return;
      }

      if (followedIds.length >= MAX_FOLLOWED_ATHLETES) {
        onNotifyToast(
          `Limite de ${MAX_FOLLOWED_ATHLETES} atletas seguidos`,
          'Remova um atleta para acompanhar outro.',
          'critical'
        );
        return;
      }

      // Request browser Notification permission only on explicit user click
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        Notification.requestPermission().catch(() => {});
      }

      const next = [...followedIds, playerId];
      persistFollows(next);
      onNotifyToast(
        'Acompanhando atleta',
        `Avisaremos quando ${playerName} entrar na fila A Seguir ou começar a jogar.`,
        'bronze'
      );

      // Immediate helpful check if player is already live or next up right now
      const playerMatch = matches.find(
        (m) =>
          !m.isBye &&
          m.status !== 'finished' &&
          m.playerAId &&
          m.playerBId &&
          (m.playerAId === playerId || m.playerBId === playerId)
      );
      if (playerMatch) {
        const kind = playerMatch.status === 'live' ? 'live' : 'up_next';
        const key = `${playerMatch.id}:${playerId}:${kind}`;
        alertedKeysRef.current.add(key);
        setActiveAlert({
          id: `${Date.now()}-${key}`,
          playerId,
          playerName,
          matchId: playerMatch.id,
          tableNumber: playerMatch.tableNumber,
          kind,
        });
      }
    },
    [followedIds, matches, onNotifyToast, persistFollows]
  );

  // Monitor live/up_next transitions for followed athletes
  useEffect(() => {
    if (matches.length === 0 || followedIds.length === 0) return;

    const playerMap = new Map(players.map((p) => [p.id, p]));

    if (!initializedRef.current) {
      // Seed already-active states on initial load so we don't spam on page open
      matches.forEach((m) => {
        if (m.isBye || m.status === 'finished' || !m.playerAId || !m.playerBId) return;
        const kind = m.status === 'live' ? 'live' : 'up_next';
        [m.playerAId, m.playerBId].forEach((pid) => {
          if (followedIds.includes(pid)) {
            alertedKeysRef.current.add(`${m.id}:${pid}:${kind}`);
          }
        });
      });
      initializedRef.current = true;
      return;
    }

    for (const m of matches) {
      if (m.isBye || m.status === 'finished' || !m.playerAId || !m.playerBId) continue;
      const kind: 'live' | 'up_next' = m.status === 'live' ? 'live' : 'up_next';
      const candidates = [m.playerAId, m.playerBId].filter((pid) => followedIds.includes(pid));

      for (const pid of candidates) {
        const key = `${m.id}:${pid}:${kind}`;
        if (alertedKeysRef.current.has(key)) continue;
        alertedKeysRef.current.add(key);

        const pName = playerMap.get(pid)?.name || 'Seu atleta';
        const alertObj: FollowAlertEvent = {
          id: `${Date.now()}-${key}`,
          playerId: pid,
          playerName: pName,
          matchId: m.id,
          tableNumber: m.tableNumber,
          kind,
        };
        setActiveAlert(alertObj);
        soundEngine.playServeSwap();

        // Native Web Notifications API if granted (with silent fallback)
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            const tableStr = String(m.tableNumber).padStart(2, '0');
            const body =
              kind === 'live'
                ? `Seu atleta ${pName} está AO VIVO agora na Mesa ${tableStr}!`
                : `Seu atleta ${pName} vai entrar na Mesa ${tableStr}!`;
            new Notification('ARENA OS · Alerta da Torcida', { body });
          } catch {
            // Silent fallback when Notification constructor is blocked in iframe
          }
        }
        break;
      }
    }
  }, [matches, followedIds, players]);

  const dismissAlert = useCallback(() => setActiveAlert(null), []);

  return {
    followedIds,
    toggleFollow,
    activeAlert,
    dismissAlert,
  };
}

interface FollowAlertBannerProps {
  alert: FollowAlertEvent | null;
  onWatchMatch: (matchId: string) => void;
  onDismiss: () => void;
}

export function FollowAlertBanner({
  alert,
  onWatchMatch,
  onDismiss,
}: FollowAlertBannerProps) {
  useEffect(() => {
    if (!alert) return;
    const t = window.setTimeout(onDismiss, 7500);
    return () => window.clearTimeout(t);
  }, [alert, onDismiss]);

  return (
    <AnimatePresence>
      {alert && (
        <motion.div
          initial={{ opacity: 0, y: -24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.96 }}
          transition={{ duration: 0.22 }}
          className="fixed top-20 lg:top-36 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-24px)] max-w-lg rounded-2xl bg-[#171619] border-2 border-[#FF4D2A] shadow-[0_16px_48px_rgba(255,77,42,0.32)] p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-[#FF4D2A]/15 border border-[#FF4D2A]/40 text-[#FF4D2A] flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 shrink-0" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF4D2A]">
                {alert.kind === 'live' ? 'Partida Iniciada · Ao Vivo' : 'Alerta da Torcida · A Seguir'}
              </p>
              <p className="text-xs sm:text-sm font-bold text-[#F4EFE6] safe-text-clamp">
                {alert.kind === 'live'
                  ? `Seu atleta ${alert.playerName} está AO VIVO na Mesa ${String(alert.tableNumber).padStart(2, '0')}!`
                  : `Seu atleta ${alert.playerName} vai entrar na Mesa ${String(alert.tableNumber).padStart(2, '0')}!`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onWatchMatch(alert.matchId);
                onDismiss();
              }}
              className="min-h-[44px] px-3 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap hover:brightness-110 transition"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Ver Mesa</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fechar alerta"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
