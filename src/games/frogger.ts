/* ==========================================================================
 * FROGGER – Travessia clássica em 13x14 células (416x448), 10 fases.
 *
 * Pontuação:
 * - +10 por linha nova alcançada (por vida)
 * - +50 por sapo na toca + 10 × segundos restantes
 * - +200 por mosca bônus coletada na toca
 * - +1000 ao completar as 5 tocas da fase
 * ========================================================================== */
import type { GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import {
  COLORS,
  Particles,
  clamp,
  clear,
  drawSprite,
  drawText,
  glowRect,
  lerp,
  randInt,
  rectsOverlap,
} from '../engine/draw';

const CELL = 32;
const COLS = 13;
const ROWS = 14;
const W = COLS * CELL; // 416
const H = ROWS * CELL; // 448

const HOP_DUR = 0.095;
const START_COL = 6;
const START_ROW = 13;

// Centros horizontais das 5 tocas na linha 0 (simétricos em 416px)
const HOME_CENTERS = [48, 128, 208, 288, 368] as const;
const HOME_HALF_W = 22;

/* ---------------------------- Sprites pixel art --------------------------- */

const FROG_IDLE = [
  '..GG....GG..',
  '.GYYG..GYYG.',
  '.GGGGGGGGGG.',
  '..GGGGGGGG..',
  '.GGGGGGGGGG.',
  'GG.GGGGGG.GG',
  'G..GGGGGG..G',
  '...GGGGGG...',
  '..GGG..GGG..',
  '.GG......GG.',
  'GG........GG',
  '............',
];

const FROG_LEAP = [
  '.GG......GG.',
  '.GYYG..GYYG.',
  '..GGGGGGGG..',
  '..GGGGGGGG..',
  '.GGGGGGGGGG.',
  'GG.GGGGGG.GG',
  '...GGGGGG...',
  '...GGGGGG...',
  '..GG....GG..',
  '..G......G..',
  '.G........G.',
  '.G........G.',
];

const FLY_SPRITE = [
  '..WW....WW..',
  '.WWWW..WWWW.',
  '..WW.YY.WW..',
  '....YYYY....',
  '...YYYYYY...',
  '....Y..Y....',
];

/* ----------------------------- Tipos e fases ------------------------------ */

type DirName = 'up' | 'down' | 'left' | 'right';
type VehicleKind = 'car' | 'racer' | 'van' | 'moto' | 'truck';
type PlatformKind = 'log' | 'turtle' | 'croc';
type TurtlePhase = 'up' | 'warn' | 'down';

interface Vehicle {
  x: number;
  w: number;
  kind: VehicleKind;
  color: string;
}

interface RoadLane {
  row: number;
  vx: number;
  trackW: number;
  vehicles: Vehicle[];
}

interface Platform {
  x: number;
  w: number;
  kind: PlatformKind;
  canDive: boolean;
  diveOffset: number;
  diveCycle: number;
}

interface RiverLane {
  row: number;
  vx: number;
  trackW: number;
  platforms: Platform[];
}

interface SnakeEnemy {
  x: number;
  vx: number;
  w: number;
  minX: number;
  maxX: number;
}

interface BonusFly {
  homeIndex: number;
  ttl: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface LevelCfg {
  timeLimit: number;
  roadScale: number;
  riverScale: number;
  diveRatio: number;
  diveCycle: number;
  crocRow1: boolean;
  crocRow3: boolean;
  hasSnake: boolean;
  snakeSpeed: number;
  shortLogs: boolean;
  shortTurtles: boolean;
}

function getLevelConfig(level: number): LevelCfg {
  return {
    timeLimit: Math.max(21, 35 - (level - 1) * 1.4),
    roadScale: 0.88 + (level - 1) * 0.11,
    riverScale: 0.85 + (level - 1) * 0.095,
    diveRatio: level === 1 ? 0 : Math.min(0.85, 0.25 + (level - 2) * 0.08),
    diveCycle: Math.max(4.4, 6.4 - level * 0.18),
    crocRow1: level >= 5,
    crocRow3: level >= 7,
    hasSnake: level >= 6,
    snakeSpeed: 52 + Math.max(0, level - 6) * 11,
    shortLogs: level >= 4,
    shortTurtles: level >= 5,
  };
}

const createFrogger: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const particles = new Particles();

  let level = 1;
  let score = 0;
  let lives = Math.max(1, 3 + diff.extraLives);
  let state: 'ready' | 'play' | 'homeHit' | 'dead' | 'levelDone' | 'over' = 'ready';
  let stateTimer = 1.4;
  let won = false;
  let gameOverSent = false;
  let time = 0;

  let cfg: LevelCfg = getLevelConfig(1);
  let timeLeft = cfg.timeLimit;
  let lastTickSec = 6;

  // Sapo
  let frogX = START_COL * CELL;
  let frogY = START_ROW * CELL;
  let frogRow = START_ROW;
  let bestRow = START_ROW;
  let facing: DirName = 'up';

  // Animação de salto
  let hopping = false;
  let hopTimer = 0;
  let hopStartX = frogX;
  let hopStartY = frogY;
  let hopTargetX = frogX;
  let hopTargetY = frogY;
  let hopStartRow = START_ROW;
  let hopTargetRow = START_ROW;
  let hopTargetHome = -1;
  let queuedDir: DirName | null = null;

  // Mundo
  let homes = [false, false, false, false, false];
  let roadLanes: RoadLane[] = [];
  let riverLanes: RiverLane[] = [];
  let snake: SnakeEnemy | null = null;
  let fly: BonusFly | null = null;
  let flyTimer = 5;
  let floats: FloatingText[] = [];

  function addScore(pts: number) {
    score += pts;
    events.score(score);
  }

  function addFloat(x: number, y: number, text: string, color: string) {
    floats.push({ x, y, text, color, life: 1.0 });
  }

  function occupiedCount() {
    let n = 0;
    for (const h of homes) if (h) n++;
    return n;
  }

  function buildRoadLanes(): RoadLane[] {
    const specs: {
      row: number;
      baseVx: number;
      kind: VehicleKind;
      w: number;
      color: string;
      baseCount: number;
      trackW: number;
    }[] = [
      { row: 7, baseVx: -52, kind: 'truck', w: 62, color: COLORS.blue, baseCount: 2, trackW: 520 },
      { row: 8, baseVx: 108, kind: 'racer', w: 30, color: COLORS.yellow, baseCount: 2, trackW: 500 },
      { row: 9, baseVx: -74, kind: 'car', w: 34, color: COLORS.pink, baseCount: 3, trackW: 510 },
      { row: 10, baseVx: 88, kind: 'moto', w: 26, color: COLORS.orange, baseCount: 3, trackW: 480 },
      { row: 11, baseVx: -62, kind: 'van', w: 44, color: COLORS.purple, baseCount: 3, trackW: 520 },
      { row: 12, baseVx: 56, kind: 'car', w: 32, color: COLORS.red, baseCount: 3, trackW: 500 },
    ];

    return specs.map((sp, idx) => {
      const bonusCount = level >= 3 && idx % 2 === 1 ? 1 : 0;
      const densityDelta = diff.density > 1.05 ? 1 : diff.density < 0.9 ? -1 : 0;
      const count = clamp(sp.baseCount + bonusCount + densityDelta, 2, 4);
      const minTrack = count * (sp.w + 68);
      const trackW = Math.max(sp.trackW, minTrack);
      const spacing = trackW / count;
      const offset = ((level * 47 + idx * 83) % Math.floor(spacing));
      const vehicles: Vehicle[] = [];
      for (let i = 0; i < count; i++) {
        vehicles.push({
          x: (offset + i * spacing) % trackW,
          w: sp.w,
          kind: sp.kind,
          color: sp.color,
        });
      }
      return {
        row: sp.row,
        vx: sp.baseVx * cfg.roadScale * diff.speed,
        trackW,
        vehicles,
      };
    });
  }

  function buildRiverLanes(): RiverLane[] {
    const lanes: RiverLane[] = [];

    // Helper para gerar plataformas espaçadas com segurança
    const makeLane = (
      row: number,
      baseVx: number,
      items: { kind: PlatformKind; w: number; canDive?: boolean }[],
      gap: number,
    ): RiverLane => {
      let total = 0;
      for (const it of items) total += it.w + gap;
      const trackW = Math.max(W + 64, total);
      const extraGap = (trackW - total) / items.length;
      const platforms: Platform[] = [];
      let cursor = (row * 43 + level * 29) % 70;
      items.forEach((it, i) => {
        platforms.push({
          x: cursor,
          w: it.w,
          kind: it.kind,
          canDive: Boolean(it.canDive),
          diveOffset: i * 1.45 + row * 0.7,
          diveCycle: cfg.diveCycle,
        });
        cursor += it.w + gap + extraGap;
      });
      return {
        row,
        vx: baseVx * cfg.riverScale * diff.speed,
        trackW,
        platforms,
      };
    };

    const logW1 = cfg.shortLogs ? 88 : 104;
    const logW3 = cfg.shortLogs ? 114 : 138;
    const logW4 = level >= 7 ? 70 : 86;
    const turtleW2 = cfg.shortTurtles ? 64 : 92;
    const turtleW5 = level >= 8 ? 64 : 92;

    // Linha 1: Troncos médios -> (com crocodilo a partir da fase 5)
    lanes.push(
      makeLane(
        1,
        54,
        [
          { kind: 'log', w: logW1 },
          { kind: cfg.crocRow1 ? 'croc' : 'log', w: cfg.crocRow1 ? 96 : logW1 },
          { kind: 'log', w: logW1 },
        ],
        64,
      ),
    );

    // Linha 2: Tartarugas <-
    lanes.push(
      makeLane(
        2,
        -62,
        [
          { kind: 'turtle', w: turtleW2, canDive: cfg.diveRatio > 0 },
          { kind: 'turtle', w: turtleW2, canDive: cfg.diveRatio >= 0.5 },
          { kind: 'turtle', w: turtleW2, canDive: false },
          { kind: 'turtle', w: turtleW2, canDive: cfg.diveRatio >= 0.35 },
        ],
        48,
      ),
    );

    // Linha 3: Troncos longos -> (crocodilo a partir da fase 7)
    lanes.push(
      makeLane(
        3,
        74,
        [
          { kind: 'log', w: logW3 },
          { kind: cfg.crocRow3 ? 'croc' : 'log', w: cfg.crocRow3 ? 96 : logW3 },
          { kind: 'log', w: logW3 - 14 },
        ],
        72,
      ),
    );

    // Linha 4: Troncos curtos <-
    lanes.push(
      makeLane(
        4,
        -52,
        [
          { kind: 'log', w: logW4 },
          { kind: 'log', w: logW4 },
          { kind: 'log', w: logW4 },
          { kind: 'log', w: logW4 },
        ],
        58,
      ),
    );

    // Linha 5: Tartarugas ->
    const row5Items =
      level >= 8
        ? [
            { kind: 'turtle' as const, w: turtleW5, canDive: cfg.diveRatio >= 0.3 },
            { kind: 'turtle' as const, w: turtleW5, canDive: false },
            { kind: 'turtle' as const, w: turtleW5, canDive: cfg.diveRatio >= 0.6 },
            { kind: 'turtle' as const, w: turtleW5, canDive: false },
          ]
        : [
            { kind: 'turtle' as const, w: turtleW5, canDive: cfg.diveRatio >= 0.3 },
            { kind: 'turtle' as const, w: turtleW5, canDive: false },
            { kind: 'turtle' as const, w: turtleW5, canDive: cfg.diveRatio >= 0.6 },
          ];
    lanes.push(makeLane(5, 58, row5Items, level >= 8 ? 52 : 62));

    return lanes;
  }

  function spawnFrog() {
    frogX = START_COL * CELL;
    frogY = START_ROW * CELL;
    frogRow = START_ROW;
    bestRow = START_ROW;
    facing = 'up';
    hopping = false;
    hopTimer = 0;
    queuedDir = null;
    timeLeft = cfg.timeLimit;
    lastTickSec = 6;
  }

  function setupLevel() {
    cfg = getLevelConfig(level);
    homes = [false, false, false, false, false];
    roadLanes = buildRoadLanes();
    riverLanes = buildRiverLanes();
    snake = cfg.hasSnake
      ? { x: 24, vx: cfg.snakeSpeed * diff.speed, w: 42, minX: 12, maxX: W - 12 }
      : null;
    fly = null;
    flyTimer = randInt(4, 8);
    spawnFrog();
    events.level(level);
    events.progress(0);
    events.message(`FASE ${level}`, level >= 5 ? 'CUIDADO COM OS CROCODILOS!' : 'LEVE OS 5 SAPOS ÀS TOCAS', 1500);
    state = 'ready';
    stateTimer = 1.5;
  }

  function getTurtlePhase(p: Platform): TurtlePhase {
    if (!p.canDive) return 'up';
    const phase = ((time + p.diveOffset) % p.diveCycle) / p.diveCycle;
    if (phase < 0.54) return 'up';
    if (phase < 0.72) return 'warn';
    if (phase < 0.91) return 'down';
    return 'up';
  }

  function killFrog(reason: 'water' | 'hit' | 'timeout' | 'home' | 'edge') {
    if (reason === 'water') {
      sfx.play('splash');
      particles.burst(frogX + CELL / 2, frogY + CELL / 2, COLORS.blue, 20, 95, 3);
      particles.burst(frogX + CELL / 2, frogY + CELL / 2, COLORS.white, 10, 65, 2);
    } else {
      sfx.play('die');
      particles.burst(frogX + CELL / 2, frogY + CELL / 2, COLORS.red, 22, 110, 3);
      particles.burst(frogX + CELL / 2, frogY + CELL / 2, COLORS.green, 12, 80, 2);
    }

    const msgMap: Record<typeof reason, string> = {
      water: 'CAIU NA ÁGUA!',
      hit: 'ATINGIDO!',
      timeout: 'TEMPO ESGOTADO!',
      home: 'TOCA OCUPADA!',
      edge: 'SAIU DA TELA!',
    };
    addFloat(clamp(frogX + CELL / 2, 48, W - 48), clamp(frogY, 24, H - 28), msgMap[reason], COLORS.red);

    lives--;
    events.lives(lives);
    hopping = false;
    queuedDir = null;

    if (lives <= 0) {
      won = false;
      state = 'over';
      stateTimer = 1.3;
      sfx.play('gameover');
    } else {
      state = 'dead';
      stateTimer = 1.1;
    }
  }

  function tryStartHop(dir: DirName) {
    if (hopping) {
      queuedDir = dir;
      return;
    }

    facing = dir;
    let nx = frogX;
    let ny = frogY;
    let nrow = frogRow;
    let targetHome = -1;

    if (dir === 'up') {
      if (frogRow === 0) return;
      nrow = frogRow - 1;
      ny = nrow * CELL;
      if (nrow === 0) {
        const cx = frogX + CELL / 2;
        for (let i = 0; i < HOME_CENTERS.length; i++) {
          if (Math.abs(cx - HOME_CENTERS[i]) <= HOME_HALF_W) {
            targetHome = i;
            nx = HOME_CENTERS[i] - CELL / 2;
            break;
          }
        }
        if (targetHome === -1) {
          // Bateu no barranco sólido entre as tocas
          sfx.play('bounce');
          return;
        }
      }
    } else if (dir === 'down') {
      if (frogRow >= ROWS - 1) return;
      nrow = frogRow + 1;
      ny = nrow * CELL;
    } else if (dir === 'left') {
      nx = frogX - CELL;
      if (frogRow >= 6 && nx < 0) return;
      if (frogRow >= 1 && frogRow <= 5 && nx < -6) return;
    } else {
      nx = frogX + CELL;
      if (frogRow >= 6 && nx + CELL > W) return;
      if (frogRow >= 1 && frogRow <= 5 && nx + CELL > W + 6) return;
    }

    // Ao pisar na calçada segura (linha 6) vindo do rio, alinha à grade de 32px
    if (nrow === 6 && frogRow === 5) {
      nx = clamp(Math.round(nx / CELL) * CELL, 0, W - CELL);
    }

    hopStartX = frogX;
    hopStartY = frogY;
    hopTargetX = nx;
    hopTargetY = ny;
    hopStartRow = frogRow;
    hopTargetRow = nrow;
    hopTargetHome = targetHome;
    hopping = true;
    hopTimer = 0;
    sfx.play('step');
  }

  function finishHop() {
    hopping = false;
    frogX = hopTargetX;
    frogY = hopTargetY;
    frogRow = hopTargetRow;

    // Pontuação por linha nova alcançada (linhas 12..1)
    if (frogRow >= 1 && frogRow < bestRow) {
      bestRow = frogRow;
      addScore(10);
    }

    // Chegada à linha 0 (tocas)
    if (frogRow === 0 && hopTargetHome >= 0) {
      if (homes[hopTargetHome]) {
        killFrog('home');
        return;
      }

      homes[hopTargetHome] = true;
      const timeBonus = Math.max(0, Math.round(timeLeft) * 10);
      let gained = 50 + timeBonus;
      if (fly && fly.homeIndex === hopTargetHome) {
        gained += 200;
        fly = null;
        sfx.play('coin');
        addFloat(HOME_CENTERS[hopTargetHome], 26, '+200 MOSCA!', COLORS.yellow);
      } else {
        sfx.play('powerup');
      }
      addScore(gained);
      addFloat(HOME_CENTERS[hopTargetHome], 46, `+${gained}`, COLORS.green);
      particles.burst(HOME_CENTERS[hopTargetHome], 16, COLORS.green, 18, 85, 2);

      const occ = occupiedCount();
      events.progress(occ / 5);

      if (occ >= 5) {
        addScore(1000);
        addFloat(W / 2, H / 2 - 20, '+1000 FASE COMPLETA!', COLORS.yellow);
        if (level >= MAX_LEVEL) {
          won = true;
          state = 'over';
          stateTimer = 1.6;
          sfx.play('win');
          events.message('VITÓRIA!', 'TRAVESSIA COMPLETA!', 1800);
        } else {
          events.levelComplete(level);
          state = 'levelDone';
          stateTimer = 1.8;
        }
      } else {
        state = 'homeHit';
        stateTimer = 0.65;
      }
      return;
    }

    // Verifica se já está em perigo ao aterrissar no rio
    if (frogRow >= 1 && frogRow <= 5) {
      checkRiverStatus(0);
    }

    if (state === 'play' && queuedDir) {
      const next = queuedDir;
      queuedDir = null;
      tryStartHop(next);
    }
  }

  function findSupportingPlatform(): { lane: RiverLane; platform: Platform } | null {
    const lane = riverLanes.find((l) => l.row === frogRow);
    if (!lane) return null;
    const cx = frogX + CELL / 2;
    for (const p of lane.platforms) {
      // Verifica instância principal e wrap-around da pista
      for (const offset of [0, -lane.trackW, lane.trackW]) {
        const px = p.x + offset;
        if (cx >= px - 3 && cx <= px + p.w + 3) {
          return { lane, platform: p };
        }
      }
    }
    return null;
  }

  function checkRiverStatus(dt: number) {
    const support = findSupportingPlatform();
    if (!support) {
      killFrog('water');
      return;
    }

    const { lane, platform } = support;
    if (platform.kind === 'turtle' && getTurtlePhase(platform) === 'down') {
      killFrog('water');
      return;
    }

    if (platform.kind === 'croc') {
      const cx = frogX + CELL / 2;
      // Zona perigosa na cabeça (frente do crocodilo, que nada para a direita)
      for (const offset of [0, -lane.trackW, lane.trackW]) {
        const px = platform.x + offset;
        if (cx >= px + platform.w - 30 && cx <= px + platform.w + 4) {
          killFrog('hit');
          return;
        }
      }
    }

    if (dt > 0) {
      frogX += lane.vx * dt;
      if (frogX < -14 || frogX + CELL > W + 14) {
        killFrog('edge');
      }
    }
  }

  function checkHazards() {
    const fBox = { x: frogX + 6, y: frogY + 6, w: CELL - 12, h: CELL - 12 };

    // Carros na avenida
    for (const lane of roadLanes) {
      const ly = lane.row * CELL;
      if (fBox.y + fBox.h <= ly + 4 || fBox.y >= ly + CELL - 4) continue;
      for (const v of lane.vehicles) {
        for (const offset of [0, -lane.trackW, lane.trackW]) {
          const vx = v.x + offset;
          if (rectsOverlap(fBox, { x: vx + 3, y: ly + 5, w: v.w - 6, h: CELL - 10 })) {
            killFrog('hit');
            return;
          }
        }
      }
    }

    // Cobra na calçada (linha 6)
    if (snake) {
      const sy = 6 * CELL;
      if (rectsOverlap(fBox, { x: snake.x + 4, y: sy + 8, w: snake.w - 8, h: CELL - 16 })) {
        killFrog('hit');
      }
    }
  }

  function updateWorld(dt: number) {
    // Atualiza veículos
    for (const lane of roadLanes) {
      for (const v of lane.vehicles) {
        v.x = (v.x + lane.vx * dt + lane.trackW) % lane.trackW;
      }
    }

    // Atualiza plataformas do rio
    for (const lane of riverLanes) {
      for (const p of lane.platforms) {
        p.x = (p.x + lane.vx * dt + lane.trackW) % lane.trackW;
      }
    }

    // Atualiza cobra na calçada
    if (snake) {
      snake.x += snake.vx * dt;
      if (snake.x <= snake.minX) {
        snake.x = snake.minX;
        snake.vx = Math.abs(snake.vx);
      } else if (snake.x + snake.w >= snake.maxX) {
        snake.x = snake.maxX - snake.w;
        snake.vx = -Math.abs(snake.vx);
      }
    }

    // Atualiza mosca bônus nas tocas
    if (fly) {
      fly.ttl -= dt;
      if (fly.ttl <= 0 || homes[fly.homeIndex]) fly = null;
    } else if (state === 'play') {
      flyTimer -= dt;
      if (flyTimer <= 0) {
        const freeIndices: number[] = [];
        for (let i = 0; i < 5; i++) if (!homes[i]) freeIndices.push(i);
        if (freeIndices.length > 0) {
          fly = {
            homeIndex: freeIndices[Math.floor(Math.random() * freeIndices.length)],
            ttl: 6.5,
          };
        }
        flyTimer = randInt(9, 14);
      }
    }
  }

  function updateFloats(dt: number) {
    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].y -= 20 * dt;
      floats[i].life -= dt;
      if (floats[i].life <= 0) floats.splice(i, 1);
    }
  }

  /* ---------------------------- Renderização ------------------------------ */

  function drawVehicle(v: Vehicle, x: number, y: number, dir: number) {
    const facingRight = dir > 0;
    const h = 22;
    const vy = y + 5;

    // Rodas
    ctx.fillStyle = COLORS.darkGray;
    ctx.fillRect(x + 4, vy - 2, 7, 3);
    ctx.fillRect(x + v.w - 11, vy - 2, 7, 3);
    ctx.fillRect(x + 4, vy + h - 1, 7, 3);
    ctx.fillRect(x + v.w - 11, vy + h - 1, 7, 3);

    // Corpo principal
    glowRect(ctx, x, vy, v.w, h, v.color, 4);

    if (v.kind === 'truck') {
      const cabW = 16;
      const cabX = facingRight ? x + v.w - cabW : x;
      const cargoX = facingRight ? x + 2 : x + cabW + 2;
      ctx.fillStyle = COLORS.white;
      ctx.fillRect(cargoX, vy + 2, v.w - cabW - 4, h - 4);
      ctx.fillStyle = COLORS.blue;
      ctx.fillRect(cabX + 2, vy + 3, cabW - 4, h - 6);
      ctx.fillStyle = '#0a1228';
      ctx.fillRect(facingRight ? cabX + cabW - 6 : cabX + 2, vy + 4, 4, h - 8);
    } else if (v.kind === 'moto') {
      ctx.fillStyle = COLORS.yellow;
      ctx.fillRect(x + 6, vy + 6, v.w - 12, h - 12);
      ctx.fillStyle = COLORS.white;
      ctx.fillRect(x + v.w / 2 - 3, vy + 4, 6, h - 8);
    } else {
      // Carro / racer / van: para-brisa e teto
      const glassX = facingRight ? x + v.w - 13 : x + 6;
      ctx.fillStyle = '#09091a';
      ctx.fillRect(glassX, vy + 4, 7, h - 8);
      if (v.kind === 'racer') {
        ctx.fillStyle = COLORS.white;
        ctx.fillRect(x + 4, vy + h / 2 - 1, v.w - 8, 2);
      }
    }

    // Faróis dianteiros e lanternas traseiras
    const frontX = facingRight ? x + v.w - 2 : x;
    const rearX = facingRight ? x : x + v.w - 2;
    ctx.fillStyle = COLORS.yellow;
    ctx.fillRect(frontX, vy + 3, 2, 4);
    ctx.fillRect(frontX, vy + h - 7, 2, 4);
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(rearX, vy + 3, 2, 4);
    ctx.fillRect(rearX, vy + h - 7, 2, 4);
  }

  function drawPlatform(p: Platform, x: number, y: number, dir: number) {
    if (p.kind === 'log') {
      const ly = y + 4;
      const lh = CELL - 8;
      ctx.fillStyle = '#6e3f1d';
      ctx.fillRect(x, ly, p.w, lh);
      ctx.fillStyle = '#9a5d2e';
      ctx.fillRect(x + 2, ly + 2, p.w - 4, 5);
      ctx.fillStyle = '#47260e';
      ctx.fillRect(x + 2, ly + lh - 5, p.w - 4, 3);
      // Anéis nas pontas e veios
      ctx.fillStyle = '#c5834a';
      ctx.fillRect(x, ly + 3, 4, lh - 6);
      ctx.fillRect(x + p.w - 4, ly + 3, 4, lh - 6);
      for (let wx = x + 16; wx < x + p.w - 14; wx += 24) {
        ctx.fillStyle = '#4f2c11';
        ctx.fillRect(wx, ly + 9, 10, 2);
      }
      return;
    }

    if (p.kind === 'turtle') {
      const phase = getTurtlePhase(p);
      if (phase === 'down') {
        // Ondulação submersa
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 4, y + 6, p.w - 8, CELL - 12);
        return;
      }

      const count = Math.max(2, Math.round(p.w / 30));
      const step = p.w / count;
      const warnBlink = phase === 'warn' && Math.floor(time * 12) % 2 === 0;
      const shellCol = warnBlink ? COLORS.orange : '#1fa84f';
      const rimCol = warnBlink ? COLORS.yellow : COLORS.green;
      const flap = Math.floor(time * 5) % 2 === 0 ? 2 : 0;

      for (let i = 0; i < count; i++) {
        const tx = x + i * step + step / 2;
        const ty = y + CELL / 2;
        if (phase === 'warn') {
          ctx.strokeStyle = 'rgba(255, 230, 0, 0.55)';
          ctx.beginPath();
          ctx.arc(tx, ty, 13, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Nadadeiras
        ctx.fillStyle = rimCol;
        ctx.fillRect(tx - 8, ty - 11 + flap, 5, 4);
        ctx.fillRect(tx + 3, ty - 11 + flap, 5, 4);
        ctx.fillRect(tx - 8, ty + 7 - flap, 5, 4);
        ctx.fillRect(tx + 3, ty + 7 - flap, 5, 4);
        // Cabeça
        const headX = dir > 0 ? tx + 9 : tx - 14;
        ctx.fillRect(headX, ty - 3, 5, 6);
        // Casco
        ctx.fillStyle = shellCol;
        ctx.fillRect(tx - 9, ty - 8, 18, 16);
        ctx.fillStyle = '#0d5e2b';
        ctx.fillRect(tx - 5, ty - 5, 10, 10);
      }
      return;
    }

    // Crocodilo (corpo seguro à esquerda, cabeça perigosa à direita)
    const cy = y + 5;
    const ch = CELL - 10;
    const bodyW = p.w - 30;
    // Corpo e cauda
    ctx.fillStyle = '#1b6b2f';
    ctx.fillRect(x, cy + 2, bodyW, ch - 4);
    ctx.fillStyle = COLORS.green;
    for (let sx = x + 6; sx < x + bodyW - 6; sx += 10) {
      ctx.fillRect(sx, cy, 5, 3);
      ctx.fillRect(sx, cy + ch - 3, 5, 3);
    }
    // Cabeça e mandíbulas animadas (zona perigosa!)
    const hx = x + bodyW;
    const jawOpen = Math.sin(time * 5) > 0;
    ctx.fillStyle = '#258a3e';
    ctx.fillRect(hx, cy + 1, 28, ch - 2);
    // Olhos vermelhos brilhantes
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(hx + 4, cy + 2, 4, 4);
    ctx.fillRect(hx + 4, cy + ch - 6, 4, 4);
    // Dentes / boca aberta
    if (jawOpen) {
      ctx.fillStyle = COLORS.red;
      ctx.fillRect(hx + 12, cy + 5, 16, ch - 10);
      ctx.fillStyle = COLORS.white;
      for (let tx = hx + 13; tx < hx + 27; tx += 5) {
        ctx.fillRect(tx, cy + 4, 2, 3);
        ctx.fillRect(tx, cy + ch - 7, 2, 3);
      }
    } else {
      ctx.fillStyle = COLORS.white;
      ctx.fillRect(hx + 16, cy + ch / 2 - 1, 10, 2);
    }
  }

  function drawFrog(x: number, y: number, dir: DirName, isLeaping: boolean, arcOffset: number) {
    const cx = x + CELL / 2;
    const cy = y + CELL / 2 - arcOffset;
    const scale = isLeaping ? 2.15 : 2;
    const sprite = isLeaping ? FROG_LEAP : FROG_IDLE;
    const sw = sprite[0].length * scale;
    const sh = sprite.length * scale;
    const angleMap: Record<DirName, number> = {
      up: 0,
      right: Math.PI / 2,
      down: Math.PI,
      left: -Math.PI / 2,
    };

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleMap[dir]);
    drawSprite(ctx, sprite, -sw / 2, -sh / 2, scale, { G: COLORS.green, Y: COLORS.yellow });
    ctx.restore();
  }

  /* ---------------------------- Inicialização ----------------------------- */

  events.score(0);
  events.lives(lives);
  setupLevel();

  return {
    update(dt) {
      time += dt;
      particles.update(dt);
      updateFloats(dt);
      updateWorld(dt);

      switch (state) {
        case 'ready':
          stateTimer -= dt;
          if (stateTimer <= 0) state = 'play';
          break;

        case 'play': {
          // Contagem regressiva da barra de tempo
          timeLeft -= dt;
          const sec = Math.ceil(timeLeft);
          if (timeLeft <= 5 && sec < lastTickSec && sec > 0) {
            lastTickSec = sec;
            sfx.play('tick');
          }
          if (timeLeft <= 0) {
            killFrog('timeout');
            return;
          }

          // Leitura de direção (1 salto por pressionamento)
          const dirs: DirName[] = ['up', 'down', 'left', 'right'];
          for (const d of dirs) {
            if (input.pressed(d)) {
              tryStartHop(d);
              break;
            }
          }

          // Atualiza salto em andamento
          if (hopping) {
            if (hopStartRow === hopTargetRow && hopStartRow >= 1 && hopStartRow <= 5) {
              const lane = riverLanes.find((l) => l.row === hopStartRow);
              if (lane) {
                hopStartX += lane.vx * dt;
                hopTargetX += lane.vx * dt;
              }
            }
            hopTimer += dt;
            const t = clamp(hopTimer / HOP_DUR, 0, 1);
            frogX = lerp(hopStartX, hopTargetX, t);
            frogY = lerp(hopStartY, hopTargetY, t);
            if (t >= 1) finishHop();
          } else if (frogRow >= 1 && frogRow <= 5) {
            checkRiverStatus(dt);
          }

          if (state === 'play') checkHazards();
          break;
        }

        case 'homeHit':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            spawnFrog();
            state = 'play';
          }
          break;

        case 'dead':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            spawnFrog();
            state = 'ready';
            stateTimer = 0.9;
          }
          break;

        case 'levelDone':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            level++;
            setupLevel();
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

      // 1. Rio (linhas 0..5)
      ctx.fillStyle = '#071b4a';
      ctx.fillRect(0, 0, W, 6 * CELL);

      // Ondas sutis da água
      ctx.fillStyle = 'rgba(0, 229, 255, 0.08)';
      for (let r = 1; r <= 5; r++) {
        const shift = ((time * (r % 2 === 0 ? -18 : 18)) % 48 + 48) % 48;
        for (let wx = -48 + shift; wx < W; wx += 48) {
          ctx.fillRect(wx, r * CELL + 14, 20, 2);
        }
      }

      // 2. Margem superior e 5 tocas (linha 0)
      ctx.fillStyle = '#144d29';
      ctx.fillRect(0, 0, W, CELL);
      ctx.fillStyle = '#1f7a3a';
      ctx.fillRect(0, 0, W, 8);
      for (let i = 0; i < HOME_CENTERS.length; i++) {
        const hx = HOME_CENTERS[i] - HOME_HALF_W;
        // Água da toca
        ctx.fillStyle = '#062052';
        ctx.fillRect(hx, 4, HOME_HALF_W * 2, CELL - 4);
        ctx.strokeStyle = COLORS.green;
        ctx.lineWidth = 1;
        ctx.strokeRect(hx, 4, HOME_HALF_W * 2, CELL - 4);

        if (homes[i]) {
          drawFrog(HOME_CENTERS[i] - CELL / 2, 1, 'down', false, 0);
        } else if (fly && fly.homeIndex === i) {
          const pulse = Math.floor(time * 8) % 2 === 0 ? 0 : -1;
          drawSprite(ctx, FLY_SPRITE, HOME_CENTERS[i] - 12, 10 + pulse, 2, {
            W: COLORS.white,
            Y: COLORS.yellow,
          });
        }
      }

      // 3. Calçada segura (linha 6) e início (linha 13)
      for (const safeRow of [6, 13]) {
        const sy = safeRow * CELL;
        ctx.fillStyle = '#191536';
        ctx.fillRect(0, sy, W, CELL);
        ctx.fillStyle = '#362e6b';
        ctx.fillRect(0, sy, W, 3);
        ctx.fillRect(0, sy + CELL - 3, W, 3);
        for (let x = 16; x < W; x += 32) {
          ctx.fillStyle = '#292354';
          ctx.fillRect(x, sy + 12, 12, 8);
        }
      }

      // 4. Avenida (linhas 7..12)
      ctx.fillStyle = '#11101d';
      ctx.fillRect(0, 7 * CELL, W, 6 * CELL);
      for (let r = 8; r <= 12; r++) {
        const ly = r * CELL;
        ctx.fillStyle = r === 10 ? COLORS.yellow : COLORS.darkGray;
        for (let dx = 8; dx < W; dx += 24) {
          ctx.fillRect(dx, ly - 1, 12, 2);
        }
      }

      // 5. Plataformas do rio
      for (const lane of riverLanes) {
        const ly = lane.row * CELL;
        for (const p of lane.platforms) {
          for (const offset of [0, -lane.trackW, lane.trackW]) {
            const px = p.x + offset;
            if (px + p.w < -10 || px > W + 10) continue;
            drawPlatform(p, px, ly, lane.vx);
          }
        }
      }

      // 6. Veículos da avenida
      for (const lane of roadLanes) {
        const ly = lane.row * CELL;
        for (const v of lane.vehicles) {
          for (const offset of [0, -lane.trackW, lane.trackW]) {
            const vx = v.x + offset;
            if (vx + v.w < -10 || vx > W + 10) continue;
            drawVehicle(v, vx, ly, lane.vx);
          }
        }
      }

      // 7. Cobra na calçada
      if (snake) {
        const sy = 6 * CELL + CELL / 2;
        const dir = snake.vx >= 0 ? 1 : -1;
        for (let i = 0; i < 6; i++) {
          const sx = snake.x + (dir > 0 ? i * 7 : snake.w - 7 - i * 7);
          const wave = Math.sin(time * 10 + i * 0.9) * 3;
          ctx.fillStyle = i === 5 ? COLORS.yellow : i % 2 === 0 ? COLORS.red : COLORS.orange;
          ctx.fillRect(sx, sy - 4 + wave, 7, 8);
        }
        // Língua bífida na cabeça
        if (Math.floor(time * 6) % 2 === 0) {
          const tx = dir > 0 ? snake.x + snake.w : snake.x - 5;
          ctx.fillStyle = COLORS.pink;
          ctx.fillRect(tx, sy - 1, 5, 2);
        }
      }

      // 8. Sapo do jogador
      const showFrog = state !== 'dead' && state !== 'homeHit' && !(state === 'over' && !won);
      if (showFrog) {
        const t = hopping ? clamp(hopTimer / HOP_DUR, 0, 1) : 0;
        const arc = hopping ? Math.sin(t * Math.PI) * 5 : 0;
        drawFrog(frogX, frogY, facing, hopping, arc);
      }

      particles.render(ctx);

      // 9. Barra de tempo na base
      const ratio = clamp(timeLeft / cfg.timeLimit, 0, 1);
      const barColor =
        ratio > 0.45 ? COLORS.green : ratio > 0.22 ? COLORS.yellow : Math.floor(time * 10) % 2 === 0 ? COLORS.red : COLORS.orange;
      drawText(ctx, 'TEMPO', 6, H - 9, { size: 6, color: COLORS.white, alpha: 0.85 });
      ctx.fillStyle = COLORS.darkGray;
      ctx.fillRect(46, H - 8, W - 54, 5);
      glowRect(ctx, 46, H - 8, Math.round((W - 54) * ratio), 5, barColor, 4);

      // 10. Textos flutuantes
      for (const f of floats) {
        drawText(ctx, f.text, f.x, f.y, {
          size: 8,
          color: f.color,
          align: 'center',
          alpha: clamp(f.life, 0, 1),
          glow: 6,
        });
      }

      if (state === 'ready') {
        drawText(ctx, 'PRONTO!', W / 2, H / 2 - 8, {
          size: 16,
          color: COLORS.yellow,
          align: 'center',
          glow: 10,
        });
        drawText(ctx, 'ATRAVESSE COM CUIDADO!', W / 2, H / 2 + 16, {
          size: 8,
          color: COLORS.white,
          align: 'center',
        });
      }
    },
  };
};

export default createFrogger;
