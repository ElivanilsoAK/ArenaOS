import type { AchievementDefinition, AchievementRarity } from '../types/achievement';

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'muralha',
    code: 'MURALHA_11_0',
    title: 'Muralha',
    description: 'Domínio absoluto de mesa sem ceder um único ponto no set.',
    criteria: 'Vencer um set por 11–0.',
    rarity: 'lendario',
    iconName: 'shield',
    sportId: 'table-tennis',
  },
  {
    id: 'fenix',
    code: 'FENIX_COMEBACK',
    title: 'Fênix',
    description: 'Resiliência cirúrgica sob pressão máxima de eliminação.',
    criteria: 'Virar uma partida de 0–2 ou salvar 2+ Match Points.',
    rarity: 'epico',
    iconName: 'flame',
    sportId: 'table-tennis',
  },
  {
    id: 'sequencia_letal',
    code: 'STREAK_5_PLUS',
    title: 'Sequência Letal',
    description: 'Sequência implacável que quebra o ritmo do adversário.',
    criteria: 'Marcar 5 ou mais pontos consecutivos em um set.',
    rarity: 'raro',
    iconName: 'zap',
    sportId: 'table-tennis',
  },
  {
    id: 'sobrevivente_deuce',
    code: 'DEUCE_14_12',
    title: 'Sobrevivente do Vai a 2',
    description: 'Frieza editorial para fechar a parcial nas vantagens estendidas.',
    criteria: 'Vencer um set em 14–12 ou superior.',
    rarity: 'raro',
    iconName: 'swords',
    sportId: 'table-tennis',
  },
  {
    id: 'imbativel',
    code: 'UNDEFEATED_CHAMP',
    title: 'Imbatível',
    description: 'Campanha invicta do primeiro confronto até o troféu final.',
    criteria: 'Conquistar o campeonato sem perder nenhuma partida.',
    rarity: 'lendario',
    iconName: 'crown',
    sportId: 'all',
  },
  {
    id: 'rei_da_mesa',
    code: 'TOURNAMENT_KING',
    title: 'Rei da Arena',
    description: 'Consagração máxima no topo da chave principal da arena.',
    criteria: 'Coroar-se campeão do torneio.',
    rarity: 'epico',
    iconName: 'trophy',
    sportId: 'all',
  },
  {
    id: 'goleada',
    code: 'EAFC_GOLEADA_5',
    title: 'Goleada',
    description: 'Superioridade ofensiva avassaladora nos gramados virtuais.',
    criteria: 'Vencer uma partida de EA FC por 5 ou mais gols de diferença.',
    rarity: 'epico',
    iconName: 'flame',
    sportId: 'ea-fc',
  },
  {
    id: 'muralha_fc',
    code: 'EAFC_CLEAN_SHEET',
    title: 'Baliza Zero',
    description: 'Defesa impenetrável fechando o placar sem sofrer um único gol.',
    criteria: 'Vencer uma partida de EA FC sem sofrer gols.',
    rarity: 'lendario',
    iconName: 'shield',
    sportId: 'ea-fc',
  },
  {
    id: 'tacada_limpa',
    code: 'SNOOKER_CLEAN_SWEEP',
    title: 'Tacada Limpa',
    description: 'Controle cirúrgico do pano verde vencendo todos os frames da série.',
    criteria: 'Vencer uma partida de Sinuca sem perder nenhum frame.',
    rarity: 'epico',
    iconName: 'zap',
    sportId: 'billiards',
  },
];

export interface RarityTheme {
  label: string;
  accentHex: string;
  borderClass: string;
  textClass: string;
  bgClass: string;
  glowStyle: string;
  isMetallicAnimated: boolean;
}

// 100% strictly inside Arena OS palette (ZERO green, yellow, blue, or purple)
export const RARITY_THEMES: Record<AchievementRarity, RarityTheme> = {
  comum: {
    label: 'Comum',
    accentHex: '#8E8985',
    borderClass: 'border-[#8E8985]/60',
    textClass: 'text-[#8E8985]',
    bgClass: 'bg-[#171619]',
    glowStyle: 'none',
    isMetallicAnimated: false,
  },
  raro: {
    label: 'Raro',
    accentHex: '#F4EFE6',
    borderClass: 'border-[#F4EFE6]/70',
    textClass: 'text-[#F4EFE6]',
    bgClass: 'bg-[#2A282D]/60',
    glowStyle: '0 0 18px rgba(244, 239, 230, 0.10)',
    isMetallicAnimated: false,
  },
  epico: {
    label: 'Épico',
    accentHex: '#FF4D2A',
    borderClass: 'border-[#FF4D2A]',
    textClass: 'text-[#FF4D2A]',
    bgClass: 'bg-[#FF4D2A]/15',
    glowStyle: '0 0 22px rgba(255, 77, 42, 0.18)',
    isMetallicAnimated: false,
  },
  lendario: {
    label: 'Lendário',
    accentHex: '#D9A773',
    borderClass: 'border-[#D9A773]',
    textClass: 'text-[#D9A773]',
    bgClass: 'bg-[#D9A773]/15',
    glowStyle: '0 0 26px rgba(217, 167, 115, 0.24)',
    isMetallicAnimated: true,
  },
};

export function getAchievementById(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
}

export function getAchievementsBySport(sportId: string): AchievementDefinition[] {
  const filtered = ACHIEVEMENTS_CATALOG.filter(
    (a) => a.sportId === sportId || a.sportId === 'all'
  );
  return filtered.length > 0 ? filtered : ACHIEVEMENTS_CATALOG;
}
