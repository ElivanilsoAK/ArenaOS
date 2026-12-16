import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { Award, Check, Copy, Crown, Printer, Trophy, X } from 'lucide-react';
import { getAchievementById } from '../lib/achievementsCatalog';
import { getRulesSummaryLabel, getSportPreset } from '../data/sportPresets';
import { soundEngine } from '../lib/soundEngine';
import type { Championship } from '../types/arena';
import type { Match } from '../types/match';
import type { Player } from '../types/player';
import { useToast } from './ToastProvider';

interface ChampionshipSummaryModalProps {
  open: boolean;
  onClose: () => void;
  championship: Championship;
  players: Player[];
  matches: Match[];
}

export function ChampionshipSummaryModal({
  open,
  onClose,
  championship,
  players,
  matches,
}: ChampionshipSummaryModalProps) {
  const { pushToast } = useToast();
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  const sport = useMemo(() => getSportPreset(championship.sportId), [championship.sportId]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const summaryData = useMemo(() => {
    const finalMatch =
      matches.find(
        (m) => m.stage === 'knockout' && !m.nextMatchId && m.roundLabel === 'Final'
      ) || null;

    let champion: Player | null = null;
    let runnerUp: Player | null = null;
    let thirdPlace: Player | null = null;

    if (finalMatch && finalMatch.status === 'finished' && finalMatch.winnerId) {
      champion = playerMap.get(finalMatch.winnerId) || null;
      const runnerUpId =
        finalMatch.winnerId === finalMatch.playerAId
          ? finalMatch.playerBId
          : finalMatch.playerAId;
      runnerUp = runnerUpId ? playerMap.get(runnerUpId) || null : null;

      // Best semifinalist who lost
      const semis = matches.filter(
        (m) => m.stage === 'knockout' && m.nextMatchId === finalMatch.id && m.winnerId
      );
      const semiLosers = semis
        .map((m) => (m.winnerId === m.playerAId ? m.playerBId : m.playerAId))
        .filter((id): id is string => Boolean(id))
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => Boolean(p))
        .sort((a, b) => b.stats.wins - a.stats.wins || b.stats.setsWon - a.stats.setsWon);
      thirdPlace = semiLosers[0] || null;
    } else {
      const sorted = [...players].sort((a, b) => {
        if (b.stats.wins !== a.stats.wins) return b.stats.wins - a.stats.wins;
        const diffA = a.stats.setsWon - a.stats.setsLost;
        const diffB = b.stats.setsWon - b.stats.setsLost;
        if (diffB !== diffA) return diffB - diffA;
        return a.seed - b.seed;
      });
      champion = sorted[0] || null;
      runnerUp = sorted[1] || null;
      thirdPlace = sorted[2] || null;
    }

    const finishedMatches = matches.filter((m) => m.status === 'finished' && !m.isBye);

    // Top unlocked achievements across all players
    const unlockedEntries: { playerName: string; title: string; rarity: string }[] = [];
    for (const p of players) {
      for (const u of p.unlockedAchievements) {
        const def = getAchievementById(u.achievementId);
        if (def) {
          unlockedEntries.push({
            playerName: p.name,
            title: def.title,
            rarity: def.rarity,
          });
        }
      }
    }
    const rarityWeight: Record<string, number> = {
      lendario: 4,
      epico: 3,
      raro: 2,
      comum: 1,
    };
    unlockedEntries.sort(
      (a, b) => (rarityWeight[b.rarity] || 0) - (rarityWeight[a.rarity] || 0)
    );

    const finalScoreLine =
      finalMatch && finalMatch.status === 'finished'
        ? championship.sportId === 'ea-fc' && championship.rulesConfig.bestOfSets === 1
          ? `${finalMatch.currentSetScoreA} × ${finalMatch.currentSetScoreB} gols`
          : `${finalMatch.setsWonA} × ${finalMatch.setsWonB} ${sport.ui.periodPlural.toLowerCase()}`
        : null;

    return {
      finalMatch,
      finalScoreLine,
      champion,
      runnerUp,
      thirdPlace,
      finishedCount: finishedMatches.length,
      totalMatches: matches.filter((m) => !m.isBye).length,
      topAchievements: unlockedEntries.slice(0, 6),
    };
  }, [championship, matches, playerMap, players, sport.ui.periodPlural]);

  const liveUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/live/${championship.slug}`
      : `/live/${championship.slug}`;

  const whatsappText = useMemo(() => {
    const lines = [
      `*ARENA OS — RESUMO OFICIAL*`,
      `*${championship.name}*`,
      `Modalidade: ${sport.name} (${getRulesSummaryLabel(championship.sportId, championship.rulesConfig)})`,
      ``,
      `*PÓDIO DA EDIÇÃO*`,
      `1º Lugar: ${summaryData.champion?.name || 'Em definição'}`,
      `2º Lugar: ${summaryData.runnerUp?.name || 'Em definição'}`,
      `3º Lugar: ${summaryData.thirdPlace?.name || 'Em definição'}`,
    ];

    if (summaryData.finalScoreLine) {
      lines.push(``, `*Placar da Final:* ${summaryData.finalScoreLine}`);
    }

    if (summaryData.topAchievements.length > 0) {
      lines.push(``, `*Conquistas em Destaque:*`);
      summaryData.topAchievements.slice(0, 4).forEach((a) => {
        lines.push(`- ${a.title} (${a.playerName})`);
      });
    }

    lines.push(
      ``,
      `Partidas concluídas: ${summaryData.finishedCount}/${summaryData.totalMatches} · Atletas: ${players.length}`,
      `Telão oficial: ${liveUrl}`
    );

    return lines.join('\n');
  }, [championship, liveUrl, players.length, sport.name, summaryData]);

  const handleCopyWhatsApp = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopiedWhatsApp(true);
      pushToast('Resumo copiado para WhatsApp', 'Pronto para colar no grupo da arena.', 'bronze');
      window.setTimeout(() => setCopiedWhatsApp(false), 2400);
    } catch {
      pushToast('Não foi possível copiar automaticamente', 'Selecione e copie o texto.', 'critical');
    }
  };

  const handlePrint = () => {
    soundEngine.playClick();
    window.print();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[50] flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:static print:p-0 print:block"
          role="dialog"
          aria-modal="true"
          aria-labelledby="summary-poster-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/85 backdrop-blur-md print:hidden"
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 w-full max-w-2xl rounded-3xl bg-[#171619] border border-[#2A282D] overflow-hidden shadow-2xl my-auto print:border-0 print:shadow-none print:max-w-none print:rounded-none"
          >
            {/* Non-printable modal toolbar */}
            <div className="px-5 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2.5 min-w-0">
                <Trophy className="w-4 h-4 text-[#D9A773] shrink-0" />
                <h2
                  id="summary-poster-title"
                  className="font-editorial text-sm sm:text-base font-extrabold text-[#F4EFE6] truncate"
                >
                  Pôster Resumo & Exportação Editorial
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar pôster resumo"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Printable Editorial Poster Container */}
            <div className="p-4 sm:p-6 max-h-[72vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">
              <div
                id="arena-print-poster"
                className="rounded-2xl bg-[#0D0D0F] border border-[#D9A773]/60 p-6 sm:p-8 space-y-6 text-[#F4EFE6]"
              >
                {/* Poster Masthead */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#2A282D] pb-5">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF4D2A]">
                      <span>ARENA OS</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#D9A773]">{sport.name}</span>
                    </div>
                    <h3 className="font-editorial text-xl sm:text-2xl font-extrabold text-[#F4EFE6] leading-tight break-normal">
                      {championship.name}
                    </h3>
                    <p className="text-xs text-[#8E8985] score-tabular">
                      {getRulesSummaryLabel(championship.sportId, championship.rulesConfig)} ·{' '}
                      {players.length} atletas · {summaryData.finishedCount}/
                      {summaryData.totalMatches} jogos finalizados
                    </p>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#F4EFE6] shrink-0 mx-auto sm:mx-0 w-fit">
                    <QRCodeSVG
                      value={liveUrl}
                      size={88}
                      bgColor="#F4EFE6"
                      fgColor="#0D0D0F"
                      level="M"
                    />
                  </div>
                </div>

                {/* Podium Editorial Grid */}
                <div className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#D9A773]">
                    Quadro de Honra · Pódio Oficial
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* 1st Place */}
                    <div className="sm:col-span-2 rounded-2xl bg-[#171619] border border-[#D9A773] p-4 space-y-2 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="score-tabular text-xs font-extrabold text-[#D9A773]">
                          1º LUGAR
                        </span>
                        <Crown className="w-4 h-4 text-[#D9A773] shrink-0" />
                      </div>
                      <p className="font-editorial text-base sm:text-lg font-extrabold text-[#F4EFE6] break-normal">
                        {summaryData.champion?.name || 'Em definição'}
                      </p>
                      <p className="text-[11px] text-[#8E8985] truncate">
                        {summaryData.champion?.clubOrTeam ||
                          summaryData.champion?.nickname ||
                          'Campeão da Edição'}
                      </p>
                    </div>

                    {/* 2nd Place */}
                    <div className="rounded-2xl bg-[#171619] border border-[#FF4D2A]/50 p-4 space-y-2 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="score-tabular text-xs font-extrabold text-[#FF4D2A]">
                          2º LUGAR
                        </span>
                        <Trophy className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                      </div>
                      <p
                        title={summaryData.runnerUp?.name || 'Em definição'}
                        className="font-editorial text-sm font-extrabold text-[#F4EFE6] truncate"
                      >
                        {summaryData.runnerUp?.name || 'Em definição'}
                      </p>
                      <p className="text-[11px] text-[#8E8985] truncate">
                        {summaryData.runnerUp?.clubOrTeam ||
                          summaryData.runnerUp?.nickname ||
                          'Vice-Campeão'}
                      </p>
                    </div>

                    {/* 3rd Place */}
                    <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-4 space-y-2 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="score-tabular text-xs font-extrabold text-[#8E8985]">
                          3º LUGAR
                        </span>
                        <Award className="w-4 h-4 text-[#8E8985] shrink-0" />
                      </div>
                      <p
                        title={summaryData.thirdPlace?.name || 'Em definição'}
                        className="font-editorial text-sm font-extrabold text-[#F4EFE6] truncate"
                      >
                        {summaryData.thirdPlace?.name || 'Em definição'}
                      </p>
                      <p className="text-[11px] text-[#8E8985] truncate">
                        {summaryData.thirdPlace?.clubOrTeam ||
                          summaryData.thirdPlace?.nickname ||
                          'Semifinalista Destaque'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Final Score Box */}
                {summaryData.finalScoreLine && summaryData.finalMatch && (
                  <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#FF4D2A]">
                        Placar Oficial da Grande Final
                      </p>
                      <p className="font-editorial text-sm font-bold text-[#F4EFE6] mt-0.5">
                        {summaryData.champion?.name || 'Vencedor'} vs{' '}
                        {summaryData.runnerUp?.name || 'Finalista'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="score-tabular text-lg font-extrabold text-[#D9A773]">
                        {summaryData.finalScoreLine}
                      </p>
                      {summaryData.finalMatch.setsHistory.length > 0 && (
                        <p className="score-tabular text-[11px] text-[#8E8985]">
                          {summaryData.finalMatch.setsHistory
                            .map((s) => `${s.scoreA}–${s.scoreB}`)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Unlocked Achievements Highlights */}
                {summaryData.topAchievements.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#8E8985]">
                      Conquistas Colecionáveis Desbloqueadas
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {summaryData.topAchievements.map((item, idx) => (
                        <div
                          key={`${item.title}-${item.playerName}-${idx}`}
                          className="px-3 py-2 rounded-xl bg-[#171619] border border-[#2A282D] flex items-center justify-between gap-2 text-xs min-w-0"
                        >
                          <span className="font-bold text-[#D9A773] shrink-0">{item.title}</span>
                          <span className="text-[#F4EFE6] truncate">{item.playerName}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Poster Footer */}
                <div className="pt-4 border-t border-[#2A282D] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E8985]">
                  <span>Transmissão & Súmula Oficial · ARENA OS</span>
                  <span className="score-tabular text-[#D9A773] truncate max-w-full">
                    {liveUrl}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Bar (hidden when printing) */}
            <div className="px-5 py-4 border-t border-[#2A282D] bg-[#171619] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pb-safe print:hidden">
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="min-h-[46px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#D9A773] text-xs sm:text-sm font-semibold text-[#F4EFE6] inline-flex items-center justify-center gap-2 transition-colors"
              >
                {copiedWhatsApp ? (
                  <Check className="w-4 h-4 text-[#D9A773] shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 text-[#D9A773] shrink-0" />
                )}
                <span>
                  {copiedWhatsApp ? 'Resumo Copiado!' : 'Copiar Resumo para WhatsApp'}
                </span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[46px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 transition"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Imprimir / Salvar PDF</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
