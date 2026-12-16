import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const DISMISS_KEY = 'arena-os-pwa-dismissed';

interface InstallPwaBannerProps {
  compact?: boolean;
  className?: string;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isSafari;
}

export const InstallPwaBanner: React.FC<InstallPwaBannerProps> = ({
  compact = false,
  className = '',
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (installed || dismissed) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (isIosSafari()) {
      setShowIosGuide(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [dismissed, installed]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage quota errors in private browsing
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
    } finally {
      setInstalling(false);
    }
  };

  if (installed || dismissed) return null;
  if (!deferredPrompt && !showIosGuide) return null;

  return (
    <div
      role="region"
      aria-label="Instalar aplicativo ARENA OS"
      className={`border border-[#2A282D] bg-[#171619] text-[#F4EFE6] ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5 sm:px-5'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#2A282D] bg-[#0D0D0F] text-[#FF4D2A]">
            <Smartphone className="h-4 w-4 shrink-0" />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D9A773]">
              APP À BEIRA DA MESA
            </p>
            {deferredPrompt ? (
              <p className="mt-0.5 text-xs text-[#F4EFE6] sm:text-sm">
                Instale o <span className="font-display font-bold">ARENA OS</span> na tela inicial para operar em tela cheia.
              </p>
            ) : (
              <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-[#F4EFE6] sm:text-sm">
                <span>No iPhone/iPad: toque em</span>
                <span className="inline-flex items-center gap-1 border border-[#2A282D] bg-[#0D0D0F] px-1.5 py-0.5 font-mono text-[11px] text-[#D9A773]">
                  <Share className="h-3 w-3 shrink-0" />
                  Compartilhar
                </span>
                <span>→</span>
                <span className="font-semibold text-[#F4EFE6]">Adicionar à Tela de Início</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {deferredPrompt && (
            <button
              type="button"
              onClick={handleInstall}
              disabled={installing}
              className="inline-flex min-h-[44px] items-center gap-2 bg-[#FF4D2A] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0D0D0F] transition hover:brightness-110 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              {installing ? 'Instalando...' : 'Instalar App'}
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dispensar aviso de instalação"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] transition hover:border-[#8E8985] hover:text-[#F4EFE6]"
          >
            <X className="h-4 w-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
