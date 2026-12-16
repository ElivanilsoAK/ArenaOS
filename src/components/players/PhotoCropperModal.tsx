import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Shirt,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  assignUniqueUniformColor,
  generateAthleteStudioPortrait,
  getSportStudioMeta,
  getUniformColorOption,
  getUsedUniformColorIds,
  UNIFORM_COLOR_CATALOG,
  type UniformColorId,
} from '../../lib/athleteStudioService';
import {
  processCroppedPortrait,
  type ProcessedPortraitResult,
} from '../../lib/imageProcessor';
import { soundEngine } from '../../lib/soundEngine';
import type { Player } from '../../types/player';

export interface PhotoConfirmMeta {
  isStudioPortrait: boolean;
  uniformColorId?: UniformColorId;
}

interface PhotoCropperModalProps {
  open: boolean;
  initialPhotoUrl?: string;
  sportId?: string;
  championshipId?: string;
  existingPlayers?: Player[];
  editingPlayerId?: string;
  seed?: number;
  focusStudioOnOpen?: boolean;
  onClose: () => void;
  onConfirm: (result: ProcessedPortraitResult, meta?: PhotoConfirmMeta) => void;
  onRemovePhoto: () => void;
}

const VIEWPORT_SIZE = 264;

export function PhotoCropperModal({
  open,
  initialPhotoUrl,
  sportId = 'table-tennis',
  championshipId,
  existingPlayers = [],
  editingPlayerId,
  seed = 1,
  focusStudioOnOpen = false,
  onClose,
  onConfirm,
  onRemovePhoto,
}: PhotoCropperModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const studioCardRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const dragState = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    baseOffsetX: number;
    baseOffsetY: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseOffsetX: 0,
    baseOffsetY: 0,
  });

  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [imageLoaded, setImageLoaded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [draggingOver, setDraggingOver] = useState(false);
  const [previewMeta, setPreviewMeta] = useState<ProcessedPortraitResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Studio portrait states
  const sportMeta = useMemo(() => getSportStudioMeta(sportId), [sportId]);
  const usedColors = useMemo(
    () =>
      getUsedUniformColorIds({
        championshipId,
        existingPlayers,
        excludePlayerId: editingPlayerId,
      }),
    [championshipId, existingPlayers, editingPlayerId]
  );

  const suggestedColor = useMemo(
    () =>
      assignUniqueUniformColor({
        championshipId,
        existingPlayers,
        editingPlayerId,
        seed,
      }),
    [championshipId, existingPlayers, editingPlayerId, seed]
  );

  const [selectedColorId, setSelectedColorId] = useState<UniformColorId>(suggestedColor.id);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [generatingStudio, setGeneratingStudio] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [originalCroppedSnapshot, setOriginalCroppedSnapshot] =
    useState<ProcessedPortraitResult | null>(null);
  const [studioPortraitResult, setStudioPortraitResult] =
    useState<ProcessedPortraitResult | null>(null);

  const selectedUniform = useMemo(
    () => getUniformColorOption(selectedColorId),
    [selectedColorId]
  );

  const clampOffset = useCallback((rawX: number, rawY: number, currentZoom: number) => {
    const img = imageRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return { x: 0, y: 0 };
    const baseScale = Math.max(
      VIEWPORT_SIZE / img.naturalWidth,
      VIEWPORT_SIZE / img.naturalHeight
    );
    const drawW = img.naturalWidth * baseScale * currentZoom;
    const drawH = img.naturalHeight * baseScale * currentZoom;
    const maxX = Math.max(0, (drawW - VIEWPORT_SIZE) / 2);
    const maxY = Math.max(0, (drawH - VIEWPORT_SIZE) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, rawX)),
      y: Math.max(-maxY, Math.min(maxY, rawY)),
    };
  }, []);

  // Render live preview to interactive canvas
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !imageLoaded) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIEWPORT_SIZE * dpr;
    canvas.height = VIEWPORT_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0D0D0F';
    ctx.fillRect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);

    const baseScale = Math.max(
      VIEWPORT_SIZE / img.naturalWidth,
      VIEWPORT_SIZE / img.naturalHeight
    );
    const drawW = img.naturalWidth * baseScale * zoom;
    const drawH = img.naturalHeight * baseScale * zoom;
    const x = VIEWPORT_SIZE / 2 - drawW / 2 + offset.x;
    const y = VIEWPORT_SIZE / 2 - drawH / 2 + offset.y;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, drawW, drawH);

    // Subtle bottom editorial vignette preview matching PlayerCard
    const grad = ctx.createLinearGradient(0, VIEWPORT_SIZE * 0.52, 0, VIEWPORT_SIZE);
    grad.addColorStop(0, 'rgba(13, 13, 15, 0)');
    grad.addColorStop(1, 'rgba(13, 13, 15, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEWPORT_SIZE, VIEWPORT_SIZE);
  }, [imageLoaded, offset.x, offset.y, zoom]);

  useEffect(() => {
    if (!studioPortraitResult) {
      drawCanvas();
    }
  }, [drawCanvas, studioPortraitResult]);

  // Debounced crop calculation
  useEffect(() => {
    if (!imageLoaded || !imageRef.current) {
      setPreviewMeta(null);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!imageRef.current) return;
      try {
        const res = processCroppedPortrait(imageRef.current, {
          offsetX: offset.x,
          offsetY: offset.y,
          zoom,
          viewportSize: VIEWPORT_SIZE,
        });
        setPreviewMeta(res);
      } catch {
        // ignore transient draw issues
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [imageLoaded, offset.x, offset.y, zoom]);

  const loadImageUrl = useCallback((url: string) => {
    setErrorMsg(null);
    setStudioError(null);
    setStudioPortraitResult(null);
    setOriginalCroppedSnapshot(null);
    setImageLoaded(false);
    setSourceUrl(url);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageRef.current = img;
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setImageLoaded(true);
    };
    img.onerror = () => {
      setErrorMsg('Não foi possível carregar esta imagem. Escolha outro arquivo.');
      setImageLoaded(false);
    };
    img.src = url;
  }, []);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setStudioError(null);
      setStudioPortraitResult(null);
      setOriginalCroppedSnapshot(null);
      setGeneratingStudio(false);
      setSelectedColorId(suggestedColor.id);
      setShowColorPicker(focusStudioOnOpen);
      if (initialPhotoUrl) {
        loadImageUrl(initialPhotoUrl);
      } else {
        setSourceUrl('');
        setImageLoaded(false);
        setPreviewMeta(null);
        imageRef.current = null;
      }
    } else {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setGeneratingStudio(false);
    }
  }, [open, initialPhotoUrl, loadImageUrl, suggestedColor.id, focusStudioOnOpen]);

  // Smoothly scroll to studio card if opened directly from "Criar Retrato de Atleta"
  useEffect(() => {
    if (open && imageLoaded && focusStudioOnOpen && studioCardRef.current) {
      const timer = window.setTimeout(() => {
        studioCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 160);
      return () => window.clearTimeout(timer);
    }
  }, [open, imageLoaded, focusStudioOnOpen]);

  // Keyboard Escape accessibility
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generatingStudio) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, generatingStudio, onClose]);

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecione um arquivo de imagem válido.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        soundEngine.playClick();
        loadImageUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setErrorMsg('Erro ao ler o arquivo selecionado.');
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imageLoaded || generatingStudio) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseOffsetX: offset.x,
      baseOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragState.current.active || dragState.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragState.current.startX;
    const dy = e.clientY - dragState.current.startY;
    setOffset(
      clampOffset(
        dragState.current.baseOffsetX + dx,
        dragState.current.baseOffsetY + dy,
        zoom
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragState.current.pointerId === e.pointerId) {
      dragState.current.active = false;
      dragState.current.pointerId = null;
    }
  };

  const handleZoomChange = (nextZoom: number) => {
    if (generatingStudio) return;
    const clampedZoom = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZoom);
    setOffset((curr) => clampOffset(curr.x, curr.y, clampedZoom));
  };

  const buildCurrentCrop = (): ProcessedPortraitResult | null => {
    if (!imageRef.current || !imageLoaded) return null;
    return processCroppedPortrait(imageRef.current, {
      offsetX: offset.x,
      offsetY: offset.y,
      zoom,
      viewportSize: VIEWPORT_SIZE,
    });
  };

  const handleConfirmOriginal = () => {
    if (generatingStudio) return;
    if (originalCroppedSnapshot && studioPortraitResult) {
      soundEngine.playPointPing();
      onConfirm(originalCroppedSnapshot, { isStudioPortrait: false });
      return;
    }
    try {
      const result = buildCurrentCrop();
      if (!result) return;
      soundEngine.playPointPing();
      onConfirm(result, { isStudioPortrait: false });
    } catch {
      setErrorMsg('Não foi possível processar esta foto. Tente outra imagem.');
    }
  };

  const handleConfirmStudioPortrait = () => {
    if (!studioPortraitResult || generatingStudio) return;
    soundEngine.playPointPing();
    onConfirm(studioPortraitResult, {
      isStudioPortrait: true,
      uniformColorId: selectedColorId,
    });
  };

  const handleGenerateStudioPortrait = async () => {
    if (!imageRef.current || !imageLoaded || generatingStudio) return;
    soundEngine.playClick();
    setStudioError(null);
    setErrorMsg(null);

    let croppedOriginal: ProcessedPortraitResult;
    try {
      const built = buildCurrentCrop();
      if (!built) return;
      croppedOriginal = built;
    } catch {
      setStudioError(
        'Não foi possível preparar a foto atual. Tente outra imagem ou mantenha a foto original.'
      );
      return;
    }

    setOriginalCroppedSnapshot(croppedOriginal);
    setGeneratingStudio(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const { processed } = await generateAthleteStudioPortrait({
        referenceDataUrl: croppedOriginal.dataUrl,
        sportId,
        uniformColorId: selectedColorId,
        signal: controller.signal,
      });
      setStudioPortraitResult(processed);
      soundEngine.playPointPing();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Não conseguimos criar o retrato agora. Você pode manter a foto original normalmente.';
      setStudioError(message);
    } finally {
      abortControllerRef.current = null;
      setGeneratingStudio(false);
    }
  };

  const handleCancelGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setGeneratingStudio(false);
  };

  const isComparingBeforeAfter = Boolean(studioPortraitResult && originalCroppedSnapshot);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cropper-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!generatingStudio) onClose();
            }}
            className="fixed inset-0 bg-black/85 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-lg bg-[#171619] border border-[#2A282D] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[94vh] flex flex-col"
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[#2A282D]" />
            </div>

            <div className="px-5 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#D9A773] truncate">
                  {isComparingBeforeAfter
                    ? 'Estúdio de Retrato Esportivo · Comparação'
                    : 'Enquadramento & Estúdio do Atleta'}
                </p>
                <h2
                  id="cropper-modal-title"
                  className="font-editorial text-lg font-bold text-[#F4EFE6] truncate"
                >
                  {isComparingBeforeAfter
                    ? 'Retrato Pronto para o Card'
                    : 'Ajustar Foto do Atleta'}
                </h2>
              </div>
              <button
                type="button"
                disabled={generatingStudio}
                onClick={onClose}
                aria-label="Fechar editor de foto"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {!sourceUrl || !imageLoaded ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDraggingOver(true);
                  }}
                  onDragLeave={() => setDraggingOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDraggingOver(false);
                    handleFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-2xl border-2 border-dashed p-8 text-center space-y-4 transition-colors ${
                    draggingOver
                      ? 'border-[#FF4D2A] bg-[#FF4D2A]/10'
                      : 'border-[#2A282D] bg-[#0D0D0F]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#171619] border border-[#2A282D] flex items-center justify-center mx-auto">
                    <ImagePlus className="w-5 h-5 text-[#FF4D2A] shrink-0" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-editorial text-sm font-bold text-[#F4EFE6]">
                      Arraste a foto aqui ou selecione do aparelho
                    </p>
                    <p className="text-xs text-[#8E8985]">
                      Depois do recorte, você pode manter a foto original ou criar um retrato
                      esportivo com uniforme e equipamento da modalidade.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-110 transition whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4 shrink-0" />
                      <span>Escolher Foto / Câmera</span>
                    </button>
                  </div>
                </div>
              ) : isComparingBeforeAfter && originalCroppedSnapshot && studioPortraitResult ? (
                /* BEFORE / AFTER COMPARISON STAGE */
                <div className="space-y-4">
                  <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                    {/* Original Photo */}
                    <div className="rounded-2xl border border-[#2A282D] bg-[#0D0D0F] p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E8985]">
                          Antes
                        </span>
                        <span className="text-[11px] text-[#8E8985] truncate">
                          Foto Original
                        </span>
                      </div>
                      <div className="relative aspect-square rounded-xl overflow-hidden border border-[#2A282D] bg-[#171619]">
                        <img
                          src={originalCroppedSnapshot.dataUrl}
                          alt="Foto original recortada"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>

                    {/* Generated Athlete Portrait */}
                    <div className="rounded-2xl border border-[#FF4D2A] bg-[#0D0D0F] p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#FF4D2A]">
                          Depois
                        </span>
                        <span className="text-[11px] font-semibold text-[#D9A773] truncate">
                          {selectedUniform.shortLabel}
                        </span>
                      </div>
                      <div className="relative aspect-square rounded-xl overflow-hidden border border-[#D9A773]/40 bg-[#171619]">
                        <img
                          src={studioPortraitResult.dataUrl}
                          alt={`Retrato esportivo com uniforme ${selectedUniform.label}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 h-0.5 bg-gradient-to-r from-transparent via-[#FF4D2A]/80 to-transparent" />
                      </div>
                    </div>
                  </div>

                  {/* Uniform & Equipment Summary + Regenerate Option */}
                  <div className="rounded-2xl border border-[#2A282D] bg-[#0D0D0F] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-5 h-5 rounded-full border shrink-0"
                          style={{
                            background: selectedUniform.swatchBackground,
                            borderColor: selectedUniform.swatchBorder,
                          }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F4EFE6] truncate">
                            Uniforme {selectedUniform.label}
                          </p>
                          <p className="text-[11px] text-[#8E8985] truncate">
                            {sportMeta.sportLabel} · {sportMeta.attireSummary}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setStudioPortraitResult(null);
                          setShowColorPicker(true);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[#2A282D] bg-[#171619] text-[11px] font-semibold text-[#D9A773] hover:border-[#D9A773]/60 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span>Outra Cor</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* CROP STAGE + STUDIO TRIGGER */
                <div className="space-y-4">
                  {/* Interactive 1:1 Canvas Stage */}
                  <div className="flex flex-col items-center gap-3">
                    <div
                      className="relative rounded-2xl overflow-hidden border border-[#2A282D] bg-[#0D0D0F] select-none shadow-2xl"
                      style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
                    >
                      <canvas
                        ref={canvasRef}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        style={{
                          width: VIEWPORT_SIZE,
                          height: VIEWPORT_SIZE,
                          touchAction: 'none',
                        }}
                        className={
                          generatingStudio
                            ? 'block opacity-45 transition-opacity'
                            : 'cursor-grab active:cursor-grabbing block'
                        }
                      />

                      {/* Editorial Athlete Card Safe Guides */}
                      {!generatingStudio && (
                        <div className="pointer-events-none absolute inset-0 border border-[#D9A773]/30 rounded-2xl">
                          <div className="absolute top-3 left-3 score-tabular text-[10px] font-bold text-[#F4EFE6]/70 bg-[#0D0D0F]/70 px-2 py-0.5 rounded">
                            #{String(seed).padStart(2, '0')}
                          </div>
                          <div className="absolute inset-x-4 bottom-3 h-0.5 bg-gradient-to-r from-transparent via-[#FF4D2A]/60 to-transparent" />
                        </div>
                      )}

                      {/* Stylized Studio Loading Animation */}
                      {generatingStudio && (
                        <div
                          className="absolute inset-0 bg-[#0D0D0F]/82 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center gap-3.5"
                          role="status"
                          aria-live="polite"
                        >
                          {/* Kinetic scanner bar */}
                          <motion.div
                            animate={{ y: [-92, 92, -92] }}
                            transition={{
                              duration: 2.2,
                              repeat: Infinity,
                              ease: 'easeInOut',
                            }}
                            className="pointer-events-none absolute inset-x-4 h-0.5 bg-gradient-to-r from-transparent via-[#FF4D2A] to-transparent opacity-85"
                          />

                          <motion.div
                            animate={{ scale: [1, 1.08, 1], rotate: [0, 8, -8, 0] }}
                            transition={{
                              duration: 2,
                              repeat: Infinity,
                              ease: 'easeInOut',
                            }}
                            className="w-12 h-12 rounded-2xl bg-[#171619] border border-[#FF4D2A]/60 flex items-center justify-center"
                          >
                            <Sparkles className="w-5 h-5 text-[#FF4D2A]" />
                          </motion.div>

                          <div className="space-y-1">
                            <p className="font-editorial text-sm font-bold text-[#F4EFE6]">
                              Preparando uniforme e equipamento...
                            </p>
                            <p className="text-[11px] text-[#D9A773]">
                              {selectedUniform.label} · {sportMeta.equipmentLabel}
                            </p>
                          </div>

                          <div className="w-36 h-1 rounded-full bg-[#2A282D] overflow-hidden">
                            <motion.div
                              animate={{ x: ['-100%', '100%'] }}
                              transition={{
                                duration: 1.35,
                                repeat: Infinity,
                                ease: 'easeInOut',
                              }}
                              className="h-full w-1/2 rounded-full bg-[#FF4D2A]"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={handleCancelGeneration}
                            className="mt-1 min-h-[36px] px-3.5 rounded-xl border border-[#2A282D] bg-[#171619] text-[11px] font-semibold text-[#8E8985] hover:text-[#F4EFE6] transition-colors"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between w-full max-w-[264px] text-xs">
                      <span className="text-[#8E8985]">Arraste para enquadrar</span>
                      {previewMeta && (
                        <span className="font-semibold text-[#D9A773] whitespace-nowrap">
                          Foto pronta para o card
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Zoom Controls */}
                  <div className="bg-[#0D0D0F] border border-[#2A282D] rounded-xl p-3 flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={generatingStudio}
                      onClick={() => handleZoomChange(zoom - 0.15)}
                      aria-label="Diminuir zoom"
                      className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6] disabled:opacity-40 flex items-center justify-center shrink-0"
                    >
                      <ZoomOut className="w-4 h-4 shrink-0" />
                    </button>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.02}
                      disabled={generatingStudio}
                      value={zoom}
                      onChange={(e) => handleZoomChange(Number(e.target.value))}
                      aria-label="Ajustar zoom da foto"
                      className="flex-1 accent-[#FF4D2A] h-1.5 bg-[#2A282D] rounded-lg cursor-pointer disabled:opacity-40"
                    />
                    <button
                      type="button"
                      disabled={generatingStudio}
                      onClick={() => handleZoomChange(zoom + 0.15)}
                      aria-label="Aumentar zoom"
                      className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6] disabled:opacity-40 flex items-center justify-center shrink-0"
                    >
                      <ZoomIn className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      disabled={generatingStudio}
                      onClick={() => {
                        setZoom(1);
                        setOffset({ x: 0, y: 0 });
                      }}
                      aria-label="Resetar enquadramento"
                      className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6] disabled:opacity-40 flex items-center justify-center shrink-0"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                    </button>
                  </div>

                  {/* ESTÚDIO DE RETRATO ESPORTIVO CARD */}
                  <div
                    ref={studioCardRef}
                    className="rounded-2xl border border-[#D9A773]/35 bg-[#0D0D0F] p-4 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                          <p className="font-editorial text-xs font-bold uppercase tracking-[0.12em] text-[#D9A773]">
                            Estúdio de Retrato Esportivo
                          </p>
                        </div>
                        <p className="text-xs text-[#8E8985]">
                          {sportMeta.sportLabel}: {sportMeta.attireSummary} com iluminação
                          de arena.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={generatingStudio}
                        onClick={() => {
                          soundEngine.playClick();
                          setShowColorPicker((prev) => !prev);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#2A282D] bg-[#171619] text-[11px] font-semibold text-[#F4EFE6] hover:border-[#D9A773]/60 inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap disabled:opacity-40"
                      >
                        <Shirt className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                        <span>{showColorPicker ? 'Ocultar Cores' : 'Cor do Uniforme'}</span>
                      </button>
                    </div>

                    {/* Selected Uniform Preview Strip */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2A282D] bg-[#171619] px-3 py-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-5 h-5 rounded-full border shrink-0"
                          style={{
                            background: selectedUniform.swatchBackground,
                            borderColor: selectedUniform.swatchBorder,
                          }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F4EFE6] truncate">
                            {selectedUniform.label}
                          </p>
                          <p className="text-[11px] text-[#8E8985] truncate">
                            {selectedUniform.id === suggestedColor.id &&
                            !usedColors.has(selectedUniform.id)
                              ? 'Cor exclusiva sugerida para este atleta'
                              : usedColors.has(selectedUniform.id)
                                ? 'Cor já utilizada por outro competidor'
                                : 'Uniforme exclusivo disponível na chave'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Optional 8-Color Uniform Selector */}
                    {showColorPicker && (
                      <div className="grid grid-cols-4 gap-2 pt-0.5">
                        {UNIFORM_COLOR_CATALOG.map((color) => {
                          const isSelected = color.id === selectedColorId;
                          const isTaken = usedColors.has(color.id);
                          return (
                            <button
                              key={color.id}
                              type="button"
                              disabled={generatingStudio}
                              onClick={() => {
                                soundEngine.playClick();
                                setSelectedColorId(color.id);
                              }}
                              aria-label={`Uniforme ${color.label}${isTaken ? ' (em uso)' : ''}`}
                              aria-pressed={isSelected}
                              className={`min-h-[48px] px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                                isSelected
                                  ? 'border-[#FF4D2A] bg-[#171619]'
                                  : 'border-[#2A282D] bg-[#171619]/60 hover:border-[#8E8985]/60'
                              }`}
                            >
                              <span
                                className="w-4 h-4 rounded-full border relative shrink-0"
                                style={{
                                  background: color.swatchBackground,
                                  borderColor: isSelected ? '#F4EFE6' : color.swatchBorder,
                                }}
                              >
                                {isTaken && !isSelected && (
                                  <span
                                    className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#8E8985] border border-[#0D0D0F]"
                                    title="Em uso por outro atleta"
                                  />
                                )}
                              </span>
                              <span className="text-[10px] font-medium text-[#F4EFE6] truncate max-w-full">
                                {color.shortLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Primary Studio Action Button */}
                    <button
                      type="button"
                      disabled={generatingStudio}
                      onClick={handleGenerateStudioPortrait}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-[#D9A773] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 transition"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        {generatingStudio
                          ? 'Preparando uniforme e equipamento...'
                          : 'Criar Retrato de Atleta'}
                      </span>
                    </button>

                    {studioError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-[#E11D48]/50 bg-[#171619] px-3.5 py-2.5 text-xs text-[#F4EFE6] space-y-1"
                      >
                        <p className="font-semibold text-[#E11D48]">
                          Retrato indisponível agora
                        </p>
                        <p className="text-[#8E8985] leading-relaxed">{studioError}</p>
                      </div>
                    )}
                  </div>

                  {/* Replace or Remove Photo */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={generatingStudio}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#F4EFE6] hover:border-[#8E8985]/60 disabled:opacity-40 inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4 text-[#D9A773] shrink-0" />
                      <span>Trocar Imagem</span>
                    </button>

                    <button
                      type="button"
                      disabled={generatingStudio}
                      onClick={() => {
                        soundEngine.playClick();
                        onRemovePhoto();
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#E11D48] hover:border-[#E11D48] disabled:opacity-40 inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Usar Monograma</span>
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs font-medium text-[#E11D48]" role="alert">
                  {errorMsg}
                </p>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-4 border-t border-[#2A282D] bg-[#171619] flex flex-wrap items-center justify-between gap-2.5 pb-safe">
              {isComparingBeforeAfter ? (
                <>
                  <button
                    type="button"
                    onClick={handleConfirmOriginal}
                    className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#F4EFE6] hover:border-[#8E8985] whitespace-nowrap"
                  >
                    Manter Foto Original
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmStudioPortrait}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-bold inline-flex items-center gap-2 hover:brightness-110 whitespace-nowrap transition"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Usar Retrato de Atleta</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={generatingStudio}
                    onClick={onClose}
                    className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] disabled:opacity-40 whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!imageLoaded || generatingStudio}
                    onClick={handleConfirmOriginal}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Manter Foto Original</span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
