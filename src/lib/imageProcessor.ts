import type { MonogramStyle } from '../types/player';

export const TARGET_IMAGE_SIZE = 400;
export const MAX_TARGET_BYTES = 35 * 1024; // 35 KB binary target
export const MAX_DATA_URL_LENGTH = 59000; // Strictly under 60KB Firestore rule limit

export interface CropParams {
  /** Normalized pan offset X in pixels relative to viewport center */
  offsetX: number;
  /** Normalized pan offset Y in pixels relative to viewport center */
  offsetY: number;
  /** Zoom multiplier >= 1 */
  zoom: number;
  /** Square viewport size in CSS pixels used in the cropper UI */
  viewportSize: number;
}

export interface ProcessedPortraitResult {
  dataUrl: string;
  byteSize: number;
  sizeKb: number;
  format: 'WebP' | 'JPEG';
  quality: number;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Length = dataUrl.length - commaIdx - 1;
  return Math.floor((base64Length * 3) / 4);
}

function supportsWebpExport(canvas: HTMLCanvasElement): boolean {
  try {
    const test = canvas.toDataURL('image/webp', 0.8);
    return test.startsWith('data:image/webp');
  } catch {
    return false;
  }
}

export function processCroppedPortrait(
  img: HTMLImageElement,
  params: CropParams
): ProcessedPortraitResult {
  const canvas = document.createElement('canvas');
  canvas.width = TARGET_IMAGE_SIZE;
  canvas.height = TARGET_IMAGE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponível neste navegador.');
  }

  // Fill dark obsidian base in case image has transparency
  ctx.fillStyle = '#0D0D0F';
  ctx.fillRect(0, 0, TARGET_IMAGE_SIZE, TARGET_IMAGE_SIZE);

  // Compute cover scale inside viewportSize
  const baseScale = Math.max(
    params.viewportSize / img.naturalWidth,
    params.viewportSize / img.naturalHeight
  );
  const effectiveScale = baseScale * params.zoom;
  const outputRatio = TARGET_IMAGE_SIZE / params.viewportSize;

  const drawWidth = img.naturalWidth * effectiveScale * outputRatio;
  const drawHeight = img.naturalHeight * effectiveScale * outputRatio;

  const drawX =
    TARGET_IMAGE_SIZE / 2 - drawWidth / 2 + params.offsetX * outputRatio;
  const drawY =
    TARGET_IMAGE_SIZE / 2 - drawHeight / 2 + params.offsetY * outputRatio;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

  const useWebp = supportsWebpExport(canvas);
  const mime = useWebp ? 'image/webp' : 'image/jpeg';
  const format: 'WebP' | 'JPEG' = useWebp ? 'WebP' : 'JPEG';

  const qualitySteps = [0.8, 0.74, 0.68, 0.62, 0.56, 0.5, 0.44, 0.38, 0.32, 0.26, 0.2];
  let bestUrl = canvas.toDataURL(mime, 0.8);
  let bestQuality = 0.8;
  let bestBytes = estimateDataUrlBytes(bestUrl);

  for (const q of qualitySteps) {
    const candidate = canvas.toDataURL(mime, q);
    const bytes = estimateDataUrlBytes(candidate);
    bestUrl = candidate;
    bestQuality = q;
    bestBytes = bytes;
    if (bytes <= MAX_TARGET_BYTES && candidate.length <= MAX_DATA_URL_LENGTH) {
      break;
    }
  }

  // Final safety pass with JPEG if WebP was somehow still above the cap
  if ((bestBytes > MAX_TARGET_BYTES || bestUrl.length > MAX_DATA_URL_LENGTH) && useWebp) {
    for (const q of [0.5, 0.4, 0.32, 0.24]) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      const bytes = estimateDataUrlBytes(candidate);
      if (bytes < bestBytes) {
        bestUrl = candidate;
        bestQuality = q;
        bestBytes = bytes;
      }
      if (bytes <= MAX_TARGET_BYTES && candidate.length <= MAX_DATA_URL_LENGTH) {
        return {
          dataUrl: bestUrl,
          byteSize: bestBytes,
          sizeKb: Math.max(1, Math.round(bestBytes / 1024)),
          format: 'JPEG',
          quality: bestQuality,
        };
      }
    }
  }

  return {
    dataUrl: bestUrl,
    byteSize: bestBytes,
    sizeKb: Math.max(1, Math.round(bestBytes / 1024)),
    format,
    quality: bestQuality,
  };
}

/**
 * Loads any image data URL and runs it through the official 400x400px (< 35 KB)
 * athlete card portrait pipeline before storing in state or Firestore.
 */
export function processDataUrlPortrait(dataUrl: string): Promise<ProcessedPortraitResult> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const result = processCroppedPortrait(img, {
          offsetX: 0,
          offsetY: 0,
          zoom: 1,
          viewportSize: TARGET_IMAGE_SIZE,
        });
        resolve(result);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      reject(new Error('Não foi possível preparar a imagem do retrato.'));
    };
    img.src = dataUrl;
  });
}

export function getPlayerInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MONOGRAM_STYLE_CONFIG: Record<
  MonogramStyle,
  {
    label: string;
    accentHex: string;
    gradientClass: string;
    borderAccent: string;
    textAccent: string;
  }
> = {
  vermilion: {
    label: 'Vermelhão Elétrico',
    accentHex: '#FF4D2A',
    gradientClass: 'from-[#FF4D2A]/20 via-[#171619] to-[#0D0D0F]',
    borderAccent: 'border-[#FF4D2A]/60',
    textAccent: 'text-[#FF4D2A]',
  },
  bronze: {
    label: 'Bronze Champanhe',
    accentHex: '#D9A773',
    gradientClass: 'from-[#D9A773]/20 via-[#171619] to-[#0D0D0F]',
    borderAccent: 'border-[#D9A773]/60',
    textAccent: 'text-[#D9A773]',
  },
  alabaster: {
    label: 'Alabastro Quente',
    accentHex: '#F4EFE6',
    gradientClass: 'from-[#F4EFE6]/15 via-[#171619] to-[#0D0D0F]',
    borderAccent: 'border-[#F4EFE6]/50',
    textAccent: 'text-[#F4EFE6]',
  },
  crimson: {
    label: 'Carmesim',
    accentHex: '#E11D48',
    gradientClass: 'from-[#E11D48]/20 via-[#171619] to-[#0D0D0F]',
    borderAccent: 'border-[#E11D48]/60',
    textAccent: 'text-[#E11D48]',
  },
};
