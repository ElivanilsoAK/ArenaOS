import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, ExternalLink, Lock, QrCode, Radio, X } from 'lucide-react';
import { soundEngine } from '../lib/soundEngine';
import { useToast } from './ToastProvider';

interface ShareLinksModalProps {
  open: boolean;
  onClose: () => void;
  championshipName: string;
  slug: string;
}

export function ShareLinksModal({
  open,
  onClose,
  championshipName,
  slug,
}: ShareLinksModalProps) {
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<'live' | 'admin'>('live');
  const [copiedKey, setCopiedKey] = useState<'live' | 'admin' | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const liveUrl = `${origin}/live/${slug}`;
  const adminUrl = `${origin}/admin/${slug}`;
  const currentUrl = activeTab === 'live' ? liveUrl : adminUrl;

  const handleCopy = async (url: string, key: 'live' | 'admin') => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      pushToast(
        key === 'live' ? 'Link do Telão copiado' : 'Link do Mesário copiado',
        url,
        key === 'live' ? 'accent' : 'bronze'
      );
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      pushToast('Não foi possível copiar automaticamente', url, 'critical');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-xl bg-[#171619] border border-[#2A282D] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Mobile grab handle */}
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[#2A282D]" />
            </div>

            <div className="px-6 py-5 border-b border-[#2A282D] flex items-start justify-between gap-4 min-w-0">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#D9A773] flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span>Compartilhar & QR Code</span>
                </p>
                <h2
                  id="share-modal-title"
                  className="font-editorial text-xl font-bold text-[#F4EFE6] mt-1 truncate"
                >
                  {championshipName}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar modal"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 pb-safe">
              {/* Segmented control */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0D0D0F] border border-[#2A282D]">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveTab('live');
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    activeTab === 'live'
                      ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                      : 'text-[#8E8985] hover:text-[#F4EFE6]'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Torcida & Telão</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveTab('admin');
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    activeTab === 'admin'
                      ? 'bg-[#D9A773] text-[#0D0D0F]'
                      : 'text-[#8E8985] hover:text-[#F4EFE6]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Organização & Mesário</span>
                </button>
              </div>

              {/* QR Display */}
              <div className="flex flex-col sm:flex-row items-center gap-6 bg-[#0D0D0F] border border-[#2A282D] rounded-2xl p-5">
                <div className="p-4 rounded-xl bg-[#F4EFE6] shrink-0">
                  <QRCodeSVG
                    value={currentUrl}
                    size={148}
                    bgColor="#F4EFE6"
                    fgColor="#0D0D0F"
                    level="M"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left w-full">
                  <div>
                    <p className="text-xs text-[#8E8985]">
                      {activeTab === 'live'
                        ? 'Acesso público · Sem necessidade de login'
                        : 'Acesso privado · Conta Google do organizador'}
                    </p>
                    <h3 className="font-editorial text-lg font-bold text-[#F4EFE6] mt-0.5">
                      {activeTab === 'live'
                        ? 'Link Público da Torcida & Telão'
                        : 'Acesso da Organização & Mesário'}
                    </h3>
                  </div>
                  <p className="text-xs text-[#8E8985] leading-relaxed">
                    {activeTab === 'live'
                      ? 'Compartilhe com os jogadores e espectadores ou abra na TV e projetores. Atualização instantânea em tempo real.'
                      : 'Para gerenciar atletas, chaves e marcar pontos com uma mão no celular à beira da mesa.'}
                  </p>
                  <div className="flex items-center gap-2 bg-[#171619] border border-[#2A282D] rounded-xl px-3 py-2.5 min-w-0">
                    <span className="score-tabular text-xs text-[#F4EFE6] truncate flex-1">
                      {currentUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(currentUrl, activeTab)}
                      className="min-h-[44px] px-2 text-xs font-semibold text-[#FF4D2A] hover:text-[#F4EFE6] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {copiedKey === activeTab ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          <span>Copiar Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Dual quick action bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={`/live/${slug}`}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 transition whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Abrir Telão</span>
                </a>
                <a
                  href={`/admin/${slug}`}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:border-[#8E8985]/60 transition whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4 shrink-0 text-[#D9A773]" />
                  <span>Abrir Painel</span>
                </a>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
