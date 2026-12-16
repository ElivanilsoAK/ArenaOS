import React, { useState } from 'react';
import { RefreshCw, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionStatus } from '../types/arena';

export function ArenaWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
      >
        <rect x="2" y="2" width="20" height="20" rx="5" fill="#171619" stroke="#2A282D" strokeWidth="1.5" />
        <path d="M6.5 16.5L12 6.5L17.5 16.5" stroke="#F4EFE6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="14.5" r="2.2" fill="#FF4D2A" />
      </svg>
      {!compact && (
        <span className="font-editorial text-[15px] sm:text-lg font-extrabold tracking-tight text-[#F4EFE6]">
          ARENA <span className="text-[#FF4D2A]">OS</span>
        </span>
      )}
    </span>
  );
}

export function ConnectionIndicator({ status }: { status: ConnectionStatus }) {
  const config =
    status === 'online'
      ? {
          label: 'Online',
          color: 'text-[#F4EFE6]',
          iconColor: 'text-[#FF4D2A]',
          Icon: Wifi,
        }
      : status === 'syncing'
        ? {
            label: 'Sincronizando',
            color: 'text-[#D9A773]',
            iconColor: 'text-[#D9A773] animate-spin',
            Icon: RefreshCw,
          }
        : {
            label: 'Reconectando',
            color: 'text-[#E11D48]',
            iconColor: 'text-[#E11D48]',
            Icon: WifiOff,
          };

  const Icon = config.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${config.color}`}
      title={`Status da conexão: ${config.label}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${config.iconColor}`} />
      <span>{config.label}</span>
    </span>
  );
}

export function SoundToggleButton({
  muted,
  onToggle,
}: {
  muted: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={muted ? 'Ativar efeitos sonoros' : 'Silenciar efeitos sonoros'}
      title={muted ? 'Som desativado' : 'Som ativado'}
      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#2A282D] bg-[#171619] text-[#8E8985] hover:text-[#F4EFE6] hover:border-[#8E8985]/60 transition-colors shrink-0"
    >
      {muted ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0 text-[#D9A773]" />}
    </button>
  );
}

export function EditorialImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`bg-gradient-to-br from-[#2A282D] via-[#171619] to-[#0D0D0F] flex flex-col items-center justify-center p-4 text-center ${className}`}
      >
        <div className="w-8 h-8 rounded-lg border border-[#2A282D] bg-[#0D0D0F] flex items-center justify-center mb-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D2A]" />
        </div>
        {fallbackTitle && (
          <span className="font-editorial text-xs font-semibold text-[#8E8985] truncate max-w-full">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function GoogleMonochromeMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
      <path d="M21.805 10.023H12.24v3.955h5.497c-.472 2.548-2.616 3.955-5.497 3.955-3.32 0-6.017-2.697-6.017-6.017s2.697-6.017 6.017-6.017c1.498 0 2.864.55 3.914 1.454l2.927-2.927C17.295 2.753 14.9 1.75 12.24 1.75 6.625 1.75 2.075 6.3 2.075 11.916S6.625 22.08 12.24 22.08c5.862 0 9.75-4.12 9.75-9.92 0-.664-.07-1.36-.185-2.137z" />
    </svg>
  );
}
