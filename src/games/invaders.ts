/* ==========================================================================
 * SPACE INVADERS – Combate espacial clássico com 10 fases, barreiras
 * destrutíveis, disco voador bônus e chefes nas fases 3, 6, 9 e 10.
 *
 * Pontuação:
 * - Invasores: 10 (base), 20 (médio), 30 (topo)
 * - Tiro inimigo interceptado: 5
 * - Disco voador bônus: 50 a 300
 * - Chefe (fases 3, 6, 9, 10): 1000 × fase (mais 10 por acerto no chefe)
 * ========================================================================== */
import type { GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import {
  COLORS,
  Particles,
  choice,
  clamp,
  clear,
  drawSprite,
  drawText,
  glowRect,
  randInt,
  rectsOverlap,
} from '../engine/draw';

const W = 400;
const H = 440;

const PLAYER_W = 26;
const PLAYER_H = 16;
const PLAYER_Y = 406;
const PLAYER_SPEED = 190;
const PLAYER_MAX_SHOTS = 2;
const PLAYER_FIRE_COOLDOWN = 0.22;

const BARRIER_Y = 348;
const BARRIER_COLS = 22;
const BARRIER_ROWS = 15;
const BARRIER_CELL = 2; // 44x30 px cada barreira

const UFO_Y = 26;
const UFO_W = 32;
const UFO_H = 14;
const UFO_SCORES = [50, 100, 150, 200, 250, 300] as const;

/* ---------------------------- Sprites pixel art --------------------------- */

const PLAYER_SPRITE = [
  '......W......',
  '.....WCW.....',
  '.....WCW.....',
  '.CCCCCCCCCCC.',
  'CCWCCCCCCCWCC',
  'CCCCCCCCCCCCC',
  'CCCCCCCCCCCCC',
  'C..CCCCCCC..C',
];

const SQUID_FRAMES: [readonly string[], readonly string[]] = [
  [
    '...PP...',
    '..PPPP..',
    '.PPPPPP.',
    'PP.PP.PP',
    'PPPPPPPP',
    '..P..P..',
    '.P.PP.P.',
    'P.P..P.P',
  ],
  [
    '...PP...',
    '..PPPP..',
    '.PPPPPP.',
    'PP.PP.PP',
    'PPPPPPPP',
    '.P.PP.P.',
    'P......P',
    '.P....P.',
  ],
];

const CRAB_FRAMES: [readonly string[], readonly string[]] = [
  [
    '..B.....B..',
    '...B...B...',
    '..BBBBBBB..',
    '.BB.BBB.BB.',
    'BBBBBBBBBBB',
    'B.BBBBBBB.B',
    'B.B.....B.B',
    '...BB.BB...',
  ],
  [
    '..B.....B..',
    'B..B...B..B',
    'B.BBBBBBB.B',
    'BBB.BBB.BBB',
    'BBBBBBBBBBB',
    '.BBBBBBBBB.',
    '..B.....B..',
    '.B.......B.',
  ],
];

const OCTO_FRAMES: [readonly string[], readonly string[]] = [
  [
    '....GGGG....',
    '.GGGGGGGGGG.',
    'GGGGGGGGGGGG',
    'GGG..GG..GGG',
    'GGGGGGGGGGGG',
    '...GG..GG...',
    '..GG.GG.GG..',
    'GG........GG',
  ],
  [
    '....GGGG....',
    '.GGGGGGGGGG.',
    'GGGGGGGGGGGG',
    'GGG..GG..GGG',
    'GGGGGGGGGGGG',
    '..GGG..GGG..',
    '.GG..GG..GG.',
    '..GG....GG..',
  ],
];

const UFO_SPRITE = [
  '.....RRRRRR.....',
  '...RRRRRRRRRR...',
  '..RRRRRRRRRRRR..',
  '.RR.YY.RR.YY.RR.',
  'RRRRRRRRRRRRRRRR',
  '..RRR..RR..RRR..',
  '...R........R...',
];

const BOSS_SPRITES: Record<number, readonly string[]> = {
  3: [
    '......BBBBBBBB......',
    '....BBBBWWWWBBBB....',
    '..BBBBWWWWWWWWBBBB..',
    '.BBB.BB.BBBB.BB.BBB.',
    'BBBBBBBBBBBBBBBBBBBB',
    'BB.BBBBBBBBBBBBBB.BB',
    'BB..BBB..BB..BBB..BB',
    '....BB........BB....',
  ],
  6: [
    '....PPPP....PPPP....',
    '..PPPPPPPPPPPPPPPP..',
    '.PPPPWWPPPPPPWWPPPP.',
    'PPP.WWRRPPPPRRWW.PPP',
    'PPPPPPPPPPPPPPPPPPPP',
    '.PPPP.PPPPPPPP.PPPP.',
    '..PP.PP..PP..PP.PP..',
    '.P......P..P......P.',
  ],
  9: [
    '..OO....OOOO....OO..',
    '.OOOO..OOOOOO..OOOO.',
    'OOOOOORROOOORROOOOOO',
    'OOOOWWRROOOORRWWOOOO',
    'OOOOOOOOOOOOOOOOOOOO',
    '.OOOO.OOOOOOOO.OOOO.',
    '..OO.OO..OO..OO.OO..',
    '.O...O........O...O.',
  ],
  10: [
    '....RRRRRRRRRRRR....',
    '..RRRRYYYYYYYYRRRR..',
    '.RRRRYYWWWWWWYYRRRR.',
    'RRR.YYWRRRRRRWYY.RRR',
    'RRRRRRRRRRRRRRRRRRRR',
    'RRRR.RRRRRRRRRR.RRRR',
    'RRR..RRR.RR.RRR..RRR',
    '.R....R......R....R.',
  ],
};

/* ----------------------------- Tipos e dados ------------------------------ */

type InvaderKind = 'octo' | 'crab' | 'squid';
type EnemyShotKind = 'normal' | 'bolt' | 'zigzag' | 'aimed';

interface Invader {
  x: number;
  y: number;
  w: number;
  h: number;
  col: number;
  row: number;
  kind: InvaderKind;
  pts: number;
  alive: boolean;
}

interface Bullet {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  kind?: EnemyShotKind;
  phase?: number;
  baseX?: number;
}

interface Barrier {
  x: number;
  y: number;
  cells: Uint8Array;
}

interface Ufo {
  x: number;
  y: number;
  vx: number;
  pts: number;
}

interface Boss {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  baseY: number;
  hp: number;
  maxHp: number;
  attackTimer: number;
  patternIndex: number;
  burstLeft: number;
  burstTimer: number;
  flashTimer: number;
  dashTimer: number;
  phaseTime: number;
  name: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Star {
  x: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
}

interface WaveConfig {
  isBoss: boolean;
  rows: number;
  cols: number;
  startY: number;
  barriers: number;
  stepDelayMax: number;
  stepDelayMin: number;
  dropY: number;
  fireInterval: number;
  maxEnemyShots: number;
  shotSpeed: number;
  shotTypes: EnemyShotKind[];
  bossHp: number;
  bossName: string;
}

function getWaveConfig(level: number, density: number): WaveConfig {
  const isBoss = level === 3 || level === 6 || level === 9 || level === 10;
  const barrierCounts = [4, 4, 4, 3, 3, 3, 2, 2, 2, 1];
  const baseRows = [4, 4, 0, 5, 5, 0, 5, 6, 0, 0][level - 1];
  const baseCols = [8, 9, 0, 9, 10, 0, 10, 10, 0, 0][level - 1];

  const colDelta = density > 1.05 ? 1 : density < 0.9 ? -1 : 0;
  const cols = isBoss ? 0 : clamp(baseCols + colDelta, 7, 11);
  const rows = isBoss ? 0 : baseRows;

  const bossHpMap: Record<number, number> = { 3: 28, 6: 44, 9: 60, 10: 78 };
  const bossNames: Record<number, string> = {
    3: 'NAVE BATEDORA',
    6: 'CRUZADOR ÔNIX',
    9: 'DESTRUIDOR',
    10: 'NAVE-MÃE ÔMEGA',
  };

  const shotTypes: EnemyShotKind[] = ['normal'];
  if (level >= 2) shotTypes.push('bolt');
  if (level >= 4) shotTypes.push('zigzag');
  if (level >= 5) shotTypes.push('aimed');

  return {
    isBoss,
    rows,
    cols,
    startY: 50 + (level - 1) * 5,
    barriers: barrierCounts[level - 1],
    stepDelayMax: Math.max(0.24, 0.56 - level * 0.036),
    stepDelayMin: Math.max(0.035, 0.065 - level * 0.003),
    dropY: level >= 7 ? 14 : 11,
    fireInterval: Math.max(0.38, 1.15 - level * 0.085),
    maxEnemyShots: Math.min(7, 2 + Math.floor(level * 0.6)),
    shotSpeed: 135 + level * 11,
    shotTypes,
    bossHp: Math.round((bossHpMap[level] ?? 30) * (0.85 + density * 0.15)),
    bossName: bossNames[level] ?? 'CHEFE',
  };
}

function makeBarrierTemplate(): Uint8Array {
  const cells = new Uint8Array(BARRIER_COLS * BARRIER_ROWS);
  for (let r = 0; r < BARRIER_ROWS; r++) {
    for (let c = 0; c < BARRIER_COLS; c++) {
      // Chanfros no topo
      if (r + c < 4 || r + (BARRIER_COLS - 1 - c) < 4) continue;
      // Arco inferior
      if (r >= 11 && c >= 6 && c <= 15) continue;
      if (r === 10 && c >= 7 && c <= 14) continue;
      cells[r * BARRIER_COLS + c] = 1;
    }
  }
  return cells;
}

const BARRIER_TEMPLATE = makeBarrierTemplate();

const createInvaders: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const particles = new Particles();

  let level = 1;
  let score = 0;
  let lives = Math.max(1, 3 + diff.extraLives);
  let state: 'ready' | 'play' | 'dead' | 'levelDone' | 'over' = 'ready';
  let stateTimer = 1.5;
  let won = false;
  let gameOverSent = false;
  let time = 0;

  // Jogador
  let playerX = (W - PLAYER_W) / 2;
  let fireCooldown = 0;
  let playerShots: Bullet[] = [];

  // Inimigos e tiros
  let cfg: WaveConfig = getWaveConfig(1, diff.density);
  let invaders: Invader[] = [];
  let totalInvaders = 0;
  let aliveCount = 0;
  let marchDir = 1;
  let marchTimer = 0;
  let animFrame: 0 | 1 = 0;
  let stepSfxCooldown = 0;

  let enemyShots: Bullet[] = [];
  let enemyFireTimer = 0;

  // Barreiras
  let barriers: Barrier[] = [];

  // UFO
  let ufo: Ufo | null = null;
  let ufoTimer = 10;

  // Chefe
  let boss: Boss | null = null;

  // Textos flutuantes & estrelas
  let floats: FloatingText[] = [];
  const stars: Star[] = Array.from({ length: 56 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    speed: 10 + Math.random() * 24,
    size: Math.random() < 0.25 ? 2 : 1,
    alpha: 0.25 + Math.random() * 0.55,
  }));

  function addScore(pts: number) {
    score += pts;
    events.score(score);
  }

  function addFloat(x: number, y: number, text: string, color: string) {
    floats.push({ x, y, text, color, life: 0.9 });
  }

  function buildBarriers(count: number) {
    barriers = [];
    const bw = BARRIER_COLS * BARRIER_CELL;
    const span = W - 40;
    for (let i = 0; i < count; i++) {
      const cx = 20 + ((i + 0.5) / count) * span;
      barriers.push({
        x: Math.round(cx - bw / 2),
        y: BARRIER_Y,
        cells: new Uint8Array(BARRIER_TEMPLATE),
      });
    }
  }

  function buildWave() {
    invaders = [];
    boss = null;
    ufo = null;
    playerShots = [];
    enemyShots = [];

    if (cfg.isBoss) {
      const sprite = BOSS_SPRITES[level] ?? BOSS_SPRITES[3];
      const scale = 3;
      const bw = sprite[0].length * scale;
      const bh = sprite.length * scale;
      boss = {
        x: (W - bw) / 2,
        y: 52,
        baseY: 52,
        w: bw,
        h: bh,
        vx: (68 + level * 6) * diff.speed,
        hp: cfg.bossHp,
        maxHp: cfg.bossHp,
        attackTimer: 1.1,
        patternIndex: 0,
        burstLeft: 0,
        burstTimer: 0,
        flashTimer: 0,
        dashTimer: 0,
        phaseTime: 0,
        name: cfg.bossName,
      };
      totalInvaders = 1;
      aliveCount = 1;
      sfx.play('boss');
      return;
    }

    const pitchX = cfg.cols >= 11 ? 28 : 30;
    const pitchY = 26;
    const formationW = (cfg.cols - 1) * pitchX + 24;
    const startX = Math.round((W - formationW) / 2);

    for (let r = 0; r < cfg.rows; r++) {
      let kind: InvaderKind = 'octo';
      let pts = 10;
      let spriteW = 24;
      if (r === 0) {
        kind = 'squid';
        pts = 30;
        spriteW = 16;
      } else if (r <= Math.floor(cfg.rows / 2)) {
        kind = 'crab';
        pts = 20;
        spriteW = 22;
      }
      const xOffset = Math.round((24 - spriteW) / 2);
      for (let c = 0; c < cfg.cols; c++) {
        invaders.push({
          x: startX + c * pitchX + xOffset,
          y: cfg.startY + r * pitchY,
          w: spriteW,
          h: 16,
          col: c,
          row: r,
          kind,
          pts,
          alive: true,
        });
      }
    }
    totalInvaders = invaders.length;
    aliveCount = totalInvaders;
    marchDir = 1;
    marchTimer = 0;
    animFrame = 0;
    enemyFireTimer = 1.0;
    ufoTimer = randInt(10, 16);
  }

  function setupLevel(resetBarriers = true) {
    cfg = getWaveConfig(level, diff.density);
    if (resetBarriers) buildBarriers(cfg.barriers);
    buildWave();
    playerX = (W - PLAYER_W) / 2;
    fireCooldown = 0;
    events.level(level);
    events.progress(0);
    events.message(
      cfg.isBoss ? `FASE ${level} – CHEFE!` : `FASE ${level}`,
      cfg.isBoss ? cfg.bossName : `${cfg.rows * cfg.cols} INVASORES`,
      1500,
    );
    state = 'ready';
    stateTimer = 1.5;
  }

  function updateProgress() {
    if (boss) {
      events.progress(clamp(1 - boss.hp / boss.maxHp, 0, 1));
    } else if (totalInvaders > 0) {
      events.progress(clamp((totalInvaders - aliveCount) / totalInvaders, 0, 1));
    }
  }

  function triggerGameOver(victory: boolean, subtitle?: string) {
    won = victory;
    state = 'over';
    stateTimer = victory ? 1.6 : 1.3;
    if (victory) {
      sfx.play('win');
      events.message('VITÓRIA!', 'TERRA SALVA!', 1800);
    } else {
      sfx.play('gameover');
      if (subtitle) events.message('FIM DE JOGO', subtitle, 1400);
    }
  }

  function killPlayer(invasion = false) {
    sfx.play('die');
    particles.burst(playerX + PLAYER_W / 2, PLAYER_Y + PLAYER_H / 2, COLORS.red, 26, 130, 3);
    particles.burst(playerX + PLAYER_W / 2, PLAYER_Y + PLAYER_H / 2, COLORS.yellow, 14, 90, 2);
    playerShots = [];
    enemyShots = [];
    enemyFireTimer = 0.9;
    if (boss) {
      boss.burstLeft = 0;
      boss.attackTimer = 1.0;
    }
    if (invasion) {
      lives = 0;
      events.lives(0);
      triggerGameOver(false, 'INVASÃO CONCLUÍDA!');
      return;
    }
    lives--;
    events.lives(lives);
    if (lives <= 0) {
      triggerGameOver(false);
    } else {
      state = 'dead';
      stateTimer = 1.2;
    }
  }

  function completeCurrentLevel() {
    events.progress(1);
    if (level >= MAX_LEVEL) {
      triggerGameOver(true);
    } else {
      events.levelComplete(level);
      state = 'levelDone';
      stateTimer = 1.8;
    }
  }

  /* ----------------------- Colisão com barreiras -------------------------- */

  function damageBarrierAt(b: Barrier, hitX: number, hitY: number, radiusCells: number) {
    const lc = Math.floor((hitX - b.x) / BARRIER_CELL);
    const lr = Math.floor((hitY - b.y) / BARRIER_CELL);
    for (let r = lr - radiusCells; r <= lr + radiusCells; r++) {
      if (r < 0 || r >= BARRIER_ROWS) continue;
      for (let c = lc - radiusCells; c <= lc + radiusCells; c++) {
        if (c < 0 || c >= BARRIER_COLS) continue;
        const distSq = (r - lr) * (r - lr) + (c - lc) * (c - lc);
        if (distSq <= radiusCells * radiusCells + (Math.random() < 0.35 ? 1 : 0)) {
          b.cells[r * BARRIER_COLS + c] = 0;
        }
      }
    }
  }

  function checkBulletBarrier(bullet: Bullet, fromPlayer: boolean): boolean {
    for (const b of barriers) {
      const bw = BARRIER_COLS * BARRIER_CELL;
      const bh = BARRIER_ROWS * BARRIER_CELL;
      if (!rectsOverlap(bullet, { x: b.x, y: b.y, w: bw, h: bh })) continue;

      const c0 = clamp(Math.floor((bullet.x - b.x) / BARRIER_CELL), 0, BARRIER_COLS - 1);
      const c1 = clamp(Math.floor((bullet.x + bullet.w - b.x) / BARRIER_CELL), 0, BARRIER_COLS - 1);
      const r0 = clamp(Math.floor((bullet.y - b.y) / BARRIER_CELL), 0, BARRIER_ROWS - 1);
      const r1 = clamp(Math.floor((bullet.y + bullet.h - b.y) / BARRIER_CELL), 0, BARRIER_ROWS - 1);

      // Varre na direção do projétil para atingir a borda correta
      const rStart = fromPlayer ? r1 : r0;
      const rEnd = fromPlayer ? r0 - 1 : r1 + 1;
      const rStep = fromPlayer ? -1 : 1;

      for (let r = rStart; r !== rEnd; r += rStep) {
        for (let c = c0; c <= c1; c++) {
          if (b.cells[r * BARRIER_COLS + c]) {
            const hx = b.x + c * BARRIER_CELL + BARRIER_CELL / 2;
            const hy = b.y + r * BARRIER_CELL + BARRIER_CELL / 2;
            const rad = !fromPlayer && bullet.kind === 'zigzag' ? 3 : 2;
            damageBarrierAt(b, hx, hy, rad);
            particles.burst(hx, hy, COLORS.green, 5, 45, 2);
            return true;
          }
        }
      }
    }
    return false;
  }

  function erodeBarriersByInvaders() {
    for (const inv of invaders) {
      if (!inv.alive) continue;
      for (const b of barriers) {
        const bw = BARRIER_COLS * BARRIER_CELL;
        const bh = BARRIER_ROWS * BARRIER_CELL;
        if (!rectsOverlap(inv, { x: b.x, y: b.y, w: bw, h: bh })) continue;
        const c0 = clamp(Math.floor((inv.x - b.x) / BARRIER_CELL), 0, BARRIER_COLS - 1);
        const c1 = clamp(Math.floor((inv.x + inv.w - b.x) / BARRIER_CELL), 0, BARRIER_COLS - 1);
        const r0 = clamp(Math.floor((inv.y - b.y) / BARRIER_CELL), 0, BARRIER_ROWS - 1);
        const r1 = clamp(Math.floor((inv.y + inv.h - b.y) / BARRIER_CELL), 0, BARRIER_ROWS - 1);
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            b.cells[r * BARRIER_COLS + c] = 0;
          }
        }
      }
    }
  }

  /* -------------------------- Lógica de combate --------------------------- */

  function spawnEnemyShot(x: number, y: number, kind: EnemyShotKind) {
    const speed = cfg.shotSpeed * diff.speed;
    if (kind === 'normal') {
      enemyShots.push({ x: x - 1.5, y, w: 3, h: 8, vx: 0, vy: speed, kind });
    } else if (kind === 'bolt') {
      enemyShots.push({ x: x - 1.5, y, w: 3, h: 10, vx: 0, vy: speed * 1.32, kind });
    } else if (kind === 'zigzag') {
      enemyShots.push({ x: x - 2, y, w: 4, h: 10, vx: 0, vy: speed * 0.95, kind, phase: 0, baseX: x - 2 });
    } else {
      // aimed
      const targetX = playerX + PLAYER_W / 2;
      const dx = targetX - x;
      const dy = Math.max(80, PLAYER_Y - y);
      const len = Math.hypot(dx, dy);
      const spd = speed * 1.1;
      enemyShots.push({
        x: x - 2,
        y,
        w: 4,
        h: 8,
        vx: (dx / len) * spd * 0.85,
        vy: (dy / len) * spd,
        kind,
      });
    }
    sfx.play('enemyShoot');
  }

  function updateInvaders(dt: number) {
    if (aliveCount <= 0) return;
    const ratio = aliveCount / Math.max(1, totalInvaders);
    // Aceleração exponencial clássica conforme restam menos invasores
    const interval = (cfg.stepDelayMin + (cfg.stepDelayMax - cfg.stepDelayMin) * Math.pow(ratio, 1.35)) / diff.speed;

    marchTimer += dt;
    stepSfxCooldown = Math.max(0, stepSfxCooldown - dt);

    if (marchTimer >= interval) {
      marchTimer -= interval;
      const stepX = 6 * marchDir;
      let hitEdge = false;
      for (const inv of invaders) {
        if (!inv.alive) continue;
        const nx = inv.x + stepX;
        if (nx < 8 || nx + inv.w > W - 8) {
          hitEdge = true;
          break;
        }
      }

      if (hitEdge) {
        marchDir = -marchDir;
        for (const inv of invaders) {
          if (inv.alive) inv.y += cfg.dropY;
        }
        erodeBarriersByInvaders();
      } else {
        for (const inv of invaders) {
          if (inv.alive) inv.x += stepX;
        }
        erodeBarriersByInvaders();
      }

      animFrame = animFrame === 0 ? 1 : 0;
      if (stepSfxCooldown <= 0) {
        sfx.play('step');
        stepSfxCooldown = Math.max(0.11, interval * 0.9);
      }

      // Verifica se algum invasor alcançou a altura do jogador
      for (const inv of invaders) {
        if (inv.alive && inv.y + inv.h >= PLAYER_Y) {
          killPlayer(true);
          return;
        }
      }
    }

    // Disparos dos invasores (apenas o mais baixo de cada coluna)
    enemyFireTimer -= dt;
    if (enemyFireTimer <= 0 && enemyShots.length < cfg.maxEnemyShots) {
      const bottomByCol = new Map<number, Invader>();
      for (const inv of invaders) {
        if (!inv.alive) continue;
        const prev = bottomByCol.get(inv.col);
        if (!prev || inv.row > prev.row) bottomByCol.set(inv.col, inv);
      }
      const shooters = Array.from(bottomByCol.values());
      if (shooters.length > 0) {
        // Viés para atirar perto da coluna do jogador conforme diff.ai
        let shooter = choice(shooters);
        if (Math.random() < 0.35 * diff.ai) {
          const pcx = playerX + PLAYER_W / 2;
          shooter = shooters.reduce((best, cur) =>
            Math.abs(cur.x + cur.w / 2 - pcx) < Math.abs(best.x + best.w / 2 - pcx) ? cur : best,
          );
        }
        const kind = choice(cfg.shotTypes);
        spawnEnemyShot(shooter.x + shooter.w / 2, shooter.y + shooter.h, kind);
      }
      const jitter = 0.65 + Math.random() * 0.7;
      enemyFireTimer = (cfg.fireInterval / diff.ai) * jitter;
    }

    // Disco voador bônus
    if (!ufo && aliveCount >= 5) {
      ufoTimer -= dt;
      if (ufoTimer <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        ufo = {
          x: dir === 1 ? -UFO_W : W,
          y: UFO_Y,
          vx: dir * (95 + level * 5) * diff.speed,
          pts: choice(UFO_SCORES),
        };
        ufoTimer = randInt(12, 19);
      }
    } else if (ufo) {
      ufo.x += ufo.vx * dt;
      if ((ufo.vx > 0 && ufo.x > W + 10) || (ufo.vx < 0 && ufo.x + UFO_W < -10)) {
        ufo = null;
      }
    }
  }

  function fireBossFan(cx: number, cy: number, count: number, spreadRad: number, speed: number, kind: EnemyShotKind) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const angle = Math.PI / 2 + t * spreadRad;
      enemyShots.push({
        x: cx - 2,
        y: cy,
        w: 4,
        h: 9,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        kind,
      });
    }
    sfx.play('enemyShoot');
  }

  function updateBoss(dt: number) {
    if (!boss) return;
    boss.phaseTime += dt;
    if (boss.flashTimer > 0) boss.flashTimer = Math.max(0, boss.flashTimer - dt);

    const enraged = boss.hp <= boss.maxHp * 0.5;
    const speedMult = enraged ? 1.28 : 1;

    // Movimento diferenciado por chefe
    if (level === 3) {
      boss.x += boss.vx * speedMult * dt;
      boss.y = boss.baseY + Math.sin(boss.phaseTime * 2.2) * 10;
    } else if (level === 6) {
      boss.x += boss.vx * speedMult * dt;
      boss.y = boss.baseY + Math.sin(boss.phaseTime * 3.1) * 18;
    } else if (level === 9) {
      // Dash rápido periódico
      boss.dashTimer -= dt;
      const dashBoost = boss.dashTimer > 0 && boss.dashTimer < 0.35 ? 2.1 : 1;
      if (boss.dashTimer <= 0) boss.dashTimer = enraged ? 2.2 : 3.0;
      boss.x += boss.vx * speedMult * dashBoost * dt;
      boss.y = boss.baseY + Math.sin(boss.phaseTime * 2.6) * 14;
    } else {
      // Chefe 10: figura-8 dinâmica + descida em fúria
      boss.x += boss.vx * speedMult * dt;
      const rageOffset = enraged ? 14 : 0;
      boss.y = boss.baseY + rageOffset + Math.sin(boss.phaseTime * 3.4) * 16;
    }

    if (boss.x < 12) {
      boss.x = 12;
      boss.vx = Math.abs(boss.vx);
    } else if (boss.x + boss.w > W - 12) {
      boss.x = W - 12 - boss.w;
      boss.vx = -Math.abs(boss.vx);
    }

    const cx = boss.x + boss.w / 2;
    const cy = boss.y + boss.h;

    // Rajada em andamento
    if (boss.burstLeft > 0) {
      boss.burstTimer -= dt;
      if (boss.burstTimer <= 0) {
        boss.burstLeft--;
        boss.burstTimer = enraged ? 0.13 : 0.17;
        const spreadX = (boss.burstLeft % 2 === 0 ? -1 : 1) * 14;
        spawnEnemyShot(cx + spreadX, cy, level >= 9 ? 'aimed' : 'bolt');
      }
    }

    // Seleção de padrão de ataque
    boss.attackTimer -= dt;
    if (boss.attackTimer <= 0) {
      const p = boss.patternIndex % 3;
      boss.patternIndex++;
      const spd = (150 + level * 8) * diff.speed * (enraged ? 1.12 : 1);

      if (level === 3) {
        if (p === 0) fireBossFan(cx, cy, 3, 0.55, spd, 'normal');
        else if (p === 1) boss.burstLeft = enraged ? 4 : 3;
        else {
          spawnEnemyShot(boss.x + 12, cy, 'bolt');
          spawnEnemyShot(boss.x + boss.w - 12, cy, 'bolt');
        }
        boss.attackTimer = (enraged ? 1.1 : 1.45) / diff.ai;
      } else if (level === 6) {
        if (p === 0) fireBossFan(cx, cy, enraged ? 5 : 4, 0.8, spd, 'normal');
        else if (p === 1) boss.burstLeft = enraged ? 5 : 4;
        else {
          spawnEnemyShot(boss.x + 10, cy, 'zigzag');
          spawnEnemyShot(boss.x + boss.w - 10, cy, 'zigzag');
        }
        boss.attackTimer = (enraged ? 0.95 : 1.3) / diff.ai;
      } else if (level === 9) {
        if (p === 0) fireBossFan(cx, cy, enraged ? 5 : 4, 0.9, spd, 'bolt');
        else if (p === 1) boss.burstLeft = enraged ? 6 : 4;
        else {
          spawnEnemyShot(boss.x + 8, cy, 'zigzag');
          spawnEnemyShot(cx, cy, 'aimed');
          spawnEnemyShot(boss.x + boss.w - 8, cy, 'zigzag');
        }
        boss.attackTimer = (enraged ? 0.88 : 1.15) / diff.ai;
      } else {
        // Chefe final fase 10
        if (p === 0) fireBossFan(cx, cy, enraged ? 7 : 5, 1.05, spd, 'bolt');
        else if (p === 1) {
          boss.burstLeft = enraged ? 6 : 5;
          spawnEnemyShot(boss.x + 10, cy, 'zigzag');
          spawnEnemyShot(boss.x + boss.w - 10, cy, 'zigzag');
        } else {
          fireBossFan(cx, cy, 3, 0.45, spd * 1.1, 'aimed');
        }
        boss.attackTimer = (enraged ? 0.8 : 1.05) / diff.ai;
      }
    }
  }

  function updateBullets(dt: number) {
    // Tiros do jogador
    for (let i = playerShots.length - 1; i >= 0; i--) {
      const s = playerShots[i];
      s.y += s.vy * dt;
      if (s.y + s.h < 0) {
        playerShots.splice(i, 1);
        continue;
      }

      if (checkBulletBarrier(s, true)) {
        playerShots.splice(i, 1);
        continue;
      }

      // Colisão tiro do jogador vs tiro inimigo
      let shotHitEnemyBullet = false;
      for (let j = enemyShots.length - 1; j >= 0; j--) {
        if (rectsOverlap(s, enemyShots[j])) {
          const es = enemyShots[j];
          particles.burst(es.x + es.w / 2, es.y + es.h / 2, COLORS.yellow, 6, 65, 2);
          enemyShots.splice(j, 1);
          playerShots.splice(i, 1);
          addScore(5);
          sfx.play('hit');
          shotHitEnemyBullet = true;
          break;
        }
      }
      if (shotHitEnemyBullet) continue;

      // Colisão vs UFO
      if (ufo && rectsOverlap(s, { x: ufo.x, y: ufo.y, w: UFO_W, h: UFO_H })) {
        addScore(ufo.pts);
        addFloat(ufo.x + UFO_W / 2, ufo.y + 6, `+${ufo.pts}`, COLORS.yellow);
        particles.burst(ufo.x + UFO_W / 2, ufo.y + UFO_H / 2, COLORS.red, 22, 110, 3);
        sfx.play('coin');
        ufo = null;
        playerShots.splice(i, 1);
        continue;
      }

      // Colisão vs Chefe
      if (boss && rectsOverlap(s, boss)) {
        playerShots.splice(i, 1);
        boss.hp--;
        boss.flashTimer = 0.08;
        addScore(10);
        particles.burst(s.x, s.y, COLORS.white, 6, 70, 2);
        updateProgress();
        if (boss.hp <= 0) {
          const bonus = 1000 * level;
          addScore(bonus);
          addFloat(boss.x + boss.w / 2, boss.y + boss.h / 2, `+${bonus}`, COLORS.yellow);
          particles.burst(boss.x + boss.w / 2, boss.y + boss.h / 2, COLORS.orange, 42, 160, 4);
          particles.burst(boss.x + boss.w / 2, boss.y + boss.h / 2, COLORS.red, 28, 120, 3);
          sfx.play('explode');
          boss = null;
          enemyShots = [];
          completeCurrentLevel();
          return;
        } else {
          sfx.play('hit');
        }
        continue;
      }

      // Colisão vs Invasores
      for (const inv of invaders) {
        if (!inv.alive) continue;
        if (rectsOverlap(s, inv)) {
          inv.alive = false;
          aliveCount--;
          playerShots.splice(i, 1);
          addScore(inv.pts);
          const col =
            inv.kind === 'squid' ? COLORS.pink : inv.kind === 'crab' ? COLORS.blue : COLORS.green;
          particles.burst(inv.x + inv.w / 2, inv.y + inv.h / 2, col, 14, 90, 2);
          sfx.play('explode');
          updateProgress();
          if (aliveCount <= 0) {
            enemyShots = [];
            completeCurrentLevel();
            return;
          }
          break;
        }
      }
    }

    // Tiros inimigos
    const playerBox = { x: playerX + 2, y: PLAYER_Y + 3, w: PLAYER_W - 4, h: PLAYER_H - 4 };
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const s = enemyShots[i];
      if (s.kind === 'zigzag') {
        s.phase = (s.phase ?? 0) + dt * 14;
        s.x = (s.baseX ?? s.x) + Math.sin(s.phase) * 5;
      } else {
        s.x += s.vx * dt;
      }
      s.y += s.vy * dt;

      if (s.y > H || s.x + s.w < 0 || s.x > W) {
        enemyShots.splice(i, 1);
        continue;
      }

      if (checkBulletBarrier(s, false)) {
        enemyShots.splice(i, 1);
        continue;
      }

      if (rectsOverlap(s, playerBox)) {
        enemyShots.splice(i, 1);
        killPlayer(false);
        return;
      }
    }
  }

  function updateStars(dt: number) {
    for (const st of stars) {
      st.y += st.speed * dt;
      if (st.y > H) {
        st.y = -2;
        st.x = Math.random() * W;
      }
    }
  }

  function updateFloats(dt: number) {
    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].y -= 22 * dt;
      floats[i].life -= dt;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
  }

  /* ---------------------------- Inicialização ----------------------------- */

  events.score(0);
  events.lives(lives);
  setupLevel(true);

  return {
    update(dt) {
      time += dt;
      updateStars(dt);
      particles.update(dt);
      updateFloats(dt);

      switch (state) {
        case 'ready':
          stateTimer -= dt;
          if (stateTimer <= 0) state = 'play';
          break;

        case 'play': {
          // Movimento do jogador
          const mx = input.axisX();
          playerX = clamp(playerX + mx * PLAYER_SPEED * dt, 8, W - PLAYER_W - 8);

          // Tiro do jogador
          fireCooldown = Math.max(0, fireCooldown - dt);
          if ((input.pressed('a') || input.down('a')) && fireCooldown <= 0 && playerShots.length < PLAYER_MAX_SHOTS) {
            playerShots.push({
              x: playerX + PLAYER_W / 2 - 1.5,
              y: PLAYER_Y - 8,
              w: 3,
              h: 9,
              vx: 0,
              vy: -360,
            });
            fireCooldown = PLAYER_FIRE_COOLDOWN;
            sfx.play('shoot');
          }

          if (boss) updateBoss(dt);
          else updateInvaders(dt);

          if (state === 'play') updateBullets(dt);
          break;
        }

        case 'dead':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            playerX = (W - PLAYER_W) / 2;
            state = 'ready';
            stateTimer = 1.0;
          }
          break;

        case 'levelDone':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            level++;
            setupLevel(true);
          }
          break;

        case 'over':
          stateTimer -= dt;
          if (stateTimer <= 0 && !gameOverSent) {
            gameOverSent = true;
            events.gameOver({ score, level, won });
          }
          break;
      }
    },

    render() {
      clear(ctx, W, H, 0, COLORS.bg);

      // Campo estelar
      for (const st of stars) {
        ctx.globalAlpha = st.alpha;
        ctx.fillStyle = COLORS.white;
        ctx.fillRect(Math.round(st.x), Math.round(st.y), st.size, st.size);
      }
      ctx.globalAlpha = 1;

      // Linha de base / defesa terrestre
      ctx.fillStyle = COLORS.green;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(8, PLAYER_Y + PLAYER_H + 6, W - 16, 2);
      ctx.globalAlpha = 1;

      // Barreiras destrutíveis
      for (const b of barriers) {
        ctx.fillStyle = COLORS.green;
        for (let r = 0; r < BARRIER_ROWS; r++) {
          for (let c = 0; c < BARRIER_COLS; c++) {
            if (b.cells[r * BARRIER_COLS + c]) {
              ctx.fillRect(b.x + c * BARRIER_CELL, b.y + r * BARRIER_CELL, BARRIER_CELL, BARRIER_CELL);
            }
          }
        }
      }

      // UFO bônus
      if (ufo) {
        drawSprite(ctx, UFO_SPRITE, ufo.x, ufo.y, 2, { R: COLORS.red, Y: COLORS.yellow });
      }

      // Invasores
      const squidRows = SQUID_FRAMES[animFrame];
      const crabRows = CRAB_FRAMES[animFrame];
      const octoRows = OCTO_FRAMES[animFrame];
      for (const inv of invaders) {
        if (!inv.alive) continue;
        if (inv.kind === 'squid') {
          drawSprite(ctx, squidRows, inv.x, inv.y, 2, { P: COLORS.pink });
        } else if (inv.kind === 'crab') {
          drawSprite(ctx, crabRows, inv.x, inv.y, 2, { B: COLORS.blue });
        } else {
          drawSprite(ctx, octoRows, inv.x, inv.y, 2, { G: COLORS.green });
        }
      }

      // Chefe + barra de vida
      if (boss) {
        const sprite = BOSS_SPRITES[level] ?? BOSS_SPRITES[3];
        const flash = boss.flashTimer > 0;
        const palette = flash
          ? { B: COLORS.white, W: COLORS.white, P: COLORS.white, R: COLORS.white, O: COLORS.white, Y: COLORS.white }
          : {
              B: COLORS.blue,
              W: COLORS.white,
              P: COLORS.purple,
              R: COLORS.red,
              O: COLORS.orange,
              Y: COLORS.yellow,
            };
        drawSprite(ctx, sprite, boss.x, boss.y, 3, palette);

        // Barra de vida do chefe no topo
        const barW = 220;
        const barH = 8;
        const bx = (W - barW) / 2;
        const by = 18;
        ctx.fillStyle = COLORS.darkGray;
        ctx.fillRect(bx, by, barW, barH);
        const ratio = clamp(boss.hp / boss.maxHp, 0, 1);
        const barColor = ratio > 0.5 ? COLORS.purple : ratio > 0.25 ? COLORS.orange : COLORS.red;
        glowRect(ctx, bx, by, Math.round(barW * ratio), barH, barColor, 6);
        ctx.strokeStyle = COLORS.white;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, barW, barH);
        drawText(ctx, boss.name, W / 2, 7, { size: 7, color: COLORS.yellow, align: 'center' });
      }

      // Tiros do jogador
      for (const s of playerShots) {
        glowRect(ctx, s.x, s.y, s.w, s.h, COLORS.blue, 8);
      }

      // Tiros inimigos
      for (const s of enemyShots) {
        const col =
          s.kind === 'bolt'
            ? COLORS.yellow
            : s.kind === 'zigzag'
              ? COLORS.orange
              : s.kind === 'aimed'
                ? COLORS.red
                : COLORS.white;
        glowRect(ctx, s.x, s.y, s.w, s.h, col, 6);
      }

      // Nave do jogador
      const showPlayer = state !== 'dead' && !(state === 'over' && !won);
      if (showPlayer) {
        const blink = state === 'ready' && Math.floor(time * 12) % 2 === 0;
        if (!blink || state !== 'ready') {
          drawSprite(ctx, PLAYER_SPRITE, playerX, PLAYER_Y, 2, {
            C: COLORS.blue,
            W: COLORS.white,
          });
        }
      }

      particles.render(ctx);

      // Pontos flutuantes
      for (const f of floats) {
        drawText(ctx, f.text, f.x, f.y, {
          size: 9,
          color: f.color,
          align: 'center',
          alpha: clamp(f.life / 0.9, 0, 1),
          glow: 6,
        });
      }

      // Mensagem de pronto
      if (state === 'ready') {
        drawText(ctx, 'PRONTO!', W / 2, H / 2 + 12, {
          size: 16,
          color: COLORS.yellow,
          align: 'center',
          glow: 10,
        });
        drawText(ctx, 'DEFENDA A TERRA!', W / 2, H / 2 + 36, {
          size: 8,
          color: COLORS.white,
          align: 'center',
        });
      }
    },
  };
};

export default createInvaders;
