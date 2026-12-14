/* ==========================================================================
 * PONG – Clássico duelo de raquetes (1 Jogador vs CPU em 10 fases / 2 Jogadores).
 * 1P: 10 partidas até 5 pts | +100×fase/pt | +500×fase vitória | bônus rally.
 * 2P: partida única até 7 pts | W/S vs ↑/↓ ou multitoque esquerda/direita.
 * ========================================================================== */
import type { GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import { COLORS, Particles, clamp, clear, drawText, glowRect } from '../engine/draw';

const W = 480;
const H = 320;
const WALL_H = 6;
const TOP_Y = WALL_H;
const BOT_Y = H - WALL_H;
const PADDLE_W = 10;
const BASE_PADDLE_H = 56;
const LEFT_X = 18;
const RIGHT_X = W - 18 - PADDLE_W;
const BALL_R = 5;
const PLAYER_SPEED = 310;
const POINTER_TRACK_SPEED = 950;
const MAX_BOUNCE_ANGLE = (55 * Math.PI) / 180;
const TRAIL_LEN = 7;

interface Paddle {
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
}

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  baseY: number;
  minY: number;
  maxY: number;
  speed: number;
  dir: 1 | -1;
}

interface LevelCfg {
  baseSpeed: number;
  maxSpeed: number;
  speedGain: number;
  cpuHeight: number;
  cpuSpeed: number;
  reactX: number;
  bounces: number;
  errorMax: number;
  reactInterval: number;
  subtitle: string;
}

function getLevelConfig(level: number, diff: { speed: number; ai: number }): LevelCfg {
  const idx = level - 1;
  const cpuHeights = [56, 56, 56, 56, 56, 62, 64, 68, 70, 74];
  const bounces = [0, 0, 0, 1, 2, 2, 4, 5, 5, 5];
  const errors = [28, 23, 18, 14, 11, 8, 6, 4, 2.5, 1.5];
  const reactIntervals = [0.18, 0.14, 0.11, 0.085, 0.065, 0.05, 0.04, 0.035, 0.03, 0.025];
  const subtitles = [
    'AQUECIMENTO',
    'IA ATENTA',
    'PREVISÃO DIRETA',
    'LENDO TABELAS',
    'BARREIRAS CENTRAIS',
    'RAQUETE CPU MAIOR',
    'OBSTÁCULO MÓVEL',
    'VELOCIDADE ALTA',
    'BARREIRAS DUPLAS',
    'DESAFIO FINAL',
  ];

  return {
    baseSpeed: (200 + idx * 13) * diff.speed,
    maxSpeed: (360 + idx * 20) * diff.speed,
    speedGain: 1.045 + idx * 0.004,
    cpuHeight: cpuHeights[idx] ?? 74,
    cpuSpeed: (155 + idx * 22) * diff.ai,
    reactX: clamp(W * (0.56 - idx * 0.052) - (diff.ai - 1) * 40, 48, W * 0.72),
    bounces: bounces[idx] ?? 5,
    errorMax: (errors[idx] ?? 1.5) / diff.ai,
    reactInterval: (reactIntervals[idx] ?? 0.025) / diff.ai,
    subtitle: subtitles[idx] ?? 'DESAFIO',
  };
}

function createObstacles(level: number, speedScale: number): Obstacle[] {
  const cx = W / 2 - 5;
  if (level <= 4) return [];
  if (level === 5) {
    return [
      { x: cx, y: 66, w: 8, h: 28, baseY: 66, minY: 66, maxY: 66, speed: 0, dir: 1 },
      { x: cx, y: 226, w: 8, h: 28, baseY: 226, minY: 226, maxY: 226, speed: 0, dir: -1 },
    ];
  }
  if (level === 6) {
    return [
      { x: cx, y: 68, w: 9, h: 34, baseY: 68, minY: 68, maxY: 68, speed: 0, dir: 1 },
      { x: cx, y: 218, w: 9, h: 34, baseY: 218, minY: 218, maxY: 218, speed: 0, dir: -1 },
    ];
  }
  if (level === 7 || level === 8) {
    const h = level === 7 ? 44 : 52;
    const spd = (level === 7 ? 85 : 115) * speedScale;
    const minY = TOP_Y + 14;
    const maxY = BOT_Y - 14 - h;
    // Inicia perto do topo para manter o centro livre no saque
    return [{ x: cx, y: minY + 4, w: 10, h, baseY: minY + 4, minY, maxY, speed: spd, dir: 1 }];
  }
  // Fases 9 e 10: dois obstáculos móveis simétricos mantendo corredor central e laterais livres
  const h = level === 9 ? 36 : 42;
  const spd = (level === 9 ? 105 : 130) * speedScale;
  const upMin = TOP_Y + 14;
  const upMax = H / 2 - 14 - h;
  const dnMin = H / 2 + 14;
  const dnMax = BOT_Y - 14 - h;
  return [
    { x: cx, y: upMin, w: 10, h, baseY: upMin, minY: upMin, maxY: upMax, speed: spd, dir: 1 },
    { x: cx, y: dnMax, w: 10, h, baseY: dnMax, minY: dnMin, maxY: dnMax, speed: spd, dir: -1 },
  ];
}

const createPong: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const is2P = g.options.mode === '2p';
  const targetScore = is2P ? 7 : 5;
  const particles = new Particles();

  let level = 1;
  let score = 0;
  let p1Points = 0;
  let p2Points = 0;

  let p1: Paddle = { x: LEFT_X, y: H / 2 - BASE_PADDLE_H / 2, w: PADDLE_W, h: BASE_PADDLE_H, vy: 0 };
  let p2: Paddle = { x: RIGHT_X, y: H / 2 - BASE_PADDLE_H / 2, w: PADDLE_W, h: BASE_PADDLE_H, vy: 0 };
  let obstacles: Obstacle[] = [];

  let bx = W / 2;
  let by = H / 2;
  let vx = 0;
  let vy = 0;
  let ballSpeed = 210;

  // Rastro circular sem alocações por quadro
  const trailX = new Float32Array(TRAIL_LEN);
  const trailY = new Float32Array(TRAIL_LEN);
  let trailHead = 0;
  let trailCount = 0;

  let rally = 0;
  let rallyHitBonuses = 0;
  let obsCooldown = 0;

  // Estado da IA (1P)
  let aiTargetY = H / 2;
  let aiError = 0;
  let aiTimer = 0;

  // Controle de ponteiro (1P)
  let pointerActive = false;
  let lastPointerMoved = -1;

  // Mensagem flutuante no canvas (ex.: RALLY / PONTO)
  let toastText = '';
  let toastColor: string = COLORS.yellow;
  let toastTimer = 0;

  let state: 'ready' | 'serve' | 'play' | 'levelDone' | 'over' = 'ready';
  let stateTimer = 1.4;
  let winning = false;
  let gameEnded = false;
  let time = 0;

  function showToast(text: string, color: string, dur = 1.1) {
    toastText = text;
    toastColor = color;
    toastTimer = dur;
  }

  function resetTrail() {
    trailHead = 0;
    trailCount = 0;
  }

  function pushTrail(x: number, y: number) {
    trailX[trailHead] = x;
    trailY[trailHead] = y;
    trailHead = (trailHead + 1) % TRAIL_LEN;
    if (trailCount < TRAIL_LEN) trailCount++;
  }

  function currentMaxSpeed(): number {
    if (is2P) return 560;
    return getLevelConfig(level, diff).maxSpeed;
  }

  function currentSpeedGain(): number {
    if (is2P) return 1.06;
    return getLevelConfig(level, diff).speedGain;
  }

  function currentServeSpeed(): number {
    if (is2P) return 230 + (p1Points + p2Points) * 10;
    return getLevelConfig(level, diff).baseSpeed;
  }

  function resetBall(dir: 1 | -1) {
    bx = W / 2;
    by = H / 2;
    ballSpeed = currentServeSpeed();
    const angle = ((Math.random() * 2 - 1) * 26 * Math.PI) / 180;
    const safeAngle = Math.abs(angle) < 0.12 ? (angle >= 0 ? 0.16 : -0.16) : angle;
    vx = Math.cos(safeAngle) * ballSpeed * dir;
    vy = Math.sin(safeAngle) * ballSpeed;
    rally = 0;
    rallyHitBonuses = 0;
    obsCooldown = 0;
    resetTrail();
    for (const o of obstacles) {
      o.y = o.baseY;
    }
  }

  function pickAiError() {
    if (is2P) return;
    const cfg = getLevelConfig(level, diff);
    aiError = (Math.random() * 2 - 1) * cfg.errorMax;
  }

  function setupLevel() {
    p1Points = 0;
    p2Points = 0;
    const cfg = getLevelConfig(level, diff);
    p1 = { x: LEFT_X, y: H / 2 - BASE_PADDLE_H / 2, w: PADDLE_W, h: BASE_PADDLE_H, vy: 0 };
    p2 = {
      x: RIGHT_X,
      y: H / 2 - (is2P ? BASE_PADDLE_H : cfg.cpuHeight) / 2,
      w: PADDLE_W,
      h: is2P ? BASE_PADDLE_H : cfg.cpuHeight,
      vy: 0,
    };
    obstacles = is2P ? [] : createObstacles(level, diff.speed);
    resetBall(Math.random() < 0.5 ? 1 : -1);
    aiTargetY = H / 2;
    aiTimer = 0;
    pickAiError();

    events.level(is2P ? 1 : level);
    events.progress(is2P ? null : 0);
    if (is2P) {
      events.message('MODO 2 JOGADORES', 'ATÉ 7 PONTOS', 1400);
    } else {
      events.message(`FASE ${level}`, cfg.subtitle, 1400);
    }
    state = 'ready';
    stateTimer = 1.4;
  }

  function movePaddleToward(paddle: Paddle, targetCenterY: number, maxStep: number) {
    const targetY = clamp(targetCenterY - paddle.h / 2, TOP_Y, BOT_Y - paddle.h);
    const delta = targetY - paddle.y;
    const step = Math.abs(delta) <= maxStep ? delta : Math.sign(delta) * maxStep;
    paddle.y += step;
    paddle.vy = step;
  }

  function updatePaddles(dt: number) {
    if (is2P) {
      let touchY1: number | null = null;
      let touchY2: number | null = null;
      for (const ptr of input.pointers) {
        if (ptr.x < W / 2 && touchY1 === null) touchY1 = ptr.y;
        else if (ptr.x >= W / 2 && touchY2 === null) touchY2 = ptr.y;
      }

      // Jogador 1 (W / S ou metade esquerda)
      const j1Key = (input.key('KeyS') ? 1 : 0) - (input.key('KeyW') ? 1 : 0);
      if (j1Key !== 0) {
        const nextY = clamp(p1.y + j1Key * PLAYER_SPEED * dt, TOP_Y, BOT_Y - p1.h);
        p1.vy = (nextY - p1.y) / dt;
        p1.y = nextY;
      } else if (touchY1 !== null) {
        movePaddleToward(p1, touchY1, POINTER_TRACK_SPEED * dt);
      } else {
        p1.vy = 0;
      }

      // Jogador 2 (↑ / ↓ ou metade direita)
      const j2Key = (input.key('ArrowDown') ? 1 : 0) - (input.key('ArrowUp') ? 1 : 0);
      if (j2Key !== 0) {
        const nextY = clamp(p2.y + j2Key * PLAYER_SPEED * dt, TOP_Y, BOT_Y - p2.h);
        p2.vy = (nextY - p2.y) / dt;
        p2.y = nextY;
      } else if (touchY2 !== null) {
        movePaddleToward(p2, touchY2, POINTER_TRACK_SPEED * dt);
      } else {
        p2.vy = 0;
      }
      return;
    }

    // Modo 1P: Jogador à esquerda (W/S, ↑/↓ ou pointer/toque)
    const axis = input.axisY();
    if (axis !== 0) {
      pointerActive = false;
      const nextY = clamp(p1.y + axis * PLAYER_SPEED * dt, TOP_Y, BOT_Y - p1.h);
      p1.vy = (nextY - p1.y) / dt;
      p1.y = nextY;
    } else if (input.pointer) {
      if (input.pointer.down || input.pointer.moved !== lastPointerMoved) {
        pointerActive = true;
        lastPointerMoved = input.pointer.moved;
      }
      if (pointerActive) {
        movePaddleToward(p1, input.pointer.y, POINTER_TRACK_SPEED * dt);
      } else {
        p1.vy = 0;
      }
    } else {
      p1.vy = 0;
    }

    updateCpu(dt);
  }

  function predictBallY(bouncesMax: number): number {
    if (vx <= 0) return H / 2;
    const targetX = p2.x - BALL_R;
    const tTotal = (targetX - bx) / vx;
    if (tTotal <= 0) return by;

    if (bouncesMax === 0) {
      // Fase 3: projeção linear simples sem ricochete; fases 1-2 seguem posição atual
      return level <= 2 ? by : clamp(by + vy * tTotal, TOP_Y + BALL_R, BOT_Y - BALL_R);
    }

    const minY = TOP_Y + BALL_R;
    const maxY = BOT_Y - BALL_R;
    let simY = by;
    let simVy = vy;
    let remT = tTotal;
    let left = bouncesMax;

    while (remT > 0 && Math.abs(simVy) > 0.001) {
      const wallY = simVy > 0 ? maxY : minY;
      const tWall = (wallY - simY) / simVy;
      if (tWall >= remT || left <= 0) {
        simY = clamp(simY + simVy * remT, minY, maxY);
        break;
      }
      simY = wallY;
      simVy = -simVy;
      remT -= tWall;
      left--;
    }
    return simY;
  }

  function updateCpu(dt: number) {
    const cfg = getLevelConfig(level, diff);
    aiTimer -= dt;
    if (aiTimer <= 0) {
      aiTimer = cfg.reactInterval;
      if (vx > 0 && bx >= cfg.reactX) {
        if (level <= 2) {
          aiTargetY = by + aiError;
        } else {
          aiTargetY = predictBallY(cfg.bounces) + aiError;
        }
      } else {
        // Quando a bola vai para o jogador, retorna ao centro (mais rápido em fases altas)
        const centerWeight = level <= 2 ? 0.35 : 0.85;
        aiTargetY = H / 2 + (aiTargetY - H / 2) * (1 - centerWeight);
      }
    }

    const speedFactor = vx > 0 && bx >= cfg.reactX ? 1 : level <= 3 ? 0.42 : 0.65;
    const maxStep = cfg.cpuSpeed * speedFactor * dt;
    // Zona morta pequena para evitar tremulação
    const center = p2.y + p2.h / 2;
    if (Math.abs(aiTargetY - center) > 2) {
      movePaddleToward(p2, aiTargetY, maxStep);
    } else {
      p2.vy = 0;
    }
  }

  function updateObstacles(dt: number) {
    for (const o of obstacles) {
      if (o.speed <= 0) continue;
      o.y += o.dir * o.speed * dt;
      if (o.y <= o.minY) {
        o.y = o.minY;
        o.dir = 1;
      } else if (o.y >= o.maxY) {
        o.y = o.maxY;
        o.dir = -1;
      }
    }
  }

  function bounceOffPaddle(paddle: Paddle, isLeft: boolean) {
    const hitCenter = paddle.y + paddle.h / 2;
    const rel = clamp((by - hitCenter) / (paddle.h / 2), -1, 1);
    const angle = rel * MAX_BOUNCE_ANGLE;
    ballSpeed = Math.min(currentMaxSpeed(), ballSpeed * currentSpeedGain());
    vx = Math.cos(angle) * ballSpeed * (isLeft ? 1 : -1);
    vy = Math.sin(angle) * ballSpeed;
    bx = isLeft ? paddle.x + paddle.w + BALL_R : paddle.x - BALL_R;

    rally++;
    sfx.play('bounce');
    particles.burst(bx, by, isLeft ? COLORS.blue : COLORS.pink, 8, 95, 2);

    if (!is2P && isLeft) {
      pickAiError();
      if (rally >= 6 && rallyHitBonuses < 12) {
        const hitBonus = 10 * level;
        score += hitBonus;
        rallyHitBonuses++;
        events.score(score);
        showToast(`RALLY x${rally}! +${hitBonus}`, COLORS.green, 0.75);
      }
    }
  }

  function handleObstacleCollision(o: Obstacle) {
    const closestX = clamp(bx, o.x, o.x + o.w);
    const closestY = clamp(by, o.y, o.y + o.h);
    const dx = bx - closestX;
    const dy = by - closestY;
    if (dx * dx + dy * dy > BALL_R * BALL_R) return;

    const overlapLeft = bx + BALL_R - o.x;
    const overlapRight = o.x + o.w - (bx - BALL_R);
    const overlapTop = by + BALL_R - o.y;
    const overlapBottom = o.y + o.h - (by - BALL_R);
    const minHoriz = Math.min(overlapLeft, overlapRight);
    const minVert = Math.min(overlapTop, overlapBottom);

    if (minHoriz < minVert) {
      if (overlapLeft < overlapRight) {
        bx = o.x - BALL_R - 0.5;
        vx = -Math.abs(vx);
      } else {
        bx = o.x + o.w + BALL_R + 0.5;
        vx = Math.abs(vx);
      }
      // Garante inclinação mínima para evitar loop horizontal
      if (Math.abs(vy) < 35) vy = (vy >= 0 ? 1 : -1) * 45;
    } else {
      if (overlapTop < overlapBottom) {
        by = o.y - BALL_R - 0.5;
        vy = -Math.abs(vy);
      } else {
        by = o.y + o.h + BALL_R + 0.5;
        vy = Math.abs(vy);
      }
      const minVx = ballSpeed * 0.45;
      if (Math.abs(vx) < minVx) {
        vx = (vx >= 0 ? 1 : -1) * minVx;
        const n = Math.hypot(vx, vy);
        vx = (vx / n) * ballSpeed;
        vy = (vy / n) * ballSpeed;
      }
    }

    obsCooldown = 0.05;
    sfx.play('hit');
    particles.burst(bx, by, COLORS.orange, 8, 85, 2);
  }

  function onGoal(scorer: 1 | 2) {
    sfx.play(scorer === 1 ? 'coin' : 'hit');
    particles.burst(scorer === 1 ? W - 6 : 6, by, scorer === 1 ? COLORS.blue : COLORS.pink, 22, 130, 3);

    if (scorer === 1) {
      p1Points++;
      if (is2P) {
        events.score(p1Points);
        showToast('PONTO J1!', COLORS.blue, 0.85);
      } else {
        let pts = 100 * level;
        let msg = `+${pts}`;
        if (rally >= 6) {
          const rallyBonus = Math.min(6, rally - 5) * 30 * level;
          pts += rallyBonus;
          msg = `RALLY x${rally}! +${pts}`;
        }
        score += pts;
        events.score(score);
        events.progress(Math.min(1, p1Points / targetScore));
        showToast(msg, COLORS.yellow, 0.95);
      }
    } else {
      p2Points++;
      showToast(is2P ? 'PONTO J2!' : 'PONTO CPU', COLORS.red, 0.85);
    }

    // Fim de partida?
    if (p1Points >= targetScore || p2Points >= targetScore) {
      if (is2P) {
        winning = p1Points >= targetScore;
        sfx.play('win');
        state = 'over';
        stateTimer = 1.2;
        return;
      }

      if (p1Points >= targetScore) {
        score += 500 * level;
        events.score(score);
        events.progress(1);
        if (level >= MAX_LEVEL) {
          winning = true;
          sfx.play('win');
          state = 'over';
          stateTimer = 1.4;
        } else {
          events.levelComplete(level);
          sfx.play('levelup');
          state = 'levelDone';
          stateTimer = 1.7;
        }
      } else {
        winning = false;
        sfx.play('gameover');
        state = 'over';
        stateTimer = 1.3;
      }
      return;
    }

    resetBall(scorer === 1 ? 1 : -1);
    state = 'serve';
    stateTimer = 0.75;
  }

  function stepBall(dt: number) {
    if (obsCooldown > 0) obsCooldown = Math.max(0, obsCooldown - dt);

    const dist = Math.hypot(vx, vy) * dt;
    const steps = Math.max(1, Math.ceil(dist / 4));
    const subDt = dt / steps;

    for (let s = 0; s < steps; s++) {
      bx += vx * subDt;
      by += vy * subDt;

      // Paredes superior e inferior
      if (by - BALL_R < TOP_Y) {
        by = TOP_Y + BALL_R;
        vy = Math.abs(vy);
        sfx.play('bounce');
        particles.burst(bx, TOP_Y, COLORS.white, 5, 65, 2);
      } else if (by + BALL_R > BOT_Y) {
        by = BOT_Y - BALL_R;
        vy = -Math.abs(vy);
        sfx.play('bounce');
        particles.burst(bx, BOT_Y, COLORS.white, 5, 65, 2);
      }

      // Colisão com obstáculos centrais (fases 5+)
      if (obsCooldown <= 0 && obstacles.length > 0) {
        for (const o of obstacles) {
          handleObstacleCollision(o);
          if (obsCooldown > 0) break;
        }
      }

      // Raquete esquerda (J1)
      if (
        vx < 0 &&
        bx - BALL_R <= p1.x + p1.w &&
        bx + BALL_R >= p1.x &&
        by + BALL_R >= p1.y &&
        by - BALL_R <= p1.y + p1.h
      ) {
        bounceOffPaddle(p1, true);
      }

      // Raquete direita (CPU / J2)
      if (
        vx > 0 &&
        bx + BALL_R >= p2.x &&
        bx - BALL_R <= p2.x + p2.w &&
        by + BALL_R >= p2.y &&
        by - BALL_R <= p2.y + p2.h
      ) {
        bounceOffPaddle(p2, false);
      }

      // Pontuação nas laterais
      if (bx + BALL_R < 0) {
        onGoal(2);
        return;
      }
      if (bx - BALL_R > W) {
        onGoal(1);
        return;
      }
    }

    pushTrail(bx, by);
  }

  setupLevel();
  events.score(0);
  events.lives(null);

  return {
    update(dt) {
      time += dt;
      particles.update(dt);
      if (toastTimer > 0) toastTimer = Math.max(0, toastTimer - dt);

      switch (state) {
        case 'ready':
          updatePaddles(dt);
          stateTimer -= dt;
          if (stateTimer <= 0) state = 'play';
          break;

        case 'serve':
          updatePaddles(dt);
          updateObstacles(dt);
          stateTimer -= dt;
          if (stateTimer <= 0) state = 'play';
          break;

        case 'play':
          updatePaddles(dt);
          updateObstacles(dt);
          stepBall(dt);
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
          if (stateTimer <= 0 && !gameEnded) {
            gameEnded = true;
            if (is2P) {
              events.gameOver({
                score: p1Points,
                level: 1,
                ranked: false,
                summary: p1Points >= targetScore ? 'JOGADOR 1 VENCEU!' : 'JOGADOR 2 VENCEU!',
              });
            } else {
              events.gameOver({
                score,
                level,
                won: winning,
              });
            }
          }
          break;
      }
    },

    render() {
      clear(ctx, W, H, 0, COLORS.bg);

      // Paredes neon superior e inferior
      ctx.fillStyle = COLORS.darkGray;
      ctx.fillRect(0, 0, W, WALL_H);
      ctx.fillRect(0, BOT_Y, W, WALL_H);
      ctx.fillStyle = COLORS.blue;
      ctx.fillRect(0, WALL_H - 1, W, 1);
      ctx.fillRect(0, BOT_Y, W, 1);

      // Linha central tracejada
      ctx.fillStyle = COLORS.darkGray;
      for (let y = TOP_Y + 8; y < BOT_Y - 8; y += 16) {
        ctx.fillRect(W / 2 - 1, y, 2, 9);
      }

      // Placar grande desenhado no canvas
      drawText(ctx, String(p1Points), W / 2 - 56, 20, {
        size: 28,
        color: COLORS.blue,
        align: 'center',
        glow: 10,
        alpha: 0.9,
      });
      drawText(ctx, String(p2Points), W / 2 + 56, 20, {
        size: 28,
        color: COLORS.pink,
        align: 'center',
        glow: 10,
        alpha: 0.9,
      });

      // Indicador discreto de fase / meta
      if (is2P) {
        drawText(ctx, 'J1', 42, 16, { size: 7, color: COLORS.blue, alpha: 0.7 });
        drawText(ctx, 'J2', W - 42, 16, { size: 7, color: COLORS.pink, align: 'right', alpha: 0.7 });
      } else {
        drawText(ctx, `FASE ${level}/${MAX_LEVEL}`, 14, 14, { size: 7, color: COLORS.gray, alpha: 0.8 });
        drawText(ctx, `ATÉ ${targetScore}`, W - 14, 14, { size: 7, color: COLORS.gray, align: 'right', alpha: 0.8 });
      }

      // Obstáculos centrais (1P fases 5+)
      for (const o of obstacles) {
        glowRect(ctx, o.x, o.y, o.w, o.h, COLORS.orange, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(o.x + 2, o.y + 2, o.w - 4, o.h - 4);
      }

      // Raquetes neon
      glowRect(ctx, p1.x, p1.y, p1.w, p1.h, COLORS.blue, 10);
      ctx.fillStyle = COLORS.white;
      ctx.fillRect(p1.x + 2, p1.y + 2, p1.w - 4, p1.h - 4);

      glowRect(ctx, p2.x, p2.y, p2.w, p2.h, COLORS.pink, 10);
      ctx.fillStyle = COLORS.white;
      ctx.fillRect(p2.x + 2, p2.y + 2, p2.w - 4, p2.h - 4);

      // Rastro e bola
      if (state === 'play' || state === 'serve' || state === 'ready') {
        for (let i = 0; i < trailCount; i++) {
          const idx = (trailHead - 1 - i + TRAIL_LEN) % TRAIL_LEN;
          const t = 1 - i / TRAIL_LEN;
          const r = Math.max(1.5, BALL_R * t * 0.85);
          ctx.globalAlpha = t * 0.32;
          ctx.fillStyle = COLORS.yellow;
          ctx.fillRect(trailX[idx] - r, trailY[idx] - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;

        const blink = state === 'serve' && Math.floor(time * 12) % 2 === 0;
        if (!blink) {
          glowRect(ctx, bx - BALL_R, by - BALL_R, BALL_R * 2, BALL_R * 2, COLORS.white, 10);
        }
      }

      particles.render(ctx);

      // Mensagem de rally / ponto
      if (toastTimer > 0) {
        drawText(ctx, toastText, W / 2, H - 30, {
          size: 9,
          color: toastColor,
          align: 'center',
          glow: 8,
          alpha: Math.min(1, toastTimer * 2),
        });
      }

      // Contagem / PRONTO!
      if (state === 'ready') {
        drawText(ctx, 'PRONTO!', W / 2, H / 2 - 36, {
          size: 18,
          color: COLORS.yellow,
          align: 'center',
          glow: 12,
        });
        const hint = is2P ? 'J1: W/S  |  J2: ↑/↓' : 'W/S, SETAS OU TOQUE';
        drawText(ctx, hint, W / 2, H / 2 + 24, { size: 8, color: COLORS.white, align: 'center' });
      }
    },
  };
};

export default createPong;
