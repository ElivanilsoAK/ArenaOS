import type {
  Championship,
  ChampionshipFormat,
  Match,
  SportPreset,
} from '../types/arena';
import type { MonogramStyle, Player } from '../types/player';
import heroTableImg from '../assets/images/hero_table_tennis_arena_1797425598717.jpg';
import athlete01Img from '../assets/images/athlete_editorial_01_1797425596540.jpg';
import athlete02Img from '../assets/images/athlete_editorial_02_1797425598754.jpg';
import broadcastStageImg from '../assets/images/arena_broadcast_stage_1797425600448.jpg';

export const ARENA_ASSETS = {
  heroTable: heroTableImg,
  athlete01: athlete01Img,
  athlete02: athlete02Img,
  broadcastStage: broadcastStageImg,
} as const;

export const SPORT_PRESETS: SportPreset[] = [
  {
    id: 'table-tennis',
    name: 'Tênis de Mesa',
    slug: 'tenis-de-mesa',
    icon: 'table-tennis',
    isActive: true,
    description:
      'Regras oficiais ITTF com controle automático de saque, vai a 2, troca de lado no set decisivo e placar em tempo real.',
    ui: {
      unitLabel: 'PONTOS',
      unitSingular: 'PONTO',
      unitShort: 'pts',
      periodLabel: 'SET',
      periodPlural: 'SETS',
      hasServeIndicator: true,
      serveActiveLabel: 'NO SAQUE',
      serveIdleLabel: 'RECEBENDO',
      supportsSideSwap: true,
      manualMatchFinish: false,
      venueUnitLabel: 'Mesa',
      venueUnitPlural: 'Mesas',
    },
    defaultRules: {
      pointsPerSet: 11,
      bestOfSets: 5,
      winByTwo: true,
      servesPerTurn: 2,
      deuceServesPerTurn: 1,
      switchSidesOnDecidingSetAt: 5,
    },
    rulePresets: [
      {
        id: 'ittf-official',
        label: 'ITTF Oficial (MD5)',
        subtitle: '11 pts · Vai a 2 · Saque a cada 2 · Troca no 5º pt',
        rules: {
          pointsPerSet: 11,
          bestOfSets: 5,
          winByTwo: true,
          servesPerTurn: 2,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 5,
        },
      },
      {
        id: 'ittf-finals-md7',
        label: 'ITTF Finais (MD7)',
        subtitle: '11 pts · Melhor de 7 · Saque 2/1 no 10–10',
        rules: {
          pointsPerSet: 11,
          bestOfSets: 7,
          winByTwo: true,
          servesPerTurn: 2,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 5,
        },
      },
      {
        id: 'fast-md3',
        label: 'Rápido (MD3)',
        subtitle: '11 pts · Melhor de 3 · Ritmo ágil para eliminatórias',
        rules: {
          pointsPerSet: 11,
          bestOfSets: 3,
          winByTwo: true,
          servesPerTurn: 2,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 5,
        },
      },
      {
        id: 'classic-21',
        label: 'Clássico (21 pts)',
        subtitle: '21 pts · Melhor de 3 · Saque a cada 5 pontos',
        rules: {
          pointsPerSet: 21,
          bestOfSets: 3,
          winByTwo: true,
          servesPerTurn: 5,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 10,
        },
      },
    ],
  },
  {
    id: 'billiards',
    name: 'Sinuca / Bilhar',
    slug: 'sinuca',
    icon: 'billiards',
    isActive: true,
    comingSoon: false,
    description:
      'Disputa por Frames (MD3, MD5 ou MD7) com vitória direta por frame ou pontuação corrida e alternância automática da tacada inicial.',
    ui: {
      unitLabel: 'FRAMES',
      unitSingular: 'FRAME',
      unitShort: 'frames',
      periodLabel: 'FRAME',
      periodPlural: 'FRAMES',
      hasServeIndicator: true,
      serveActiveLabel: 'NA TACADA',
      serveIdleLabel: 'AGUARDANDO',
      supportsSideSwap: false,
      manualMatchFinish: false,
      venueUnitLabel: 'Mesa',
      venueUnitPlural: 'Mesas',
    },
    defaultRules: {
      pointsPerSet: 1,
      bestOfSets: 5,
      winByTwo: false,
      servesPerTurn: 1,
      deuceServesPerTurn: 1,
      switchSidesOnDecidingSetAt: 0,
    },
    rulePresets: [
      {
        id: 'snooker-direct-md5',
        label: 'Direto por Frame (MD5)',
        subtitle: 'Vitória direta por frame (+1 Frame) · Quem fizer 3 vence',
        rules: {
          pointsPerSet: 1,
          bestOfSets: 5,
          winByTwo: false,
          servesPerTurn: 1,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 0,
        },
      },
      {
        id: 'snooker-direct-md3',
        label: 'Rápido por Frame (MD3)',
        subtitle: 'Melhor de 3 frames · Alternância automática da tacada inicial',
        rules: {
          pointsPerSet: 1,
          bestOfSets: 3,
          winByTwo: false,
          servesPerTurn: 1,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 0,
        },
      },
      {
        id: 'snooker-direct-md7',
        label: 'Finais por Frame (MD7)',
        subtitle: 'Melhor de 7 frames · Formato de grande decisão',
        rules: {
          pointsPerSet: 1,
          bestOfSets: 7,
          winByTwo: false,
          servesPerTurn: 1,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 0,
        },
      },
      {
        id: 'snooker-points-md5',
        label: 'Pontos no Frame (50 pts · MD5)',
        subtitle: 'Contagem de pontos por frame até 50 · Melhor de 5 frames',
        rules: {
          pointsPerSet: 50,
          bestOfSets: 5,
          winByTwo: false,
          servesPerTurn: 1,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 0,
        },
      },
    ],
  },
  {
    id: 'ea-fc',
    name: 'EA FC / FIFA',
    slug: 'ea-fc',
    icon: 'ea-fc',
    isActive: true,
    comingSoon: false,
    description:
      'Futebol Virtual com placar em Gols, encerramento manual com suporte a Prorrogação/Pênaltis e conquistas de Goleada e Baliza Zero.',
    ui: {
      unitLabel: 'GOLS',
      unitSingular: 'GOL',
      unitShort: 'gols',
      periodLabel: 'TEMPO',
      periodPlural: 'TEMPOS',
      hasServeIndicator: false,
      serveActiveLabel: '',
      serveIdleLabel: '',
      supportsSideSwap: false,
      manualMatchFinish: true,
      venueUnitLabel: 'Console',
      venueUnitPlural: 'Consoles',
    },
    defaultRules: {
      pointsPerSet: 99,
      bestOfSets: 1,
      winByTwo: false,
      servesPerTurn: 1,
      deuceServesPerTurn: 1,
      switchSidesOnDecidingSetAt: 0,
    },
    rulePresets: [
      {
        id: 'eafc-single-match',
        label: 'Partida Única (Gols + Pênaltis)',
        subtitle: 'Placar aberto de gols · Encerramento manual ou decisão nos pênaltis',
        rules: {
          pointsPerSet: 99,
          bestOfSets: 1,
          winByTwo: false,
          servesPerTurn: 1,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 0,
        },
      },
      {
        id: 'eafc-ida-volta',
        label: 'Ida e Volta (MD3 Jogos)',
        subtitle: 'Série de partidas em gols · Encerramento manual por confronto',
        rules: {
          pointsPerSet: 99,
          bestOfSets: 3,
          winByTwo: false,
          servesPerTurn: 1,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 0,
        },
      },
      {
        id: 'eafc-golden-goal',
        label: 'Gol de Ouro (Primeiro a 3)',
        subtitle: 'Modo relâmpago · Quem marcar 3 gols primeiro fecha a partida',
        rules: {
          pointsPerSet: 3,
          bestOfSets: 1,
          winByTwo: false,
          servesPerTurn: 1,
          deuceServesPerTurn: 1,
          switchSidesOnDecidingSetAt: 0,
        },
      },
    ],
  },
  {
    id: 'beach-tennis',
    name: 'Beach Tennis',
    slug: 'beach-tennis',
    icon: 'beach-tennis',
    isActive: false,
    comingSoon: true,
    description: 'Módulo futuro para games sem vantagem, super tie-break e duplas.',
    ui: {
      unitLabel: 'GAMES',
      unitSingular: 'GAME',
      unitShort: 'games',
      periodLabel: 'SET',
      periodPlural: 'SETS',
      hasServeIndicator: true,
      serveActiveLabel: 'NO SAQUE',
      serveIdleLabel: 'RECEBENDO',
      supportsSideSwap: true,
      venueUnitLabel: 'Quadra',
      venueUnitPlural: 'Quadras',
    },
    defaultRules: {
      pointsPerSet: 6,
      bestOfSets: 3,
      winByTwo: true,
      servesPerTurn: 1,
      deuceServesPerTurn: 1,
      switchSidesOnDecidingSetAt: 0,
    },
    rulePresets: [],
  },
  {
    id: 'chess',
    name: 'Xadrez Blitz',
    slug: 'xadrez',
    icon: 'chess',
    isActive: false,
    comingSoon: true,
    description: 'Módulo futuro para sistema suíço, tie-break Buchholz e relógio.',
    ui: {
      unitLabel: 'PONTOS',
      unitSingular: 'PONTO',
      unitShort: 'pts',
      periodLabel: 'RODADA',
      periodPlural: 'RODADAS',
      hasServeIndicator: false,
      serveActiveLabel: '',
      serveIdleLabel: '',
      supportsSideSwap: false,
      venueUnitLabel: 'Tabuleiro',
      venueUnitPlural: 'Tabuleiros',
    },
    defaultRules: {
      pointsPerSet: 1,
      bestOfSets: 3,
      winByTwo: false,
      servesPerTurn: 1,
      deuceServesPerTurn: 1,
      switchSidesOnDecidingSetAt: 0,
    },
    rulePresets: [],
  },
  {
    id: 'padel',
    name: 'Padel',
    slug: 'padel',
    icon: 'padel',
    isActive: false,
    comingSoon: true,
    description: 'Módulo futuro para ponto de ouro, tie-break em 7 e ranking de duplas.',
    ui: {
      unitLabel: 'GAMES',
      unitSingular: 'GAME',
      unitShort: 'games',
      periodLabel: 'SET',
      periodPlural: 'SETS',
      hasServeIndicator: true,
      serveActiveLabel: 'NO SAQUE',
      serveIdleLabel: 'RECEBENDO',
      supportsSideSwap: true,
      venueUnitLabel: 'Quadra',
      venueUnitPlural: 'Quadras',
    },
    defaultRules: {
      pointsPerSet: 6,
      bestOfSets: 3,
      winByTwo: true,
      servesPerTurn: 1,
      deuceServesPerTurn: 1,
      switchSidesOnDecidingSetAt: 0,
    },
    rulePresets: [],
  },
];

export function getSportPreset(sportId: string): SportPreset {
  return SPORT_PRESETS.find((s) => s.id === sportId) ?? SPORT_PRESETS[0];
}

export function getRulesSummaryLabel(sportId: string, rules: Championship['rulesConfig']): string {
  if (sportId === 'billiards') {
    return rules.pointsPerSet === 1
      ? `MD${rules.bestOfSets} Frames · Direto`
      : `MD${rules.bestOfSets} Frames · ${rules.pointsPerSet} pts`;
  }
  if (sportId === 'ea-fc') {
    return rules.pointsPerSet >= 50
      ? rules.bestOfSets === 1
        ? 'Partida Única · Gols'
        : `Série MD${rules.bestOfSets} · Gols`
      : `Gol de Ouro · ${rules.pointsPerSet} gols`;
  }
  return `MD${rules.bestOfSets} · ${rules.pointsPerSet} pts`;
}

export const FORMAT_OPTIONS: {
  id: ChampionshipFormat;
  label: string;
  description: string;
}[] = [
  {
    id: 'knockout',
    label: 'Mata-Mata Direto',
    description: 'Chave eliminatória com cabeças de chave e avanço imediato.',
  },
  {
    id: 'groups_knockout',
    label: 'Grupos + Mata-Mata',
    description: 'Fase classificatória em grupos seguida de mata-mata eliminatório.',
  },
  {
    id: 'round_robin',
    label: 'Pontos Corridos',
    description: 'Todos contra todos com classificação por vitórias e saldo de sets.',
  },
];

export function getFormatLabel(format: ChampionshipFormat): string {
  if (format === 'quick_match') return 'Partida Rápida (X1)';
  return FORMAT_OPTIONS.find((f) => f.id === format)?.label ?? format;
}

export const QA_DEMO_SLUG = 'demo-qa-stress';

export const QA_STRESS_CHAMPIONSHIP: Championship = {
  id: 'demo-qa-stress-id',
  ownerId: 'demo-organizer',
  slug: QA_DEMO_SLUG,
  name: 'Copa Metropolitana de Tênis de Mesa — Edição Aberta 2026',
  sportId: 'table-tennis',
  presetId: 'ittf-official',
  rulesConfig: {
    pointsPerSet: 11,
    bestOfSets: 5,
    winByTwo: true,
    servesPerTurn: 2,
    deuceServesPerTurn: 1,
    switchSidesOnDecidingSetAt: 5,
  },
  format: 'knockout',
  tablesCount: 4,
  status: 'live',
  featuredMatchId: 'qa-q1',
  isPublic: true,
  isDemo: true,
};

const nowIso = '2026-12-16T12:00:00.000Z';

export const QA_STRESS_PLAYERS: Player[] = [
  {
    id: 'qa-p1',
    ownerId: 'demo-organizer',
    name: 'Maximiliano Constantino Albuquerque-Neto',
    nickname: 'O Relâmpago Supersônico da Mesa Central',
    photoDataUrl: ARENA_ASSETS.athlete01,
    clubOrTeam: 'Associação Atlética Desportiva Metropolitana Sul',
    seed: 1,
    monogramStyle: 'vermilion',
    stats: {
      wins: 13,
      losses: 1,
      setsWon: 40,
      setsLost: 9,
      pointsFor: 512,
      pointsAgainst: 368,
      currentStreak: 7,
      bestStreak: 9,
    },
    unlockedAchievements: [
      { achievementId: 'muralha', unlockedAt: nowIso },
      { achievementId: 'fenix', unlockedAt: nowIso },
      { achievementId: 'sequencia_letal', unlockedAt: nowIso },
      { achievementId: 'sobrevivente_deuce', unlockedAt: nowIso },
      { achievementId: 'rei_da_mesa', unlockedAt: nowIso },
    ],
  },
  {
    id: 'qa-p2',
    ownerId: 'demo-organizer',
    name: 'Valentina Beatriz Vasconcelos-Figueiredo',
    nickname: 'Muralha de Carbono Inquebrável',
    photoDataUrl: ARENA_ASSETS.athlete02,
    clubOrTeam: 'Clube Editorial de Alta Performance Paulistano',
    seed: 2,
    monogramStyle: 'bronze',
    stats: {
      wins: 12,
      losses: 2,
      setsWon: 38,
      setsLost: 11,
      pointsFor: 496,
      pointsAgainst: 374,
      currentStreak: 5,
      bestStreak: 6,
    },
    unlockedAchievements: [
      { achievementId: 'imbativel', unlockedAt: nowIso },
      { achievementId: 'sobrevivente_deuce', unlockedAt: nowIso },
      { achievementId: 'sequencia_letal', unlockedAt: nowIso },
    ],
  },
  ...Array.from({ length: 14 }, (_, idx): Player => {
    const seed = idx + 3;
    const names = [
      'Bernardo Henrique Montalvão-Cavalcanti',
      'Helena Cristiane Bittencourt-Sampaio',
      'Joaquim Sebastião Ferraz-Guimarães',
      'Catarina Luísa Mascarenhas-Pacheco',
      'Eduardo Matheus Nogueira-Rezende',
      'Rafaela Vitória Alcântara-Menezes',
      'Thiago Leonardo Paiva-Borges',
      'Mariana Estela Queiroz-Lacerda',
      'Gabriel Otávio Drummond-Peixoto',
      'Isabela Sofia Bragança-Tavares',
      'Lucas Alexandre Mendonça-Barros',
      'Camila Fernanda Silveira-Couto',
      'Rafael Domingos Teixeira-Fontes',
      'Beatriz Antônia Amaral-Câmara',
    ];
    const styles: MonogramStyle[] = ['vermilion', 'bronze', 'alabaster', 'crimson'];
    // Alternate between photo portraits and editorial typographic monograms (empty photoDataUrl) for QA validation
    const hasPhoto = idx % 3 !== 0;
    const photoDataUrl = hasPhoto
      ? seed % 2 === 0
        ? ARENA_ASSETS.athlete02
        : ARENA_ASSETS.athlete01
      : '';
    const achievements =
      idx % 4 === 0
        ? [
            { achievementId: 'muralha', unlockedAt: nowIso },
            { achievementId: 'sequencia_letal', unlockedAt: nowIso },
          ]
        : idx % 3 === 0
          ? [{ achievementId: 'fenix', unlockedAt: nowIso }]
          : idx % 2 === 0
            ? [{ achievementId: 'sobrevivente_deuce', unlockedAt: nowIso }]
            : [];

    const wins = 4 + (idx % 6);
    const losses = 2 + (idx % 4);

    return {
      id: `qa-p${seed}`,
      ownerId: 'demo-organizer',
      name: names[idx],
      nickname:
        idx === 0
          ? 'Especialista em Backhand Cortado de Longa Distância'
          : `Topspin Editorial #${seed}`,
      photoDataUrl,
      clubOrTeam:
        idx % 2 === 0
          ? 'Academia Arena Norte de Alta Performance'
          : 'Instituto Mesa de Elite',
      seed,
      monogramStyle: styles[idx % styles.length],
      stats: {
        wins,
        losses,
        setsWon: wins * 3 + 2,
        setsLost: losses * 2 + 3,
        pointsFor: 240 + idx * 14,
        pointsAgainst: 215 + idx * 11,
        currentStreak: idx % 4,
        bestStreak: Math.max(2, idx % 5),
      },
      unlockedAchievements: achievements,
    };
  }),
];

export function createInitialQaStressMatches(): Match[] {
  const cid = QA_STRESS_CHAMPIONSHIP.id;
  const oid = QA_STRESS_CHAMPIONSHIP.ownerId;

  const mkFinishedR1 = (
    id: string,
    matchNumber: number,
    tableNumber: number,
    playerAId: string,
    playerBId: string,
    winnerId: string,
    setsHistory: { setNumber: number; scoreA: number; scoreB: number; winner: 'A' | 'B' }[],
    nextMatchId: string,
    nextMatchSlot: 'A' | 'B'
  ): Match => {
    const setsWonA = setsHistory.filter((s) => s.winner === 'A').length;
    const setsWonB = setsHistory.filter((s) => s.winner === 'B').length;
    const last = setsHistory[setsHistory.length - 1];
    return {
      id,
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 1,
      roundLabel: 'Oitavas de Final',
      matchNumber,
      tableNumber,
      playerAId,
      playerBId,
      isBye: false,
      status: 'finished',
      setsHistory,
      currentSetScoreA: last?.scoreA ?? 11,
      currentSetScoreB: last?.scoreB ?? 7,
      setsWonA,
      setsWonB,
      initialServer: 'A',
      currentServer: 'B',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId,
      nextMatchId,
      nextMatchSlot,
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    };
  };

  return [
    // ROUND 1 — OITAVAS DE FINAL (8 matches finished, winners advanced to Quartas)
    mkFinishedR1(
      'qa-r1-1',
      1,
      1,
      'qa-p1',
      'qa-p16',
      'qa-p1',
      [
        { setNumber: 1, scoreA: 11, scoreB: 5, winner: 'A' },
        { setNumber: 2, scoreA: 11, scoreB: 7, winner: 'A' },
        { setNumber: 3, scoreA: 11, scoreB: 4, winner: 'A' },
      ],
      'qa-q1',
      'A'
    ),
    mkFinishedR1(
      'qa-r1-2',
      2,
      2,
      'qa-p8',
      'qa-p9',
      'qa-p8',
      [
        { setNumber: 1, scoreA: 11, scoreB: 9, winner: 'A' },
        { setNumber: 2, scoreA: 8, scoreB: 11, winner: 'B' },
        { setNumber: 3, scoreA: 11, scoreB: 7, winner: 'A' },
        { setNumber: 4, scoreA: 12, scoreB: 10, winner: 'A' },
      ],
      'qa-q1',
      'B'
    ),
    mkFinishedR1(
      'qa-r1-3',
      3,
      3,
      'qa-p4',
      'qa-p13',
      'qa-p4',
      [
        { setNumber: 1, scoreA: 11, scoreB: 6, winner: 'A' },
        { setNumber: 2, scoreA: 11, scoreB: 8, winner: 'A' },
        { setNumber: 3, scoreA: 11, scoreB: 9, winner: 'A' },
      ],
      'qa-q2',
      'A'
    ),
    mkFinishedR1(
      'qa-r1-4',
      4,
      4,
      'qa-p5',
      'qa-p12',
      'qa-p5',
      [
        { setNumber: 1, scoreA: 9, scoreB: 11, winner: 'B' },
        { setNumber: 2, scoreA: 11, scoreB: 6, winner: 'A' },
        { setNumber: 3, scoreA: 11, scoreB: 8, winner: 'A' },
        { setNumber: 4, scoreA: 11, scoreB: 7, winner: 'A' },
      ],
      'qa-q2',
      'B'
    ),
    mkFinishedR1(
      'qa-r1-5',
      5,
      1,
      'qa-p2',
      'qa-p15',
      'qa-p2',
      [
        { setNumber: 1, scoreA: 11, scoreB: 3, winner: 'A' },
        { setNumber: 2, scoreA: 11, scoreB: 6, winner: 'A' },
        { setNumber: 3, scoreA: 11, scoreB: 5, winner: 'A' },
      ],
      'qa-q3',
      'A'
    ),
    mkFinishedR1(
      'qa-r1-6',
      6,
      2,
      'qa-p7',
      'qa-p10',
      'qa-p7',
      [
        { setNumber: 1, scoreA: 11, scoreB: 8, winner: 'A' },
        { setNumber: 2, scoreA: 11, scoreB: 9, winner: 'A' },
        { setNumber: 3, scoreA: 7, scoreB: 11, winner: 'B' },
        { setNumber: 4, scoreA: 11, scoreB: 6, winner: 'A' },
      ],
      'qa-q3',
      'B'
    ),
    mkFinishedR1(
      'qa-r1-7',
      7,
      3,
      'qa-p3',
      'qa-p14',
      'qa-p3',
      [
        { setNumber: 1, scoreA: 11, scoreB: 4, winner: 'A' },
        { setNumber: 2, scoreA: 11, scoreB: 7, winner: 'A' },
        { setNumber: 3, scoreA: 11, scoreB: 8, winner: 'A' },
      ],
      'qa-q4',
      'A'
    ),
    mkFinishedR1(
      'qa-r1-8',
      8,
      4,
      'qa-p6',
      'qa-p11',
      'qa-p6',
      [
        { setNumber: 1, scoreA: 11, scoreB: 9, winner: 'A' },
        { setNumber: 2, scoreA: 11, scoreB: 7, winner: 'A' },
        { setNumber: 3, scoreA: 11, scoreB: 5, winner: 'A' },
      ],
      'qa-q4',
      'B'
    ),

    // ROUND 2 — QUARTAS DE FINAL
    // LIVE MATCH AT 10 × 10 (VAI A 2 / DEUCE) IN DECIDING SET 5 — READY FOR 1-CLICK QA TESTING
    {
      id: 'qa-q1',
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 2,
      roundLabel: 'Quartas de Final',
      matchNumber: 1,
      tableNumber: 1,
      playerAId: 'qa-p1',
      playerBId: 'qa-p8',
      isBye: false,
      status: 'live',
      setsHistory: [
        { setNumber: 1, scoreA: 11, scoreB: 8, winner: 'A' },
        { setNumber: 2, scoreA: 9, scoreB: 11, winner: 'B' },
        { setNumber: 3, scoreA: 14, scoreB: 16, winner: 'B' },
        { setNumber: 4, scoreA: 11, scoreB: 9, winner: 'A' },
      ],
      currentSetScoreA: 10,
      currentSetScoreB: 10,
      setsWonA: 2,
      setsWonB: 2,
      initialServer: 'A',
      currentServer: 'A',
      sidesSwapped: true,
      sideSwapPending: false,
      winnerId: null,
      nextMatchId: 'qa-sf1',
      nextMatchSlot: 'A',
      momentumStreak: { player: 'A', count: 3 },
      savedMatchPointsA: 1,
      savedMatchPointsB: 0,
      eventLog: [
        {
          scoreA: 9,
          scoreB: 9,
          setsWonA: 2,
          setsWonB: 2,
          setsHistory: [
            { setNumber: 1, scoreA: 11, scoreB: 8, winner: 'A' },
            { setNumber: 2, scoreA: 9, scoreB: 11, winner: 'B' },
            { setNumber: 3, scoreA: 14, scoreB: 16, winner: 'B' },
            { setNumber: 4, scoreA: 11, scoreB: 9, winner: 'A' },
          ],
          currentServer: 'B',
          sidesSwapped: true,
          sideSwapPending: false,
          momentumStreak: { player: 'A', count: 2 },
          savedMatchPointsA: 0,
          savedMatchPointsB: 0,
        },
        {
          scoreA: 9,
          scoreB: 10,
          setsWonA: 2,
          setsWonB: 2,
          setsHistory: [
            { setNumber: 1, scoreA: 11, scoreB: 8, winner: 'A' },
            { setNumber: 2, scoreA: 9, scoreB: 11, winner: 'B' },
            { setNumber: 3, scoreA: 14, scoreB: 16, winner: 'B' },
            { setNumber: 4, scoreA: 11, scoreB: 9, winner: 'A' },
          ],
          currentServer: 'B',
          sidesSwapped: true,
          sideSwapPending: false,
          momentumStreak: { player: 'B', count: 1 },
          savedMatchPointsA: 0,
          savedMatchPointsB: 0,
        },
      ],
    },
    {
      id: 'qa-q2',
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 2,
      roundLabel: 'Quartas de Final',
      matchNumber: 2,
      tableNumber: 2,
      playerAId: 'qa-p4',
      playerBId: 'qa-p5',
      isBye: false,
      status: 'pending',
      setsHistory: [],
      currentSetScoreA: 0,
      currentSetScoreB: 0,
      setsWonA: 0,
      setsWonB: 0,
      initialServer: 'A',
      currentServer: 'A',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: null,
      nextMatchId: 'qa-sf1',
      nextMatchSlot: 'B',
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    },
    {
      id: 'qa-q3',
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 2,
      roundLabel: 'Quartas de Final',
      matchNumber: 3,
      tableNumber: 3,
      playerAId: 'qa-p2',
      playerBId: 'qa-p7',
      isBye: false,
      status: 'finished',
      setsHistory: [
        { setNumber: 1, scoreA: 11, scoreB: 6, winner: 'A' },
        { setNumber: 2, scoreA: 8, scoreB: 11, winner: 'B' },
        { setNumber: 3, scoreA: 11, scoreB: 7, winner: 'A' },
        { setNumber: 4, scoreA: 11, scoreB: 4, winner: 'A' },
      ],
      currentSetScoreA: 11,
      currentSetScoreB: 4,
      setsWonA: 3,
      setsWonB: 1,
      initialServer: 'A',
      currentServer: 'B',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: 'qa-p2',
      nextMatchId: 'qa-sf2',
      nextMatchSlot: 'A',
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    },
    {
      id: 'qa-q4',
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 2,
      roundLabel: 'Quartas de Final',
      matchNumber: 4,
      tableNumber: 4,
      playerAId: 'qa-p3',
      playerBId: 'qa-p6',
      isBye: false,
      status: 'pending',
      setsHistory: [],
      currentSetScoreA: 0,
      currentSetScoreB: 0,
      setsWonA: 0,
      setsWonB: 0,
      initialServer: 'A',
      currentServer: 'A',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: null,
      nextMatchId: 'qa-sf2',
      nextMatchSlot: 'B',
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    },

    // ROUND 3 — SEMIFINAIS
    {
      id: 'qa-sf1',
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 3,
      roundLabel: 'Semifinal',
      matchNumber: 1,
      tableNumber: 1,
      playerAId: null,
      playerBId: null,
      isBye: false,
      status: 'pending',
      setsHistory: [],
      currentSetScoreA: 0,
      currentSetScoreB: 0,
      setsWonA: 0,
      setsWonB: 0,
      initialServer: 'A',
      currentServer: 'A',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: null,
      nextMatchId: 'qa-final',
      nextMatchSlot: 'A',
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    },
    {
      id: 'qa-sf2',
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 3,
      roundLabel: 'Semifinal',
      matchNumber: 2,
      tableNumber: 2,
      playerAId: 'qa-p2',
      playerBId: null,
      isBye: false,
      status: 'pending',
      setsHistory: [],
      currentSetScoreA: 0,
      currentSetScoreB: 0,
      setsWonA: 0,
      setsWonB: 0,
      initialServer: 'A',
      currentServer: 'A',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: null,
      nextMatchId: 'qa-final',
      nextMatchSlot: 'B',
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    },

    // ROUND 4 — FINAL
    {
      id: 'qa-final',
      ownerId: oid,
      championshipId: cid,
      stage: 'knockout',
      groupName: null,
      round: 4,
      roundLabel: 'Final',
      matchNumber: 1,
      tableNumber: 1,
      playerAId: null,
      playerBId: null,
      isBye: false,
      status: 'pending',
      setsHistory: [],
      currentSetScoreA: 0,
      currentSetScoreB: 0,
      setsWonA: 0,
      setsWonB: 0,
      initialServer: 'A',
      currentServer: 'A',
      sidesSwapped: false,
      sideSwapPending: false,
      winnerId: null,
      nextMatchId: null,
      nextMatchSlot: null,
      momentumStreak: { player: null, count: 0 },
      savedMatchPointsA: 0,
      savedMatchPointsB: 0,
      eventLog: [],
    },
  ];
}

export const QA_STRESS_MATCHES: Match[] = createInitialQaStressMatches();
