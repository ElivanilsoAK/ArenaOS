import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Crown, Medal, Sparkles, Trophy, X } from 'lucide-react';
import { soundEngine } from '../../lib/soundEngine';
import type { Player } from '../../types/player';
import { EditorialImage } from '../ArenaPrimitives';

interface ChampionPodiumProps {
  championshipName: string;
  champion: Player;
  runnerUp: Player | null;
  thirdPlaces: Player[];
  isPreview?: boolean;
  onClosePreview?: () => void;
  onSelectPlayer: (player: Player) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function winRate(player: Player): string {
  const total = player.stats.wins + player.stats.losses;
  if (total === 0) return '100%';
  return `${Math.round((player.stats.wins / total) * 100)}%`;
}

export function ChampionPodium({
  championshipName,
  champion,
  runnerUp,
  thirdPlaces,
  isPreview = false,
  onClosePreview,
  onSelectPlayer,
}: ChampionPodiumProps) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    soundEngine.playVictoryChord();

    // Stylized confetti strictly restricted to Arena OS palette (#FF4D2A, #F4EFE6, #D9A773)
    const palette = ['#FF4D2A', '#F4EFE6', '#D9A773'];
    confetti({
      particleCount: 75,
      spread: 76,
      origin: { y: 0.58 },
      colors: palette,
    });
    const t = window.setTimeout(() => {
      confetti({
        particleCount: 45,
        angle: 60,
        spread: 55,
        origin: { x: 0.08, y: 0.65 },
        colors: palette,
      });
      confetti({
        particleCount: 45,
        angle: 120,
        spread: 55,
        origin: { x: 0.92, y: 0.65 },
        colors: palette,
      });
    }, 320);

    return () => window.clearTimeout(t);
  }, []);

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="relative rounded-3xl overflow-hidden border border-[#D9A773] bg-[#171619] p-5 sm:p-8 lg:p-10 space-y-7 shadow-[0_24px_80px_rgba(217,167,115,0.16)]"
    >
      {/* Subtle bronze radial spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          background:
            'radial-gradient(circle at 50% 0%, rgba(217,167,115,0.34), transparent 62%)',
        }}
      />

      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#D9A773]">
            <Crown className="w-4 h-4 shrink-0" />
            <span>{isPreview ? 'Preview QA · Pódio Oficial do Torneio' : 'Pódio Oficial do Campeão'}</span>
          </div>
          <h2 className="font-editorial text-xl sm:text-3xl font-extrabold text-[#F4EFE6] safe-text-clamp">
            {championshipName}
          </h2>
        </div>

        {isPreview && onClosePreview && (
          <button
            type="button"
            onClick={onClosePreview}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#F4EFE6] text-xs font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5 shrink-0"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>Fechar Preview</span>
          </button>
        )}
      </div>

      {/* Podium Cards Grid: 2nd | 1st (Elevated) | 3rd */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 items-end">
        {/* 2nd Place (Warm Alabaster #F4EFE6) */}
        {runnerUp && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16 }}
            onClick={() => onSelectPlayer(runnerUp)}
            className="order-2 lg:order-1 text-left rounded-2xl bg-[#0D0D0F] border border-[#F4EFE6]/45 p-5 space-y-4 hover:border-[#F4EFE6] transition-colors min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#F4EFE6]">
                <Medal className="w-4 h-4 shrink-0" />
                <span>2º Lugar · Vice-Campeão</span>
              </span>
              <span className="score-tabular text-xs text-[#8E8985]">#{runnerUp.seed}</span>
            </div>

            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-16 h-20 rounded-xl overflow-hidden border border-[#F4EFE6]/30 bg-[#171619] flex items-center justify-center shrink-0">
                {runnerUp.photoDataUrl ? (
                  <EditorialImage
                    src={runnerUp.photoDataUrl}
                    alt={runnerUp.name}
                    fallbackTitle={runnerUp.name}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="font-editorial text-lg font-extrabold text-[#F4EFE6]">
                    {getInitials(runnerUp.name)}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="font-editorial text-base font-extrabold text-[#F4EFE6] truncate">
                  {runnerUp.name}
                </h3>
                <p className="text-xs text-[#8E8985] truncate">
                  {runnerUp.clubOrTeam || runnerUp.nickname}
                </p>
                <p className="score-tabular text-xs font-bold text-[#F4EFE6]">
                  {runnerUp.stats.wins}V – {runnerUp.stats.losses}D · WR {winRate(runnerUp)}
                </p>
              </div>
            </div>
          </motion.button>
        )}

        {/* 1st Place Champion (Elevated Champagne Bronze #D9A773) */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 28, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.06, type: 'spring', stiffness: 260, damping: 20 }}
          onClick={() => onSelectPlayer(champion)}
          className="order-1 lg:order-2 text-left rounded-3xl bg-gradient-to-b from-[#D9A773]/20 via-[#0D0D0F] to-[#0D0D0F] border-2 border-[#D9A773] p-6 space-y-5 shadow-[0_20px_50px_rgba(217,167,115,0.25)] lg:-translate-y-3 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#D9A773] text-[#0D0D0F] text-[11px] font-extrabold uppercase inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span>1º Lugar · Campeão</span>
            </span>
            <Sparkles className="w-4 h-4 text-[#D9A773] shrink-0" />
          </div>

          <div className="flex items-center gap-4 min-w-0">
            <div className="w-20 h-24 rounded-2xl overflow-hidden border-2 border-[#D9A773] bg-[#171619] flex items-center justify-center shrink-0">
              {champion.photoDataUrl ? (
                <EditorialImage
                  src={champion.photoDataUrl}
                  alt={champion.name}
                  fallbackTitle={champion.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <span className="font-editorial text-2xl font-extrabold text-[#D9A773]">
                  {getInitials(champion.name)}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="font-editorial text-lg sm:text-xl font-extrabold text-[#F4EFE6] safe-text-clamp">
                {champion.name}
              </h3>
              <p className="text-xs text-[#D9A773] truncate">
                {champion.nickname || champion.clubOrTeam}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 score-tabular">
            <div className="rounded-xl bg-[#171619] border border-[#2A282D] p-2.5 text-center">
              <p className="text-[10px] text-[#8E8985]">Vitórias</p>
              <p className="text-base font-extrabold text-[#D9A773]">{champion.stats.wins}</p>
            </div>
            <div className="rounded-xl bg-[#171619] border border-[#2A282D] p-2.5 text-center">
              <p className="text-[10px] text-[#8E8985]">WR%</p>
              <p className="text-base font-extrabold text-[#F4EFE6]">{winRate(champion)}</p>
            </div>
            <div className="rounded-xl bg-[#171619] border border-[#2A282D] p-2.5 text-center">
              <p className="text-[10px] text-[#8E8985]">Sets</p>
              <p className="text-base font-extrabold text-[#FF4D2A]">
                {champion.stats.setsWon}:{champion.stats.setsLost}
              </p>
            </div>
          </div>
        </motion.button>

        {/* 3rd Place (Semifinalists in Electric Vermilion #FF4D2A / Warm Stone #8E8985) */}
        {thirdPlaces.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.24 }}
            className="order-3 rounded-2xl bg-[#0D0D0F] border border-[#FF4D2A]/45 p-5 space-y-3.5 min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#FF4D2A]">
                <Medal className="w-4 h-4 shrink-0" />
                <span>3º Lugar · Semifinalistas</span>
              </span>
            </div>

            <div className="space-y-2.5">
              {thirdPlaces.slice(0, 2).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPlayer(p)}
                  className="w-full text-left rounded-xl bg-[#171619] border border-[#2A282D] hover:border-[#FF4D2A] p-3 flex items-center gap-3 transition-colors min-w-0"
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden border border-[#2A282D] bg-[#0D0D0F] flex items-center justify-center shrink-0">
                    {p.photoDataUrl ? (
                      <EditorialImage
                        src={p.photoDataUrl}
                        alt={p.name}
                        fallbackTitle={p.name}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="font-editorial text-xs font-extrabold text-[#8E8985]">
                        {getInitials(p.name)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-editorial text-xs sm:text-sm font-bold text-[#F4EFE6] truncate">
                      {p.name}
                    </p>
                    <p className="score-tabular text-[11px] text-[#8E8985] truncate">
                      {p.stats.wins}V – {p.stats.losses}D · WR {winRate(p)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </motion.section>
  );
}
