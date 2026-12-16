import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Crown,
  ExternalLink,
  FlaskConical,
  LayoutGrid,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  Radio,
  Search,
  SlidersHorizontal,
  Swords,
  Trash2,
  Trophy,
  Tv,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  deleteChampionshipWithSubcollections,
  subscribeOwnerChampionships,
} from '../lib/championshipService';
import {
  parseAndValidateBackupJson,
  restoreChampionshipFromBackup,
} from '../lib/backupService';
import {
  getFormatLabel,
  getRulesSummaryLabel,
  getSportPreset,
  QA_DEMO_SLUG,
  QA_STRESS_CHAMPIONSHIP,
  SPORT_PRESETS,
} from '../data/sportPresets';
import { soundEngine } from '../lib/soundEngine';
import { toFriendlyErrorMessage } from '../lib/friendlyError';
import type { Championship, ChampionshipStatus } from '../types/arena';
import {
  ArenaWordmark,
  ConnectionIndicator,
  GoogleMonochromeMark,
  SoundToggleButton,
} from '../components/ArenaPrimitives';
import { CreateChampionshipWizard } from '../components/CreateChampionshipWizard';
import { QuickMatchModal } from '../components/QuickMatchModal';
import { CloneChampionshipModal } from '../components/CloneChampionshipModal';
import { ShareLinksModal } from '../components/ShareLinksModal';
import { LeagueRankingView } from '../components/LeagueRankingView';
import { InstallPwaBanner } from '../components/InstallPwaBanner';
import { useToast } from '../components/ToastProvider';

export function AdminHubPage() {
  const {
    user,
    authReady,
    authLoading,
    connectionStatus,
    setConnectionStatus,
    muted,
    toggleMute,
    loginWithGoogle,
    logout,
  } = useFirebase();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const initialHubView =
    searchParams.get('view') === 'ranking'
      ? 'ranking'
      : searchParams.get('view') === 'sports'
        ? 'sports'
        : 'tournaments';

  const isDebugMode = searchParams.get('debug') === '1';

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [championships, setChampionships] = useState<Championship[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | ChampionshipStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [wizardOpen, setWizardOpen] = useState(false);
  const [quickMatchOpen, setQuickMatchOpen] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const [shareTarget, setShareTarget] = useState<{ name: string; slug: string } | null>(null);
  const [cloneTarget, setCloneTarget] = useState<Championship | null>(null);
  const [deleteModalTarget, setDeleteModalTarget] = useState<Championship | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [qaPanelOpen, setQaPanelOpen] = useState(false);
  const [includeQaInGrid, setIncludeQaInGrid] = useState(
    isDebugMode && searchParams.get('demo') === '1'
  );
  const [activeHubView, setActiveHubView] = useState<'tournaments' | 'ranking' | 'sports'>(
    initialHubView
  );

  useEffect(() => {
    document.title = 'ARENA OS | Gestão de Torneios';
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setChampionships([]);
      setLoadingList(false);
      return;
    }

    setLoadingList(true);
    setConnectionStatus('syncing');

    const unsub = subscribeOwnerChampionships(
      user.uid,
      (items, fromCache) => {
        setChampionships(items);
        setLoadingList(false);
        setConnectionStatus(fromCache ? 'syncing' : 'online');
      },
      (err) => {
        setLoadingList(false);
        setConnectionStatus('reconnecting');
        pushToast('Erro ao carregar campeonatos', toFriendlyErrorMessage(err), 'critical');
      }
    );

    return unsub;
  }, [authReady, user, setConnectionStatus, pushToast]);

  const combinedList = useMemo(() => {
    const base = includeQaInGrid
      ? [QA_STRESS_CHAMPIONSHIP, ...championships]
      : championships;

    return base.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return (
          c.name.toLowerCase().includes(term) || c.slug.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [championships, includeQaInGrid, statusFilter, searchTerm]);

  const handleConfirmDelete = async () => {
    if (!deleteModalTarget) return;
    if (deleteModalTarget.isDemo) {
      setIncludeQaInGrid(false);
      setDeleteModalTarget(null);
      setDeleteConfirmInput('');
      return;
    }
    if (deleteConfirmInput.trim() !== deleteModalTarget.name) return;

    setDeleting(true);
    soundEngine.playClick();
    try {
      await deleteChampionshipWithSubcollections(deleteModalTarget.id);
      pushToast(
        'Campeonato excluído por completo',
        `${deleteModalTarget.name} (incluindo atletas e partidas).`,
        'accent'
      );
      setDeleteModalTarget(null);
      setDeleteConfirmInput('');
    } catch (err) {
      pushToast(
        'Não foi possível excluir',
        toFriendlyErrorMessage(err),
        'critical'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleImportBackupFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (!user) {
      pushToast(
        'Faça login com Google para restaurar',
        'Conecte sua conta para restaurar um torneio salvo.',
        'critical'
      );
      return;
    }

    setImportingBackup(true);
    soundEngine.playClick();
    try {
      const rawText = await file.text();
      const validated = parseAndValidateBackupJson(rawText);
      const restored = await restoreChampionshipFromBackup(validated, user.uid);
      soundEngine.playVictoryChord();
      pushToast(
        'Torneio restaurado com sucesso!',
        `${restored.playersCount} atletas e ${restored.matchesCount} partidas carregados.`,
        'bronze'
      );
      navigate(`/admin/${restored.championship.slug}`);
    } catch (err) {
      pushToast(
        'Não foi possível restaurar o torneio',
        toFriendlyErrorMessage(
          err,
          'Verifique se o arquivo escolhido é uma cópia salva pelo ARENA OS.'
        ),
        'critical'
      );
    } finally {
      setImportingBackup(false);
    }
  };

  const formatLabel = (fmt: Championship['format']) => getFormatLabel(fmt);

  const statusText = (s: ChampionshipStatus) =>
    s === 'live' ? 'Ao Vivo' : s === 'completed' ? 'Finalizado' : 'Rascunho';

  const statusColor = (s: ChampionshipStatus) =>
    s === 'live'
      ? 'text-[#E11D48]'
      : s === 'completed'
        ? 'text-[#D9A773]'
        : 'text-[#8E8985]';

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] arena-grain flex flex-col lg:flex-row">
      {/* Desktop Collapsible Sidebar (Agente 6) */}
      <aside
        className={`hidden lg:flex flex-col border-r border-[#2A282D] bg-[#171619] sticky top-0 h-screen shrink-0 transition-all duration-200 z-[20] ${
          sidebarCollapsed ? 'w-[78px]' : 'w-[264px]'
        }`}
      >
        <div className="h-16 px-4 border-b border-[#2A282D] flex items-center justify-between gap-2">
          <Link to="/" className="min-w-0">
            <ArenaWordmark compact={sidebarCollapsed} />
          </Link>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSidebarCollapsed((v) => !v);
            }}
            aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            className="w-8 h-8 rounded-lg border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0 transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronLeft className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActiveHubView('tournaments');
            }}
            className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
              activeHubView === 'tournaments'
                ? 'bg-[#FF4D2A]/15 text-[#FF4D2A]'
                : 'text-[#8E8985] hover:text-[#F4EFE6] hover:bg-[#0D0D0F]'
            }`}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">Campeonatos</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActiveHubView('ranking');
            }}
            className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
              activeHubView === 'ranking'
                ? 'bg-[#FF4D2A]/15 text-[#FF4D2A]'
                : 'text-[#8E8985] hover:text-[#F4EFE6] hover:bg-[#0D0D0F]'
            }`}
          >
            <Crown className="w-4 h-4 shrink-0 text-[#D9A773]" />
            {!sidebarCollapsed && <span className="truncate">Ranking & Hall da Fama</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setActiveHubView('sports');
            }}
            className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
              activeHubView === 'sports'
                ? 'bg-[#FF4D2A]/15 text-[#FF4D2A]'
                : 'text-[#8E8985] hover:text-[#F4EFE6] hover:bg-[#0D0D0F]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">Modalidades</span>}
          </button>

          <Link
            to={`/live/${QA_DEMO_SLUG}`}
            onClick={() => soundEngine.playClick()}
            className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-[#8E8985] hover:text-[#F4EFE6] hover:bg-[#0D0D0F] transition-colors"
          >
            <Tv className="w-4 h-4 shrink-0 text-[#D9A773]" />
            {!sidebarCollapsed && <span className="truncate">Torneio de Exemplo</span>}
          </Link>
        </nav>

        {/* Sidebar Footer: Account + Discreet QA Trigger */}
        <div className="p-3 border-t border-[#2A282D] space-y-2.5">
          {!sidebarCollapsed && (
            <div className="px-2 py-1 flex items-center justify-between gap-2">
              <ConnectionIndicator status={connectionStatus} />
              <SoundToggleButton muted={muted} onToggle={toggleMute} />
            </div>
          )}

          {user && (
            <div className="p-2.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Organizador'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#2A282D]"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[#2A282D] flex items-center justify-center text-xs font-bold text-[#D9A773] shrink-0">
                  {(user.displayName || 'O').charAt(0)}
                </div>
              )}
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#F4EFE6] truncate">
                    {user.displayName || 'Organizador'}
                  </p>
                  <p className="text-[11px] text-[#8E8985] truncate">{user.email}</p>
                </div>
              )}
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={logout}
                  title="Sair da conta"
                  aria-label="Sair da conta"
                  className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#8E8985] hover:text-[#E11D48] shrink-0 transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>
          )}

          {/* Hidden QA Toggle — only rendered when ?debug=1 */}
          {isDebugMode && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setQaPanelOpen((v) => !v);
              }}
              className="w-full min-h-[38px] px-3 rounded-lg text-xs text-[#8E8985] hover:text-[#D9A773] hover:bg-[#0D0D0F] flex items-center gap-2 transition-colors"
            >
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Modo Demonstração</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Compact Sticky Header (<= 54px for 15% mobile sticky cap) */}
      <header className="lg:hidden sticky top-0 z-[30] h-[54px] px-4 bg-[#0D0D0F]/95 backdrop-blur-md border-b border-[#2A282D] flex items-center justify-between gap-3">
        <Link to="/" className="shrink-0">
          <ArenaWordmark />
        </Link>
        <div className="flex items-center gap-2 shrink-0">
          <ConnectionIndicator status={connectionStatus} />
          <SoundToggleButton muted={muted} onToggle={toggleMute} />
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className={`flex-1 min-w-0 ${user ? 'pb-24 lg:pb-12' : 'pb-12'}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 space-y-8">
          <InstallPwaBanner />

          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 min-w-0">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-[#D9A773]">
                {activeHubView === 'tournaments'
                  ? 'Painel do Organizador'
                  : activeHubView === 'ranking'
                    ? 'Consolidação Entre Edições · Hall da Fama'
                    : 'Modalidades Disponíveis'}
              </p>
              <h1 className="font-editorial text-xl sm:text-3xl font-extrabold text-[#F4EFE6] leading-tight break-normal">
                {activeHubView === 'tournaments'
                  ? 'Seus Campeonatos'
                  : activeHubView === 'ranking'
                    ? 'Ranking Geral & Hall da Fama'
                    : 'Modalidades da Arena'}
              </h1>
            </div>

            {user && activeHubView === 'tournaments' && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    handleImportBackupFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={importingBackup}
                  onClick={() => {
                    soundEngine.playClick();
                    backupFileInputRef.current?.click();
                  }}
                  className="min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[#2A282D] bg-[#171619] text-[#F4EFE6] hover:border-[#D9A773] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {importingBackup ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#D9A773] shrink-0" />
                  ) : (
                    <Upload className="w-4 h-4 text-[#D9A773] shrink-0" />
                  )}
                  <span>{importingBackup ? 'Restaurando...' : 'Restaurar Torneio Salvo'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setQuickMatchOpen(true);
                  }}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#D9A773]/60 bg-[#171619] text-[#D9A773] hover:border-[#FF4D2A] hover:text-[#F4EFE6] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0"
                >
                  <Swords className="w-4 h-4 shrink-0" />
                  <span>Partida Rápida (X1)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setWizardOpen(true);
                  }}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 transition whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Novo Campeonato</span>
                </button>
              </div>
            )}
          </div>

          {/* QA Panel (only accessible via ?debug=1) */}
          {isDebugMode && qaPanelOpen && (
            <motion.section
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="bg-[#171619] border border-[#D9A773]/40 rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#D9A773] flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                    <span>Modo Demonstração · Prévia Interativa</span>
                  </p>
                  <p className="text-xs text-[#8E8985] mt-1">
                    Explore um torneio de exemplo completo com 16 atletas, placar em tempo real e
                    efeitos sonoros no computador ou celular.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setIncludeQaInGrid((v) => !v);
                  }}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition whitespace-nowrap shrink-0 ${
                    includeQaInGrid
                      ? 'bg-[#D9A773] text-[#0D0D0F] border-[#D9A773]'
                      : 'bg-[#0D0D0F] text-[#F4EFE6] border-[#2A282D] hover:border-[#D9A773]'
                  }`}
                >
                  {includeQaInGrid ? 'Torneio de Exemplo Ativo' : 'Exibir Torneio de Exemplo'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  to={`/admin/${QA_DEMO_SLUG}`}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Abrir o painel de gestão</span>
                </Link>
                <Link
                  to={`/live/${QA_DEMO_SLUG}`}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#8E8985]/60 whitespace-nowrap"
                >
                  <Tv className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                  <span>Abrir o Telão</span>
                </Link>
                <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
                  <span className="text-[11px] text-[#8E8985] inline-flex items-center gap-1 mr-1">
                    <Volume2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Áudio:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => soundEngine.playPointPing()}
                    className="min-h-[44px] px-3 rounded-lg bg-[#0D0D0F] border border-[#2A282D] text-[11px] text-[#F4EFE6] hover:border-[#FF4D2A]"
                  >
                    Ping
                  </button>
                  <button
                    type="button"
                    onClick={() => soundEngine.playServeSwap()}
                    className="min-h-[44px] px-3 rounded-lg bg-[#0D0D0F] border border-[#2A282D] text-[11px] text-[#F4EFE6] hover:border-[#D9A773]"
                  >
                    Saque
                  </button>
                  <button
                    type="button"
                    onClick={() => soundEngine.playMatchPointPulse()}
                    className="min-h-[44px] px-3 rounded-lg bg-[#0D0D0F] border border-[#2A282D] text-[11px] text-[#E11D48] hover:border-[#E11D48]"
                  >
                    Match Pt
                  </button>
                  <button
                    type="button"
                    onClick={() => soundEngine.playVictoryChord()}
                    className="min-h-[44px] px-3 rounded-lg bg-[#0D0D0F] border border-[#2A282D] text-[11px] text-[#D9A773] hover:border-[#D9A773]"
                  >
                    Vitória
                  </button>
                </div>
              </div>
            </motion.section>
          )}

          {/* Ranking & Hall of Fame View */}
          {activeHubView === 'ranking' ? (
            <LeagueRankingView
              championships={championships}
              includeDemoData={isDebugMode && includeQaInGrid}
              debugMode={isDebugMode}
              onToggleDemoData={isDebugMode ? () => setIncludeQaInGrid((v) => !v) : undefined}
            />
          ) : activeHubView === 'sports' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SPORT_PRESETS.map((sport) => (
                <article
                  key={sport.id}
                  className="bg-[#171619] border border-[#2A282D] rounded-2xl p-6 space-y-4 min-w-0"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-editorial text-lg font-bold text-[#F4EFE6] truncate">
                      {sport.name}
                    </h2>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        sport.isActive ? 'text-[#FF4D2A]' : 'text-[#8E8985]'
                      }`}
                    >
                      {sport.isActive ? 'Disponível' : 'Em Breve'}
                    </span>
                  </div>
                  <p className="text-sm text-[#8E8985] leading-relaxed">{sport.description}</p>
                  <div className="pt-2 border-t border-[#2A282D] text-xs text-[#8E8985] flex flex-wrap gap-x-3 gap-y-1">
                    <span className="score-tabular text-[#D9A773]">
                      {getRulesSummaryLabel(sport.id, sport.defaultRules)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{sport.ui.venueUnitPlural}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {sport.rulePresets.length}{' '}
                      {sport.rulePresets.length === 1
                        ? 'modelo de regras'
                        : 'modelos de regras'}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : !authReady ? (
            /* Auth Loading Skeleton */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-2xl bg-[#171619] border border-[#2A282D] animate-pulse"
                />
              ))}
            </div>
          ) : !user ? (
            /* Unauthenticated Gate */
            <section className="bg-[#171619] border border-[#2A282D] rounded-2xl p-8 sm:p-10 max-w-2xl space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#FF4D2A]">Acesso do Organizador</p>
                <h2 className="font-editorial text-2xl font-bold text-[#F4EFE6]">
                  Conecte sua conta Google para criar e gerenciar seus campeonatos.
                </h2>
                <p className="text-sm text-[#8E8985] leading-relaxed">
                  Seus campeonatos ficam salvos automaticamente na sua conta Google e apenas você
                  pode editar chaves e placares. Os espectadores acompanham tudo pelo link público
                  da torcida sem precisar fazer login.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={loginWithGoogle}
                  disabled={authLoading}
                  className="min-h-[48px] px-6 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-semibold text-sm inline-flex items-center justify-center gap-2.5 hover:brightness-110 transition whitespace-nowrap"
                >
                  <GoogleMonochromeMark />
                  <span>{authLoading ? 'Conectando...' : 'Entrar com Google'}</span>
                </button>
                <Link
                  to={`/live/${QA_DEMO_SLUG}`}
                  className="min-h-[48px] px-5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:border-[#D9A773] transition whitespace-nowrap"
                >
                  <Tv className="w-4 h-4 text-[#D9A773] shrink-0" />
                  <span>Ver Torneio de Exemplo</span>
                </Link>
              </div>
            </section>
          ) : (
            /* Authenticated Championships Workspace */
            <div className="space-y-6">
              {/* Filter & Search Bar */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md min-w-0">
                  <Search className="w-4 h-4 text-[#8E8985] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por nome ou código do torneio..."
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#171619] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] transition-colors"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#171619] border border-[#2A282D] overflow-x-auto">
                  {(
                    [
                      ['all', 'Todos'],
                      ['live', 'Ao Vivo'],
                      ['draft', 'Rascunho'],
                      ['completed', 'Finalizados'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setStatusFilter(val);
                      }}
                      className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        statusFilter === val
                          ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                          : 'text-[#8E8985] hover:text-[#F4EFE6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Championships Grid */}
              {loadingList ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-48 rounded-2xl bg-[#171619] border border-[#2A282D] animate-pulse"
                    />
                  ))}
                </div>
              ) : combinedList.length === 0 ? (
                <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-8 sm:p-12 text-center space-y-5">
                  <div className="w-12 h-12 rounded-2xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-center mx-auto">
                    <Trophy className="w-5 h-5 text-[#D9A773]" />
                  </div>
                  <div className="max-w-md mx-auto space-y-2">
                    <h2 className="font-editorial text-xl font-bold text-[#F4EFE6]">
                      Nenhum campeonato encontrado
                    </h2>
                    <p className="text-sm text-[#8E8985]">
                      Crie seu primeiro campeonato de Tênis de Mesa, Sinuca ou EA FC / FIFA para
                      gerar automaticamente os links privados do mesário e públicos do telão.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setWizardOpen(true);
                      }}
                      className="min-h-[46px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-semibold text-sm inline-flex items-center gap-2 hover:brightness-110 transition whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>Criar Primeiro Campeonato</span>
                    </button>
                    <Link
                      to={`/live/${QA_DEMO_SLUG}`}
                      onClick={() => soundEngine.playClick()}
                      className="min-h-[46px] px-5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] font-semibold text-sm inline-flex items-center gap-2 hover:border-[#D9A773] transition whitespace-nowrap"
                    >
                      <Tv className="w-4 h-4 text-[#D9A773] shrink-0" />
                      <span>Ver Torneio de Exemplo</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {combinedList.map((champ) => {
                    const sport = getSportPreset(champ.sportId);
                    return (
                      <article
                        key={champ.id}
                        className="bg-[#171619] border border-[#2A282D] hover:border-[#8E8985]/60 rounded-2xl p-5 flex flex-col justify-between gap-5 transition-colors min-w-0"
                      >
                        <div className="space-y-2.5 min-w-0">
                          <div className="flex items-center justify-between gap-3 text-xs min-w-0">
                            <span
                              className={`font-semibold whitespace-nowrap ${statusColor(champ.status)}`}
                            >
                              {champ.status === 'live' && (
                                <Radio className="w-3.5 h-3.5 inline mr-1 shrink-0" />
                              )}
                              {statusText(champ.status)}
                              {champ.isDemo ? ' · Exemplo' : ''}
                            </span>
                            <span className="score-tabular text-[#8E8985] truncate">
                              {champ.slug}
                            </span>
                          </div>

                          <h2 className="font-editorial text-lg font-bold text-[#F4EFE6] safe-text-clamp">
                            {champ.name}
                          </h2>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8E8985]">
                            <span className="text-[#D9A773] font-medium">{sport.name}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatLabel(champ.format)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="score-tabular">
                              {getRulesSummaryLabel(champ.sportId, champ.rulesConfig)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="score-tabular">
                              {champ.tablesCount}{' '}
                              {champ.tablesCount === 1
                                ? sport.ui.venueUnitLabel.toLowerCase()
                                : sport.ui.venueUnitPlural.toLowerCase()}
                            </span>
                          </div>
                        </div>

                        <div className="pt-4 border-t border-[#2A282D] flex flex-wrap items-center gap-2">
                          <Link
                            to={`/admin/${champ.slug}`}
                            onClick={() => soundEngine.playClick()}
                            className="min-h-[44px] px-4 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 transition whitespace-nowrap"
                          >
                            <span>Gerenciar</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </Link>

                          <Link
                            to={`/live/${champ.slug}`}
                            onClick={() => soundEngine.playClick()}
                            className="min-h-[44px] px-3.5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#8E8985]/60 transition whitespace-nowrap"
                          >
                            <Tv className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                            <span>Telão</span>
                          </Link>

                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setShareTarget({ name: champ.name, slug: champ.slug });
                            }}
                            className="min-h-[44px] px-3 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#D9A773] transition whitespace-nowrap"
                          >
                            <QrCode className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                            <span>QR</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setCloneTarget(champ);
                            }}
                            title="Criar Nova Edição / Clonar"
                            className="min-h-[44px] px-3 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#F4EFE6] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#FF4D2A] transition whitespace-nowrap"
                          >
                            <CopyPlus className="w-3.5 h-3.5 text-[#FF4D2A] shrink-0" />
                            <span>Clonar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              setDeleteModalTarget(champ);
                              setDeleteConfirmInput('');
                            }}
                            aria-label="Excluir campeonato"
                            className="ml-auto min-w-[44px] min-h-[44px] rounded-xl text-[#8E8985] hover:text-[#E11D48] hover:bg-[#0D0D0F] flex items-center justify-center transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4 shrink-0" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (only rendered when authenticated to avoid accidental Google login triggers) */}
      {user && (
        <nav
          aria-label="Navegação inferior"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-[30] bg-[#171619]/95 backdrop-blur-md border-t border-[#2A282D] pb-safe"
        >
          <div className="grid grid-cols-4 h-16 items-center">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveHubView('tournaments');
              }}
              className={`h-full flex flex-col items-center justify-center gap-1 ${
                activeHubView === 'tournaments' ? 'text-[#FF4D2A]' : 'text-[#8E8985]'
              }`}
            >
              <LayoutGrid className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">Torneios</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setWizardOpen(true);
              }}
              className="h-full flex flex-col items-center justify-center gap-1 text-[#F4EFE6]"
            >
              <Plus className="w-5 h-5 text-[#FF4D2A] shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">Criar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setActiveHubView('ranking');
              }}
              className={`h-full flex flex-col items-center justify-center gap-1 ${
                activeHubView === 'ranking' ? 'text-[#D9A773]' : 'text-[#8E8985]'
              }`}
            >
              <Crown className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">Liga</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setQuickMatchOpen(true);
              }}
              className="h-full flex flex-col items-center justify-center gap-1 text-[#8E8985] hover:text-[#F4EFE6]"
            >
              <Swords className="w-5 h-5 text-[#D9A773] shrink-0" />
              <span className="text-[10px] font-medium whitespace-nowrap">X1</span>
            </button>
          </div>
        </nav>
      )}

      {/* Modals */}
      {user && (
        <>
          <CreateChampionshipWizard
            open={wizardOpen}
            onClose={() => setWizardOpen(false)}
            ownerId={user.uid}
            onCreated={() => {}}
            onSwitchToQuickMatch={() => setQuickMatchOpen(true)}
          />

          <QuickMatchModal
            open={quickMatchOpen}
            onClose={() => setQuickMatchOpen(false)}
            ownerId={user.uid}
            onCreated={(champ, matchId) =>
              navigate(`/admin/${champ.slug}?tab=umpire&match=${matchId}&quick=1`)
            }
          />
        </>
      )}

      <ShareLinksModal
        open={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        championshipName={shareTarget?.name || ''}
        slug={shareTarget?.slug || ''}
      />

      <CloneChampionshipModal
        open={Boolean(cloneTarget)}
        source={cloneTarget}
        ownerId={user?.uid ?? null}
        onClose={() => setCloneTarget(null)}
        onCloned={(created) => navigate(`/admin/${created.slug}`)}
      />

      {/* Full Subcollection Delete Confirmation Modal */}
      {deleteModalTarget && (
        <div
          className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hub-delete-title"
        >
          <div
            onClick={() => !deleting && setDeleteModalTarget(null)}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#171619] border border-[#E11D48]/50 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#2A282D] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-5 h-5 text-[#E11D48] shrink-0" />
                <h2
                  id="hub-delete-title"
                  className="font-editorial text-base font-extrabold text-[#F4EFE6] truncate"
                >
                  Excluir Campeonato
                </h2>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModalTarget(null)}
                aria-label="Fechar"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {deleteModalTarget.isDemo ? (
                <p className="text-xs text-[#8E8985] leading-relaxed">
                  Deseja ocultar o torneio de exemplo{' '}
                  <strong className="text-[#F4EFE6]">{deleteModalTarget.name}</strong> desta lista?
                </p>
              ) : (
                <>
                  <p className="text-xs text-[#8E8985] leading-relaxed">
                    Esta ação remove permanentemente o campeonato{' '}
                    <strong className="text-[#F4EFE6]">{deleteModalTarget.name}</strong>, junto com
                    todos os atletas, chaves e placares registrados.
                  </p>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="hub-delete-confirm-input"
                      className="text-xs font-semibold text-[#F4EFE6] block"
                    >
                      Digite o nome exato do torneio para confirmar:
                    </label>
                    <input
                      id="hub-delete-confirm-input"
                      type="text"
                      value={deleteConfirmInput}
                      onChange={(e) => setDeleteConfirmInput(e.target.value)}
                      placeholder={deleteModalTarget.name}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#E11D48] focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-4 border-t border-[#2A282D] flex items-center justify-between gap-3 pb-safe">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModalTarget(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  deleting ||
                  (!deleteModalTarget.isDemo &&
                    deleteConfirmInput.trim() !== deleteModalTarget.name)
                }
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-4 rounded-xl bg-[#E11D48] text-[#F4EFE6] text-xs font-bold inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-40 transition"
              >
                {deleting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Trash2 className="w-4 h-4 shrink-0" />
                )}
                <span>{deleting ? 'Excluindo...' : 'Confirmar Exclusão'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
