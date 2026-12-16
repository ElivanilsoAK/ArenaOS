import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, FileSpreadsheet, Upload, X } from 'lucide-react';
import { parseBulkImportText, type BulkImportRow } from '../../lib/playerService';
import { toFriendlyErrorMessage } from '../../lib/friendlyError';
import { soundEngine } from '../../lib/soundEngine';

interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (rows: BulkImportRow[]) => Promise<void>;
}

const SAMPLE_PLACEHOLDER = `Carlos Eduardo Silva | Carlão | Engenharia
Mariana Torres | Mari | Produto
Lucas Andrade
Fernanda Ribeiro | Fê Topspin | Clube Arena`;

export function BulkImportModal({ open, onClose, onImport }: BulkImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedRows = useMemo(() => parseBulkImportText(rawText), [rawText]);

  const handleImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setErrorMsg(null);
    soundEngine.playClick();
    try {
      await onImport(parsedRows);
      setRawText('');
      onClose();
    } catch (err) {
      setErrorMsg(toFriendlyErrorMessage(err, 'Não foi possível importar a lista.'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-import-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-xl bg-[#171619] border border-[#2A282D] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[#2A282D]" />
            </div>

            <div className="px-5 sm:px-6 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#D9A773] inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span>Importação Rápida de Lista</span>
                </p>
                <h2
                  id="bulk-import-title"
                  className="font-editorial text-lg font-bold text-[#F4EFE6] truncate"
                >
                  Importar Lista de Atletas
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar importação"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              <div className="space-y-1.5">
                <p className="text-xs text-[#8E8985]">
                  Cole um atleta por linha. Aceita <span className="score-tabular text-[#F4EFE6]">Nome</span> ou{' '}
                  <span className="score-tabular text-[#F4EFE6]">Nome | Apelido | Clube</span>.
                  Linhas vazias são ignoradas automaticamente.
                </p>
                <textarea
                  rows={7}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={SAMPLE_PLACEHOLDER}
                  className="w-full p-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] transition-colors resize-y"
                />
              </div>

              {/* Real-time Preview */}
              <div className="rounded-xl bg-[#0D0D0F] border border-[#2A282D] p-4 space-y-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F4EFE6]">Prévia da Importação</span>
                  <span className="score-tabular font-semibold text-[#D9A773] whitespace-nowrap">
                    {parsedRows.length}{' '}
                    {parsedRows.length === 1 ? 'atleta pronto' : 'atletas prontos'}
                  </span>
                </div>

                {parsedRows.length > 0 ? (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {parsedRows.slice(0, 12).map((row, idx) => (
                      <div
                        key={`${row.name}-${idx}`}
                        className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#2A282D]/60 last:border-b-0 min-w-0"
                      >
                        <span className="text-[#F4EFE6] font-medium truncate">
                          {row.name}
                        </span>
                        <span className="text-[#8E8985] truncate shrink-0 max-w-[45%]">
                          {[row.nickname, row.clubOrTeam].filter(Boolean).join(' · ') || 'Monograma'}
                        </span>
                      </div>
                    ))}
                    {parsedRows.length > 12 && (
                      <p className="score-tabular text-[11px] text-[#8E8985]">
                        + {parsedRows.length - 12} atletas adicionais...
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#8E8985]/70">
                    Digite ou cole a lista acima para visualizar os competidores detectados.
                  </p>
                )}
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-[#E11D48]" role="alert">
                  {errorMsg}
                </p>
              )}
            </div>

            <div className="px-5 sm:px-6 py-4 border-t border-[#2A282D] bg-[#171619] flex items-center justify-between gap-3 pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importing || parsedRows.length === 0}
                onClick={handleImport}
                className="min-h-[44px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-40 whitespace-nowrap transition"
              >
                {importing ? (
                  <Upload className="w-4 h-4 shrink-0 animate-bounce" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {importing
                    ? 'Importando...'
                    : `Importar Todos (${parsedRows.length})`}
                </span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
