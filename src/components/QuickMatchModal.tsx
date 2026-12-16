import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, Loader2, Swords, User, X, Zap } from 'lucide-react';
import {
  getRulesSummaryLabel,
  getSportPreset,
  SPORT_PRESETS,
} from '../data/sportPresets';
import { createQuickMatchChampionship } from '../lib/championshipService';
import { soundEngine } from '../lib/soundEngine';
import { toFriendlyErrorMessage } from '../lib/friendlyError';
import type { Championship, RulesConfig } from '../types/arena';
import { PhotoCropperModal } from './players/PhotoCropperModal';
import { useToast } from './ToastProvider';

interface QuickMatchModalProps {
  open: boolean;
  onClose: () => void;
  ownerId: string;
  onCreated: (championship: Championship, matchId: string) => void;
}

export function QuickMatchModal({
  open,
  onClose,
  ownerId,
  onCreated,
}: QuickMatchModalProps) {
  const { pushToast } = useToast();
  const activeSports = useMemo(() => SPORT_PRESETS.filter((s) => s.isActive), []);
  const defaultSport = activeSports[0];

  const [sportId, setSportId] = useState(defaultSport.id);
  const [presetId, setPresetId] = useState(defaultSport.rulePresets[0]?.id || 'ittf-official');
  const [rules, setRules] = useState<RulesConfig>(
    defaultSport.rulePresets[0]?.rules || defaultSport.defaultRules
  );

  const [nameA, setNameA] = useState('');
  const [nickA, setNickA] = useState('');
  const [photoA, setPhotoA] = useState('');

  const [nameB, setNameB] = useState('');
  const [nickB, setNickB] = useState('');
  const [photoB, setPhotoB] = useState('');

  const [cropperTarget, setCropperTarget] = useState<'A' | 'B' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedSport = useMemo(() => getSportPreset(sportId), [sportId]);

  const resetAndClose = () => {
    if (submitting) return;
    setNameA('');
    setNickA('');
    setPhotoA('');
    setNameB('');
    setNickB('');
    setPhotoB('');
    setCropperTarget(null);
    onClose();
  };

  const handleSelectSport = (nextId: string) => {
    soundEngine.playClick();
    const sp = getSportPreset(nextId);
    setSportId(sp.id);
    const first = sp.rulePresets[0];
    if (first) {
      setPresetId(first.id);
      setRules({ ...first.rules });
    } else {
      setPresetId(`default-${sp.id}`);
      setRules({ ...sp.defaultRules });
    }
  };

  const handleSelectPreset = (id: string) => {
    soundEngine.playClick();
    const found = selectedSport.rulePresets.find((p) => p.id === id);
    if (found) {
      setPresetId(found.id);
      setRules({ ...found.rules });
    }
  };

  const handleStartQuickMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameA.trim() || !nameB.trim()) {
      pushToast('Preencha os dois competidores', 'Informe o nome do Jogador A e do Jogador B.', 'critical');
      return;
    }

    setSubmitting(true);
    soundEngine.playClick();
    try {
      const { championship, matchId } = await createQuickMatchChampionship({
        ownerId,
        sportId,
        presetId,
        rulesConfig: rules,
        playerA: {
          name: nameA.trim(),
          nickname: nickA.trim(),
          photoDataUrl: photoA,
          monogramStyle: 'vermilion',
        },
        playerB: {
          name: nameB.trim(),
          nickname: nickB.trim(),
          photoDataUrl: photoB,
          monogramStyle: 'bronze',
        },
      });
      soundEngine.playVictoryChord();
      pushToast(
        'Desafio X1 criado ao vivo!',
        'Console do Mesário e Telão da Torcida prontos.',
        'bronze'
      );
      setNameA('');
      setNickA('');
      setPhotoA('');
      setNameB('');
      setNickB('');
      setPhotoB('');
      onClose();
      onCreated(championship, matchId);
    } catch (err) {
      pushToast(
        'Não foi possível iniciar a Partida Rápida',
        toFriendlyErrorMessage(err),
        'critical'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-match-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={resetAndClose}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />

            <motion.form
              onSubmit={handleStartQuickMatch}
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full sm:max-w-2xl bg-[#171619] border border-[#2A282D] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[93vh] flex flex-col shadow-2xl"
            >
              {/* Mobile grab handle */}
              <div className="sm:hidden pt-3 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-[#2A282D]" />
              </div>

              {/* Header */}
              <div className="px-5 sm:px-6 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3 min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#FF4D2A]/15 border border-[#FF4D2A]/40 text-[#FF4D2A] flex items-center justify-center shrink-0">
                    <Swords className="w-5 h-5 shrink-0" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9A773]">
                      Partida Imediata · Sem Chaveamento
                    </p>
                    <h2
                      id="quick-match-title"
                      className="font-editorial text-lg sm:text-xl font-extrabold text-[#F4EFE6] truncate"
                    >
                      Partida Rápida (Desafio X1)
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={resetAndClose}
                  aria-label="Fechar Partida Rápida"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
                {/* 1. Sport Selector */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8E8985]">
                    1. Modalidade
                  </p>
                  <div className="flex flex-wrap sm:grid sm:grid-cols-3 gap-2">
                    {activeSports.map((sport) => {
                      const active = sport.id === sportId;
                      return (
                        <button
                          key={sport.id}
                          type="button"
                          onClick={() => handleSelectSport(sport.id)}
                          className={`flex-1 sm:flex-none min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-all text-center whitespace-nowrap ${
                            active
                              ? 'bg-[#FF4D2A] border-[#FF4D2A] text-[#0D0D0F]'
                              : 'bg-[#0D0D0F] border-[#2A282D] text-[#F4EFE6] hover:border-[#D9A773]'
                          }`}
                        >
                          {sport.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Rule Presets */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8E8985]">
                    2. Modelo de Regras ({selectedSport.name})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedSport.rulePresets.map((preset) => {
                      const active = preset.id === presetId;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPreset(preset.id)}
                          className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors min-w-0 ${
                            active
                              ? 'bg-[#2A282D]/60 border-[#D9A773]'
                              : 'bg-[#0D0D0F] border-[#2A282D] hover:border-[#8E8985]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#F4EFE6] truncate">
                              {preset.label}
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />}
                          </div>
                          <p className="text-[11px] text-[#8E8985] truncate mt-0.5">
                            {preset.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Two Competitors Side-by-Side */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8E8985]">
                    3. Competidores do Duelo
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Player A */}
                    <div className="rounded-2xl bg-[#0D0D0F] border border-[#FF4D2A]/45 p-4 space-y-3 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF4D2A]">
                          Jogador A · Lado 1
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setCropperTarget('A');
                          }}
                          className="min-h-[44px] px-3 rounded-lg bg-[#171619] border border-[#2A282D] hover:border-[#FF4D2A] text-[11px] font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#FF4D2A] shrink-0" />
                          <span>{photoA ? 'Trocar Foto' : 'Adicionar Foto'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setCropperTarget('A')}
                          aria-label="Adicionar foto do Jogador A"
                          className="w-12 h-12 rounded-xl bg-[#171619] border border-[#2A282D] overflow-hidden flex items-center justify-center shrink-0 hover:border-[#FF4D2A] transition-colors"
                        >
                          {photoA ? (
                            <img
                              src={photoA}
                              alt="Jogador A"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-[#FF4D2A]" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0 space-y-2">
                          <input
                            type="text"
                            required
                            maxLength={120}
                            value={nameA}
                            onChange={(e) => setNameA(e.target.value)}
                            placeholder="Nome do Jogador A *"
                            className="w-full min-h-[44px] px-3 rounded-xl bg-[#171619] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] focus:outline-none"
                          />
                          <input
                            type="text"
                            maxLength={60}
                            value={nickA}
                            onChange={(e) => setNickA(e.target.value)}
                            placeholder="Apelido (opcional)"
                            className="w-full min-h-[44px] px-3 rounded-xl bg-[#171619] border border-[#2A282D] text-xs text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Player B */}
                    <div className="rounded-2xl bg-[#0D0D0F] border border-[#D9A773]/45 p-4 space-y-3 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A773]">
                          Jogador B · Lado 2
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setCropperTarget('B');
                          }}
                          className="min-h-[44px] px-3 rounded-lg bg-[#171619] border border-[#2A282D] hover:border-[#D9A773] text-[11px] font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                          <span>{photoB ? 'Trocar Foto' : 'Adicionar Foto'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setCropperTarget('B')}
                          aria-label="Adicionar foto do Jogador B"
                          className="w-12 h-12 rounded-xl bg-[#171619] border border-[#2A282D] overflow-hidden flex items-center justify-center shrink-0 hover:border-[#D9A773] transition-colors"
                        >
                          {photoB ? (
                            <img
                              src={photoB}
                              alt="Jogador B"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-[#D9A773]" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0 space-y-2">
                          <input
                            type="text"
                            required
                            maxLength={120}
                            value={nameB}
                            onChange={(e) => setNameB(e.target.value)}
                            placeholder="Nome do Jogador B *"
                            className="w-full min-h-[44px] px-3 rounded-xl bg-[#171619] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#D9A773] focus:outline-none"
                          />
                          <input
                            type="text"
                            maxLength={60}
                            value={nickB}
                            onChange={(e) => setNickB(e.target.value)}
                            placeholder="Apelido (opcional)"
                            className="w-full min-h-[44px] px-3 rounded-xl bg-[#171619] border border-[#2A282D] text-xs text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#D9A773] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Summary Strip */}
                <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] px-4 py-3 text-xs text-[#8E8985] flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-[#E11D48] font-bold">AO VIVO IMEDIATO</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F4EFE6] font-semibold">{selectedSport.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="score-tabular text-[#D9A773]">
                    {getRulesSummaryLabel(sportId, rules)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Abre direto no Mesário</span>
                </div>
              </div>

              {/* Footer */}
              <div className="px-5 sm:px-6 py-4 border-t border-[#2A282D] bg-[#171619] flex items-center justify-between gap-3 pb-safe">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={resetAndClose}
                  className="min-h-[46px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || !nameA.trim() || !nameB.trim()}
                  className="min-h-[46px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-45 transition whitespace-nowrap"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Zap className="w-4 h-4 shrink-0" />
                  )}
                  <span>{submitting ? 'Abrindo Mesa...' : 'Iniciar Desafio X1 Agora'}</span>
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      <PhotoCropperModal
        open={cropperTarget !== null}
        initialPhotoUrl={cropperTarget === 'A' ? photoA : photoB}
        sportId={sportId}
        seed={cropperTarget === 'B' ? 2 : 1}
        onClose={() => setCropperTarget(null)}
        onConfirm={(res) => {
          if (cropperTarget === 'A') setPhotoA(res.dataUrl);
          if (cropperTarget === 'B') setPhotoB(res.dataUrl);
          setCropperTarget(null);
        }}
        onRemovePhoto={() => {
          if (cropperTarget === 'A') setPhotoA('');
          if (cropperTarget === 'B') setPhotoB('');
          setCropperTarget(null);
        }}
      />
    </>
  );
}
