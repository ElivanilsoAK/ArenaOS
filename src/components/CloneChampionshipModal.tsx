import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, CopyPlus, Loader2, Users, X } from 'lucide-react';
import { getRulesSummaryLabel, getSportPreset } from '../data/sportPresets';
import { BLUEPRINT_LIMITS, duplicateChampionship } from '../lib/championshipService';
import { soundEngine } from '../lib/soundEngine';
import { toFriendlyErrorMessage } from '../lib/friendlyError';
import type { Championship } from '../types/arena';
import { useToast } from './ToastProvider';

interface CloneChampionshipModalProps {
  open: boolean;
  source: Championship | null;
  ownerId: string | null;
  onClose: () => void;
  onCloned: (created: Championship) => void;
}

export function CloneChampionshipModal({
  open,
  source,
  ownerId,
  onClose,
  onCloned,
}: CloneChampionshipModalProps) {
  const { pushToast } = useToast();
  const [newName, setNewName] = useState('');
  const [copyPlayers, setCopyPlayers] = useState(true);
  const [cloning, setCloning] = useState(false);

  useEffect(() => {
    if (open && source) {
      setNewName(`${source.name} — Nova Edição`.slice(0, BLUEPRINT_LIMITS.NAME_MAX));
      setCopyPlayers(true);
    }
  }, [open, source]);

  if (!source) return null;

  const sport = getSportPreset(source.sportId);

  const handleConfirm = async () => {
    if (!ownerId) {
      pushToast(
        'Faça login com Google para clonar',
        'A nova edição será salva automaticamente na sua conta Google.',
        'critical'
      );
      return;
    }
    if (newName.trim().length < BLUEPRINT_LIMITS.NAME_MIN) {
      pushToast('Informe um nome válido', 'Mínimo de 2 caracteres.', 'critical');
      return;
    }

    setCloning(true);
    soundEngine.playClick();
    try {
      const { championship, copiedPlayersCount } = await duplicateChampionship({
        source,
        ownerId,
        newName: newName.trim(),
        copyPlayers,
      });
      soundEngine.playVictoryChord();
      pushToast(
        'Nova edição clonada com sucesso',
        copyPlayers
          ? `${copiedPlayersCount} atletas copiados com estatísticas zeradas.`
          : 'Regras e estrutura copiadas como rascunho.',
        'bronze'
      );
      onClose();
      onCloned(championship);
    } catch (err) {
      pushToast('Falha ao clonar campeonato', toFriendlyErrorMessage(err), 'critical');
    } finally {
      setCloning(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clone-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#171619] border border-[#2A282D] overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-5 border-b border-[#2A282D] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#D9A773]/15 border border-[#D9A773]/40 text-[#D9A773] flex items-center justify-center shrink-0">
                  <CopyPlus className="w-5 h-5 shrink-0" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9A773]">
                    Criar Nova Edição
                  </p>
                  <h2
                    id="clone-modal-title"
                    className="font-editorial text-lg font-extrabold text-[#F4EFE6] truncate"
                  >
                    Clonar Campeonato
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar modal de clonagem"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Source Summary */}
              <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-3.5 text-xs space-y-1">
                <p className="text-[#8E8985]">Modelo de origem:</p>
                <p className="font-semibold text-[#F4EFE6] truncate">{source.name}</p>
                <p className="text-[#D9A773] score-tabular">
                  {sport.name} · {getRulesSummaryLabel(source.sportId, source.rulesConfig)} ·{' '}
                  {source.tablesCount}{' '}
                  {source.tablesCount === 1
                    ? sport.ui.venueUnitLabel.toLowerCase()
                    : sport.ui.venueUnitPlural.toLowerCase()}
                </p>
              </div>

              {/* New Name Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="clone-name-input" className="font-semibold text-[#F4EFE6]">
                    Nome da Nova Edição
                  </label>
                  <span className="score-tabular text-[#8E8985]">
                    {newName.length}/{BLUEPRINT_LIMITS.NAME_MAX}
                  </span>
                </div>
                <input
                  id="clone-name-input"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.NAME_MAX}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Copa Arena — Edição 2027"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] focus:outline-none"
                />
              </div>

              {/* Copy Athletes Toggle */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setCopyPlayers((prev) => !prev);
                }}
                className={`w-full p-4 rounded-xl border text-left flex items-start justify-between gap-3 transition-colors ${
                  copyPlayers
                    ? 'bg-[#2A282D]/60 border-[#FF4D2A]'
                    : 'bg-[#0D0D0F] border-[#2A282D] hover:border-[#8E8985]/60'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Users className="w-4 h-4 text-[#FF4D2A] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F4EFE6]">
                      Copiar Lista de Atletas (com Fotos e Cabeças de Chave)
                    </p>
                    <p className="text-xs text-[#8E8985] mt-0.5">
                      Estatísticas e conquistas começam zeradas na nova edição em rascunho.
                    </p>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                    copyPlayers ? 'bg-[#FF4D2A] border-[#FF4D2A]' : 'border-[#8E8985]/60'
                  }`}
                >
                  {copyPlayers && <Check className="w-3.5 h-3.5 text-[#0D0D0F] shrink-0" />}
                </span>
              </button>
            </div>

            <div className="px-6 py-4 border-t border-[#2A282D] flex items-center justify-between gap-3 pb-safe">
              <button
                type="button"
                disabled={cloning}
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={cloning || newName.trim().length < 2}
                onClick={handleConfirm}
                className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-45 transition"
              >
                {cloning ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <CopyPlus className="w-4 h-4 shrink-0" />
                )}
                <span>{cloning ? 'Clonando...' : 'Clonar & Abrir Edição'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
