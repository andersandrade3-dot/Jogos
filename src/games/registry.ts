import type { Action, GameFactory } from '../engine/types';

export interface TouchButton {
  action: Action;
  label: string;
}

export interface TouchLayout {
  /** Direcional: 'full' (4 direções), 'horizontal', 'vertical' ou 'none'. */
  dpad: 'full' | 'horizontal' | 'vertical' | 'none';
  buttons: TouchButton[];
  /** Dica exibida acima dos controles de toque. */
  hint?: string;
}

export interface GameOption {
  id: string;
  label: string;
  choices: { value: string; label: string }[];
}

export interface GameMeta {
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  instructions: string[];
  controls: { keys: string; action: string }[];
  /** Cor neon temática (hex). */
  color: string;
  /** Resolução lógica do canvas. */
  width: number;
  height: number;
  touch: TouchLayout;
  options?: GameOption[];
  /** Ícone pixel art: linhas de caracteres + paleta. */
  icon: { rows: string[]; palette: Record<string, string> };
  load: () => Promise<{ default: GameFactory }>;
}

export const GAMES: GameMeta[] = [
  {
    slug: 'tetris',
    name: 'TETRIS',
    subtitle: 'Encaixe de blocos',
    description: 'Encaixe as peças, complete linhas e sobreviva à velocidade crescente.',
    instructions: [
      'Complete linhas horizontais para eliminá-las.',
      'Cada 10 linhas sobe uma fase: queda mais rápida e linhas de lixo surgindo.',
      'Conclua a fase 10 (100 linhas) para zerar o jogo.',
      'O jogo acaba quando as peças alcançam o topo.',
    ],
    controls: [
      { keys: '← →', action: 'Mover' },
      { keys: '↑ / X', action: 'Girar (horário)' },
      { keys: 'Z', action: 'Girar (anti-horário)' },
      { keys: '↓', action: 'Queda suave' },
      { keys: 'Espaço', action: 'Queda rápida' },
    ],
    color: '#b14cff',
    width: 300,
    height: 400,
    touch: {
      dpad: 'full',
      buttons: [
        { action: 'b', label: 'GIRAR' },
        { action: 'a', label: 'CAIR' },
      ],
      hint: '↑ também gira a peça',
    },
    icon: {
      rows: [
        '................',
        '..PPPPPP........',
        '..PPPPPP........',
        '....PP..........',
        '....PP....YYYY..',
        '..........YYYY..',
        'GG........YYYY..',
        'GG..BBBB..YYYY..',
        'GGGGBBBBRRRRRR..',
        'GGGGBBBBRRRRRR..',
        'GGGGBBBBRR..RR..',
        '................',
      ],
      palette: { P: '#b14cff', Y: '#ffe600', G: '#39ff14', B: '#00e5ff', R: '#ff2e63' },
    },
    load: () => import('./tetris'),
  },
  {
    slug: 'invaders',
    name: 'SPACE INVADERS',
    subtitle: 'Combate espacial',
    description: 'Defenda a Terra das ondas alienígenas e enfrente chefes gigantes.',
    instructions: [
      'Destrua todos os invasores para avançar de fase.',
      'Use as barreiras como proteção – elas se desgastam!',
      'A cada 3 fases surge uma nave-chefe com padrões de ataque próprios.',
      'Conclua a fase 10 para salvar o planeta.',
    ],
    controls: [
      { keys: '← → / A D', action: 'Mover a nave' },
      { keys: 'Espaço', action: 'Atirar' },
    ],
    color: '#39ff14',
    width: 400,
    height: 440,
    touch: { dpad: 'horizontal', buttons: [{ action: 'a', label: 'FOGO' }] },
    icon: {
      rows: [
        '................',
        '...G........G...',
        '....G......G....',
        '...GGGGGGGGGG...',
        '..GGG.GGGG.GGG..',
        '.GGGGGGGGGGGGGG.',
        '.G.GGGGGGGGGG.G.',
        '.G.G........G.G.',
        '....GG....GG....',
        '................',
        '.......BB.......',
        '......BBBB......',
      ],
      palette: { G: '#39ff14', B: '#00e5ff' },
    },
    load: () => import('./invaders'),
  },
  {
    slug: 'breakout',
    name: 'BREAKOUT',
    subtitle: 'Quebra-blocos',
    description: 'Rebata a bola, destrua os blocos e colete power-ups.',
    instructions: [
      'Não deixe a bola cair abaixo da plataforma.',
      'Blocos mais escuros precisam de vários golpes; blocos cinza são indestrutíveis.',
      'Blocos piscando soltam power-ups: plataforma larga, multibola, lenta, rápida e vida.',
      'Destrua todos os blocos de cada fase. São 10 fases.',
    ],
    controls: [
      { keys: 'Mouse / Toque', action: 'Mover a plataforma' },
      { keys: '← →', action: 'Mover a plataforma' },
      { keys: 'Espaço / Clique', action: 'Lançar a bola' },
    ],
    color: '#00e5ff',
    width: 400,
    height: 480,
    touch: { dpad: 'horizontal', buttons: [{ action: 'a', label: 'LANÇAR' }], hint: 'Arraste no jogo para mover' },
    icon: {
      rows: [
        'RRRR.YYYY.GGGG..',
        'RRRR.YYYY.GGGG..',
        '................',
        'BBBB.PPPP.RRRR..',
        'BBBB.PPPP.RRRR..',
        '................',
        '................',
        '.......WW.......',
        '.......WW.......',
        '................',
        '.....BBBBBB.....',
        '.....BBBBBB.....',
      ],
      palette: { R: '#ff2e63', Y: '#ffe600', G: '#39ff14', B: '#00e5ff', P: '#b14cff', W: '#f4f4ff' },
    },
    load: () => import('./breakout'),
  },
  {
    slug: 'snake',
    name: 'SNAKE',
    subtitle: 'Cobrinha',
    description: 'Coma, cresça e desvie dos obstáculos em cenários cada vez mais apertados.',
    instructions: [
      'Coma a quantidade indicada de frutas para concluir a fase.',
      'Não bata nas paredes, nos obstáculos ou no próprio corpo.',
      'Frutas douradas valem mais, mas desaparecem rápido.',
      'Cada fase traz um novo cenário com mais obstáculos. São 10 fases.',
    ],
    controls: [
      { keys: '↑ ↓ ← → / WASD', action: 'Mudar direção' },
      { keys: 'Deslizar', action: 'Mudar direção (toque)' },
    ],
    color: '#39ff14',
    width: 480,
    height: 352,
    touch: { dpad: 'full', buttons: [], hint: 'Você também pode deslizar sobre o jogo' },
    icon: {
      rows: [
        '................',
        '..........RR....',
        '.........RRRR...',
        '..........RR....',
        '................',
        '..GGGGGGGG......',
        '..G......G......',
        '..G..GGGGG......',
        '..G..G..........',
        '..GGGG..........',
        '................',
        '................',
      ],
      palette: { G: '#39ff14', R: '#ff2e63' },
    },
    load: () => import('./snake'),
  },
  {
    slug: 'racing',
    name: 'RETRO RACING',
    subtitle: 'Corrida arcade',
    description: 'Acelere, ultrapasse rivais e gerencie o combustível na estrada.',
    instructions: [
      'Percorra a distância de cada fase antes de acabar o combustível.',
      'Colete galões de combustível (F) na pista.',
      'Ultrapassar rivais rende pontos extras; batidas custam uma vida.',
      'Fases mais altas têm curvas fechadas, manchas de óleo e rivais que trocam de faixa.',
    ],
    controls: [
      { keys: '← → / A D', action: 'Virar' },
      { keys: '↑ / W', action: 'Acelerar' },
      { keys: '↓ / S', action: 'Frear' },
    ],
    color: '#ff2e63',
    width: 320,
    height: 480,
    touch: { dpad: 'full', buttons: [], hint: '↑ acelera, ↓ freia' },
    icon: {
      rows: [
        'W..............W',
        'W.....RRRR.....W',
        'W....RRRRRR....W',
        'W....RBBBBR....W',
        'W...KRRRRRRK...W',
        'W...KRRRRRRK...W',
        'W....RRRRRR....W',
        'W...KRRRRRRK...W',
        'W...KRRRRRRK...W',
        'W....RRRRRR....W',
        'W......YY......W',
        'W..............W',
      ],
      palette: { W: '#f4f4ff', R: '#ff2e63', B: '#00e5ff', K: '#3a3660', Y: '#ffe600' },
    },
    load: () => import('./racing'),
  },
  {
    slug: 'pacman',
    name: 'PAC-MAN',
    subtitle: 'Labirinto',
    description: 'Coma todas as pastilhas e fuja dos fantasmas no labirinto.',
    instructions: [
      'Coma todas as pastilhas do labirinto para avançar.',
      'Pastilhas grandes deixam os fantasmas vulneráveis por alguns segundos.',
      'Fantasmas ficam mais rápidos e inteligentes a cada fase.',
      'São 10 fases com labirintos diferentes.',
    ],
    controls: [
      { keys: '↑ ↓ ← → / WASD', action: 'Mover' },
      { keys: 'Deslizar', action: 'Mover (toque)' },
    ],
    color: '#ffe600',
    width: 336,
    height: 372,
    touch: { dpad: 'full', buttons: [], hint: 'Você também pode deslizar sobre o jogo' },
    icon: {
      rows: [
        '................',
        '....YYYY........',
        '..YYYYYYYY......',
        '.YYYYYYY........',
        '.YYYYY.....W.W..',
        '.YYYY...........',
        '.YYYYY.....RRR..',
        '.YYYYYYY..RRRRR.',
        '..YYYYYYYYRWRWR.',
        '....YYYY..RRRRR.',
        '..........R.R.R.',
        '................',
      ],
      palette: { Y: '#ffe600', W: '#f4f4ff', R: '#ff2e63' },
    },
    load: () => import('./pacman'),
  },
  {
    slug: 'pong',
    name: 'PONG',
    subtitle: 'Tênis eletrônico',
    description: 'O clássico duelo de raquetes: contra a CPU ou contra um amigo.',
    instructions: [
      'Rebata a bola e marque pontos quando o adversário errar.',
      '1 jogador: vença 10 partidas contra uma CPU cada vez mais habilidosa.',
      'Cada partida vai até 5 pontos; perder uma partida encerra o jogo.',
      '2 jogadores: partida única até 7 pontos (não conta para o ranking).',
    ],
    controls: [
      { keys: 'W / S', action: 'Jogador 1' },
      { keys: '↑ / ↓', action: 'Jogador 2 (ou J1 no modo solo)' },
      { keys: 'Toque', action: 'Arraste em sua metade da tela' },
    ],
    color: '#f4f4ff',
    width: 480,
    height: 320,
    touch: { dpad: 'vertical', buttons: [], hint: 'Arraste o dedo em sua metade da tela' },
    options: [
      {
        id: 'mode',
        label: 'MODO',
        choices: [
          { value: '1p', label: '1 JOGADOR' },
          { value: '2p', label: '2 JOGADORES' },
        ],
      },
    ],
    icon: {
      rows: [
        '................',
        '.W..............',
        '.W.......W......',
        '.W.......W....W.',
        '.W............W.',
        '.........W....W.',
        '......WW......W.',
        '......WW.W......',
        '................',
        '.........W......',
        '.........W......',
        '................',
      ],
      palette: { W: '#f4f4ff' },
    },
    load: () => import('./pong'),
  },
  {
    slug: 'frogger',
    name: 'FROGGER',
    subtitle: 'Travessia',
    description: 'Atravesse a avenida e o rio para levar os sapos até suas tocas.',
    instructions: [
      'Leve 5 sapos até as tocas no topo da tela para concluir a fase.',
      'Desvie dos veículos e use troncos e tartarugas para cruzar o rio.',
      'Cair na água, ser atropelado ou esgotar o tempo custa uma vida.',
      'Fases mais altas: tráfego mais rápido, tartarugas que mergulham e crocodilos.',
    ],
    controls: [
      { keys: '↑ ↓ ← →', action: 'Pular' },
      { keys: 'Deslizar', action: 'Pular (toque)' },
    ],
    color: '#39ff14',
    width: 416,
    height: 448,
    touch: { dpad: 'full', buttons: [], hint: 'Você também pode deslizar sobre o jogo' },
    icon: {
      rows: [
        'BBBBBBBBBBBBBBBB',
        'BBOOOOOOBBBBBBBB',
        'BBBBBBBBBOOOOOBB',
        '................',
        '.....G....G.....',
        '......GGGG......',
        '.....GYGGYG.....',
        '......GGGG......',
        '.....G....G.....',
        '................',
        'KKKRRRKKKKKKYYKK',
        'KKKRRRKKKKKKYYKK',
      ],
      palette: { B: '#0a3a8a', O: '#8b5a2b', G: '#39ff14', Y: '#ffe600', K: '#222033', R: '#ff2e63' },
    },
    load: () => import('./frogger'),
  },
];

export const GAMES_BY_SLUG: Record<string, GameMeta> = Object.fromEntries(GAMES.map((g) => [g.slug, g]));
