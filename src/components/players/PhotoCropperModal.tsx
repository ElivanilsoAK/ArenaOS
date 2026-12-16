import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Check, ImagePlus, RotateCcw, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  processCroppedPortrait,
  type ProcessedPortraitResult,
} from '../../lib/imageProcessor';
import { soundEngine } from '../../lib/soundEngine';

interface PhotoCropperModalProps {
  open: boolean;
  initialPhotoUrl?: string;
  onClose: () => void;
  onConfirm: (result: ProcessedPortraitResult) => void;
  onRemovePhoto: () => void;
}

const VIEWPORT_SIZE = 264;

export function PhotoCropperModal({
  open,
  initialPhotoUrl,
  onClose,
  onConfirm,
  onRemovePhoto,
}: PhotoCropperModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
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

  const clampOffset = useCallback(
    (rawX: number, rawY: number, currentZoom: number) => {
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
    },
    []
  );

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
    drawCanvas();
  }, [drawCanvas]);

  // Debounced WebP size calculation for live badge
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
      if (initialPhotoUrl) {
        loadImageUrl(initialPhotoUrl);
      } else {
        setSourceUrl('');
        setImageLoaded(false);
        setPreviewMeta(null);
        imageRef.current = null;
      }
    }
  }, [open, initialPhotoUrl, loadImageUrl]);

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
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
    if (!imageLoaded) return;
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
      clampOffset(dragState.current.baseOffsetX + dx, dragState.current.baseOffsetY + dy, zoom)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragState.current.pointerId === e.pointerId) {
      dragState.current.active = false;
      dragState.current.pointerId = null;
    }
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZoom);
    setOffset((curr) => clampOffset(curr.x, curr.y, clampedZoom));
  };

  const handleConfirm = () => {
    if (!imageRef.current || !imageLoaded) return;
    try {
      const result = processCroppedPortrait(imageRef.current, {
        offsetX: offset.x,
        offsetY: offset.y,
        zoom,
        viewportSize: VIEWPORT_SIZE,
      });
      soundEngine.playPointPing();
      onConfirm(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao comprimir retrato.');
    }
  };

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
            onClick={onClose}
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
                  Retrato Editorial 1:1 · Compressão WebP (&lt;35 KB)
                </p>
                <h2
                  id="cropper-modal-title"
                  className="font-editorial text-lg font-bold text-[#F4EFE6] truncate"
                >
                  Ajustar Foto do Atleta
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar editor de foto"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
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
                      Recorte quadrado 400×400px e compressão automática WebP no navegador.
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
              ) : (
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
                        className="cursor-grab active:cursor-grabbing block"
                      />
                      {/* Editorial Athlete Card Safe Guides */}
                      <div className="pointer-events-none absolute inset-0 border border-[#D9A773]/30 rounded-2xl">
                        <div className="absolute top-3 left-3 score-tabular text-[10px] font-bold text-[#F4EFE6]/70 bg-[#0D0D0F]/70 px-2 py-0.5 rounded">
                          #01
                        </div>
                        <div className="absolute inset-x-4 bottom-3 h-0.5 bg-gradient-to-r from-transparent via-[#FF4D2A]/60 to-transparent" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between w-full max-w-[264px] text-xs">
                      <span className="text-[#8E8985]">Arraste para enquadrar</span>
                      {previewMeta && (
                        <span className="score-tabular font-semibold text-[#D9A773] whitespace-nowrap">
                          {previewMeta.sizeKb} KB · {previewMeta.format}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Zoom Controls */}
                  <div className="bg-[#0D0D0F] border border-[#2A282D] rounded-xl p-3.5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleZoomChange(zoom - 0.15)}
                      aria-label="Diminuir zoom"
                      className="min-w-[40px] min-h-[40px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
                    >
                      <ZoomOut className="w-4 h-4 shrink-0" />
                    </button>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.02}
                      value={zoom}
                      onChange={(e) => handleZoomChange(Number(e.target.value))}
                      aria-label="Ajustar zoom da foto"
                      className="flex-1 accent-[#FF4D2A] h-1.5 bg-[#2A282D] rounded-lg cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => handleZoomChange(zoom + 0.15)}
                      aria-label="Aumentar zoom"
                      className="min-w-[40px] min-h-[40px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
                    >
                      <ZoomIn className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(1);
                        setOffset({ x: 0, y: 0 });
                      }}
                      aria-label="Resetar enquadramento"
                      className="min-w-[40px] min-h-[40px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                    </button>
                  </div>

                  {/* Replace or Remove Photo */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#F4EFE6] hover:border-[#5A5552] inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4 text-[#D9A773] shrink-0" />
                      <span>Trocar Imagem</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onRemovePhoto();
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#E11D48] hover:border-[#E11D48] inline-flex items-center gap-2 whitespace-nowrap"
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

            <div className="px-5 py-4 border-t border-[#2A282D] bg-[#171619] flex items-center justify-between gap-3 pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!imageLoaded}
                onClick={handleConfirm}
                className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap transition"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  {previewMeta
                    ? `Confirmar (${previewMeta.sizeKb} KB)`
                    : 'Confirmar Foto'}
                </span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
