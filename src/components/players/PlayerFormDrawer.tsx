import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, Sparkles, X } from 'lucide-react';
import { MONOGRAM_STYLE_CONFIG, type ProcessedPortraitResult } from '../../lib/imageProcessor';
import { PLAYER_LIMITS } from '../../lib/playerService';
import { toFriendlyErrorMessage } from '../../lib/friendlyError';
import { soundEngine } from '../../lib/soundEngine';
import {
  createEmptyPlayerStats,
  type MonogramStyle,
  type Player,
  type PlayerFormInput,
} from '../../types/player';
import {
  recordPlayerUniformColor,
  type UniformColorId,
} from '../../lib/athleteStudioService';
import { PhotoCropperModal, type PhotoConfirmMeta } from './PhotoCropperModal';
import { PlayerCard } from './PlayerCard';

interface PlayerFormDrawerProps {
  open: boolean;
  editingPlayer: Player | null;
  defaultSeed: number;
  championshipId?: string;
  sportId?: string;
  existingPlayers?: Player[];
  onClose: () => void;
  onSubmit: (input: PlayerFormInput, editingId?: string) => Promise<void>;
}

const MONOGRAM_KEYS: MonogramStyle[] = ['vermilion', 'bronze', 'alabaster', 'crimson'];

export function PlayerFormDrawer({
  open,
  editingPlayer,
  defaultSeed,
  championshipId,
  sportId = 'table-tennis',
  existingPlayers = [],
  onClose,
  onSubmit,
}: PlayerFormDrawerProps) {
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [clubOrTeam, setClubOrTeam] = useState('');
  const [seed, setSeed] = useState(defaultSeed);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoInfoLabel, setPhotoInfoLabel] = useState<string | null>(null);
  const [assignedUniformColor, setAssignedUniformColor] = useState<UniformColorId | null>(null);
  const [monogramStyle, setMonogramStyle] = useState<MonogramStyle>('vermilion');
  const [cropperOpen, setCropperOpen] = useState(false);
  const [cropperFocusStudio, setCropperFocusStudio] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setAssignedUniformColor(null);
    setCropperFocusStudio(false);
    if (editingPlayer) {
      setName(editingPlayer.name);
      setNickname(editingPlayer.nickname);
      setClubOrTeam(editingPlayer.clubOrTeam);
      setSeed(editingPlayer.seed);
      setPhotoDataUrl(editingPlayer.photoDataUrl);
      setMonogramStyle(editingPlayer.monogramStyle);
      setPhotoInfoLabel(editingPlayer.photoDataUrl ? 'Foto pronta para o card' : null);
    } else {
      setName('');
      setNickname('');
      setClubOrTeam('');
      setSeed(defaultSeed);
      setPhotoDataUrl('');
      setPhotoInfoLabel(null);
      setMonogramStyle(MONOGRAM_KEYS[(defaultSeed - 1) % MONOGRAM_KEYS.length]);
    }
  }, [open, editingPlayer, defaultSeed]);

  const handleCropConfirm = (res: ProcessedPortraitResult, meta?: PhotoConfirmMeta) => {
    setPhotoDataUrl(res.dataUrl);
    setPhotoInfoLabel(
      meta?.isStudioPortrait ? 'Retrato esportivo pronto' : 'Foto pronta para o card'
    );
    if (meta?.isStudioPortrait && meta.uniformColorId) {
      setAssignedUniformColor(meta.uniformColorId);
    }
    setCropperOpen(false);
    setCropperFocusStudio(false);
  };

  const handleRemovePhoto = () => {
    setPhotoDataUrl('');
    setPhotoInfoLabel(null);
    setAssignedUniformColor(null);
    setCropperOpen(false);
    setCropperFocusStudio(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < PLAYER_LIMITS.NAME_MIN) {
      setFormError('Informe o nome completo do atleta.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const normalizedSeed = Math.max(1, Math.min(256, Math.round(seed) || defaultSeed));
    try {
      await onSubmit(
        {
          name: name.trim(),
          nickname: nickname.trim(),
          clubOrTeam: clubOrTeam.trim(),
          seed: normalizedSeed,
          photoDataUrl,
          monogramStyle,
        },
        editingPlayer?.id
      );
      if (assignedUniformColor) {
        recordPlayerUniformColor(
          championshipId,
          editingPlayer?.id || `seed-${normalizedSeed}-${name.trim().toLowerCase()}`,
          assignedUniformColor
        );
      }
      onClose();
    } catch (err) {
      setFormError(toFriendlyErrorMessage(err, 'Não foi possível salvar o competidor.'));
    } finally {
      setSaving(false);
    }
  };

  const livePreviewPlayer: Player = {
    id: editingPlayer?.id || 'preview',
    ownerId: editingPlayer?.ownerId || 'preview',
    name: name.trim() || 'Nome do Atleta',
    nickname: nickname.trim() || 'Apelido de Mesa',
    clubOrTeam: clubOrTeam.trim() || 'Clube / Equipe',
    seed: Math.max(1, Math.min(256, Math.round(seed) || 1)),
    photoDataUrl,
    monogramStyle,
    stats: editingPlayer?.stats || createEmptyPlayerStats(),
    unlockedAchievements: editingPlayer?.unlockedAchievements || [],
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-[50] flex items-end md:items-stretch md:justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="player-drawer-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onClose}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />

            {/* Side Drawer on Desktop >= 768px, Bottom Sheet on Mobile < 768px */}
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full md:max-w-xl bg-[#171619] border-t md:border-t-0 md:border-l border-[#2A282D] rounded-t-3xl md:rounded-none max-h-[93vh] md:max-h-screen flex flex-col"
            >
              <div className="md:hidden pt-3 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-[#2A282D]" />
              </div>

              <div className="px-5 sm:px-6 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#D9A773] truncate">
                    {editingPlayer ? 'Atualizar Card do Atleta' : 'Novo Card do Atleta'}
                  </p>
                  <h2
                    id="player-drawer-title"
                    className="font-editorial text-lg sm:text-xl font-bold text-[#F4EFE6] truncate"
                  >
                    {editingPlayer ? 'Editar Competidor' : 'Novo Competidor'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar formulário"
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-4 h-4 shrink-0" />
                </button>
              </div>

              <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
                <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
                  {/* Live Mini Player Card Preview + Photo Trigger */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#0D0D0F] border border-[#2A282D] rounded-2xl p-4">
                    <div className="sm:col-span-5 max-w-[200px] sm:max-w-none mx-auto w-full">
                      <PlayerCard player={livePreviewPlayer} compactPreview readOnly />
                    </div>

                    <div className="sm:col-span-7 space-y-3 min-w-0">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-[#F4EFE6]">
                          Foto & Retrato do Atleta
                        </p>
                        <p className="text-xs text-[#8E8985]">
                          Suba uma foto para recortar ou criar um retrato esportivo com
                          uniforme exclusivo da modalidade.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setCropperFocusStudio(false);
                            setCropperOpen(true);
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-110 transition whitespace-nowrap"
                        >
                          <Camera className="w-4 h-4 shrink-0" />
                          <span>{photoDataUrl ? 'Ajustar / Trocar Foto' : 'Subir Foto'}</span>
                        </button>
                        {photoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setCropperFocusStudio(true);
                              setCropperOpen(true);
                            }}
                            className="min-h-[44px] px-3.5 rounded-xl border border-[#D9A773]/60 bg-[#171619] text-[#D9A773] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D9A773] hover:text-[#0D0D0F] transition whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>Criar Retrato de Atleta</span>
                          </button>
                        )}
                        {photoInfoLabel && (
                          <span className="score-tabular text-[11px] font-semibold text-[#D9A773]">
                            {photoInfoLabel}
                          </span>
                        )}
                      </div>

                      {/* Monogram Style Picker */}
                      <div className="pt-2 space-y-1.5">
                        <span className="text-[11px] text-[#8E8985] block">
                          Acento Editorial / Monograma
                        </span>
                        <div className="flex items-center gap-2">
                          {MONOGRAM_KEYS.map((key) => {
                            const cfg = MONOGRAM_STYLE_CONFIG[key];
                            const selected = monogramStyle === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => {
                                  soundEngine.playClick();
                                  setMonogramStyle(key);
                                }}
                                aria-label={`Estilo ${cfg.label}`}
                                title={cfg.label}
                                className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-transform shrink-0 ${
                                  selected
                                    ? 'border-[#F4EFE6] scale-105'
                                    : 'border-[#2A282D] opacity-70 hover:opacity-100'
                                }`}
                                style={{ backgroundColor: '#171619' }}
                              >
                                <span
                                  className="w-4 h-4 rounded-full"
                                  style={{ backgroundColor: cfg.accentHex }}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Form Fields */}
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="player-name"
                          className="text-xs font-semibold text-[#F4EFE6]"
                        >
                          Nome Completo *
                        </label>
                        <span className="score-tabular text-[11px] text-[#8E8985]">
                          {name.length}/{PLAYER_LIMITS.NAME_MAX}
                        </span>
                      </div>
                      <input
                        id="player-name"
                        type="text"
                        required
                        maxLength={PLAYER_LIMITS.NAME_MAX}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Hugo Calderano da Silva"
                        className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] transition-colors"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="player-nickname"
                          className="text-xs font-semibold text-[#F4EFE6]"
                        >
                          Apelido / Alcunha
                        </label>
                        <input
                          id="player-nickname"
                          type="text"
                          maxLength={PLAYER_LIMITS.NICKNAME_MAX}
                          value={nickname}
                          onChange={(e) => setNickname(e.target.value)}
                          placeholder="Ex: O Relâmpago"
                          className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] transition-colors"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="player-seed"
                          className="text-xs font-semibold text-[#F4EFE6]"
                        >
                          Cabeça de Chave
                        </label>
                        <input
                          id="player-seed"
                          type="number"
                          min={PLAYER_LIMITS.SEED_MIN}
                          max={PLAYER_LIMITS.SEED_MAX}
                          value={seed}
                          onChange={(e) => setSeed(Number(e.target.value) || 1)}
                          className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] score-tabular text-sm text-[#F4EFE6] focus:border-[#FF4D2A] transition-colors"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="player-club"
                        className="text-xs font-semibold text-[#F4EFE6]"
                      >
                        Clube / Setor / Equipe
                      </label>
                      <input
                        id="player-club"
                        type="text"
                        maxLength={PLAYER_LIMITS.CLUB_MAX}
                        value={clubOrTeam}
                        onChange={(e) => setClubOrTeam(e.target.value)}
                        placeholder="Ex: Clube Arena Paulista · Engenharia"
                        className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] transition-colors"
                      />
                    </div>
                  </div>

                  {formError && (
                    <p className="text-xs font-medium text-[#E11D48]" role="alert">
                      {formError}
                    </p>
                  )}
                </div>

                {/* Sticky Footer Actions */}
                <div className="px-5 sm:px-6 py-4 border-t border-[#2A282D] bg-[#171619] flex items-center justify-between gap-3 pb-safe">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || name.trim().length < 1}
                    className="min-h-[46px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-45 whitespace-nowrap transition"
                  >
                    {editingPlayer ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : (
                      <Sparkles className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {saving
                        ? 'Salvando...'
                        : editingPlayer
                          ? 'Atualizar Atleta'
                          : 'Salvar Atleta'}
                    </span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Cropper Modal layered strictly above Drawer (z-[55] > z-[50]) */}
      <PhotoCropperModal
        open={cropperOpen}
        initialPhotoUrl={photoDataUrl}
        sportId={sportId}
        championshipId={championshipId}
        existingPlayers={existingPlayers}
        editingPlayerId={editingPlayer?.id}
        seed={Math.max(1, Math.min(256, Math.round(seed) || defaultSeed))}
        focusStudioOnOpen={cropperFocusStudio}
        onClose={() => {
          setCropperOpen(false);
          setCropperFocusStudio(false);
        }}
        onConfirm={handleCropConfirm}
        onRemovePhoto={handleRemovePhoto}
      />
    </>
  );
}
