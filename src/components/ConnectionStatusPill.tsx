import React, { useEffect, useState } from 'react';
import { CloudOff, Radio, Wifi } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';

interface ConnectionStatusPillProps {
  variant: 'umpire' | 'spectator';
  className?: string;
  compact?: boolean;
}

export const ConnectionStatusPill: React.FC<ConnectionStatusPillProps> = ({
  variant,
  className = '',
  compact = false,
}) => {
  const { connectionStatus } = useFirebase();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOnline) {
    if (variant === 'umpire') {
      return (
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex min-w-0 items-center gap-2 border border-[#FF4D2A]/60 bg-[#FF4D2A]/12 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF4D2A] ${className}`}
        >
          <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#FF4D2A]" />
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {compact ? 'OFFLINE • SALVO NO APARELHO' : 'SALVO NO APARELHO • SINCRONIZANDO QUANDO VOLTAR'}
          </span>
        </div>
      );
    }

    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex min-w-0 items-center gap-2 border border-[#E11D48]/60 bg-[#E11D48]/15 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4EFE6] ${className}`}
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#E11D48]" />
        <CloudOff className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
        <span className="truncate">
          {compact ? 'RECONECTANDO...' : 'RECONECTANDO TRANSMISSÃO...'}
        </span>
      </div>
    );
  }

  if (connectionStatus === 'reconnecting') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex min-w-0 items-center gap-2 border border-[#E11D48]/60 bg-[#E11D48]/15 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4EFE6] ${className}`}
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#E11D48]" />
        <Radio className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
        <span className="truncate">
          {compact ? 'RECONECTANDO...' : 'RECONECTANDO TRANSMISSÃO...'}
        </span>
      </div>
    );
  }

  if (connectionStatus === 'syncing') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex min-w-0 items-center gap-2 border border-[#FF4D2A]/50 bg-[#171619] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF4D2A] ${className}`}
      >
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#FF4D2A]" />
        <Wifi className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          {variant === 'umpire'
            ? compact
              ? 'SINCRONIZANDO...'
              : 'SALVO NO APARELHO • SINCRONIZANDO...'
            : compact
              ? 'SINCRONIZANDO...'
              : 'ATUALIZANDO TELÃO...'}
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex min-w-0 items-center gap-2 border border-[#2A282D] bg-[#171619] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F4EFE6] ${className}`}
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-[#D9A773]" />
      <span className="truncate">
        {compact ? 'SINCRONIZADO' : 'SINCRONIZADO NA NUVEM'}
      </span>
    </div>
  );
};
