import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Award,
  FileSpreadsheet,
  FlaskConical,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ACHIEVEMENTS_CATALOG, getAchievementById } from '../../lib/achievementsCatalog';
import { getPlayerInitials, MONOGRAM_STYLE_CONFIG } from '../../lib/imageProcessor';
import {
  addPlayer,
  bulkAddPlayers,
  computeBracketPowerInfo,
  grantAchievementToPlayer,
  removePlayer,
  reorderPlayerSeeds,
  resetDemoQaPlayers,
  updatePlayer,
  type BulkImportRow,
} from '../../lib/playerService';
import { soundEngine } from '../../lib/soundEngine';
import { toFriendlyErrorMessage } from '../../lib/friendlyError';
import type { AchievementDefinition } from '../../types/achievement';
import type { Match } from '../../types/match';
import type { Player, PlayerFormInput } from '../../types/player';
import { AchievementMiniEmblem } from '../achievements/AchievementBadge';
import { AchievementsGallery } from '../achievements/AchievementsGallery';
import { useToast } from '../ToastProvider';
import { BulkImportModal } from './BulkImportModal';
import { PlayerCard } from './PlayerCard';
import { PlayerDetailModal } from './PlayerDetailModal';
import { PlayerFormDrawer } from './PlayerFormDrawer';

interface CompetitorsManagerProps {
  championshipId: string;
  ownerId: string;
  isDemo: boolean;
  debugMode?: boolean;
  sportId?: string;
  players: Player[];
  matches?: Match[];
  loading: boolean;
  onTriggerAchievementOverlay: (achievement: AchievementDefinition, playerName: string) => void;
}

export function CompetitorsManager({
  championshipId,
  ownerId,
  isDemo,
  debugMode = false,
  sportId = 'table-tennis',
  players,
  matches = [],
  loading,
  onTriggerAchievementOverlay,
}: CompetitorsManagerProps) {
  const { pushToast } = useToast();

  const [subView, setSubView] = useState<'roster' | 'achievements'>('roster');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [searchTerm, setSearchTerm] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [detailPlayerId, setDetailPlayerId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Player | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [forgedId, setForgedId] = useState<string | null>(null);

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => a.seed - b.seed),
    [players]
  );

  const filteredPlayers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return sortedPlayers;
    return sortedPlayers.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.nickname.toLowerCase().includes(q) ||
        p.clubOrTeam.toLowerCase().includes(q)
    );
  }, [sortedPlayers, searchTerm]);

  const detailPlayer = useMemo(
    () => sortedPlayers.find((p) => p.id === detailPlayerId) || null,
    [sortedPlayers, detailPlayerId]
  );

  const bracketInfo = useMemo(
    () => computeBracketPowerInfo(sortedPlayers.length),
    [sortedPlayers.length]
  );

  const nextAvailableSeed = useMemo(() => {
    if (sortedPlayers.length === 0) return 1;
    const maxSeed = sortedPlayers.reduce((acc, p) => Math.max(acc, p.seed), 0);
    return Math.min(256, maxSeed + 1);
  }, [sortedPlayers]);

  const triggerForgeEffect = (id: string) => {
    setForgedId(id);
    soundEngine.playVictoryChord();
    window.setTimeout(() => {
      setForgedId((curr) => (curr === id ? null : curr));
    }, 1600);
  };

  const handleSavePlayer = async (input: PlayerFormInput, editingId?: string) => {
    if (editingId) {
      await updatePlayer(championshipId, editingId, input);
      triggerForgeEffect(editingId);
      pushToast('Card atualizado', input.name, 'bronze');
    } else {
      const created = await addPlayer(championshipId, ownerId, input);
      triggerForgeEffect(created.id);
      pushToast('Atleta cadastrado', created.name, 'accent');
    }
  };

  const handleBulkImport = async (rows: BulkImportRow[]) => {
    const created = await bulkAddPlayers(championshipId, ownerId, rows, nextAvailableSeed);
    soundEngine.playVictoryChord();
    pushToast(
      `${created.length} atletas importados`,
      'Ordem de cabeças de chave definida automaticamente.',
      'bronze'
    );
  };

  const handleMoveSeed = async (player: Player, direction: 'up' | 'down') => {
    const idx = sortedPlayers.findIndex((p) => p.id === player.id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sortedPlayers.length) return;

    soundEngine.playClick();
    const reordered = [...sortedPlayers];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    try {
      await reorderPlayerSeeds(championshipId, reordered);
    } catch (err) {
      pushToast(
        'Erro ao reordenar cabeças de chave',
        toFriendlyErrorMessage(err),
        'critical'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    soundEngine.playClick();
    try {
      await removePlayer(championshipId, deleteTarget.id);
      if (detailPlayerId === deleteTarget.id) setDetailPlayerId(null);
      pushToast('Atleta removido', deleteTarget.name, 'accent');
      setDeleteTarget(null);
    } catch (err) {
      pushToast(
        'Falha ao excluir atleta',
        toFriendlyErrorMessage(err),
        'critical'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleGrantAchievement = async (
    player: Player,
    achievement: AchievementDefinition
  ) => {
    try {
      const added = await grantAchievementToPlayer(championshipId, player, achievement.id);
      if (added) {
        onTriggerAchievementOverlay(achievement, player.name);
      } else {
        pushToast('Conquista já desbloqueada', `${player.name} já possui ${achievement.title}.`, 'bronze');
      }
    } catch (err) {
      pushToast(
        'Não foi possível conceder selo',
        toFriendlyErrorMessage(err),
        'critical'
      );
    }
  };

  const handleTriggerQaLegendary = () => {
    const legendary = ACHIEVEMENTS_CATALOG.find((a) => a.rarity === 'lendario') || ACHIEVEMENTS_CATALOG[0];
    const targetName =
      sortedPlayers[0]?.name || 'Maximiliano Constantino Albuquerque-Neto';
    onTriggerAchievementOverlay(legendary, targetName);
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Top Bar: Counter + Bracket Power-of-2 + Sub-view & Primary CTAs */}
      <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-4 sm:p-5 space-y-4 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs min-w-0">
              <span className="score-tabular font-bold text-[#F4EFE6] whitespace-nowrap">
                {sortedPlayers.length}{' '}
                {sortedPlayers.length === 1 ? 'atleta inscrito' : 'atletas inscritos'}
              </span>
              <span aria-hidden="true" className="text-[#8E8985]/70">
                ·
              </span>
              <span className="score-tabular text-[#D9A773] break-words">
                {sortedPlayers.length === 0
                  ? 'Adicione ao menos 2 atletas para gerar chave'
                  : bracketInfo.byesCount === 0
                    ? `Chave exata de ${bracketInfo.nextPowerOfTwo} atletas`
                    : `${bracketInfo.byesCount} ${
                        bracketInfo.byesCount === 1 ? 'Avanço Direto' : 'Avanços Diretos'
                      } na chave de ${bracketInfo.nextPowerOfTwo}`}
              </span>
            </div>

            {/* Sub-tab Switcher: Atletas vs Galeria de Conquistas */}
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSubView('roster');
                }}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  subView === 'roster'
                    ? 'bg-[#FF4D2A] text-[#0D0D0F]'
                    : 'bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6]'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Competidores</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSubView('achievements');
                }}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  subView === 'achievements'
                    ? 'bg-[#D9A773] text-[#0D0D0F]'
                    : 'bg-[#0D0D0F] border border-[#2A282D] text-[#8E8985] hover:text-[#F4EFE6]'
                }`}
              >
                <Award className="w-3.5 h-3.5 shrink-0" />
                <span>Galeria de Conquistas</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setBulkOpen(true);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#F4EFE6] hover:border-[#D9A773] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#D9A773] shrink-0" />
              <span>Importar Lista</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setEditingPlayer(null);
                setDrawerOpen(true);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-110 transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Novo Atleta</span>
            </button>
          </div>
        </div>

        {/* Search + Cards/List Toggle when in Roster View */}
        {subView === 'roster' && (
          <div className="pt-3 border-t border-[#2A282D] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md min-w-0">
              <Search className="w-4 h-4 text-[#8E8985] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nome, apelido ou clube..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] transition-colors"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0 justify-between sm:justify-end">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0D0D0F] border border-[#2A282D]">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setViewMode('cards');
                  }}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    viewMode === 'cards'
                      ? 'bg-[#2A282D]/80 text-[#F4EFE6]'
                      : 'text-[#8E8985] hover:text-[#F4EFE6]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>Cards 3D</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setViewMode('list');
                  }}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    viewMode === 'list'
                      ? 'bg-[#2A282D]/80 text-[#F4EFE6]'
                      : 'text-[#8E8985] hover:text-[#F4EFE6]'
                  }`}
                >
                  <List className="w-3.5 h-3.5 shrink-0" />
                  <span>Lista</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* QA Demo Interactive Toolbar (Hidden unless ?debug=1) */}
      {isDemo && debugMode && (
        <div className="bg-[#171619] border border-[#D9A773]/40 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#D9A773] min-w-0">
            <FlaskConical className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Modo de demonstração interativo — alterações locais temporárias.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTriggerQaLegendary}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#D9A773] text-[#0D0D0F] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-110 transition whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Testar Desbloqueio de Conquista (Lendário)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                resetDemoQaPlayers();
                pushToast('Lista restaurada', '16 atletas originais recarregados.', 'accent');
              }}
              className="min-h-[44px] px-3 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#8E8985] hover:text-[#F4EFE6] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Restaurar Lista</span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-VIEW 1: ACHIEVEMENTS GALLERY */}
      {subView === 'achievements' ? (
        <AchievementsGallery
          players={sortedPlayers}
          onSelectPlayer={(p) => setDetailPlayerId(p.id)}
          onTriggerTestUnlock={
            debugMode
              ? (ach) =>
                  onTriggerAchievementOverlay(
                    ach,
                    sortedPlayers[0]?.name || 'Maximiliano Constantino Albuquerque-Neto'
                  )
              : undefined
          }
        />
      ) : loading ? (
        /* Loading Skeletons */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-[#171619] border border-[#2A282D] animate-pulse"
            />
          ))}
        </div>
      ) : filteredPlayers.length === 0 ? (
        /* Empty State */
        <div className="bg-[#171619] border border-[#2A282D] rounded-2xl p-8 sm:p-12 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#0D0D0F] border border-[#2A282D] flex items-center justify-center mx-auto">
            <Users className="w-5 h-5 text-[#D9A773] shrink-0" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="font-editorial text-xl font-bold text-[#F4EFE6]">
              {searchTerm.trim()
                ? 'Nenhum competidor encontrado na busca'
                : 'Nenhum competidor cadastrado ainda'}
            </h2>
            <p className="text-sm text-[#8E8985]">
              {searchTerm.trim()
                ? 'Tente outro termo de nome, apelido ou equipe.'
                : 'Cadastre atletas individualmente com foto ou importe toda a lista de uma vez.'}
            </p>
          </div>
          {!searchTerm.trim() && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setEditingPlayer(null);
                  setDrawerOpen(true);
                }}
                className="min-h-[46px] px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-sm font-semibold inline-flex items-center gap-2 hover:brightness-110 transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Cadastrar Primeiro Atleta</span>
              </button>
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className="min-h-[46px] px-5 rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-sm font-semibold text-[#F4EFE6] hover:border-[#D9A773] inline-flex items-center gap-2 transition whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#D9A773] shrink-0" />
                <span>Importar Lista</span>
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        /* VIEW A: 3D MUSE CARDS GRID */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {filteredPlayers.map((player) => {
            const globalIdx = sortedPlayers.findIndex((p) => p.id === player.id);
            return (
              <PlayerCard
                key={player.id}
                player={player}
                justForged={forgedId === player.id}
                canMoveUp={!searchTerm.trim() && globalIdx > 0}
                canMoveDown={!searchTerm.trim() && globalIdx < sortedPlayers.length - 1}
                onSelect={(p) => {
                  soundEngine.playClick();
                  setDetailPlayerId(p.id);
                }}
                onEdit={(p) => {
                  soundEngine.playClick();
                  setEditingPlayer(p);
                  setDrawerOpen(true);
                }}
                onDelete={(p) => {
                  soundEngine.playClick();
                  setDeleteTarget(p);
                }}
                onMoveSeed={handleMoveSeed}
              />
            );
          })}
        </div>
      ) : (
        /* VIEW B: COMPACT MOBILE-FIRST LIST */
        <div className="bg-[#171619] border border-[#2A282D] rounded-2xl overflow-hidden divide-y divide-[#2A282D]">
          {filteredPlayers.map((player) => {
            const globalIdx = sortedPlayers.findIndex((p) => p.id === player.id);
            const styleCfg =
              MONOGRAM_STYLE_CONFIG[player.monogramStyle] || MONOGRAM_STYLE_CONFIG.vermilion;
            const resolvedBadges = player.unlockedAchievements
              .map((u) => getAchievementById(u.achievementId))
              .filter((a): a is NonNullable<typeof a> => Boolean(a))
              .slice(0, 3);

            return (
              <motion.div
                key={player.id}
                layout
                className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2.5 hover:bg-[#2A282D]/40 transition-colors min-w-0"
              >
                <span className="score-tabular text-xs font-bold text-[#D9A773] w-8 shrink-0">
                  #{String(player.seed).padStart(2, '0')}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setDetailPlayerId(player.id);
                  }}
                  className="flex items-center gap-3 flex-1 min-w-[160px] text-left"
                >
                  <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#2A282D] bg-[#0D0D0F] shrink-0 flex items-center justify-center">
                    {player.photoDataUrl ? (
                      <img
                        src={player.photoDataUrl}
                        alt={player.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span
                        className="font-editorial text-sm font-extrabold"
                        style={{ color: styleCfg.accentHex }}
                      >
                        {getPlayerInitials(player.name)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-editorial text-sm font-bold text-[#F4EFE6] truncate">
                      {player.name}
                    </p>
                    <p className="text-xs text-[#8E8985] truncate">
                      {[player.nickname, player.clubOrTeam].filter(Boolean).join(' · ') ||
                        'Sem clube informado'}
                    </p>
                  </div>
                </button>

                <div className="hidden md:flex items-center gap-1.5 shrink-0">
                  {resolvedBadges.map((ach) => (
                    <AchievementMiniEmblem key={ach.id} achievement={ach} />
                  ))}
                </div>

                <div className="w-full sm:w-auto flex items-center justify-end gap-1.5 sm:gap-1 shrink-0 pl-11 sm:pl-0">
                  {!searchTerm.trim() && (
                    <>
                      <button
                        type="button"
                        disabled={globalIdx <= 0}
                        onClick={() => handleMoveSeed(player, 'up')}
                        aria-label={`Subir cabeça de chave de ${player.name}`}
                        className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] disabled:opacity-30 flex items-center justify-center shrink-0"
                      >
                        <ArrowUp className="w-3.5 h-3.5 shrink-0" />
                      </button>
                      <button
                        type="button"
                        disabled={globalIdx >= sortedPlayers.length - 1}
                        onClick={() => handleMoveSeed(player, 'down')}
                        aria-label={`Descer cabeça de chave de ${player.name}`}
                        className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#F4EFE6] disabled:opacity-30 flex items-center justify-center shrink-0"
                      >
                        <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setEditingPlayer(player);
                      setDrawerOpen(true);
                    }}
                    aria-label={`Editar ${player.name}`}
                    className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#D9A773] flex items-center justify-center shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setDeleteTarget(player);
                    }}
                    aria-label={`Excluir ${player.name}`}
                    className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-[#8E8985] hover:text-[#E11D48] flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Player Drawer */}
      <PlayerFormDrawer
        open={drawerOpen}
        editingPlayer={editingPlayer}
        defaultSeed={nextAvailableSeed}
        championshipId={championshipId}
        sportId={sportId}
        existingPlayers={players}
        onClose={() => {
          setDrawerOpen(false);
          setEditingPlayer(null);
        }}
        onSubmit={handleSavePlayer}
      />

      {/* Bulk Import Modal */}
      <BulkImportModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onImport={handleBulkImport}
      />

      {/* Expanded Player Detail & Achievements Showcase */}
      <PlayerDetailModal
        player={detailPlayer}
        matches={matches}
        players={players}
        sportId={sportId}
        onClose={() => setDetailPlayerId(null)}
        onEdit={(p) => {
          setDetailPlayerId(null);
          setEditingPlayer(p);
          setDrawerOpen(true);
        }}
        onGrantAchievement={handleGrantAchievement}
      />

      {/* Delete Confirmation Modal (Prevents accidental taps on mobile) */}
      <AnimatePresence>
        {deleteTarget && (
          <div
            className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center p-0 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-player-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteTarget(null)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              className="relative z-10 w-full sm:max-w-md bg-[#171619] border border-[#2A282D] rounded-t-3xl sm:rounded-2xl p-6 space-y-5 pb-safe"
            >
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-[#E11D48]">Confirmar Exclusão</p>
                <h3
                  id="delete-player-title"
                  className="font-editorial text-lg font-bold text-[#F4EFE6] break-words"
                >
                  Remover {deleteTarget.name}?
                </h3>
                <p className="text-xs text-[#8E8985]">
                  O card editorial e as conquistas deste atleta serão removidos deste campeonato.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[46px] rounded-xl border border-[#2A282D] bg-[#0D0D0F] text-xs font-semibold text-[#F4EFE6]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[46px] rounded-xl bg-[#E11D48] text-[#F4EFE6] text-xs font-semibold hover:brightness-110 disabled:opacity-50"
                >
                  {deleting ? 'Excluindo...' : 'Excluir Atleta'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
