/* ==========================================================================
 * BREAKOUT – Quebra-blocos arcade com 10 fases, física robusta e power-ups.
 * Pontuação: 10 × resistência por golpe + 50 × arred(fase / 2) ao destruir
 * (×1.35 com bola FOGO) + bônus de fase (150 × fase + 50 × vidas).
 * ========================================================================== */
import type { GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import { COLORS, Particles, bevelBlock, clamp, drawText, glowRect } from '../engine/draw';

const ARENA_LEFT = 6;
const ARENA_RIGHT = 394;
const ARENA_TOP = 26;
const ARENA_W = ARENA_RIGHT - ARENA_LEFT; // 388

const COLS = 11;
const BRICK_W = 32;
const BRICK_H = 14;
const BRICK_GAP = 2;
const GRID_W = COLS * BRICK_W + (COLS - 1) * BRICK_GAP; // 372
const GRID_X = ARENA_LEFT + Math.floor((ARENA_W - GRID_W) / 2); // 14
const GRID_Y = 40;

const PADDLE_Y = 442;
const PADDLE_H = 12;
const BALL_R = 5;
const MAX_BALLS = 9;
const POWERUP_W = 24;
const POWERUP_H = 13;
const POWERUP_SPEED = 108;

type PowerType = 'E' | 'M' | 'S' | 'F' | 'L';

interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  indestructible: boolean;
  special: boolean;
  power: PowerType | null;
  row: number;
  hitFlash: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  attached: boolean;
  attachOffset: number;
  trail: { x: number; y: number }[];
  piercedIds: Set<number>;
}

interface PowerUp {
  x: number;
  y: number;
  vy: number;
  type: PowerType;
}

interface FloatText {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  max: number;
}

interface LevelDef {
  name: string;
  rows: string[];
}

// '.' = vazio, '1'..'3' = resistência, '#' = indestrutível (cinza)
const LEVEL_DEFS: LevelDef[] = [
  {
    name: 'ARCO-ÍRIS',
    rows: [
      '12111211121',
      '11111111111',
      '11111111111',
      '11111111111',
      '11111111111',
    ],
  },
  {
    name: 'PIRÂMIDE',
    rows: [
      '.....2.....',
      '....212....',
      '...21112...',
      '..2111112..',
      '.111121111.',
      '11111111111',
    ],
  },
  {
    name: 'XADREZ',
    rows: [
      '2.2.2.2.2.2',
      '.1.1.1.1.1.',
      '2.1.2.2.1.2',
      '.1.1.1.1.1.',
      '1.2.1.1.2.1',
      '.#...1...#.',
    ],
  },
  {
    name: 'INVASOR',
    rows: [
      '..1.....1..',
      '...1...1...',
      '..2222222..',
      '.223222322.',
      '22222222222',
      '2.2222222.2',
      '2.1.....1.2',
      '...##.##...',
    ],
  },
  {
    name: 'CORAÇÃO',
    rows: [
      '.33.....33.',
      '3223...3223',
      '32123.32123',
      '32112321123',
      '.321111123.',
      '..3211123..',
      '...32123...',
      '.#..323..#.',
      '.....3.....',
    ],
  },
  {
    name: 'COLUNAS',
    rows: [
      '3.2.3.3.2.3',
      '2.1.2.2.1.2',
      '2.1.2.2.1.2',
      '1.1.1.1.1.1',
      '1.2.1.1.2.1',
      '#.1.#.#.1.#',
      '1.1.1.1.1.1',
    ],
  },
  {
    name: 'DIAMANTE',
    rows: [
      '.....3.....',
      '....323....',
      '...32123...',
      '..3211123..',
      '.#2112112#.',
      '..3211123..',
      '...32123...',
      '....323....',
      '.....#.....',
    ],
  },
  {
    name: 'FORTALEZA',
    rows: [
      '3.3.3.3.3.3',
      '333.222.333',
      '32111111123',
      '32122122123',
      '##2111112##',
      '3.2111112.3',
      '#..#...#..#',
    ],
  },
  {
    name: 'ESPIRAL',
    rows: [
      '33333.33333',
      '3...2.2...3',
      '3.222.222.3',
      '3.2.....2.3',
      '2.1.333.1.2',
      '2.1..#..1.2',
      '1.111.111.1',
      '#.........#',
    ],
  },
  {
    name: 'CIDADELA',
    rows: [
      '33.33333.33',
      '32223332223',
      '22112321122',
      '21133333112',
      '#221222122#',
      '2.2111112.2',
      '1.#.2.2.#.1',
      '.1.......1.',
    ],
  },
];

const ROW_COLORS_HP1 = [COLORS.red, COLORS.orange, COLORS.yellow, COLORS.green, COLORS.blue, COLORS.pink, COLORS.purple];
const ROW_COLORS_HP2 = ['#b81d48', '#b86a0a', '#b39a00', '#1d990b', '#008ab3', '#b33885', '#762bb8'];
const ROW_COLORS_HP3 = ['#5c0c22', '#5c3305', '#594b00', '#0d4a05', '#004259', '#591642', '#39125c'];

const POWER_META: Record<PowerType, { color: string; label: string; name: string }> = {
  E: { color: COLORS.blue, label: 'E', name: 'LARGA!' },
  M: { color: COLORS.green, label: 'M', name: 'MULTIBOLA!' },
  S: { color: COLORS.yellow, label: 'S', name: 'LENTA!' },
  F: { color: COLORS.orange, label: 'F', name: 'FOGO!' },
  L: { color: COLORS.pink, label: 'L', name: 'VIDA +1!' },
};

const createBreakout: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const particles = new Particles();

  let level = 1;
  let score = 0;
  let lives = Math.max(1, 3 + diff.extraLives);
  let state: 'ready' | 'play' | 'dead' | 'levelDone' | 'over' = 'ready';
  let stateTimer = 1.1;
  let winning = false;
  let time = 0;
  let levelPlayTime = 0;

  let bricks: Brick[] = [];
  let totalDestructible = 0;
  let destroyedCount = 0;
  let nextBrickId = 1;

  let paddleX = (ARENA_LEFT + ARENA_RIGHT) / 2 - 38;
  let paddleW = 76;
  let paddleVx = 0;
  let paddleFlash = 0;

  let balls: Ball[] = [];
  let powerUps: PowerUp[] = [];
  let floatTexts: FloatText[] = [];

  let expandTimer = 0;
  let slowTimer = 0;
  let fireTimer = 0;

  let lastPointerMoved = input.pointer?.moved ?? 0;
  let pointerControl = false;

  const basePaddleWidth = () => Math.round(76 - (level - 1) * 2.2);
  const targetPaddleWidth = () =>
    expandTimer > 0 ? Math.min(132, Math.round(basePaddleWidth() * 1.5)) : basePaddleWidth();

  const currentBallSpeed = () => {
    const levelBase = (225 + (level - 1) * 15) * diff.speed;
    const progressRatio = totalDestructible > 0 ? destroyedCount / totalDestructible : 0;
    const ramp = 1 + Math.min(0.26, levelPlayTime * 0.0035 + progressRatio * 0.14);
    let mod = 1;
    if (fireTimer > 0) mod = 1.28;
    else if (slowTimer > 0) mod = 0.68;
    return levelBase * ramp * mod;
  };

  function addFloat(text: string, x: number, y: number, color: string) {
    floatTexts.push({ text, x: clamp(x, ARENA_LEFT + 34, ARENA_RIGHT - 34), y, color, life: 0.85, max: 0.85 });
  }

  function addScore(pts: number) {
    score += pts;
    events.score(score);
  }

  function updateProgress() {
    const p = totalDestructible > 0 ? clamp(destroyedCount / totalDestructible, 0, 1) : 1;
    events.progress(p);
  }

  function spawnAttachedBall() {
    balls = [
      {
        x: paddleX + paddleW / 2,
        y: PADDLE_Y - BALL_R - 0.5,
        vx: 0,
        vy: 0,
        attached: true,
        attachOffset: 0,
        trail: [],
        piercedIds: new Set<number>(),
      },
    ];
  }

  function pickPowerType(allowLife: boolean): PowerType {
    const r = Math.random();
    if (allowLife && r < 0.08) return 'L';
    if (r < 0.34) return 'E';
    if (r < 0.60) return 'M';
    if (r < 0.82) return 'F';
    return 'S';
  }

  function setupLevel() {
    const def = LEVEL_DEFS[(level - 1) % LEVEL_DEFS.length];
    bricks = [];
    powerUps = [];
    floatTexts = [];
    expandTimer = 0;
    slowTimer = 0;
    fireTimer = 0;
    levelPlayTime = 0;
    destroyedCount = 0;
    paddleW = basePaddleWidth();
    paddleX = clamp((ARENA_LEFT + ARENA_RIGHT - paddleW) / 2, ARENA_LEFT, ARENA_RIGHT - paddleW);
    paddleVx = 0;

    for (let r = 0; r < def.rows.length; r++) {
      const rowStr = def.rows[r];
      for (let c = 0; c < COLS; c++) {
        const ch = rowStr[c] ?? '.';
        if (ch === '.') continue;
        const indestructible = ch === '#';
        let hp = indestructible ? 999 : Number(ch);
        if (!indestructible) {
          if (diff.density > 1.05 && hp < 3 && Math.random() < 0.28) hp++;
          else if (diff.density < 0.9 && hp > 1 && Math.random() < 0.3) hp--;
        }
        bricks.push({
          id: nextBrickId++,
          x: GRID_X + c * (BRICK_W + BRICK_GAP),
          y: GRID_Y + r * (BRICK_H + BRICK_GAP),
          w: BRICK_W,
          h: BRICK_H,
          hp,
          maxHp: hp,
          indestructible,
          special: false,
          power: null,
          row: r,
          hitFlash: 0,
        });
      }
    }

    // Seleciona blocos especiais piscantes entre os destrutíveis
    const destructibles = bricks.filter((b) => !b.indestructible);
    totalDestructible = destructibles.length;

    const specialCount = clamp(Math.round(3 + level * 0.35), 3, Math.min(7, destructibles.length));
    // Embaralhamento parcial para escolher blocos especiais distintos
    const pool = [...destructibles];
    let lifeAssigned = false;
    for (let i = 0; i < specialCount && pool.length > 0; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      const picked = pool.splice(idx, 1)[0];
      picked.special = true;
      const pType = pickPowerType(!lifeAssigned && (lives < 3 || Math.random() < 0.45));
      if (pType === 'L') lifeAssigned = true;
      picked.power = pType;
    }

    spawnAttachedBall();
    events.level(level);
    updateProgress();
    events.message(`FASE ${level}`, def.name, 1400);
    state = 'ready';
    stateTimer = 1.1;
  }

  function launchAttachedBalls() {
    let launched = false;
    const speed = currentBallSpeed();
    for (const b of balls) {
      if (!b.attached) continue;
      b.attached = false;
      const offsetNorm = clamp(b.attachOffset / Math.max(1, paddleW / 2), -0.6, 0.6);
      const nudge = clamp(paddleVx / 480, -0.35, 0.35);
      let angle = (offsetNorm * 0.55 + nudge) * 0.85;
      if (Math.abs(angle) < 0.14) angle = paddleVx < 0 ? -0.22 : 0.22;
      b.vx = Math.sin(angle) * speed;
      b.vy = -Math.cos(angle) * speed;
      launched = true;
    }
    if (launched) sfx.play('shoot');
  }

  function updatePaddle(dt: number) {
    const prevX = paddleX;
    const targetW = targetPaddleWidth();
    if (Math.abs(paddleW - targetW) > 0.2) {
      const center = paddleX + paddleW / 2;
      paddleW += (targetW - paddleW) * Math.min(1, dt * 12);
      paddleX = center - paddleW / 2;
    } else {
      paddleW = targetW;
    }

    const ax = input.axisX();
    if (ax !== 0) {
      pointerControl = false;
      const keySpeed = 320 + level * 8;
      paddleX += ax * keySpeed * dt;
    } else if (input.pointer) {
      const p = input.pointer;
      if (p.moved !== lastPointerMoved) {
        lastPointerMoved = p.moved;
        if (performance.now() - p.moved < 500) pointerControl = true;
      }
      if (p.down || (pointerControl && performance.now() - p.moved < 350)) {
        const desired = p.x - paddleW / 2;
        paddleX += (desired - paddleX) * Math.min(1, dt * 28);
      }
    }

    paddleX = clamp(paddleX, ARENA_LEFT, ARENA_RIGHT - paddleW);
    paddleVx = (paddleX - prevX) / Math.max(dt, 1e-4);
  }

  function activatePowerUp(p: PowerUp) {
    sfx.play('powerup');
    paddleFlash = 0.25;
    const meta = POWER_META[p.type];
    addFloat(meta.name, p.x, PADDLE_Y - 14, meta.color);
    particles.burst(p.x, PADDLE_Y, meta.color, 14, 90, 2);

    switch (p.type) {
      case 'E':
        expandTimer = 12;
        break;
      case 'M': {
        // Lança bolas presas primeiro e adiciona +2 bolas a partir de uma bola em jogo
        launchAttachedBalls();
        const src = balls[0];
        if (src && balls.length < MAX_BALLS) {
          const speed = Math.hypot(src.vx, src.vy) || currentBallSpeed();
          const baseAngle = Math.atan2(src.vy, src.vx);
          const toAdd = Math.min(2, MAX_BALLS - balls.length);
          for (let i = 0; i < toAdd; i++) {
            const delta = i === 0 ? -0.38 : 0.38;
            const ang = baseAngle + delta;
            let vx = Math.cos(ang) * speed;
            let vy = Math.sin(ang) * speed;
            if (Math.abs(vy) < speed * 0.25) vy = (vy >= 0 ? 1 : -1) * speed * 0.35;
            const norm = speed / Math.hypot(vx, vy);
            vx *= norm;
            vy *= norm;
            balls.push({
              x: src.x,
              y: src.y,
              vx,
              vy,
              attached: false,
              attachOffset: 0,
              trail: [],
              piercedIds: new Set<number>(),
            });
          }
        }
        break;
      }
      case 'S':
        slowTimer = 10;
        fireTimer = 0;
        break;
      case 'F':
        fireTimer = 6.5;
        slowTimer = 0;
        break;
      case 'L':
        lives = Math.min(6, lives + 1);
        events.lives(lives);
        sfx.play('coin');
        break;
    }
  }

  function brickColor(b: Brick): string {
    if (b.indestructible) return COLORS.gray;
    const idx = b.row % ROW_COLORS_HP1.length;
    if (b.hp >= 3) return ROW_COLORS_HP3[idx];
    if (b.hp === 2) return ROW_COLORS_HP2[idx];
    return ROW_COLORS_HP1[idx];
  }

  function damageBrick(b: Brick) {
    if (b.indestructible) {
      b.hitFlash = 0.14;
      sfx.play('bounce');
      particles.burst(b.x + b.w / 2, b.y + b.h / 2, COLORS.white, 5, 60, 2);
      return;
    }

    const hitRes = b.hp;
    const fireBonus = fireTimer > 0 ? 1.35 : 1;
    let pts = Math.round(10 * hitRes * fireBonus);
    b.hp--;
    b.hitFlash = 0.18;

    if (b.hp <= 0) {
      destroyedCount++;
      const breakPts = Math.round(50 * Math.round(level / 2) * fireBonus);
      pts += breakPts;
      addScore(pts);
      updateProgress();
      sfx.play('hit');

      const col = b.special ? COLORS.yellow : ROW_COLORS_HP1[b.row % ROW_COLORS_HP1.length];
      particles.burst(b.x + b.w / 2, b.y + b.h / 2, col, 14, 110, 2.5);
      if (fireTimer > 0 || b.special) {
        addFloat(`+${pts}`, b.x + b.w / 2, b.y + b.h / 2, col);
      }

      if (b.special && b.power) {
        powerUps.push({
          x: b.x + b.w / 2,
          y: b.y + b.h / 2,
          vy: POWERUP_SPEED,
          type: b.power,
        });
      }
    } else {
      addScore(pts);
      sfx.play('bounce');
      particles.burst(b.x + b.w / 2, b.y + b.h / 2, ROW_COLORS_HP1[b.row % ROW_COLORS_HP1.length], 6, 70, 2);
    }
  }

  function normalizeBallSpeed(ball: Ball) {
    const target = currentBallSpeed();
    const mag = Math.hypot(ball.vx, ball.vy);
    if (mag < 1e-4) {
      ball.vx = target * 0.35;
      ball.vy = -target * 0.93;
      return;
    }
    let vx = (ball.vx / mag) * target;
    let vy = (ball.vy / mag) * target;
    // Evita ângulo quase horizontal infinito
    const minVy = target * 0.22;
    if (Math.abs(vy) < minVy) {
      vy = (vy >= 0 ? 1 : -1) * minVy;
      const rem = Math.sqrt(Math.max(0, target * target - vy * vy));
      vx = (vx >= 0 ? 1 : -1) * rem;
    }
    ball.vx = vx;
    ball.vy = vy;
  }

  function stepBallSubstep(ball: Ball, subDt: number) {
    ball.x += ball.vx * subDt;
    ball.y += ball.vy * subDt;

    // Paredes laterais e teto
    if (ball.x - BALL_R < ARENA_LEFT) {
      ball.x = ARENA_LEFT + BALL_R;
      ball.vx = Math.abs(ball.vx);
      sfx.play('bounce');
    } else if (ball.x + BALL_R > ARENA_RIGHT) {
      ball.x = ARENA_RIGHT - BALL_R;
      ball.vx = -Math.abs(ball.vx);
      sfx.play('bounce');
    }

    if (ball.y - BALL_R < ARENA_TOP) {
      ball.y = ARENA_TOP + BALL_R;
      ball.vy = Math.abs(ball.vy);
      sfx.play('bounce');
    }

    // Colisão com a plataforma
    if (ball.vy > 0) {
      const cx = clamp(ball.x, paddleX, paddleX + paddleW);
      const cy = clamp(ball.y, PADDLE_Y, PADDLE_Y + PADDLE_H);
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      if (dx * dx + dy * dy <= BALL_R * BALL_R) {
        const hit = clamp((ball.x - (paddleX + paddleW / 2)) / Math.max(1, paddleW / 2), -1, 1);
        const angle = hit * (Math.PI * 0.37); // até ~66.6 graus
        const speed = currentBallSpeed();
        ball.vx = Math.sin(angle) * speed + clamp(paddleVx * 0.06, -24, 24);
        ball.vy = -Math.cos(angle) * speed;
        ball.y = PADDLE_Y - BALL_R - 0.1;
        normalizeBallSpeed(ball);
        ball.piercedIds.clear();
        sfx.play('bounce');
        particles.burst(ball.x, PADDLE_Y, fireTimer > 0 ? COLORS.orange : COLORS.blue, 6, 65, 2);
      }
    }

    // Colisão com blocos (menor penetração por sub-passo)
    const isPiercing = fireTimer > 0;
    let bestBrick: Brick | null = null;
    let bestDistSq = Infinity;
    const stillInside = new Set<number>();

    for (let i = 0; i < bricks.length; i++) {
      const br = bricks[i];
      if (br.hp <= 0) continue;
      const cx = clamp(ball.x, br.x, br.x + br.w);
      const cy = clamp(ball.y, br.y, br.y + br.h);
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq <= BALL_R * BALL_R) {
        if (isPiercing && !br.indestructible) {
          stillInside.add(br.id);
          if (!ball.piercedIds.has(br.id)) {
            ball.piercedIds.add(br.id);
            damageBrick(br);
          }
        } else if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestBrick = br;
        }
      }
    }

    if (isPiercing) {
      for (const id of ball.piercedIds) {
        if (!stillInside.has(id)) ball.piercedIds.delete(id);
      }
    }

    if (bestBrick) {
      const penLeft = ball.x + BALL_R - bestBrick.x;
      const penRight = bestBrick.x + bestBrick.w - (ball.x - BALL_R);
      const penTop = ball.y + BALL_R - bestBrick.y;
      const penBottom = bestBrick.y + bestBrick.h - (ball.y - BALL_R);
      const minX = Math.min(penLeft, penRight);
      const minY = Math.min(penTop, penBottom);

      if (minX < minY) {
        if (penLeft < penRight) {
          ball.x = bestBrick.x - BALL_R - 0.05;
          ball.vx = -Math.abs(ball.vx);
        } else {
          ball.x = bestBrick.x + bestBrick.w + BALL_R + 0.05;
          ball.vx = Math.abs(ball.vx);
        }
      } else {
        if (penTop < penBottom) {
          ball.y = bestBrick.y - BALL_R - 0.05;
          ball.vy = -Math.abs(ball.vy);
        } else {
          ball.y = bestBrick.y + bestBrick.h + BALL_R + 0.05;
          ball.vy = Math.abs(ball.vy);
        }
      }

      normalizeBallSpeed(ball);
      damageBrick(bestBrick);
    }

    // Remove blocos destruídos nesta iteração
    if (bricks.some((b) => b.hp <= 0)) {
      bricks = bricks.filter((b) => b.hp > 0);
    }
  }

  function completeCurrentLevel() {
    const bonus = 150 * level + lives * 50;
    addScore(bonus);
    powerUps = [];
    if (level >= MAX_LEVEL) {
      winning = true;
      state = 'over';
      stateTimer = 1.6;
      sfx.play('win');
      events.message('VITÓRIA!', `BÔNUS +${bonus}`, 1600);
    } else {
      events.levelComplete(level);
      addFloat(`FASE +${bonus}`, (ARENA_LEFT + ARENA_RIGHT) / 2, g.height / 2, COLORS.yellow);
      state = 'levelDone';
      stateTimer = 1.9;
    }
  }

  function loseLife() {
    sfx.play('die');
    particles.burst(paddleX + paddleW / 2, PADDLE_Y, COLORS.red, 22, 120, 3);
    lives--;
    events.lives(lives);
    powerUps = [];
    expandTimer = 0;
    slowTimer = 0;
    fireTimer = 0;
    if (lives <= 0) {
      state = 'over';
      stateTimer = 1.2;
    } else {
      state = 'dead';
      stateTimer = 1.1;
    }
  }

  function updatePlay(dt: number) {
    levelPlayTime += dt;
    updatePaddle(dt);

    if (expandTimer > 0) expandTimer = Math.max(0, expandTimer - dt);
    if (slowTimer > 0) slowTimer = Math.max(0, slowTimer - dt);
    if (fireTimer > 0) fireTimer = Math.max(0, fireTimer - dt);
    if (paddleFlash > 0) paddleFlash = Math.max(0, paddleFlash - dt);

    for (const b of bricks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    // Lançar bola presa com 'a' ou clique/toque no canvas
    if (input.pressed('a') || input.tapped) {
      launchAttachedBalls();
    }

    // Atualiza bolas
    const aliveBalls: Ball[] = [];
    for (const ball of balls) {
      if (ball.attached) {
        ball.x = clamp(paddleX + paddleW / 2 + ball.attachOffset, ARENA_LEFT + BALL_R, ARENA_RIGHT - BALL_R);
        ball.y = PADDLE_Y - BALL_R - 0.5;
        aliveBalls.push(ball);
        continue;
      }

      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 6) ball.trail.shift();

      normalizeBallSpeed(ball);
      const speed = Math.hypot(ball.vx, ball.vy);
      const steps = Math.max(1, Math.ceil((speed * dt) / 2.5));
      const subDt = dt / steps;
      for (let s = 0; s < steps; s++) {
        stepBallSubstep(ball, subDt);
        if (destroyedCount >= totalDestructible) break;
      }

      if (ball.y - BALL_R <= g.height + 6) {
        aliveBalls.push(ball);
      }
      if (destroyedCount >= totalDestructible) break;
    }
    balls = aliveBalls;

    // Atualiza power-ups caindo
    const nextPowerUps: PowerUp[] = [];
    for (const p of powerUps) {
      p.y += p.vy * dt;
      const overlapsPaddle =
        p.x + POWERUP_W / 2 >= paddleX &&
        p.x - POWERUP_W / 2 <= paddleX + paddleW &&
        p.y + POWERUP_H / 2 >= PADDLE_Y &&
        p.y - POWERUP_H / 2 <= PADDLE_Y + PADDLE_H;
      if (overlapsPaddle) {
        activatePowerUp(p);
      } else if (p.y - POWERUP_H / 2 <= g.height) {
        nextPowerUps.push(p);
      }
    }
    powerUps = nextPowerUps;

    // Checa conclusão de fase ou perda de vida
    if (destroyedCount >= totalDestructible) {
      completeCurrentLevel();
      return;
    }

    if (balls.length === 0) {
      loseLife();
    }
  }

  setupLevel();
  events.score(0);
  events.lives(lives);

  return {
    update(dt) {
      time += dt;
      particles.update(dt);
      floatTexts = floatTexts.filter((ft) => {
        ft.y -= 26 * dt;
        ft.life -= dt;
        return ft.life > 0;
      });

      switch (state) {
        case 'ready':
          updatePaddle(dt);
          for (const b of balls) {
            if (b.attached) {
              b.x = clamp(paddleX + paddleW / 2 + b.attachOffset, ARENA_LEFT + BALL_R, ARENA_RIGHT - BALL_R);
              b.y = PADDLE_Y - BALL_R - 0.5;
            }
          }
          stateTimer -= dt;
          if (stateTimer <= 0) state = 'play';
          break;
        case 'play':
          updatePlay(dt);
          break;
        case 'dead':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            paddleW = basePaddleWidth();
            paddleX = clamp(paddleX, ARENA_LEFT, ARENA_RIGHT - paddleW);
            spawnAttachedBall();
            events.message('PRONTO!', undefined, 800);
            state = 'ready';
            stateTimer = 0.85;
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
          if (stateTimer <= 0) {
            state = 'ready';
            stateTimer = Infinity;
            events.gameOver({ score, level, won: winning });
          }
          break;
      }
    },

    render() {
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, g.width, g.height);

      // Grade sutil interna da arena
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = ARENA_LEFT; x <= ARENA_RIGHT; x += 20) {
        ctx.moveTo(x + 0.5, ARENA_TOP);
        ctx.lineTo(x + 0.5, g.height);
      }
      for (let y = ARENA_TOP; y <= g.height; y += 20) {
        ctx.moveTo(ARENA_LEFT, y + 0.5);
        ctx.lineTo(ARENA_RIGHT, y + 0.5);
      }
      ctx.stroke();

      // Moldura neon da arena (aberta embaixo)
      ctx.save();
      ctx.strokeStyle = COLORS.blue;
      ctx.shadowColor = COLORS.blue;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ARENA_LEFT - 1, g.height);
      ctx.lineTo(ARENA_LEFT - 1, ARENA_TOP - 1);
      ctx.lineTo(ARENA_RIGHT + 1, ARENA_TOP - 1);
      ctx.lineTo(ARENA_RIGHT + 1, g.height);
      ctx.stroke();
      ctx.restore();

      // Barra superior interna (info da fase e timers de power-up)
      const def = LEVEL_DEFS[(level - 1) % LEVEL_DEFS.length];
      drawText(ctx, `F${level} ${def.name}`, 10, 8, { size: 7, color: COLORS.gray });
      let badgeX = ARENA_RIGHT - 4;
      const drawBadge = (label: string, sec: number, col: string) => {
        const txt = `${label} ${Math.ceil(sec)}s`;
        drawText(ctx, txt, badgeX, 8, { size: 7, color: col, align: 'right', glow: 6 });
        badgeX -= txt.length * 7 + 8;
      };
      if (fireTimer > 0) drawBadge('FOGO', fireTimer, COLORS.orange);
      if (slowTimer > 0) drawBadge('LENTA', slowTimer, COLORS.yellow);
      if (expandTimer > 0) drawBadge('LARGA', expandTimer, COLORS.blue);

      // Blocos
      for (const b of bricks) {
        const col = b.hitFlash > 0 ? COLORS.white : brickColor(b);
        bevelBlock(ctx, b.x, b.y, b.w, b.h, col);

        if (b.indestructible) {
          // Detalhes metálicos / rebites nos 4 cantos
          ctx.fillStyle = COLORS.darkGray;
          ctx.fillRect(b.x + 3, b.y + 3, 2, 2);
          ctx.fillRect(b.x + b.w - 5, b.y + 3, 2, 2);
          ctx.fillRect(b.x + 3, b.y + b.h - 5, 2, 2);
          ctx.fillRect(b.x + b.w - 5, b.y + b.h - 5, 2, 2);
        } else {
          // Borda neon sutil para blocos resistentes
          if (b.hp >= 2) {
            ctx.strokeStyle = ROW_COLORS_HP1[b.row % ROW_COLORS_HP1.length];
            ctx.lineWidth = 1;
            ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
            // Pips de resistência restante
            for (let p = 0; p < b.hp; p++) {
              ctx.fillStyle = COLORS.white;
              ctx.fillRect(b.x + 4 + p * 4, b.y + b.h - 4, 2, 2);
            }
          }
          // Bloco especial piscante
          if (b.special) {
            const blink = Math.floor(time * 10) % 2 === 0;
            ctx.save();
            ctx.strokeStyle = blink ? COLORS.white : COLORS.yellow;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
            ctx.fillStyle = blink ? COLORS.yellow : COLORS.white;
            ctx.fillRect(b.x + b.w / 2 - 2, b.y + b.h / 2 - 2, 4, 4);
            ctx.restore();
          }
        }
      }

      // Power-ups caindo
      for (const p of powerUps) {
        const meta = POWER_META[p.type];
        const px = p.x - POWERUP_W / 2;
        const py = p.y - POWERUP_H / 2;
        glowRect(ctx, px, py, POWERUP_W, POWERUP_H, meta.color, 7);
        ctx.fillStyle = COLORS.bg2;
        ctx.fillRect(px + 2, py + 2, POWERUP_W - 4, POWERUP_H - 4);
        drawText(ctx, meta.label, p.x + 0.5, p.y + 0.5, {
          size: 8,
          color: meta.color,
          align: 'center',
          baseline: 'middle',
        });
      }

      // Plataforma
      const pVisible = !(state === 'dead' && Math.floor(time * 14) % 2 === 0);
      if (pVisible) {
        const pCol = paddleFlash > 0 ? COLORS.white : expandTimer > 0 ? COLORS.green : COLORS.blue;
        glowRect(ctx, paddleX, PADDLE_Y, paddleW, PADDLE_H, pCol, 9);
        bevelBlock(ctx, paddleX, PADDLE_Y, paddleW, PADDLE_H, pCol);
        ctx.fillStyle = COLORS.red;
        ctx.fillRect(paddleX, PADDLE_Y + 2, 6, PADDLE_H - 4);
        ctx.fillRect(paddleX + paddleW - 6, PADDLE_Y + 2, 6, PADDLE_H - 4);
        ctx.fillStyle = COLORS.white;
        ctx.fillRect(paddleX + 10, PADDLE_Y + 3, Math.max(4, paddleW - 20), 2);
      }

      // Bolas + rastro
      const ballColor = fireTimer > 0 ? COLORS.orange : slowTimer > 0 ? COLORS.blue : COLORS.white;
      const ballGlow = fireTimer > 0 ? COLORS.red : COLORS.blue;
      for (const ball of balls) {
        for (let i = 0; i < ball.trail.length; i++) {
          const t = ball.trail[i];
          const alpha = ((i + 1) / (ball.trail.length + 1)) * 0.45;
          const r = BALL_R * ((i + 1) / (ball.trail.length + 1));
          ctx.globalAlpha = alpha;
          ctx.fillStyle = ballColor;
          ctx.beginPath();
          ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.save();
        ctx.shadowColor = ballGlow;
        ctx.shadowBlur = fireTimer > 0 ? 14 : 9;
        ctx.fillStyle = ballColor;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.white;
        ctx.beginPath();
        ctx.arc(ball.x - 1, ball.y - 1, BALL_R * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      particles.render(ctx);

      // Textos flutuantes
      for (const ft of floatTexts) {
        drawText(ctx, ft.text, ft.x, ft.y, {
          size: 7,
          color: ft.color,
          align: 'center',
          alpha: clamp(ft.life / ft.max, 0, 1),
        });
      }

      // Avisos de estado
      if (state === 'ready' && stateTimer !== Infinity) {
        drawText(ctx, 'PRONTO!', g.width / 2, 270, {
          size: 16,
          color: COLORS.yellow,
          align: 'center',
          glow: 12,
        });
      } else if (state === 'play' && balls.some((b) => b.attached)) {
        const pulse = 0.55 + Math.sin(time * 6) * 0.35;
        drawText(ctx, 'ESPAÇO / TOQUE PARA LANÇAR', g.width / 2, 310, {
          size: 8,
          color: COLORS.white,
          align: 'center',
          alpha: pulse,
        });
      }
    },
  };
};

export default createBreakout;
