import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Sliders,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  FORMAT_OPTIONS,
  getRulesSummaryLabel,
  getSportPreset,
  SPORT_PRESETS,
} from '../data/sportPresets';
import {
  BLUEPRINT_LIMITS,
  createChampionship,
  slugifyChampionshipName,
} from '../lib/championshipService';
import { soundEngine } from '../lib/soundEngine';
import { toFriendlyErrorMessage } from '../lib/friendlyError';
import type { Championship, ChampionshipFormat, RulesConfig } from '../types/arena';
import { useToast } from './ToastProvider';

interface CreateChampionshipWizardProps {
  open: boolean;
  onClose: () => void;
  ownerId: string;
  onCreated: (championship: Championship) => void;
  onSwitchToQuickMatch?: () => void;
}

export function CreateChampionshipWizard({
  open,
  onClose,
  ownerId,
  onCreated,
  onSwitchToQuickMatch,
}: CreateChampionshipWizardProps) {
  const { pushToast } = useToast();
  const defaultSport = SPORT_PRESETS[0];

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [sportId, setSportId] = useState(defaultSport.id);
  const [presetId, setPresetId] = useState(defaultSport.rulePresets[0].id);
  const [rules, setRules] = useState<RulesConfig>(defaultSport.rulePresets[0].rules);
  const [showCustomRules, setShowCustomRules] = useState(false);
  const [format, setFormat] = useState<ChampionshipFormat>('knockout');
  const [tablesCount, setTablesCount] = useState(4);
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [createdChamp, setCreatedChamp] = useState<Championship | null>(null);
  const [copiedLink, setCopiedLink] = useState<'admin' | 'live' | null>(null);

  const selectedSport = useMemo(() => getSportPreset(sportId), [sportId]);

  const previewSlug = useMemo(() => {
    if (customSlug.trim()) {
      return customSlug
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, BLUEPRINT_LIMITS.SLUG_MAX);
    }
    if (!name.trim()) return 'seu-campeonato';
    return slugifyChampionshipName(name).replace(/-[a-z0-9]{4}$/, '');
  }, [name, customSlug]);

  const resetAndClose = () => {
    setStep(1);
    setName('');
    setCustomSlug('');
    setSportId(defaultSport.id);
    setPresetId(defaultSport.rulePresets[0].id);
    setRules(defaultSport.rulePresets[0].rules);
    setShowCustomRules(false);
    setFormat('knockout');
    setTablesCount(4);
    setIsPublic(true);
    setCreatedChamp(null);
    onClose();
  };

  const handleSelectSport = (nextSportId: string) => {
    const nextSport = getSportPreset(nextSportId);
    if (nextSport.comingSoon) return;
    soundEngine.playClick();
    setSportId(nextSport.id);
    setShowCustomRules(false);
    const firstPreset = nextSport.rulePresets[0];
    if (firstPreset) {
      setPresetId(firstPreset.id);
      setRules({ ...firstPreset.rules });
    } else {
      setPresetId(`default-${nextSport.id}`);
      setRules({ ...nextSport.defaultRules });
    }
  };

  const handleSelectPreset = (id: string) => {
    soundEngine.playClick();
    const found = selectedSport.rulePresets.find((p) => p.id === id);
    if (found) {
      setPresetId(found.id);
      setRules({ ...found.rules });
    }
  };

  const handleSubmit = async () => {
    if (name.trim().length < BLUEPRINT_LIMITS.NAME_MIN) {
      pushToast('Informe um nome válido', 'Mínimo de 2 caracteres.', 'critical');
      return;
    }
    setSubmitting(true);
    soundEngine.playClick();
    try {
      const champ = await createChampionship({
        ownerId,
        name: name.trim(),
        customSlug: customSlug.trim() || undefined,
        sportId,
        presetId: showCustomRules ? `custom-${sportId}` : presetId,
        rulesConfig: rules,
        format,
        tablesCount,
        isPublic,
      });
      setCreatedChamp(champ);
      setStep(4);
      soundEngine.playVictoryChord();
      pushToast('Campeonato criado com sucesso', champ.name, 'bronze');
      onCreated(champ);
    } catch (err) {
      pushToast(
        'Não foi possível criar o campeonato',
        toFriendlyErrorMessage(err, 'Verifique sua conexão e tente novamente.'),
        'critical'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const liveUrl = createdChamp ? `${origin}/live/${createdChamp.slug}` : '';
  const adminUrl = createdChamp ? `${origin}/admin/${createdChamp.slug}` : '';

  const copyUrl = async (url: string, type: 'admin' | 'live') => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(type);
      pushToast(
        type === 'live' ? 'Link da torcida copiado' : 'Link da organização copiado',
        url,
        'accent'
      );
      window.setTimeout(() => setCopiedLink(null), 2000);
    } catch {
      pushToast('Copie o link manualmente', url, 'critical');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wizard-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={resetAndClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-2xl bg-[#171619] border border-[#2A282D] rounded-t-3xl sm:rounded-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Mobile grab bar */}
            <div className="sm:hidden pt-3 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-[#2A282D]" />
            </div>

            {/* Header */}
            <div className="px-6 py-5 border-b border-[#2A282D] flex items-center justify-between gap-4 min-w-0">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#8E8985]">
                  {step < 4 ? `Etapa ${step} de 3 · Novo Campeonato` : 'Campeonato Pronto'}
                </p>
                <h2
                  id="wizard-title"
                  className="font-editorial text-xl font-bold text-[#F4EFE6] truncate mt-0.5"
                >
                  {step === 1 && 'Modalidade e Identidade'}
                  {step === 2 && `Modelo de Regras · ${selectedSport.name}`}
                  {step === 3 && `Formato e ${selectedSport.ui.venueUnitPlural}`}
                  {step === 4 && 'Links de Acesso Prontos'}
                </h2>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Fechar assistente"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Step Progress Hairline */}
            {step < 4 && (
              <div className="grid grid-cols-3 h-1 bg-[#0D0D0F]">
                <div className={`transition-colors ${step >= 1 ? 'bg-[#FF4D2A]' : 'bg-transparent'}`} />
                <div className={`transition-colors ${step >= 2 ? 'bg-[#FF4D2A]' : 'bg-transparent'}`} />
                <div className={`transition-colors ${step >= 3 ? 'bg-[#FF4D2A]' : 'bg-transparent'}`} />
              </div>
            )}

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {step === 1 && (
                <div className="space-y-6">
                  {onSwitchToQuickMatch && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        resetAndClose();
                        onSwitchToQuickMatch();
                      }}
                      className="w-full p-3.5 rounded-xl bg-[#0D0D0F] border border-[#D9A773]/45 hover:border-[#FF4D2A] flex items-center justify-between gap-3 text-left transition-colors min-w-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#FF4D2A]/15 text-[#FF4D2A] flex items-center justify-center shrink-0">
                          <Swords className="w-4 h-4 shrink-0" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#D9A773] truncate">
                            Quer só um duelo avulso agora?
                          </p>
                          <p className="text-xs text-[#F4EFE6] truncate">
                            Abrir Partida Rápida (X1) sem chaveamento em 15 segundos
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                    </button>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="champ-name" className="text-sm font-semibold text-[#F4EFE6]">
                        Nome do Campeonato
                      </label>
                      <span className="score-tabular text-xs text-[#8E8985]">
                        {name.length}/{BLUEPRINT_LIMITS.NAME_MAX}
                      </span>
                    </div>
                    <input
                      id="champ-name"
                      type="text"
                      value={name}
                      maxLength={BLUEPRINT_LIMITS.NAME_MAX}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: Copa Arena Open de Tênis de Mesa 2026"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6] placeholder:text-[#8E8985]/60 text-sm focus:border-[#FF4D2A] transition-colors"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="champ-slug" className="text-sm font-semibold text-[#F4EFE6]">
                      Código do Torneio (opcional)
                    </label>
                    <input
                      id="champ-slug"
                      type="text"
                      value={customSlug}
                      maxLength={BLUEPRINT_LIMITS.SLUG_MAX}
                      onChange={(e) => setCustomSlug(e.target.value)}
                      placeholder="Ex: copa-verao-2026"
                      className="w-full min-h-[44px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#F4EFE6] placeholder:text-[#8E8985]/60 score-tabular text-xs focus:border-[#FF4D2A] transition-colors"
                    />
                    <p className="text-xs text-[#8E8985] truncate">
                      Código para a torcida acompanhar:{' '}
                      <span className="score-tabular text-[#D9A773]">{previewSlug}</span>
                    </p>
                  </div>

                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-[#F4EFE6]">
                      Escolha a Modalidade
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {SPORT_PRESETS.map((sport) => {
                        const selected = sportId === sport.id;
                        return (
                          <button
                            key={sport.id}
                            type="button"
                            disabled={sport.comingSoon}
                            onClick={() => handleSelectSport(sport.id)}
                            className={`text-left p-4 rounded-xl border transition-all min-w-0 ${
                              selected
                                ? 'bg-[#2A282D]/60 border-[#FF4D2A]'
                                : sport.comingSoon
                                  ? 'bg-[#0D0D0F]/60 border-[#2A282D]/60 opacity-55 cursor-not-allowed'
                                  : 'bg-[#0D0D0F] border-[#2A282D] hover:border-[#8E8985]/60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-editorial font-bold text-sm text-[#F4EFE6] truncate">
                                {sport.name}
                              </span>
                              <span
                                className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                  sport.comingSoon
                                    ? 'text-[#8E8985]'
                                    : selected
                                      ? 'text-[#FF4D2A]'
                                      : 'text-[#D9A773]'
                                }`}
                              >
                                {sport.comingSoon ? 'Em Breve' : selected ? 'Selecionado' : 'Ativo'}
                              </span>
                            </div>
                            <p className="text-xs text-[#8E8985] mt-1.5 line-clamp-2 break-words">
                              {sport.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedSport.rulePresets.map((preset) => {
                      const active = !showCustomRules && presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setShowCustomRules(false);
                            handleSelectPreset(preset.id);
                          }}
                          className={`text-left p-4 rounded-xl border transition-all min-w-0 ${
                            active
                              ? 'bg-[#2A282D]/60 border-[#FF4D2A]'
                              : 'bg-[#0D0D0F] border-[#2A282D] hover:border-[#8E8985]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-editorial font-bold text-sm text-[#F4EFE6] truncate">
                              {preset.label}
                            </span>
                            {active && <Check className="w-4 h-4 text-[#FF4D2A] shrink-0" />}
                          </div>
                          <p className="text-xs text-[#8E8985] mt-1.5 break-words">{preset.subtitle}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Rules Toggle */}
                  <div className="border-t border-[#2A282D] pt-5 space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2 min-w-0">
                        <Sliders className="w-4 h-4 text-[#D9A773] shrink-0" />
                        <span className="text-sm font-semibold text-[#F4EFE6] truncate">
                          Personalizar Regras Manualmente
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          setShowCustomRules((prev) => !prev);
                        }}
                        className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                          showCustomRules
                            ? 'bg-[#D9A773] text-[#0D0D0F] border-[#D9A773]'
                            : 'bg-[#0D0D0F] text-[#F4EFE6] border-[#2A282D] hover:border-[#8E8985]/60'
                        }`}
                      >
                        {showCustomRules ? 'Personalizado' : 'Personalizar'}
                      </button>
                    </div>

                    {showCustomRules && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-[#0D0D0F] border border-[#2A282D] rounded-xl p-4">
                        <label className="space-y-1.5">
                          <span className="text-xs text-[#8E8985] block">
                            {sportId === 'billiards'
                              ? 'Pts/Frame (1 = direto)'
                              : sportId === 'ea-fc'
                                ? 'Teto gols (99 = livre)'
                                : 'Pontos por set'}
                          </span>
                          <input
                            type="number"
                            min={BLUEPRINT_LIMITS.POINTS_MIN}
                            max={BLUEPRINT_LIMITS.POINTS_MAX}
                            value={rules.pointsPerSet}
                            onChange={(e) =>
                              setRules((r) => ({ ...r, pointsPerSet: Number(e.target.value) || 1 }))
                            }
                            className="w-full min-h-[44px] px-3 rounded-lg bg-[#171619] border border-[#2A282D] score-tabular text-sm text-[#F4EFE6]"
                          />
                        </label>
                        <label className="space-y-1.5">
                          <span className="text-xs text-[#8E8985] block">
                            Melhor de ({selectedSport.ui.periodPlural.toLowerCase()})
                          </span>
                          <select
                            value={rules.bestOfSets}
                            onChange={(e) =>
                              setRules((r) => ({ ...r, bestOfSets: Number(e.target.value) }))
                            }
                            className="w-full min-h-[44px] px-3 rounded-lg bg-[#171619] border border-[#2A282D] score-tabular text-sm text-[#F4EFE6]"
                          >
                            {[1, 3, 5, 7, 9].map((n) => (
                              <option key={n} value={n}>
                                MD{n}
                              </option>
                            ))}
                          </select>
                        </label>
                        {sportId === 'table-tennis' && (
                          <>
                            <label className="space-y-1.5">
                              <span className="text-xs text-[#8E8985] block">Troca de saque</span>
                              <input
                                type="number"
                                min={BLUEPRINT_LIMITS.SERVES_MIN}
                                max={BLUEPRINT_LIMITS.SERVES_MAX}
                                value={rules.servesPerTurn}
                                onChange={(e) =>
                                  setRules((r) => ({
                                    ...r,
                                    servesPerTurn: Number(e.target.value) || 2,
                                  }))
                                }
                                className="w-full min-h-[44px] px-3 rounded-lg bg-[#171619] border border-[#2A282D] score-tabular text-sm text-[#F4EFE6]"
                              />
                            </label>
                            <label className="space-y-1.5">
                              <span className="text-xs text-[#8E8985] block">Saque no Vai a 2</span>
                              <input
                                type="number"
                                min={BLUEPRINT_LIMITS.DEUCE_SERVES_MIN}
                                max={BLUEPRINT_LIMITS.DEUCE_SERVES_MAX}
                                value={rules.deuceServesPerTurn}
                                onChange={(e) =>
                                  setRules((r) => ({
                                    ...r,
                                    deuceServesPerTurn: Number(e.target.value) || 1,
                                  }))
                                }
                                className="w-full min-h-[44px] px-3 rounded-lg bg-[#171619] border border-[#2A282D] score-tabular text-sm text-[#F4EFE6]"
                              />
                            </label>
                            <label className="space-y-1.5">
                              <span className="text-xs text-[#8E8985] block">
                                Troca lado (set final)
                              </span>
                              <input
                                type="number"
                                min={BLUEPRINT_LIMITS.SWITCH_AT_MIN}
                                max={BLUEPRINT_LIMITS.SWITCH_AT_MAX}
                                value={rules.switchSidesOnDecidingSetAt}
                                onChange={(e) =>
                                  setRules((r) => ({
                                    ...r,
                                    switchSidesOnDecidingSetAt: Number(e.target.value) || 0,
                                  }))
                                }
                                className="w-full min-h-[44px] px-3 rounded-lg bg-[#171619] border border-[#2A282D] score-tabular text-sm text-[#F4EFE6]"
                              />
                            </label>
                          </>
                        )}
                        {sportId !== 'ea-fc' && (
                          <div className="flex items-end">
                            <button
                              type="button"
                              onClick={() => setRules((r) => ({ ...r, winByTwo: !r.winByTwo }))}
                              className={`w-full min-h-[44px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                                rules.winByTwo
                                  ? 'bg-[#FF4D2A]/15 border-[#FF4D2A] text-[#FF4D2A]'
                                  : 'bg-[#171619] border-[#2A282D] text-[#8E8985]'
                              }`}
                            >
                              Vai a 2: {rules.winByTwo ? 'Sim' : 'Não'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-[#F4EFE6] flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                      <span>Formato da Competição</span>
                    </p>
                    <div className="space-y-2.5">
                      {FORMAT_OPTIONS.map((opt) => {
                        const active = format === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setFormat(opt.id);
                            }}
                            className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between gap-4 min-w-0 ${
                              active
                                ? 'bg-[#2A282D]/60 border-[#FF4D2A]'
                                : 'bg-[#0D0D0F] border-[#2A282D] hover:border-[#8E8985]/60'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-editorial text-sm font-bold text-[#F4EFE6]">
                                {opt.label}
                              </p>
                              <p className="text-xs text-[#8E8985] mt-1">{opt.description}</p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                                active ? 'border-[#FF4D2A] bg-[#FF4D2A]' : 'border-[#8E8985]/60'
                              }`}
                            >
                              {active && <Check className="w-3 h-3 text-[#0D0D0F] shrink-0" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tables Count + Public Toggle */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F4EFE6]">
                          {selectedSport.ui.venueUnitPlural} Simultâneos
                        </p>
                        <p className="text-xs text-[#8E8985]">
                          De 1 até 32 {selectedSport.ui.venueUnitPlural.toLowerCase()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setTablesCount((c) => Math.max(1, c - 1))}
                          className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#F4EFE6] font-bold hover:border-[#8E8985]/60"
                        >
                          -
                        </button>
                        <span className="score-tabular text-lg font-bold w-8 text-center text-[#F4EFE6]">
                          {tablesCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTablesCount((c) => Math.min(32, c + 1))}
                          className="min-w-[44px] min-h-[44px] rounded-lg border border-[#2A282D] bg-[#171619] text-[#F4EFE6] font-bold hover:border-[#8E8985]/60"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsPublic((p) => !p)}
                      className="p-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-between gap-4 text-left hover:border-[#8E8985]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F4EFE6]">
                          Telão Público da Torcida
                        </p>
                        <p className="text-xs text-[#8E8985]">
                          {isPublic ? 'Torcida acessa sem login' : 'Restrito ao organizador'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                          isPublic ? 'text-[#FF4D2A]' : 'text-[#8E8985]'
                        }`}
                      >
                        {isPublic ? 'Público' : 'Privado'}
                      </span>
                    </button>
                  </div>

                  {/* Summary Strip */}
                  <div className="p-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs text-[#8E8985] flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-[#F4EFE6] font-semibold truncate max-w-full">
                      {name || 'Novo Torneio'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#D9A773] font-semibold">{selectedSport.name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="score-tabular">{getRulesSummaryLabel(sportId, rules)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="score-tabular">
                      {tablesCount}{' '}
                      {tablesCount === 1
                        ? selectedSport.ui.venueUnitLabel.toLowerCase()
                        : selectedSport.ui.venueUnitPlural.toLowerCase()}
                    </span>
                  </div>
                </div>
              )}

              {step === 4 && createdChamp && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row items-center gap-6 bg-[#0D0D0F] border border-[#2A282D] rounded-2xl p-5">
                    <div className="p-3.5 rounded-xl bg-[#F4EFE6] shrink-0">
                      <QRCodeSVG
                        value={liveUrl}
                        size={136}
                        bgColor="#F4EFE6"
                        fgColor="#0D0D0F"
                        level="M"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#D9A773]">
                        <Trophy className="w-4 h-4 shrink-0" />
                        <span>Salvo automaticamente na sua conta Google</span>
                      </div>
                      <h3 className="font-editorial text-xl font-bold text-[#F4EFE6] break-words">
                        {createdChamp.name}
                      </h3>
                      <p className="text-xs text-[#8E8985]">
                        Escaneie o QR Code na TV ou compartilhe os acessos abaixo.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {/* Link 1: Admin */}
                    <div className="p-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#D9A773]">
                          Acesso da Organização & Mesário
                        </span>
                        <button
                          type="button"
                          onClick={() => copyUrl(adminUrl, 'admin')}
                          className="min-h-[44px] px-2 inline-flex items-center gap-1 text-[#F4EFE6] hover:text-[#D9A773] whitespace-nowrap shrink-0"
                        >
                          {copiedLink === 'admin' ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{copiedLink === 'admin' ? 'Copiado' : 'Copiar Link'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[#8E8985]">
                        Para gerenciar atletas, chaves e marcar pontos na mesa.
                      </p>
                      <p className="score-tabular text-xs text-[#8E8985] truncate">{adminUrl}</p>
                    </div>

                    {/* Link 2: Live */}
                    <div className="p-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#FF4D2A]">
                          Link Público da Torcida & Telão
                        </span>
                        <button
                          type="button"
                          onClick={() => copyUrl(liveUrl, 'live')}
                          className="min-h-[44px] px-2 inline-flex items-center gap-1 text-[#F4EFE6] hover:text-[#FF4D2A] whitespace-nowrap shrink-0"
                        >
                          {copiedLink === 'live' ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{copiedLink === 'live' ? 'Copiado' : 'Copiar Link'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[#8E8985]">
                        Compartilhe com os jogadores e espectadores ou abra na TV.
                      </p>
                      <p className="score-tabular text-xs text-[#8E8985] truncate">{liveUrl}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 border-t border-[#2A282D] bg-[#171619] flex items-center justify-between gap-3 pb-safe">
              {step < 4 ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      if (step === 1) resetAndClose();
                      else setStep((s) => (s - 1) as 1 | 2 | 3);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-sm font-medium text-[#8E8985] hover:text-[#F4EFE6] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>{step === 1 ? 'Cancelar' : 'Voltar'}</span>
                  </button>

                  {step < 3 ? (
                    <button
                      type="button"
                      disabled={step === 1 && name.trim().length < 2}
                      onClick={() => {
                        soundEngine.playClick();
                        setStep((s) => (s + 1) as 2 | 3);
                      }}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-sm font-semibold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition"
                    >
                      <span>Próximo</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSubmit}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-sm font-semibold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-50 whitespace-nowrap shrink-0 transition"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{submitting ? 'Criando torneio...' : 'Criar Campeonato'}</span>
                    </button>
                  )}
                </>
              ) : (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <a
                    href={`/admin/${createdChamp?.slug}`}
                    onClick={resetAndClose}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:brightness-110 transition whitespace-nowrap"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Gerenciar Campeonato</span>
                  </a>
                  <a
                    href={`/live/${createdChamp?.slug}`}
                    onClick={resetAndClose}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:border-[#8E8985]/60 transition whitespace-nowrap"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0 text-[#D9A773]" />
                    <span>Abrir Telão Público</span>
                  </a>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
