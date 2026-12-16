import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Music, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import {
  DUEL_MUSIC_STYLES,
  duelMusicEngine,
  type DuelMusicSnapshot,
  type DuelMusicStyle,
} from '../../lib/duelMusicEngine';
import { soundEngine } from '../../lib/soundEngine';

interface ArenaAudioMixerProps {
  sfxMuted: boolean;
  onToggleSfx: () => void;
}

export function ArenaAudioMixer({ sfxMuted, onToggleSfx }: ArenaAudioMixerProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [musicState, setMusicState] = useState<DuelMusicSnapshot>(() =>
    duelMusicEngine.getSnapshot()
  );
  const [sfxVolume, setSfxVolume] = useState<number>(() => soundEngine.getVolume());

  useEffect(() => {
    return duelMusicEngine.subscribe(setMusicState);
  }, []);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const anyAudioActive = musicState.enabled || !sfxMuted;

  const statusText = (() => {
    if (!musicState.enabled && sfxMuted) return 'Som silenciado';
    if (musicState.intensity === 'climax') return 'Clímax decisivo';
    if (musicState.intensity === 'streak') return 'Sequência ativa';
    if (musicState.isPlaying) return 'Trilha tocando';
    if (musicState.needsUnlock) return 'Toque para ativar o som';
    if (musicState.enabled) return 'Pronto para o duelo';
    return 'Apenas efeitos';
  })();

  const handleToggleOpen = () => {
    duelMusicEngine.unlockAndResume();
    soundEngine.playClick();
    setOpen((prev) => !prev);
  };

  const handleToggleMusic = () => {
    duelMusicEngine.unlockAndResume();
    soundEngine.playClick();
    duelMusicEngine.setEnabled(!musicState.enabled);
  };

  const handleSelectStyle = (style: DuelMusicStyle) => {
    duelMusicEngine.unlockAndResume();
    soundEngine.playClick();
    duelMusicEngine.setStyle(style);
  };

  const handleMusicVolumeChange = (nextVal: number) => {
    duelMusicEngine.unlockAndResume();
    duelMusicEngine.setVolume(nextVal);
  };

  const handleSfxVolumeChange = (nextVal: number) => {
    soundEngine.unlock();
    const updated = soundEngine.setVolume(nextVal);
    setSfxVolume(updated);
  };

  const handleSfxVolumeRelease = () => {
    if (!sfxMuted && sfxVolume > 0.05) {
      soundEngine.playPointPing();
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      {/* Compact Header Audio Trigger (>= 44px touch target, zero overflow at 320px-1920px) */}
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label="Controle de Áudio da Arena"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Áudio da Arena · Música de Duelo e Efeitos"
        className={`min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
          open || musicState.isPlaying
            ? 'bg-[#171619] border-[#FF4D2A] text-[#F4EFE6]'
            : anyAudioActive
              ? 'bg-[#171619] border-[#2A282D] hover:border-[#D9A773] text-[#F4EFE6]'
              : 'bg-[#171619] border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6]'
        }`}
      >
        {anyAudioActive ? (
          <Volume2 className="w-4 h-4 text-[#FF4D2A] shrink-0" />
        ) : (
          <VolumeX className="w-4 h-4 shrink-0" />
        )}

        {/* Tiny live GPU equalizer bars when duel music is actively playing */}
        {musicState.isPlaying && (
          <span
            aria-hidden="true"
            className="hidden min-[380px]:inline-flex items-end gap-[2px] h-3.5 shrink-0"
          >
            {[0, 1, 2].map((bar) => (
              <motion.span
                key={bar}
                animate={
                  prefersReducedMotion
                    ? { scaleY: 0.7 }
                    : { scaleY: [0.35, 1, 0.45, 0.85, 0.35] }
                }
                transition={{
                  duration: musicState.intensity === 'climax' ? 0.55 : 0.85,
                  delay: bar * 0.14,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="w-[2.5px] h-full rounded-full origin-bottom will-change-transform"
                style={{
                  backgroundColor:
                    musicState.intensity === 'climax' ? '#E11D48' : '#FF4D2A',
                }}
              />
            ))}
          </span>
        )}

        <span className="hidden xl:inline">Áudio</span>
      </button>

      {/* Arena Audio Mixer Popover */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-label="Controle de Áudio da Arena"
            className="fixed inset-x-3 top-[72px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[336px] z-[45] rounded-2xl bg-[#171619] border border-[#2A282D] shadow-[0_24px_60px_rgba(0,0,0,0.72)] overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-[#2A282D] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-4 h-4 text-[#FF4D2A]" />
                </div>
                <div className="min-w-0">
                  <p className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
                    Áudio da Arena
                  </p>
                  <p className="text-[11px] font-medium text-[#D9A773] truncate">
                    {statusText}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar controle de áudio"
                className="min-w-[44px] min-h-[44px] -mr-1 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[calc(100vh-110px)] overflow-y-auto">
              {/* SECTION 1: MÚSICA DE DUELO */}
              <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-3.5 space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Music className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#F4EFE6] truncate">
                        Música de Duelo
                      </p>
                      <p className="text-[11px] text-[#8E8985] truncate">
                        Reage ao ritmo e ao clímax do placar
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={musicState.enabled}
                    aria-label="Ativar ou desativar Música de Duelo"
                    onClick={handleToggleMusic}
                    className="min-w-[48px] min-h-[44px] flex items-center justify-end shrink-0"
                  >
                    <span
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                        musicState.enabled
                          ? 'bg-[#FF4D2A] justify-end'
                          : 'bg-[#2A282D] justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-[#F4EFE6] shadow-sm block" />
                    </span>
                  </button>
                </div>

                {/* 3 Instrumental Style Selectors */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#8E8985] block">
                    Estilo da Trilha
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {DUEL_MUSIC_STYLES.map((item) => {
                      const active = musicState.style === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectStyle(item.id)}
                          className={`min-h-[44px] w-full text-left px-3 py-2 rounded-xl border transition-colors ${
                            active
                              ? 'bg-[#171619] border-[#FF4D2A] text-[#F4EFE6]'
                              : 'bg-[#171619]/50 border-[#2A282D] text-[#8E8985] hover:border-[#8E8985]/60 hover:text-[#F4EFE6]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold truncate">{item.label}</span>
                            {active && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF4D2A] shrink-0">
                                Ativo
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#8E8985] truncate mt-0.5">
                            {item.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Music Volume Slider */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label
                      htmlFor="arena-music-volume"
                      className="font-semibold text-[#F4EFE6]"
                    >
                      Volume da Música
                    </label>
                    <span className="score-tabular font-bold text-[#D9A773]">
                      {Math.round(musicState.volume * 100)}%
                    </span>
                  </div>
                  <input
                    id="arena-music-volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={musicState.volume}
                    onChange={(e) => handleMusicVolumeChange(Number(e.target.value))}
                    className="w-full h-2 rounded-lg bg-[#2A282D] accent-[#FF4D2A] cursor-pointer"
                  />
                </div>
              </div>

              {/* SECTION 2: EFEITOS DE PONTO */}
              <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Volume2 className="w-4 h-4 text-[#D9A773] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#F4EFE6] truncate">
                        Efeitos de Ponto
                      </p>
                      <p className="text-[11px] text-[#8E8985] truncate">
                        Pings de placar, troca de saque e fanfarra
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={!sfxMuted}
                    aria-label="Ativar ou desativar Efeitos de Ponto"
                    onClick={() => {
                      soundEngine.unlock();
                      onToggleSfx();
                    }}
                    className="min-w-[48px] min-h-[44px] flex items-center justify-end shrink-0"
                  >
                    <span
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                        !sfxMuted
                          ? 'bg-[#D9A773] justify-end'
                          : 'bg-[#2A282D] justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-[#0D0D0F] shadow-sm block" />
                    </span>
                  </button>
                </div>

                {/* SFX Volume Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <label
                      htmlFor="arena-sfx-volume"
                      className="font-semibold text-[#F4EFE6]"
                    >
                      Volume dos Efeitos
                    </label>
                    <span className="score-tabular font-bold text-[#D9A773]">
                      {Math.round(sfxVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="arena-sfx-volume"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={sfxVolume}
                    onChange={(e) => handleSfxVolumeChange(Number(e.target.value))}
                    onMouseUp={handleSfxVolumeRelease}
                    onTouchEnd={handleSfxVolumeRelease}
                    className="w-full h-2 rounded-lg bg-[#2A282D] accent-[#D9A773] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
