/* ==========================================================================
 * PAC-MAN – Labirinto arcade neon com 5 mapas validados e 10 fases.
 * Pontuação: pastilha = 10 | poder = 50 | fantasmas = 200/400/800/1600 | fruta = 100–1000.
 * ========================================================================== */
import type { Action, GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import { COLORS, Particles, clear, drawSprite, drawText } from '../engine/draw';

const COLS = 28;
const ROWS = 31;
const CELL = 12; // 28 * 12 = 336, 31 * 12 = 372

type Tile = '#' | '.' | 'o' | ' ' | '-';
type DirKey = 'up' | 'down' | 'left' | 'right' | 'none';
type GhostName = 'blinky' | 'pinky' | 'inky' | 'clyde';
type GhostState = 'house' | 'exiting' | 'active' | 'entering' | 'eyes';
type GamePhase = 'ready' | 'play' | 'dead' | 'levelDone' | 'over';

interface Vec {
  x: number;
  y: number;
}

interface MazeDef {
  name: string;
  accent: string;
  rows: readonly string[];
}

interface Ghost {
  id: GhostName;
  color: string;
  x: number;
  y: number;
  dir: Vec;
  state: GhostState;
  frightened: boolean;
  homeX: number;
  homeY: number;
  scatter: Vec;
  releaseTimer: number;
  pelletQuota: number;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  color: string;
  ttl: number;
  max: number;
}

interface FruitDef {
  name: string;
  points: number;
  rows: readonly string[];
  palette: Record<string, string>;
}

const DIRS: Record<Exclude<DirKey, 'none'>, Vec> = {
  up: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  down: { x: 0, y: 1 },
  right: { x: 1, y: 0 },
};

// Ordem clássica de desempate dos fantasmas no arcade
const GHOST_DIR_ORDER: readonly Vec[] = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];
const DIR_NONE: Vec = { x: 0, y: 0 };

const PAC_SPAWN = { x: 13.5, y: 23 };
const FRUIT_SPAWN = { x: 13.5, y: 17 };
const DOOR_ROW = 12;
const DOOR_EXIT = { x: 13.5, y: 11 };
const HOUSE_CENTER = { x: 13.5, y: 14 };

/** 5 labirintos distintos 28×31 ('#' parede, '.' pastilha, 'o' poder, ' ' vazio, '-' porta). */
const MAZES: readonly MazeDef[] = [
  {
    name: 'CLÁSSICO',
    accent: '#00e5ff',
    rows: [
      '############################',
      '#............##............#',
      '#.####.#####.##.#####.####.#',
      '#o####.#####.##.#####.####o#',
      '#.####.#####.##.#####.####.#',
      '#..........................#',
      '#.####.##.########.##.####.#',
      '#.####.##.########.##.####.#',
      '#......##....##....##......#',
      '######.##### ## #####.######',
      '######.##### ## #####.######',
      '######.##          ##.######',
      '######.## ###--### ##.######',
      '######.## #      # ##.######',
      '      .   #      #   .      ',
      '######.## #      # ##.######',
      '######.## ######## ##.######',
      '######.##          ##.######',
      '######.## ######## ##.######',
      '######.## ######## ##.######',
      '#............##............#',
      '#.####.#####.##.#####.####.#',
      '#.####.#####.##.#####.####.#',
      '#o..##.......  .......##..o#',
      '###.##.##.########.##.##.###',
      '###.##.##.########.##.##.###',
      '#......##....##....##......#',
      '#.##########.##.##########.#',
      '#.##########.##.##########.#',
      '#..........................#',
      '############################',
    ],
  },
  {
    name: 'DUPLO TÚNEL',
    accent: '#1e90ff',
    rows: [
      '############################',
      '#......##..........##......#',
      '#.####.##.########.##.####.#',
      '#o####....########....####o#',
      '#.#######.########.#######.#',
      '#..........................#',
      '###.##.#####.##.#####.##.###',
      '###.##.#####.##.#####.##.###',
      ' ......#####.##.#####...... ',
      '###.##.##..........##.##.###',
      '###.##.##.########.##.##.###',
      '###.##.##          ##.##.###',
      '###.##.## ###--### ##.##.###',
      '###.##.## #      # ##.##.###',
      '###....## #      # ##....###',
      '###.##.## #      # ##.##.###',
      '###.##.## ######## ##.##.###',
      '#......##          ##......#',
      '#.####.##.########.##.####.#',
      '#.####.##.########.##.####.#',
      '#............##............#',
      '###.#####.##.##.##.#####.###',
      ' .........##.##.##......... ',
      '###.##.##....  ....##.##.###',
      '###.##.#####.##.#####.##.###',
      '#o..##.#####.##.#####.##..o#',
      '#.####.......##.......####.#',
      '#.##########.##.##########.#',
      '#.##########.##.##########.#',
      '#..........................#',
      '############################',
    ],
  },
  {
    name: 'CIDADELA',
    accent: '#2979ff',
    rows: [
      '############################',
      '#............##............#',
      '#.###.######.##.######.###.#',
      '#o###.######.##.######.###o#',
      '#..........................#',
      '#.###.##.##########.##.###.#',
      '#.###.##.##########.##.###.#',
      '#.....##.....##.....##.....#',
      '#####.######.##.######.#####',
      '#####.###..........###.#####',
      '#####.###.##.##.##.###.#####',
      '#####.###          ###.#####',
      '#####.### ###--### ###.#####',
      '#####.### #      # ###.#####',
      '     .... #      # ....     ',
      '#####.### #      # ###.#####',
      '#####.### ######## ###.#####',
      '#####.###          ###.#####',
      '#####.### ######## ###.#####',
      '#.........########.........#',
      '#.###.###....##....###.###.#',
      '#.###.###.##.##.##.###.###.#',
      '#o....###....##....###....o#',
      '#.#######.##.  .##.#######.#',
      '#.#######.##.##.##.#######.#',
      '#............##............#',
      '#.####.#####.##.#####.####.#',
      '#......##..........##......#',
      '#.####.##.########.##.####.#',
      '#..........................#',
      '############################',
    ],
  },
  {
    name: 'CORREDORES NEON',
    accent: '#00bfff',
    rows: [
      '############################',
      '#o........................o#',
      '#.#####.####.##.####.#####.#',
      '#.#####.####.##.####.#####.#',
      '#.......####....####.......#',
      '###.###.############.###.###',
      '###.###......##......###.###',
      '#.......####.##.####.......#',
      '#.#####.####.##.####.#####.#',
      ' ......              ...... ',
      '#.####.## ######## ##.####.#',
      '#.####.##          ##.####.#',
      '#.####.## ###--### ##.####.#',
      '#......## #      # ##......#',
      '###.##.## #      # ##.##.###',
      '###.##.## #      # ##.##.###',
      '#......## ######## ##......#',
      '#.####.##          ##.####.#',
      '#.####.## ######## ##.####.#',
      '#.####.## ######## ##.####.#',
      ' .........##....##......... ',
      '###.####.###.##.###.####.###',
      '###.####.....##.....####.###',
      '#......#####.  .#####......#',
      '#.####.#####.##.#####.####.#',
      '#o####.......##.......####o#',
      '#.##########.##.##########.#',
      '#..........................#',
      '#.####.####.####.####.####.#',
      '#..........................#',
      '############################',
    ],
  },
  {
    name: 'LABIRINTO ÔMEGA',
    accent: '#38bdf8',
    rows: [
      '############################',
      '#o.....##..........##.....o#',
      '#.####.##.########.##.####.#',
      '#......##....##....##......#',
      '#.###.######.##.######.###.#',
      '#.###.######.##.######.###.#',
      ' .....###..........###..... ',
      '#.###.###.########.###.###.#',
      '#...#..................#...#',
      '###.#.###.########.###.#.###',
      '###.#.###.########.###.#.###',
      '#.....###          ###.....#',
      '#.###.### ###--### ###.###.#',
      '#.###.### #      # ###.###.#',
      '#........ #      # ........#',
      '#.###.### #      # ###.###.#',
      '#.###.### ######## ###.###.#',
      '#........          ........#',
      '###.#.####.######.####.#.###',
      '###.#.####.######.####.#.###',
      '#...#..................#...#',
      '#.###.##.##########.##.###.#',
      '#.....##.....##.....##.....#',
      '#.###.######.  .######.###.#',
      ' .....######.##.######..... ',
      '#.###..................###.#',
      '#o###.##.##########.##.###o#',
      '#.....##.....##.....##.....#',
      '#.######.###.##.###.######.#',
      '#..........................#',
      '############################',
    ],
  },
];

const FRUITS: readonly FruitDef[] = [
  {
    name: 'CEREJA',
    points: 100,
    rows: [
      '.....GG...',
      '...GG.G...',
      '..G..G....',
      '.RRR.G....',
      'RWRR.RRR..',
      'RRRRRWRR..',
      '.RRR.RRRR.',
      '.....RRR..',
    ],
    palette: { G: COLORS.green, R: COLORS.red, W: COLORS.white },
  },
  {
    name: 'MORANGO',
    points: 200,
    rows: [
      '...GGGG...',
      '..GGGGGG..',
      '.RRRRRRRR.',
      '.RYRRYRRY.',
      '.RRRRRRRR.',
      '..RRYRRR..',
      '...RRRR...',
      '....RR....',
    ],
    palette: { G: COLORS.green, R: COLORS.red, Y: COLORS.yellow },
  },
  {
    name: 'LARANJA',
    points: 300,
    rows: [
      '....GG....',
      '..GGGG....',
      '..OOOOOO..',
      '.OOWOOOOO.',
      '.OOOOOOOO.',
      '.OOOOOOOO.',
      '..OOOOOO..',
      '...OOOO...',
    ],
    palette: { G: COLORS.green, O: COLORS.orange, W: COLORS.white },
  },
  {
    name: 'MAÇÃ',
    points: 400,
    rows: [
      '....G.G...',
      '...GG.....',
      '.RRRRRRRR.',
      'RRWRRRRRRR',
      'RRRRRRRRRR',
      'RRRRRRRRRR',
      '.RRRRRRRR.',
      '..RR..RR..',
    ],
    palette: { G: COLORS.green, R: COLORS.red, W: COLORS.white },
  },
  {
    name: 'MELÃO',
    points: 500,
    rows: [
      '....GG....',
      '..GGGGGG..',
      '.GDGDGDGD.',
      'GGGGGGGGGG',
      'GDGDGDGDGD',
      'GGGGGGGGGG',
      '.GDGDGDGD.',
      '..GGGGGG..',
    ],
    palette: { G: COLORS.green, D: '#1b8a2f' },
  },
  {
    name: 'UVA',
    points: 600,
    rows: [
      '....GG....',
      '...PPPP...',
      '..PWPPWP..',
      '..PPPPPP..',
      '...PPPP...',
      '..PPWWPP..',
      '...PPPP...',
      '....PP....',
    ],
    palette: { G: COLORS.green, P: COLORS.purple, W: COLORS.white },
  },
  {
    name: 'SINO',
    points: 700,
    rows: [
      '....YY....',
      '...YYYY...',
      '..YYWYYY..',
      '..YYYYYY..',
      '.YYYYYYYY.',
      '.YYYYYYYY.',
      'YYYYYYYYYY',
      '....BB....',
    ],
    palette: { Y: COLORS.yellow, W: COLORS.white, B: COLORS.blue },
  },
  {
    name: 'CHAVE',
    points: 800,
    rows: [
      '...BBBB...',
      '..BWWWWB..',
      '..BWWWWB..',
      '...BBBB...',
      '....WW....',
      '....WWWW..',
      '....WW....',
      '....WWWW..',
    ],
    palette: { B: COLORS.blue, W: COLORS.white },
  },
  {
    name: 'GALAXIAN',
    points: 900,
    rows: [
      '....YY....',
      '...YYYY...',
      '.R.YYYY.R.',
      'RR.YBBY.RR',
      'RRRRBBRRRR',
      '.R..YY..R.',
      '....YY....',
      '...Y..Y...',
    ],
    palette: { Y: COLORS.yellow, R: COLORS.red, B: COLORS.blue },
  },
  {
    name: 'COROA',
    points: 1000,
    rows: [
      '.Y..YY..Y.',
      '.YY.YY.YY.',
      '.YYYYYYYY.',
      '.YBYPYYBY.',
      '.YYYYYYYY.',
      '.YYYYYYYY.',
      '..YYYYYY..',
      '..........',
    ],
    palette: { Y: COLORS.yellow, B: COLORS.blue, P: COLORS.pink },
  },
];

const wrapCol = (c: number) => ((c % COLS) + COLS) % COLS;
const EPS = 1e-6;

/** Valida as dimensões 28×31 de um labirinto e gera grade mutável segura via flood-fill. */
function buildValidatedGrid(def: MazeDef): { grid: Tile[][]; totalPellets: number } {
  if (def.rows.length !== ROWS) {
    throw new Error(`Labirinto "${def.name}" deve ter ${ROWS} linhas (encontrado ${def.rows.length}).`);
  }
  const grid: Tile[][] = [];
  for (let r = 0; r < ROWS; r++) {
    const line = def.rows[r];
    if (line.length !== COLS) {
      throw new Error(`Labirinto "${def.name}" linha ${r} deve ter ${COLS} colunas (encontrado ${line.length}).`);
    }
    const row: Tile[] = [];
    for (let c = 0; c < COLS; c++) {
      const ch = line[c];
      if (ch === '#' || ch === '.' || ch === 'o' || ch === ' ' || ch === '-') {
        row.push(ch);
      } else {
        row.push(' ');
      }
    }
    grid.push(row);
  }

  // Flood-fill a partir do spawn do Pac-Man para remover qualquer pastilha inalcançável por segurança.
  const seen = new Uint8Array(COLS * ROWS);
  const stack: number[] = [];
  const startC = Math.floor(PAC_SPAWN.x);
  const startR = PAC_SPAWN.y;
  const isPassable = (c: number, r: number) => {
    if (r < 0 || r >= ROWS) return false;
    const t = grid[r][wrapCol(c)];
    return t !== '#' && t !== '-';
  };

  if (isPassable(startC, startR)) {
    const k0 = startR * COLS + startC;
    seen[k0] = 1;
    stack.push(k0);
  }

  while (stack.length > 0) {
    const k = stack.pop()!;
    const r = Math.floor(k / COLS);
    const c = k % COLS;
    for (const d of GHOST_DIR_ORDER) {
      const nc = wrapCol(c + d.x);
      const nr = r + d.y;
      if (!isPassable(nc, nr)) continue;
      const nk = nr * COLS + nc;
      if (!seen[nk]) {
        seen[nk] = 1;
        stack.push(nk);
      }
    }
  }

  let totalPellets = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = grid[r][c];
      if (ch === '.' || ch === 'o') {
        if (seen[r * COLS + c]) {
          totalPellets++;
        } else {
          grid[r][c] = ' ';
        }
      }
    }
  }

  return { grid, totalPellets };
}

/** Pré-renderiza o labirinto com contorno neon azul (ou flash branco na vitória de fase). */
function renderWallLayer(grid: Tile[][], primary: string, highlight: string, fillCol: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const c2d = canvas.getContext('2d');
  if (!c2d) return canvas;

  const isWall = (c: number, r: number) => {
    if (r < 0 || r >= ROWS) return true;
    if (c < 0 || c >= COLS) {
      // Bordas laterais continuam abertas se a linha for túnel
      return grid[r][wrapCol(c)] === '#';
    }
    return grid[r][c] === '#';
  };

  // Preenchimento sutil dos blocos de parede
  c2d.fillStyle = fillCol;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (grid[r][c] === '#') {
        c2d.fillRect(c * CELL, r * CELL, CELL, CELL);
      }
    }
  }

  const m = 3;
  const traceEdges = () => {
    c2d.beginPath();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] !== '#') continue;
        const x0 = c * CELL;
        const y0 = r * CELL;
        const x1 = x0 + CELL;
        const y1 = y0 + CELL;

        const wT = isWall(c, r - 1);
        const wB = isWall(c, r + 1);
        const wL = isWall(c - 1, r);
        const wR = isWall(c + 1, r);

        if (!wT) {
          c2d.moveTo(wL ? x0 : x0 + m, y0 + m);
          c2d.lineTo(wR ? x1 : x1 - m, y0 + m);
        }
        if (!wB) {
          c2d.moveTo(wL ? x0 : x0 + m, y1 - m);
          c2d.lineTo(wR ? x1 : x1 - m, y1 - m);
        }
        if (!wL) {
          c2d.moveTo(x0 + m, wT ? y0 : y0 + m);
          c2d.lineTo(x0 + m, wB ? y1 : y1 - m);
        }
        if (!wR) {
          c2d.moveTo(x1 - m, wT ? y0 : y0 + m);
          c2d.lineTo(x1 - m, wB ? y1 : y1 - m);
        }

        // Cantos côncavos internos fechando os blocos continuamente
        if (wT && wL && !isWall(c - 1, r - 1)) {
          c2d.moveTo(x0, y0 + m);
          c2d.lineTo(x0 + m, y0 + m);
          c2d.lineTo(x0 + m, y0);
        }
        if (wT && wR && !isWall(c + 1, r - 1)) {
          c2d.moveTo(x1, y0 + m);
          c2d.lineTo(x1 - m, y0 + m);
          c2d.lineTo(x1 - m, y0);
        }
        if (wB && wL && !isWall(c - 1, r + 1)) {
          c2d.moveTo(x0, y1 - m);
          c2d.lineTo(x0 + m, y1 - m);
          c2d.lineTo(x0 + m, y1);
        }
        if (wB && wR && !isWall(c + 1, r + 1)) {
          c2d.moveTo(x1, y1 - m);
          c2d.lineTo(x1 - m, y1 - m);
          c2d.lineTo(x1 - m, y1);
        }
      }
    }
  };

  c2d.save();
  c2d.lineCap = 'round';
  c2d.lineJoin = 'round';
  c2d.shadowColor = primary;
  c2d.shadowBlur = 7;
  c2d.strokeStyle = primary;
  c2d.lineWidth = 2.4;
  traceEdges();
  c2d.stroke();

  c2d.shadowBlur = 0;
  c2d.strokeStyle = highlight;
  c2d.lineWidth = 1;
  traceEdges();
  c2d.stroke();
  c2d.restore();

  return canvas;
}

const createPacman: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const particles = new Particles();

  let level = 1;
  let score = 0;
  let lives = Math.max(1, 3 + diff.extraLives);
  let phase: GamePhase = 'ready';
  let phaseTimer = 1.6;
  let eatPause = 0;
  let time = 0;
  let gameOverSent = false;
  let won = false;

  // Estado do labirinto atual
  let mazeDef: MazeDef = MAZES[0];
  let grid: Tile[][] = [];
  let totalPellets = 1;
  let eatenPellets = 0;
  let wallCanvas: HTMLCanvasElement | null = null;
  let wallFlashCanvas: HTMLCanvasElement | null = null;

  // Estado do Pac-Man
  let pacX = PAC_SPAWN.x;
  let pacY = PAC_SPAWN.y;
  let pacDir: Vec = DIRS.left;
  let pacFacing: Vec = DIRS.left;
  let nextDir: Vec = DIR_NONE;
  let bufferTimer = 0;
  let mouthPhase = 0;
  let wakaToggle = false;

  // Modos e temporizadores dos fantasmas
  let globalMode: 'scatter' | 'chase' = 'scatter';
  let modeIndex = 0;
  let modeTimer = 0;
  let powerTimer = 0;
  let ghostCombo = 0;
  let ghosts: Ghost[] = [];

  // Fruta bônus
  let fruitActive = false;
  let fruitTimer = 0;
  let fruitSpawned1 = false;
  let fruitSpawned2 = false;
  let popups: Popup[] = [];

  // Buffers pré-alocados para BFS (zero alocação por quadro)
  const bfsDist = new Int16Array(COLS * ROWS);
  const bfsQueue = new Int16Array(COLS * ROWS);

  const canWalk = (c: number, r: number) => {
    if (r < 0 || r >= ROWS) return false;
    const t = grid[r][wrapCol(c)];
    return t !== '#' && t !== '-';
  };

  const canMoveFrom = (c: number, r: number, d: Vec) => canWalk(c + d.x, r + d.y);

  function getFrightDuration(): number {
    const speedScale = diff.speed === 0.8 ? 1.15 : diff.speed === 1.2 ? 0.85 : 1.0;
    return Math.max(2.1, (8.0 - (level - 1) * 0.62) * speedScale);
  }

  function getModeSchedule(): { mode: 'scatter' | 'chase'; dur: number }[] {
    const scatterScale = Math.max(0.32, (1 - (level - 1) * 0.075) / diff.ai);
    const chaseScale = (1 + (level - 1) * 0.14) * diff.ai;
    return [
      { mode: 'scatter', dur: 7 * scatterScale },
      { mode: 'chase', dur: 20 * chaseScale },
      { mode: 'scatter', dur: 6 * scatterScale },
      { mode: 'chase', dur: 22 * chaseScale },
      { mode: 'scatter', dur: 4.5 * scatterScale },
      { mode: 'chase', dur: 24 * chaseScale },
      { mode: 'scatter', dur: 3.5 * scatterScale },
      { mode: 'chase', dur: Infinity },
    ];
  }

  function pacSpeed(): number {
    return 8.5 + (level - 1) * 0.12;
  }

  function ghostBaseSpeed(): number {
    return (6.6 + (level - 1) * 0.22) * diff.speed;
  }

  function resetActors(afterDeath: boolean) {
    pacX = PAC_SPAWN.x;
    pacY = PAC_SPAWN.y;
    pacDir = DIRS.left;
    pacFacing = DIRS.left;
    nextDir = DIR_NONE;
    bufferTimer = 0;
    mouthPhase = 0;

    powerTimer = 0;
    ghostCombo = 0;
    globalMode = 'scatter';
    modeIndex = 0;
    modeTimer = getModeSchedule()[0].dur;

    if (afterDeath) {
      fruitActive = false;
      fruitTimer = 0;
    }

    const aiScale = 1 / diff.ai;
    const pinkyTime = Math.max(0.2, (1.5 - (level - 1) * 0.14) * aiScale);
    const inkyTime = Math.max(0.8, (5.0 - (level - 1) * 0.44) * aiScale);
    const clydeTime = Math.max(1.5, (9.5 - (level - 1) * 0.82) * aiScale);

    // Após perder vida na mesma fase, libera mais rápido por tempo sem depender de pastilhas antigas
    const mul = afterDeath ? 0.6 : 1;
    const inkyQuota = afterDeath ? Infinity : Math.max(0, 18 - level * 2);
    const clydeQuota = afterDeath ? Infinity : Math.max(0, 42 - level * 4);

    ghosts = [
      {
        id: 'blinky',
        color: COLORS.red,
        x: DOOR_EXIT.x,
        y: DOOR_EXIT.y,
        dir: DIRS.left,
        state: 'active',
        frightened: false,
        homeX: 13.5,
        homeY: 14,
        scatter: { x: COLS - 3, y: -2 },
        releaseTimer: 0,
        pelletQuota: 0,
      },
      {
        id: 'pinky',
        color: COLORS.pink,
        x: 13.5,
        y: 14,
        dir: DIRS.up,
        state: 'house',
        frightened: false,
        homeX: 13.5,
        homeY: 14,
        scatter: { x: 2, y: -2 },
        releaseTimer: pinkyTime * mul,
        pelletQuota: 0,
      },
      {
        id: 'inky',
        color: COLORS.blue,
        x: 11.5,
        y: 14,
        dir: DIRS.up,
        state: 'house',
        frightened: false,
        homeX: 11.5,
        homeY: 14,
        scatter: { x: COLS - 1, y: ROWS },
        releaseTimer: inkyTime * mul,
        pelletQuota: inkyQuota,
      },
      {
        id: 'clyde',
        color: COLORS.orange,
        x: 15.5,
        y: 14,
        dir: DIRS.up,
        state: 'house',
        frightened: false,
        homeX: 15.5,
        homeY: 14,
        scatter: { x: 0, y: ROWS },
        releaseTimer: clydeTime * mul,
        pelletQuota: clydeQuota,
      },
    ];
  }

  function setupLevel() {
    mazeDef = MAZES[(level - 1) % MAZES.length];
    const built = buildValidatedGrid(mazeDef);
    grid = built.grid;
    totalPellets = Math.max(1, built.totalPellets);
    eatenPellets = 0;

    wallCanvas = renderWallLayer(grid, '#1864ff', mazeDef.accent, '#081030');
    wallFlashCanvas = renderWallLayer(grid, COLORS.white, COLORS.blue, '#162458');

    fruitActive = false;
    fruitTimer = 0;
    fruitSpawned1 = false;
    fruitSpawned2 = false;
    popups = [];
    particles.clear();

    resetActors(false);
    events.level(level);
    events.progress(0);
    events.message(`FASE ${level}`, mazeDef.name, 1500);
    phase = 'ready';
    phaseTimer = 1.6;
  }

  /** Preenche bfsDist com distâncias mínimas a partir de (targetC, targetR). */
  function computeBfsTo(targetC: number, targetR: number) {
    bfsDist.fill(-1);
    const tc = wrapCol(targetC);
    const tr = Math.max(0, Math.min(ROWS - 1, targetR));
    if (!canWalk(tc, tr)) return;

    let head = 0;
    let tail = 0;
    const startIdx = tr * COLS + tc;
    bfsDist[startIdx] = 0;
    bfsQueue[tail++] = startIdx;

    while (head < tail) {
      const idx = bfsQueue[head++];
      const r = Math.floor(idx / COLS);
      const c = idx % COLS;
      const nextD = bfsDist[idx] + 1;
      for (const d of GHOST_DIR_ORDER) {
        const nc = wrapCol(c + d.x);
        const nr = r + d.y;
        if (!canWalk(nc, nr)) continue;
        const nIdx = nr * COLS + nc;
        if (bfsDist[nIdx] === -1) {
          bfsDist[nIdx] = nextD;
          bfsQueue[tail++] = nIdx;
        }
      }
    }
  }

  function findNearestWalkable(c: number, r: number): Vec {
    const cc = wrapCol(Math.round(c));
    const rr = Math.max(0, Math.min(ROWS - 1, Math.round(r)));
    if (canWalk(cc, rr)) return { x: cc, y: rr };
    let bestC = Math.round(pacX);
    let bestR = Math.round(pacY);
    let bestDist = Infinity;
    for (let y = Math.max(1, rr - 4); y <= Math.min(ROWS - 2, rr + 4); y++) {
      for (let x = 0; x < COLS; x++) {
        if (!canWalk(x, y)) continue;
        const d = (x - cc) * (x - cc) + (y - rr) * (y - rr);
        if (d < bestDist) {
          bestDist = d;
          bestC = x;
          bestR = y;
        }
      }
    }
    return { x: bestC, y: bestR };
  }

  function getGhostTarget(ghost: Ghost): Vec {
    if (globalMode === 'scatter') return ghost.scatter;
    const pacC = wrapCol(Math.round(pacX));
    const pacR = Math.round(pacY);
    switch (ghost.id) {
      case 'blinky':
        return { x: pacC, y: pacR };
      case 'pinky':
        return { x: pacC + pacFacing.x * 4, y: pacR + pacFacing.y * 4 };
      case 'inky': {
        const aheadX = pacC + pacFacing.x * 2;
        const aheadY = pacR + pacFacing.y * 2;
        const blinky = ghosts[0];
        const bx = Math.round(blinky.x);
        const by = Math.round(blinky.y);
        return { x: aheadX * 2 - bx, y: aheadY * 2 - by };
      }
      case 'clyde': {
        const dist = Math.hypot(ghost.x - pacX, ghost.y - pacY);
        return dist >= 8 ? { x: pacC, y: pacR } : ghost.scatter;
      }
    }
  }

  function chooseGhostDir(ghost: Ghost, cx: number, cy: number) {
    const valid: Vec[] = [];
    for (const d of GHOST_DIR_ORDER) {
      if (!canMoveFrom(cx, cy, d)) continue;
      if (ghost.state !== 'eyes' && d.x === -ghost.dir.x && d.y === -ghost.dir.y) continue;
      valid.push(d);
    }
    if (valid.length === 0) {
      // Fallback caso não haja outra opção além de reverter
      for (const d of GHOST_DIR_ORDER) {
        if (canMoveFrom(cx, cy, d)) valid.push(d);
      }
    }
    if (valid.length === 0) {
      ghost.dir = DIR_NONE;
      return;
    }
    if (valid.length === 1) {
      ghost.dir = valid[0];
      return;
    }

    if (ghost.state === 'eyes') {
      computeBfsTo(Math.floor(DOOR_EXIT.x), DOOR_EXIT.y);
      let best = valid[0];
      let bestDist = Infinity;
      for (const d of valid) {
        const nc = wrapCol(cx + d.x);
        const nr = cy + d.y;
        const dist = bfsDist[nr * COLS + nc];
        if (dist >= 0 && dist < bestDist) {
          bestDist = dist;
          best = d;
        }
      }
      ghost.dir = best;
      return;
    }

    if (ghost.frightened) {
      ghost.dir = valid[Math.floor(Math.random() * valid.length)];
      return;
    }

    // No modo fácil (ai < 1), fantasmas podem hesitar em cruzamentos durante chase
    if (globalMode === 'chase' && diff.ai < 0.9) {
      const mistakeChance = Math.max(0.1, 0.34 - (level - 1) * 0.02);
      if (Math.random() < mistakeChance) {
        ghost.dir = valid[Math.floor(Math.random() * valid.length)];
        return;
      }
    }

    const target = getGhostTarget(ghost);

    // No modo difícil (ai > 1) ou fases avançadas, usam BFS quando próximos na perseguição
    const useSmartPath =
      globalMode === 'chase' &&
      ((diff.ai > 1.1 && (ghost.id === 'blinky' || Math.random() < 0.65)) ||
        (diff.ai >= 1 && level >= 6 && ghost.id === 'blinky' && Math.random() < 0.08 * (level - 5)));

    if (useSmartPath) {
      const clampedTarget = findNearestWalkable(target.x, target.y);
      const distToTarget = Math.hypot(cx - clampedTarget.x, cy - clampedTarget.y);
      if (distToTarget <= 16) {
        computeBfsTo(clampedTarget.x, clampedTarget.y);
        let best = valid[0];
        let bestScore = Infinity;
        for (const d of valid) {
          const nc = wrapCol(cx + d.x);
          const nr = cy + d.y;
          const bDist = bfsDist[nr * COLS + nc];
          if (bDist >= 0 && bDist < bestScore) {
            bestScore = bDist;
            best = d;
          }
        }
        if (bestScore < Infinity) {
          ghost.dir = best;
          return;
        }
      }
    }

    // Escolha clássica do arcade por menor distância euclidiana ao alvo
    let best = valid[0];
    let bestDistSq = Infinity;
    for (const d of valid) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      const distSq = (nx - target.x) * (nx - target.x) + (ny - target.y) * (ny - target.y);
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = d;
      }
    }
    ghost.dir = best;
  }

  function reverseActiveGhosts() {
    for (const gh of ghosts) {
      if (gh.state === 'active' && !gh.frightened && (gh.dir.x !== 0 || gh.dir.y !== 0)) {
        gh.dir = { x: -gh.dir.x, y: -gh.dir.y };
      }
    }
  }

  function addPopup(text: string, tileX: number, tileY: number, color: string) {
    popups.push({
      text,
      x: (tileX + 0.5) * CELL,
      y: (tileY + 0.5) * CELL,
      color,
      ttl: 0.95,
      max: 0.95,
    });
  }

  function readPlayerInput() {
    const actionDirs: readonly [Action, Vec][] = [
      ['up', DIRS.up],
      ['down', DIRS.down],
      ['left', DIRS.left],
      ['right', DIRS.right],
    ];

    let pressedDir: Vec | null = null;
    for (const [act, d] of actionDirs) {
      if (input.pressed(act)) {
        pressedDir = d;
        break;
      }
    }

    if (pressedDir) {
      // Reversão instantânea de 180°
      if (pressedDir.x === -pacDir.x && pressedDir.y === -pacDir.y && (pacDir.x !== 0 || pacDir.y !== 0)) {
        pacDir = pressedDir;
        pacFacing = pressedDir;
        nextDir = DIR_NONE;
        bufferTimer = 0;
        return;
      }

      // Tolerância de curva logo após passar por um cruzamento
      if (pacDir.x !== 0 || pacDir.y !== 0) {
        if (pacDir.x !== 0 && pressedDir.y !== 0) {
          const prevC = pacDir.x > 0 ? Math.floor(pacX) : Math.ceil(pacX);
          const distPast = Math.abs(pacX - prevC);
          const row = Math.round(pacY);
          if (distPast > EPS && distPast <= 0.28 && canMoveFrom(wrapCol(prevC), row, pressedDir)) {
            pacX = wrapCol(prevC);
            pacDir = pressedDir;
            pacFacing = pressedDir;
            nextDir = DIR_NONE;
            bufferTimer = 0;
            return;
          }
        } else if (pacDir.y !== 0 && pressedDir.x !== 0) {
          const prevR = pacDir.y > 0 ? Math.floor(pacY) : Math.ceil(pacY);
          const distPast = Math.abs(pacY - prevR);
          const col = wrapCol(Math.round(pacX));
          if (distPast > EPS && distPast <= 0.28 && canMoveFrom(col, prevR, pressedDir)) {
            pacY = prevR;
            pacDir = pressedDir;
            pacFacing = pressedDir;
            nextDir = DIR_NONE;
            bufferTimer = 0;
            return;
          }
        }
      }

      nextDir = pressedDir;
      bufferTimer = 0.45;
      return;
    }

    // Segurar tecla ou botão virtual mantém direção em buffer
    for (const [act, d] of actionDirs) {
      if (input.down(act) && (d.x !== pacDir.x || d.y !== pacDir.y)) {
        nextDir = d;
        bufferTimer = 0.2;
        break;
      }
    }
  }

  /** Move uma entidade (Pac-Man ou fantasma) sobre a grade com interpolação suave e wrap nos túneis. */
  function stepOnGrid(
    ent: { x: number; y: number; dir: Vec },
    distTotal: number,
    onCenter: (cx: number, cy: number) => boolean,
  ) {
    let rem = distTotal;
    let safety = 0;

    while (rem > EPS && safety++ < 8) {
      const rx = Math.round(ent.x);
      const ry = Math.round(ent.y);
      const atTileCenter = Math.abs(ent.x - rx) < EPS && Math.abs(ent.y - ry) < EPS;
      if (atTileCenter) {
        ent.x = wrapCol(rx);
        ent.y = ry;
        if (!onCenter(ent.x, ent.y)) break;
        if (ent.dir.x === 0 && ent.dir.y === 0) break;
      } else if (ent.dir.x === 0 && ent.dir.y === 0) {
        break;
      }

      if (ent.dir.x !== 0) {
        ent.y = Math.round(ent.y);
        const onX = Math.abs(ent.x - Math.round(ent.x)) < EPS;
        const target = onX ? Math.round(ent.x) + ent.dir.x : ent.dir.x > 0 ? Math.ceil(ent.x) : Math.floor(ent.x);
        const dist = Math.abs(target - ent.x);
        const move = Math.min(rem, dist);
        ent.x += ent.dir.x * move;
        rem -= move;
        if (ent.x < -0.5) ent.x += COLS;
        else if (ent.x >= COLS - 0.5) ent.x -= COLS;
        const newRx = Math.round(ent.x);
        if (Math.abs(ent.x - newRx) < EPS) ent.x = wrapCol(newRx);
      } else {
        ent.x = wrapCol(Math.round(ent.x));
        const onY = Math.abs(ent.y - Math.round(ent.y)) < EPS;
        const target = onY ? Math.round(ent.y) + ent.dir.y : ent.dir.y > 0 ? Math.ceil(ent.y) : Math.floor(ent.y);
        const dist = Math.abs(target - ent.y);
        const move = Math.min(rem, dist);
        ent.y += ent.dir.y * move;
        rem -= move;
        const newRy = Math.round(ent.y);
        if (Math.abs(ent.y - newRy) < EPS) ent.y = newRy;
      }
    }
  }

  function stepPacman(dt: number) {
    const actor = { x: pacX, y: pacY, dir: pacDir };
    stepOnGrid(actor, pacSpeed() * dt, (cx, cy) => {
      if (actor.dir.x === 0 && actor.dir.y === 0) {
        if ((nextDir.x !== 0 || nextDir.y !== 0) && Math.abs(actor.x - cx) < EPS && Math.abs(actor.y - cy) < EPS) {
          if (canMoveFrom(cx, cy, nextDir)) {
            actor.x = cx;
            actor.y = cy;
            actor.dir = nextDir;
            pacFacing = nextDir;
            nextDir = DIR_NONE;
            return true;
          }
        }
        return false;
      }
      if ((nextDir.x !== 0 || nextDir.y !== 0) && canMoveFrom(cx, cy, nextDir)) {
        actor.dir = nextDir;
        pacFacing = nextDir;
        nextDir = DIR_NONE;
        return true;
      }
      if (!canMoveFrom(cx, cy, actor.dir)) {
        actor.dir = DIR_NONE;
        return false;
      }
      return true;
    });
    pacX = actor.x;
    pacY = actor.y;
    pacDir = actor.dir;
  }

  function stepGhost(ghost: Ghost, dt: number) {
    if (ghost.state === 'house') {
      ghost.releaseTimer -= dt;
      if (ghost.releaseTimer <= 0 || eatenPellets >= ghost.pelletQuota) {
        ghost.state = 'exiting';
      }
      return;
    }

    if (ghost.state === 'exiting') {
      const exitSpeed = 4.6 * Math.max(0.85, diff.speed);
      const dx = DOOR_EXIT.x - ghost.x;
      if (Math.abs(dx) > 0.04) {
        const step = Math.min(Math.abs(dx), exitSpeed * dt);
        ghost.x += Math.sign(dx) * step;
        ghost.dir = dx > 0 ? DIRS.right : DIRS.left;
      } else {
        ghost.x = DOOR_EXIT.x;
        const dy = DOOR_EXIT.y - ghost.y;
        const step = Math.min(Math.abs(dy), exitSpeed * dt);
        ghost.y += Math.sign(dy) * step;
        ghost.dir = DIRS.up;
        if (ghost.y <= DOOR_EXIT.y + EPS) {
          ghost.y = DOOR_EXIT.y;
          ghost.state = 'active';
          ghost.dir = DIRS.left;
        }
      }
      return;
    }

    if (ghost.state === 'entering') {
      const enterSpeed = 7.5;
      const dx = HOUSE_CENTER.x - ghost.x;
      if (Math.abs(dx) > 0.05) {
        ghost.x += Math.sign(dx) * Math.min(Math.abs(dx), enterSpeed * dt);
      } else {
        ghost.x = HOUSE_CENTER.x;
        const dy = HOUSE_CENTER.y - ghost.y;
        ghost.y += Math.sign(dy) * Math.min(Math.abs(dy), enterSpeed * dt);
        ghost.dir = DIRS.down;
        if (ghost.y >= HOUSE_CENTER.y - EPS) {
          ghost.y = HOUSE_CENTER.y;
          ghost.frightened = false;
          ghost.state = 'house';
          ghost.releaseTimer = 0.25;
        }
      }
      return;
    }

    // Movimento na grade ('active' ou 'eyes')
    let speed = ghostBaseSpeed();
    if (ghost.state === 'eyes') {
      speed = Math.max(14, ghostBaseSpeed() * 1.9);
    } else if (ghost.frightened) {
      speed *= Math.min(0.7, 0.55 + (level - 1) * 0.015);
    } else {
      // Túnel desacelera fantasmas normais nas extremidades
      const col = wrapCol(Math.round(ghost.x));
      if (col <= 2 || col >= COLS - 3) speed *= 0.58;
      // Cruise Elroy: Blinky acelera no final da fase
      if (ghost.id === 'blinky' && totalPellets > 20) {
        const remRatio = (totalPellets - eatenPellets) / totalPellets;
        if (remRatio <= 0.1) speed *= 1.1;
        else if (remRatio <= 0.22 && level >= 2) speed *= 1.05;
      }
    }

    if (ghost.state === 'eyes' && Math.abs(ghost.y - DOOR_EXIT.y) < 0.2 && Math.abs(ghost.x - DOOR_EXIT.x) <= 0.55) {
      ghost.state = 'entering';
      ghost.dir = DIRS.down;
      return;
    }

    stepOnGrid(ghost, speed * dt, (cx, cy) => {
      if (ghost.state === 'eyes' && Math.abs(cy - DOOR_EXIT.y) < 0.2 && Math.abs(cx - DOOR_EXIT.x) <= 0.55) {
        ghost.state = 'entering';
        ghost.dir = DIRS.down;
        return false;
      }
      chooseGhostDir(ghost, cx, cy);
      return ghost.dir.x !== 0 || ghost.dir.y !== 0;
    });
  }

  function currentFruit(): FruitDef {
    return FRUITS[Math.min(FRUITS.length - 1, level - 1)];
  }

  function checkPelletAndFruit() {
    const c = wrapCol(Math.round(pacX));
    const r = Math.round(pacY);
    if (r >= 0 && r < ROWS && Math.hypot(pacX - c, pacY - r) < 0.45) {
      const tile = grid[r][c];
      if (tile === '.' || tile === 'o') {
        grid[r][c] = ' ';
        eatenPellets++;
        events.progress(Math.min(1, eatenPellets / totalPellets));

        if (tile === '.') {
          score += 10;
          wakaToggle = !wakaToggle;
          sfx.play(wakaToggle ? 'step' : 'move');
        } else {
          score += 50;
          sfx.play('powerup');
          ghostCombo = 0;
          powerTimer = getFrightDuration();
          particles.burst((c + 0.5) * CELL, (r + 0.5) * CELL, COLORS.yellow, 14, 80, 2);
          for (const gh of ghosts) {
            if (gh.state === 'active') {
              gh.frightened = true;
              if (gh.dir.x !== 0 || gh.dir.y !== 0) {
                gh.dir = { x: -gh.dir.x, y: -gh.dir.y };
              }
            } else if (gh.state === 'house' || gh.state === 'exiting') {
              gh.frightened = true;
            }
          }
        }
        events.score(score);

        // Fruta bônus aparece 2 vezes por fase (~30% e ~70% das pastilhas)
        const mark1 = Math.max(1, Math.floor(totalPellets * 0.3));
        const mark2 = Math.max(2, Math.floor(totalPellets * 0.7));
        if (!fruitSpawned1 && eatenPellets >= mark1 && eatenPellets < totalPellets) {
          fruitSpawned1 = true;
          fruitActive = true;
          fruitTimer = 9.5;
        } else if (!fruitSpawned2 && eatenPellets >= mark2 && eatenPellets < totalPellets) {
          fruitSpawned2 = true;
          fruitActive = true;
          fruitTimer = 9.5;
        }

        if (eatenPellets >= totalPellets) {
          if (level >= MAX_LEVEL) {
            won = true;
            sfx.play('win');
            phase = 'over';
            phaseTimer = 1.6;
          } else {
            sfx.play('levelup');
            events.levelComplete(level);
            phase = 'levelDone';
            phaseTimer = 1.8;
          }
          return;
        }
      }
    }

    if (fruitActive && Math.hypot(pacX - FRUIT_SPAWN.x, pacY - FRUIT_SPAWN.y) < 0.65) {
      const f = currentFruit();
      fruitActive = false;
      score += f.points;
      events.score(score);
      sfx.play('coin');
      addPopup(`${f.points}`, FRUIT_SPAWN.x, FRUIT_SPAWN.y, COLORS.pink);
      particles.burst((FRUIT_SPAWN.x + 0.5) * CELL, (FRUIT_SPAWN.y + 0.5) * CELL, COLORS.pink, 14, 80, 2);
    }
  }

  function checkGhostCollisions() {
    for (const gh of ghosts) {
      if (gh.state !== 'active') continue;
      let dx = Math.abs(pacX - gh.x);
      if (dx > COLS / 2) dx = COLS - dx;
      const dy = pacY - gh.y;
      if (Math.hypot(dx, dy) < 0.64) {
        if (gh.frightened) {
          gh.frightened = false;
          gh.state = 'eyes';
          const pts = 200 * Math.pow(2, Math.min(3, ghostCombo));
          ghostCombo++;
          score += pts;
          events.score(score);
          sfx.play('eat');
          addPopup(`${pts}`, gh.x, gh.y, COLORS.blue);
          particles.burst((gh.x + 0.5) * CELL, (gh.y + 0.5) * CELL, COLORS.blue, 14, 90, 2);
          eatPause = 0.3;
          return;
        } else {
          sfx.play('die');
          particles.burst((pacX + 0.5) * CELL, (pacY + 0.5) * CELL, COLORS.yellow, 24, 110, 2.5);
          lives--;
          events.lives(lives);
          phase = 'dead';
          phaseTimer = 1.25;
          return;
        }
      }
    }
  }

  function drawGhostEntity(gh: Ghost, idx: number) {
    const px = (gh.x + 0.5) * CELL;
    const bob = gh.state === 'house' ? Math.sin(time * 7 + idx * 1.6) * 2.2 : 0;
    const py = (gh.y + 0.5) * CELL + bob;
    const drawAt = (cx: number, cy: number) => {
      const r = 5.2;
      if (gh.state !== 'eyes') {
        const frightDur = getFrightDuration();
        const warnTime = Math.min(2.0, frightDur * 0.35);
        const flashing = gh.frightened && powerTimer <= warnTime && Math.floor(time * 12) % 2 === 0;
        const bodyColor = gh.frightened ? (flashing ? COLORS.white : '#2342ff') : gh.color;

        ctx.save();
        ctx.shadowColor = bodyColor;
        ctx.shadowBlur = 6;
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.arc(cx, cy - 1, r, Math.PI, 0);
        const wave = Math.floor(time * 10) % 2 === 0 ? 1 : -1;
        ctx.lineTo(cx + r, cy + r);
        ctx.lineTo(cx + r * 0.5, cy + r - 1.8 - wave * 0.6);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.5, cy + r - 1.8 + wave * 0.6);
        ctx.lineTo(cx - r, cy + r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (gh.frightened) {
          const faceColor = flashing ? '#2342ff' : COLORS.white;
          ctx.fillStyle = faceColor;
          ctx.fillRect(cx - 2.6, cy - 2.2, 1.8, 1.8);
          ctx.fillRect(cx + 0.8, cy - 2.2, 1.8, 1.8);
          ctx.fillRect(cx - 3, cy + 1.4, 1.4, 1.1);
          ctx.fillRect(cx - 0.7, cy + 0.6, 1.4, 1.1);
          ctx.fillRect(cx + 1.6, cy + 1.4, 1.4, 1.1);
          return;
        }
      }

      // Olhos direcionais (também visíveis quando volta como olhos para a casa)
      const lookX = gh.dir.x * 1.1;
      const lookY = gh.dir.y * 1.1;
      ctx.fillStyle = COLORS.white;
      ctx.beginPath();
      ctx.arc(cx - 2.1, cy - 1.4, 1.9, 0, Math.PI * 2);
      ctx.arc(cx + 2.1, cy - 1.4, 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#09184d';
      ctx.beginPath();
      ctx.arc(cx - 2.1 + lookX, cy - 1.4 + lookY, 1.05, 0, Math.PI * 2);
      ctx.arc(cx + 2.1 + lookX, cy - 1.4 + lookY, 1.05, 0, Math.PI * 2);
      ctx.fill();
    };

    drawAt(px, py);
    if (px < CELL) drawAt(px + COLS * CELL, py);
    else if (px > (COLS - 1) * CELL) drawAt(px - COLS * CELL, py);
  }

  function drawPacmanEntity() {
    const px = (pacX + 0.5) * CELL;
    const py = (pacY + 0.5) * CELL;
    let angleOffset = 0;
    if (pacFacing.x === -1) angleOffset = Math.PI;
    else if (pacFacing.y === -1) angleOffset = -Math.PI / 2;
    else if (pacFacing.y === 1) angleOffset = Math.PI / 2;

    if (phase === 'dead') {
      const t = Math.max(0, 1 - phaseTimer / 1.25);
      if (t >= 0.96) return;
      const gap = 0.25 + t * (Math.PI - 0.25);
      ctx.save();
      ctx.shadowColor = COLORS.yellow;
      ctx.shadowBlur = 8;
      ctx.fillStyle = COLORS.yellow;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 5.4, angleOffset + gap, angleOffset + Math.PI * 2 - gap);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    const moving = pacDir.x !== 0 || pacDir.y !== 0;
    const open = moving ? 0.1 + Math.abs(Math.sin(mouthPhase)) * 0.48 : 0.26;
    const drawAt = (cx: number, cy: number) => {
      ctx.save();
      ctx.shadowColor = COLORS.yellow;
      ctx.shadowBlur = 8;
      ctx.fillStyle = COLORS.yellow;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 5.4, angleOffset + open, angleOffset + Math.PI * 2 - open);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawAt(px, py);
    if (px < CELL) drawAt(px + COLS * CELL, py);
    else if (px > (COLS - 1) * CELL) drawAt(px - COLS * CELL, py);
  }

  // Inicialização obrigatória dos eventos na criação
  events.score(0);
  events.lives(lives);
  setupLevel();

  return {
    update(dt) {
      time += dt;
      particles.update(dt);
      for (const p of popups) {
        p.ttl -= dt;
        p.y -= 10 * dt;
      }
      popups = popups.filter((p) => p.ttl > 0);

      switch (phase) {
        case 'ready':
          readPlayerInput();
          if (nextDir.x !== 0 || nextDir.y !== 0) {
            const c = Math.floor(PAC_SPAWN.x);
            if (nextDir.x === 1 || nextDir.x === -1) {
              pacDir = nextDir;
              pacFacing = nextDir;
              nextDir = DIR_NONE;
            } else if (canMoveFrom(c, PAC_SPAWN.y, nextDir)) {
              pacFacing = nextDir;
            }
          }
          phaseTimer -= dt;
          if (phaseTimer <= 0) phase = 'play';
          break;

        case 'play': {
          readPlayerInput();
          if (eatPause > 0) {
            eatPause -= dt;
            break;
          }

          if (bufferTimer > 0) {
            bufferTimer -= dt;
            if (bufferTimer <= 0) nextDir = DIR_NONE;
          }

          if (powerTimer > 0) {
            powerTimer -= dt;
            if (powerTimer <= 0) {
              powerTimer = 0;
              ghostCombo = 0;
              for (const gh of ghosts) gh.frightened = false;
            }
          } else {
            modeTimer -= dt;
            if (modeTimer <= 0) {
              const sched = getModeSchedule();
              if (modeIndex < sched.length - 1) {
                modeIndex++;
                globalMode = sched[modeIndex].mode;
                modeTimer = sched[modeIndex].dur;
                reverseActiveGhosts();
              }
            }
          }

          if (fruitActive) {
            fruitTimer -= dt;
            if (fruitTimer <= 0) fruitActive = false;
          }

          if (pacDir.x !== 0 || pacDir.y !== 0) {
            mouthPhase += dt * 22;
          }

          stepPacman(dt);
          checkPelletAndFruit();
          if (phase !== 'play') break;

          for (const gh of ghosts) {
            stepGhost(gh, dt);
          }
          checkGhostCollisions();
          break;
        }

        case 'dead':
          phaseTimer -= dt;
          if (phaseTimer <= 0) {
            if (lives <= 0) {
              sfx.play('gameover');
              phase = 'over';
              phaseTimer = 0.6;
            } else {
              resetActors(true);
              phase = 'ready';
              phaseTimer = 1.4;
            }
          }
          break;

        case 'levelDone':
          phaseTimer -= dt;
          if (phaseTimer <= 0) {
            level++;
            setupLevel();
          }
          break;

        case 'over':
          phaseTimer -= dt;
          if (phaseTimer <= 0 && !gameOverSent) {
            gameOverSent = true;
            events.gameOver({ score, level, won });
          }
          break;
      }
    },

    render() {
      clear(ctx, g.width, g.height, 0, COLORS.bg);

      const flashWalls = (phase === 'levelDone' || (phase === 'over' && won)) && Math.floor(time * 8) % 2 === 0;
      const wallImg = flashWalls ? wallFlashCanvas : wallCanvas;
      if (wallImg) ctx.drawImage(wallImg, 0, 0);

      // Porta da casa dos fantasmas ('-')
      ctx.save();
      ctx.shadowColor = COLORS.pink;
      ctx.shadowBlur = 6;
      ctx.fillStyle = COLORS.pink;
      ctx.fillRect(13 * CELL, DOOR_ROW * CELL + CELL / 2 - 1, CELL * 2, 2.5);
      ctx.restore();

      // Pastilhas e pastilhas de poder
      const powerPulse = 3.2 + Math.sin(time * 8) * 0.9;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const t = grid[r][c];
          if (t === '.') {
            ctx.fillStyle = '#ffdf8e';
            ctx.fillRect(c * CELL + 5, r * CELL + 5, 2.5, 2.5);
          } else if (t === 'o') {
            const px = (c + 0.5) * CELL;
            const py = (r + 0.5) * CELL;
            ctx.save();
            ctx.shadowColor = COLORS.yellow;
            ctx.shadowBlur = 8;
            ctx.fillStyle = COLORS.yellow;
            ctx.beginPath();
            ctx.arc(px, py, powerPulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Fruta bônus
      if (fruitActive && phase !== 'levelDone') {
        const blink = fruitTimer < 2.2 && Math.floor(time * 10) % 2 === 0;
        if (!blink) {
          const f = currentFruit();
          const fx = FRUIT_SPAWN.x * CELL + 1;
          const fy = FRUIT_SPAWN.y * CELL + 2;
          drawSprite(ctx, f.rows, fx, fy, 1, f.palette);
        }
      }

      // Pac-Man e fantasmas (ocultos durante flash de fim de fase)
      if (phase !== 'levelDone') {
        drawPacmanEntity();
        if (phase !== 'dead') {
          for (let i = 0; i < ghosts.length; i++) {
            drawGhostEntity(ghosts[i], i);
          }
        }
      }

      particles.render(ctx);

      // Popups flutuantes de pontuação
      for (const p of popups) {
        drawText(ctx, p.text, p.x, p.y, {
          size: 7,
          color: p.color,
          align: 'center',
          baseline: 'middle',
          glow: 6,
          alpha: Math.min(1, (p.ttl / p.max) * 1.4),
        });
      }

      // Aviso "PRONTO!" no corredor central
      if (phase === 'ready') {
        drawText(ctx, 'PRONTO!', g.width / 2, FRUIT_SPAWN.y * CELL + 2, {
          size: 10,
          color: COLORS.yellow,
          align: 'center',
          glow: 8,
        });
      }
    },
  };
};

export default createPacman;
