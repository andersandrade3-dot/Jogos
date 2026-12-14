/* ==========================================================================
 * RETRO RACING – Corrida vertical top-down com curvas, combustível e 10 fases.
 * Pontuação: distância (1 pt / 20 px) + 50 × fase por ultrapassagem +
 * bônus de combustível ao concluir a fase (+25 por galão 'F').
 * ========================================================================== */
import type { GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import { COLORS, Particles, clamp, drawSprite, drawText, rectsOverlap } from '../engine/draw';

const STRIP_H = 4;
const PLAYER_Y = 392;
const CAR_W = 22;
const CAR_H = 32;
const PIXEL_SCALE = 2;

interface Theme {
  name: string;
  grass1: string;
  grass2: string;
  road: string;
  roadLine: string;
  curb1: string;
  curb2: string;
  propType: 'tree' | 'cactus' | 'lamp' | 'pine' | 'palm' | 'rock';
  night: boolean;
}

const THEMES: Theme[] = [
  { name: 'DIA CLARO', grass1: '#14521c', grass2: '#1a6624', road: '#262638', roadLine: '#f4f4ff', curb1: '#ff2e63', curb2: '#f4f4ff', propType: 'tree', night: false },
  { name: 'ENTARDECER', grass1: '#422316', grass2: '#522c1b', road: '#261e33', roadLine: '#ffe600', curb1: '#ff9f1c', curb2: '#f4f4ff', propType: 'tree', night: false },
  { name: 'DESERTO', grass1: '#784c1c', grass2: '#8a5923', road: '#362b24', roadLine: '#ffe600', curb1: '#ff9f1c', curb2: '#5c2a12', propType: 'cactus', night: false },
  { name: 'NOITE NEON', grass1: '#070b18', grass2: '#0b1024', road: '#131629', roadLine: '#00e5ff', curb1: '#00e5ff', curb2: '#1d2447', propType: 'lamp', night: true },
  { name: 'NEVE ALPINA', grass1: '#8ca8cc', grass2: '#a4bee0', road: '#2a3345', roadLine: '#f4f4ff', curb1: '#00e5ff', curb2: '#f4f4ff', propType: 'pine', night: false },
  { name: 'COSTA SOLAR', grass1: '#9c7d42', grass2: '#b08f4d', road: '#262b38', roadLine: '#f4f4ff', curb1: '#ffe600', curb2: '#00e5ff', propType: 'palm', night: false },
  { name: 'CREPÚSCULO', grass1: '#401420', grass2: '#521a29', road: '#1f1829', roadLine: '#ff9f1c', curb1: '#ff2e63', curb2: '#ffe600', propType: 'tree', night: false },
  { name: 'METRÓPOLE', grass1: '#0d061c', grass2: '#150a2e', road: '#141126', roadLine: '#ff6ec7', curb1: '#b14cff', curb2: '#00e5ff', propType: 'lamp', night: true },
  { name: 'CÂNION VULCÃO', grass1: '#260b0b', grass2: '#361010', road: '#1c1518', roadLine: '#ff9f1c', curb1: '#ff2e63', curb2: '#ff9f1c', propType: 'rock', night: true },
  { name: 'GRANDE PRÊMIO', grass1: '#060614', grass2: '#0c0c24', road: '#16162b', roadLine: '#ffe600', curb1: '#ffe600', curb2: '#ff2e63', propType: 'lamp', night: true },
];

const PLAYER_SPRITE = [
  '....RRR....',
  '...RRRRR...',
  '..KRRRRRK..',
  '..KBBBBBK..',
  '...RRRRR...',
  '..KRRRRRK..',
  '.KKRWWWRKK.',
  '.KKRWWWRKK.',
  '..KRRRRRK..',
  '...RRRRR...',
  '..KRRRRRK..',
  '.KKRRRRRKK.',
  '.KKRRRRRKK.',
  '..KRRRRRK..',
  '...WWWWW...',
  '..YY...YY..',
];

const RIVAL_SPRITE = [
  '...CCCCC...',
  '..CCCCCCC..',
  '.KCCCCCCCK.',
  '.KCBBBBBCK.',
  '..CCCCCCC..',
  '.KCCCCCCCK.',
  '.KCCWWWCCK.',
  '..CCCCCCC..',
  '..CCCCCCC..',
  '.KCCCCCCCK.',
  '.KCCCCCCCK.',
  '..CCCCCCC..',
  '..KCCCCCK..',
  '...RR.RR...',
];

const TRUCK_SPRITE = [
  '..CCCCCCCC..',
  '.KCCCCCCCCK.',
  '.KCBBBBBBCK.',
  '..CCCCCCCC..',
  '.CCCCCCCCCC.',
  '.KCCCCCCCCK.',
  '.KCCWWWWCCK.',
  '.KCCWWWWCCK.',
  '.KCCCCCCCCK.',
  '.KCCCCCCCCK.',
  '.KCCCCCCCCK.',
  '.CCCCCCCCCC.',
  '.KCCCCCCCCK.',
  '.KCCCCCCCCK.',
  '.KCCCCCCCCK.',
  '..CCCCCCCC..',
  '..RR....RR..',
];

const FUEL_SPRITE = [
  '....KKKK...',
  '...KYYYYK..',
  '.KKKKKKKKK.',
  '.KRRRRRRRK.',
  '.KRWWWWWRK.',
  '.KRWKKKKRK.',
  '.KRWWWWRRK.',
  '.KRWKKKKRK.',
  '.KRWRRRRRK.',
  '.KRRRRRRRK.',
  '.KKKKKKKKK.',
];

const CONE_SPRITE = [
  '...OO...',
  '...OO...',
  '..WWWW..',
  '..OOOO..',
  '.WWWWWW.',
  '.OOOOOO.',
  'KKKKKKKK',
];

const RIVAL_PALETTES = [
  { C: '#00e5ff', B: '#0d1b2a', K: '#1e1c30', W: '#f4f4ff', R: '#ff2e63' },
  { C: '#39ff14', B: '#0d1b2a', K: '#1e1c30', W: '#f4f4ff', R: '#ff2e63' },
  { C: '#ffe600', B: '#0d1b2a', K: '#1e1c30', W: '#f4f4ff', R: '#ff2e63' },
  { C: '#b14cff', B: '#0d1b2a', K: '#1e1c30', W: '#f4f4ff', R: '#ff2e63' },
  { C: '#ff9f1c', B: '#0d1b2a', K: '#1e1c30', W: '#f4f4ff', R: '#ff2e63' },
];

interface LevelConfig {
  lanes: number;
  laneW: number;
  targetDist: number;
  curveFreq1: number;
  curveFreq2: number;
  curveAmp: number;
  rivalInterval: number;
  rivalMinSpeed: number;
  rivalMaxSpeed: number;
  laneChangeChance: number;
  oilInterval: number;
  coneInterval: number;
  fuelInterval: number;
  fuelAmount: number;
}

function getLevelConfig(level: number): LevelConfig {
  const lanes = level <= 5 ? 4 : 3;
  const laneW = lanes === 4 ? Math.round(48 - (level - 1) * 1.5) : Math.round(48 - (level - 6) * 1.5);
  const roadW = lanes * laneW;
  const maxAmp = Math.max(18, 160 - (roadW / 2 + 24));
  const curveAmp = clamp(20 + (level - 1) * 6.5, 20, maxAmp);

  return {
    lanes,
    laneW,
    targetDist: 4400 + (level - 1) * 650,
    curveFreq1: 0.0018 + (level - 1) * 0.00024,
    curveFreq2: 0.0031 + (level - 1) * 0.00032,
    curveAmp,
    rivalInterval: Math.max(135, 290 - (level - 1) * 16),
    rivalMinSpeed: 75 + (level - 1) * 8,
    rivalMaxSpeed: 135 + (level - 1) * 13,
    laneChangeChance: level < 3 ? 0 : clamp(0.22 + (level - 3) * 0.065, 0, 0.72),
    oilInterval: level < 2 ? Infinity : Math.max(380, 740 - (level - 2) * 42),
    coneInterval: level < 4 ? Infinity : Math.max(410, 760 - (level - 4) * 50),
    fuelInterval: 850 + (level - 1) * 70,
    fuelAmount: Math.max(32, 42 - level),
  };
}

interface Rival {
  wy: number;
  lane: number;
  targetLane: number;
  laneFloat: number;
  speed: number;
  paletteIdx: number;
  truck: boolean;
  canSwitch: boolean;
  switchState: 'none' | 'signal' | 'moving';
  signalTimer: number;
  overtaken: boolean;
}

interface Obstacle {
  kind: 'oil' | 'cone' | 'fuel';
  wy: number;
  lane: number;
  collected?: boolean;
}

interface FloatText {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  max: number;
}

const createRacing: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const particles = new Particles();

  let level = 1;
  let score = 0;
  let lives = Math.max(1, 3 + diff.extraLives);
  let state: 'ready' | 'play' | 'levelDone' | 'over' = 'ready';
  let stateTimer = 1.2;
  let winning = false;
  let outOfFuel = false;
  let time = 0;

  let cfg = getLevelConfig(1);
  let scrollDist = 0;
  let distScoreAccum = 0;
  let playerX = 160;
  let playerSpeed = 180;
  let playerTilt = 0;
  let fuel = 100;
  let invulnTimer = 0;
  let skidTimer = 0;
  let skidDir = 0;
  let shakeTimer = 0;
  let lowFuelBeep = 0;

  let nextRivalWy = 480;
  let nextOilWy = 650;
  let nextConeWy = 750;
  let nextFuelWy = 950;
  let lastProgressBucket = -1;

  let rivals: Rival[] = [];
  let items: Obstacle[] = [];
  let floatTexts: FloatText[] = [];

  const theme = () => THEMES[(level - 1) % THEMES.length];

  function roadCenterAt(wy: number): number {
    const ease = clamp(wy / 340, 0, 1);
    const wave =
      Math.sin(wy * cfg.curveFreq1) * (cfg.curveAmp * 0.65) +
      Math.sin(wy * cfg.curveFreq2 + 1.4) * (cfg.curveAmp * 0.35);
    return 160 + wave * ease;
  }

  function laneXAt(wy: number, laneFloat: number): number {
    const center = roadCenterAt(wy);
    const offset = (laneFloat - (cfg.lanes - 1) / 2) * cfg.laneW;
    return center + offset;
  }

  function addScore(pts: number) {
    if (pts <= 0) return;
    score += pts;
    events.score(score);
  }

  function addFloat(text: string, x: number, y: number, color: string) {
    floatTexts.push({ text, x: clamp(x, 36, g.width - 36), y, color, life: 0.9, max: 0.9 });
  }

  function syncProgress(force = false) {
    const p = clamp(scrollDist / cfg.targetDist, 0, 1);
    const bucket = Math.floor(p * 200);
    if (force || bucket !== lastProgressBucket) {
      lastProgressBucket = bucket;
      events.progress(p);
    }
  }

  function setupLevel() {
    cfg = getLevelConfig(level);
    scrollDist = 0;
    distScoreAccum = 0;
    playerX = 160;
    playerSpeed = 175 * diff.speed;
    playerTilt = 0;
    fuel = 100;
    invulnTimer = 0;
    skidTimer = 0;
    shakeTimer = 0;
    lowFuelBeep = 0;

    rivals = [];
    items = [];
    floatTexts = [];

    nextRivalWy = 420;
    nextOilWy = cfg.oilInterval * 0.8;
    nextConeWy = cfg.coneInterval * 0.9;
    nextFuelWy = cfg.fuelInterval * 0.78;

    events.level(level);
    syncProgress(true);
    events.message(`FASE ${level}`, theme().name, 1400);
    state = 'ready';
    stateTimer = 1.25;
  }

  function isLaneBusy(wy: number, lane: number, minGap = 95): boolean {
    for (const r of rivals) {
      if (Math.abs(r.wy - wy) < minGap && Math.round(r.laneFloat) === lane) return true;
    }
    for (const it of items) {
      if (Math.abs(it.wy - wy) < minGap * 0.75 && it.lane === lane) return true;
    }
    return false;
  }

  function busyLanesNear(wy: number, range = 65): number {
    let mask = 0;
    for (const r of rivals) {
      if (Math.abs(r.wy - wy) < range) mask |= 1 << Math.round(r.laneFloat);
    }
    for (const it of items) {
      if (it.kind === 'cone' && Math.abs(it.wy - wy) < range) mask |= 1 << it.lane;
    }
    return mask;
  }

  function countBits(n: number): number {
    let c = 0;
    while (n) {
      c += n & 1;
      n >>= 1;
    }
    return c;
  }

  function spawnAhead() {
    const horizon = scrollDist + 560;

    // Galões de combustível 'F'
    while (nextFuelWy < horizon && nextFuelWy < cfg.targetDist - 120) {
      const lane = Math.floor(Math.random() * cfg.lanes);
      if (!isLaneBusy(nextFuelWy, lane, 70)) {
        items.push({ kind: 'fuel', wy: nextFuelWy, lane });
      } else {
        const alt = (lane + 1) % cfg.lanes;
        items.push({ kind: 'fuel', wy: nextFuelWy, lane: alt });
      }
      nextFuelWy += cfg.fuelInterval * (0.9 + Math.random() * 0.2);
    }

    // Manchas de óleo (fase 2+)
    while (nextOilWy < horizon && nextOilWy < cfg.targetDist - 150) {
      const lane = Math.floor(Math.random() * cfg.lanes);
      if (!isLaneBusy(nextOilWy, lane, 70)) {
        items.push({ kind: 'oil', wy: nextOilWy, lane });
      }
      nextOilWy += (cfg.oilInterval / diff.density) * (0.8 + Math.random() * 0.45);
    }

    // Cones / barreiras (fase 4+)
    while (nextConeWy < horizon && nextConeWy < cfg.targetDist - 150) {
      const lane = Math.floor(Math.random() * cfg.lanes);
      const mask = busyLanesNear(nextConeWy, 85);
      // Garante pelo menos 1 faixa livre para passar
      if ((mask & (1 << lane)) === 0 && countBits(mask | (1 << lane)) < cfg.lanes) {
        items.push({ kind: 'cone', wy: nextConeWy, lane });
      }
      nextConeWy += (cfg.coneInterval / diff.density) * (0.8 + Math.random() * 0.45);
    }

    // Rivais
    while (nextRivalWy < horizon && nextRivalWy < cfg.targetDist - 100) {
      const lane = Math.floor(Math.random() * cfg.lanes);
      const mask = busyLanesNear(nextRivalWy, 95);
      if ((mask & (1 << lane)) === 0 && countBits(mask | (1 << lane)) < cfg.lanes) {
        const truck = level >= 2 && Math.random() < 0.24;
        const speedBase = truck
          ? cfg.rivalMinSpeed * 0.85
          : cfg.rivalMinSpeed + Math.random() * (cfg.rivalMaxSpeed - cfg.rivalMinSpeed);
        const canSwitch = !truck && Math.random() < cfg.laneChangeChance * diff.ai;
        rivals.push({
          wy: nextRivalWy,
          lane,
          targetLane: lane,
          laneFloat: lane,
          speed: speedBase * diff.speed,
          paletteIdx: Math.floor(Math.random() * RIVAL_PALETTES.length),
          truck,
          canSwitch,
          switchState: 'none',
          signalTimer: 0,
          overtaken: false,
        });
      }
      nextRivalWy += (cfg.rivalInterval / diff.density) * (0.78 + Math.random() * 0.45);
    }
  }

  function crashPlayer(x: number, y: number) {
    sfx.play('explode');
    particles.burst(x, y, COLORS.red, 22, 130, 3);
    particles.burst(x, y, COLORS.orange, 12, 90, 2);
    lives--;
    events.lives(lives);
    playerSpeed = 85 * diff.speed;
    skidTimer = 0;
    shakeTimer = 0.28;
    if (lives <= 0) {
      state = 'over';
      stateTimer = 1.25;
      events.message('FIM DE JOGO', 'CARRO DESTRUÍDO', 1200);
    } else {
      invulnTimer = 2.0;
      addFloat('BATEU!', playerX, PLAYER_Y - 24, COLORS.red);
    }
  }

  function completeCurrentLevel() {
    const fuelBonus = Math.round(fuel * 5 * (1 + level * 0.2));
    addScore(fuelBonus);
    if (level >= MAX_LEVEL) {
      winning = true;
      state = 'over';
      stateTimer = 1.7;
      sfx.play('win');
      events.message('CAMPEÃO!', `BÔNUS +${fuelBonus}`, 1700);
    } else {
      events.levelComplete(level);
      addFloat(`COMB +${fuelBonus}`, g.width / 2, g.height / 2, COLORS.yellow);
      state = 'levelDone';
      stateTimer = 1.9;
    }
  }

  function updatePlay(dt: number) {
    if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
    if (skidTimer > 0) skidTimer = Math.max(0, skidTimer - dt);

    const roadW = cfg.lanes * cfg.laneW;
    const halfW = roadW / 2;
    const center = roadCenterAt(scrollDist);
    const distFromCenter = Math.abs(playerX - center);
    const offRoadDeep = distFromCenter > halfW + 4;
    const onCurb = distFromCenter > halfW - 7 && !offRoadDeep;

    // Velocidade automática base, acelera com up, freia com down
    const minSpd = 95 * diff.speed;
    const baseSpd = (185 + (level - 1) * 11) * diff.speed;
    const maxSpd = (295 + (level - 1) * 14) * diff.speed;

    let targetSpd = baseSpd;
    let rate = 190;
    if (input.down('up')) {
      targetSpd = maxSpd;
      rate = 250;
    } else if (input.down('down')) {
      targetSpd = minSpd;
      rate = 330;
    }

    if (offRoadDeep) {
      targetSpd = Math.min(targetSpd, baseSpd * 0.56);
      rate = 380;
      if (Math.random() < 0.45) {
        particles.burst(playerX + (Math.random() - 0.5) * 14, PLAYER_Y + 14, theme().grass2, 2, 45, 2);
      }
    } else if (onCurb) {
      targetSpd = Math.min(targetSpd, targetSpd * 0.85);
    }

    if (playerSpeed < targetSpd) playerSpeed = Math.min(targetSpd, playerSpeed + rate * dt);
    else if (playerSpeed > targetSpd) playerSpeed = Math.max(targetSpd, playerSpeed - rate * dt);

    // Direção lateral (+ derrapagem de óleo)
    const ax = input.axisX();
    const steerSpd = 170 + level * 5;
    if (skidTimer > 0) {
      playerX += (skidDir * 115 + ax * steerSpd * 0.45) * dt;
      playerTilt = skidDir * 0.25 + Math.sin(time * 24) * 0.12;
      if (Math.random() < 0.5) {
        particles.burst(playerX, PLAYER_Y + 14, COLORS.gray, 2, 35, 2);
      }
    } else {
      playerX += ax * steerSpd * dt;
      playerTilt += (ax * 0.14 - playerTilt) * Math.min(1, dt * 14);
    }
    playerX = clamp(playerX, 16, g.width - 16);

    // Rolagem & pontuação por distância
    const stepDist = playerSpeed * dt;
    scrollDist += stepDist;
    distScoreAccum += stepDist;
    if (distScoreAccum >= 20) {
      const pts = Math.floor(distScoreAccum / 20);
      distScoreAccum -= pts * 20;
      addScore(pts);
    }
    syncProgress();

    // Consumo de combustível (escalado com velocidade da dificuldade para manter justiça)
    const boostFactor = input.down('up') ? 1.16 : input.down('down') ? 0.84 : 1;
    const drainRate = (4.1 + level * 0.12) * diff.speed * boostFactor;
    fuel = Math.max(0, fuel - drainRate * dt);
    if (fuel > 0 && fuel < 25) {
      lowFuelBeep -= dt;
      if (lowFuelBeep <= 0) {
        lowFuelBeep = 0.65;
        sfx.play('tick');
      }
    }
    if (fuel <= 0) {
      outOfFuel = true;
      sfx.play('gameover');
      state = 'over';
      stateTimer = 1.4;
      events.message('SEM COMBUSTÍVEL!', 'TANQUE ZERADO', 1300);
      return;
    }

    if (scrollDist >= cfg.targetDist) {
      completeCurrentLevel();
      return;
    }

    // Geração à frente
    spawnAhead();

    const playerBox = { x: playerX - 8, y: PLAYER_Y - 13, w: 16, h: 26 };

    // Atualiza rivais
    for (const r of rivals) {
      r.wy += r.speed * dt;
      const relY = r.wy - scrollDist;

      // Troca de faixa com seta piscando (fase 3+)
      if (r.canSwitch) {
        if (r.switchState === 'none' && relY > 140 && relY < 320) {
          const dir = Math.random() < 0.5 ? -1 : 1;
          const cand = clamp(r.lane + dir, 0, cfg.lanes - 1);
          if (cand !== r.lane && !isLaneBusy(r.wy, cand, 90)) {
            r.targetLane = cand;
            r.switchState = 'signal';
            r.signalTimer = 0.48;
          }
          r.canSwitch = false;
        } else if (r.switchState === 'signal') {
          r.signalTimer -= dt;
          if (r.signalTimer <= 0) r.switchState = 'moving';
        } else if (r.switchState === 'moving') {
          const diffLane = r.targetLane - r.laneFloat;
          const moveStep = (1.6 + level * 0.08) * dt;
          if (Math.abs(diffLane) <= moveStep) {
            r.laneFloat = r.targetLane;
            r.lane = r.targetLane;
            r.switchState = 'none';
          } else {
            r.laneFloat += Math.sign(diffLane) * moveStep;
          }
        }
      }

      // Pontos ao ultrapassar
      if (!r.overtaken && relY < -26) {
        r.overtaken = true;
        const pts = 50 * level;
        addScore(pts);
        sfx.play('step');
        addFloat(`+${pts}`, playerX, PLAYER_Y - 22, COLORS.green);
      }

      // Colisão com jogador
      if (invulnTimer <= 0 && relY > -36 && relY < 36) {
        const rx = laneXAt(r.wy, r.laneFloat);
        const ry = PLAYER_Y - relY;
        const rw = r.truck ? 20 : 18;
        const rh = r.truck ? 30 : 24;
        if (rectsOverlap(playerBox, { x: rx - rw / 2, y: ry - rh / 2, w: rw, h: rh })) {
          r.wy = scrollDist - 999; // afasta o carro batido
          crashPlayer(playerX, PLAYER_Y);
          if (state !== 'play') return;
        }
      }
    }
    rivals = rivals.filter((r) => r.wy > scrollDist - 140 && r.wy < scrollDist + 850);

    // Atualiza itens/obstáculos
    for (const it of items) {
      if (it.collected) continue;
      const relY = it.wy - scrollDist;
      if (relY > -28 && relY < 28) {
        const ix = laneXAt(it.wy, it.lane);
        const iy = PLAYER_Y - relY;
        const box =
          it.kind === 'fuel'
            ? { x: ix - 11, y: iy - 12, w: 22, h: 24 }
            : it.kind === 'oil'
              ? { x: ix - 11, y: iy - 7, w: 22, h: 14 }
              : { x: ix - 7, y: iy - 7, w: 14, h: 14 };
        if (rectsOverlap(playerBox, box)) {
          if (it.kind === 'fuel') {
            it.collected = true;
            fuel = Math.min(100, fuel + cfg.fuelAmount);
            addScore(25);
            sfx.play('powerup');
            particles.burst(ix, iy, COLORS.yellow, 12, 85, 2);
            addFloat('+COMB!', ix, iy - 10, COLORS.yellow);
          } else if (it.kind === 'oil') {
            if (skidTimer <= 0 && invulnTimer <= 0) {
              skidTimer = 0.75;
              skidDir = input.axisX() !== 0 ? -input.axisX() : Math.random() < 0.5 ? -1 : 1;
              sfx.play('splash');
              addFloat('DERRAPOU!', playerX, PLAYER_Y - 22, COLORS.purple);
            }
          } else if (it.kind === 'cone') {
            if (invulnTimer <= 0) {
              it.collected = true;
              crashPlayer(ix, iy);
              if (state !== 'play') return;
            }
          }
        }
      }
    }
    items = items.filter((it) => !it.collected && it.wy > scrollDist - 120);
  }

  setupLevel();
  events.score(0);
  events.lives(lives);

  function drawRoadsideProp(x: number, y: number, kind: Theme['propType']) {
    if (x < -12 || x > g.width + 12) return;
    switch (kind) {
      case 'tree':
        ctx.fillStyle = '#4a2b13';
        ctx.fillRect(x - 2, y + 4, 4, 6);
        ctx.fillStyle = '#0c3312';
        ctx.fillRect(x - 7, y - 5, 14, 10);
        ctx.fillStyle = '#1f7a2c';
        ctx.fillRect(x - 5, y - 8, 10, 8);
        break;
      case 'pine':
        ctx.fillStyle = '#3b2416';
        ctx.fillRect(x - 2, y + 5, 4, 5);
        ctx.fillStyle = '#144d3c';
        ctx.fillRect(x - 6, y, 12, 6);
        ctx.fillStyle = '#e8f4ff';
        ctx.fillRect(x - 4, y - 6, 8, 6);
        break;
      case 'cactus':
        ctx.fillStyle = '#2d8a3e';
        ctx.fillRect(x - 2, y - 7, 4, 15);
        ctx.fillRect(x - 6, y - 3, 4, 3);
        ctx.fillRect(x - 6, y - 6, 2, 4);
        ctx.fillRect(x + 2, y - 1, 4, 3);
        ctx.fillRect(x + 4, y - 5, 2, 5);
        break;
      case 'palm':
        ctx.fillStyle = '#6b4226';
        ctx.fillRect(x - 1, y - 2, 3, 12);
        ctx.fillStyle = '#25a343';
        ctx.fillRect(x - 8, y - 5, 16, 4);
        ctx.fillRect(x - 5, y - 8, 10, 4);
        break;
      case 'rock':
        ctx.fillStyle = '#4f3a36';
        ctx.fillRect(x - 6, y - 3, 12, 8);
        ctx.fillStyle = '#755751';
        ctx.fillRect(x - 4, y - 5, 8, 4);
        break;
      case 'lamp':
        ctx.fillStyle = '#3a3660';
        ctx.fillRect(x - 1, y - 4, 2, 12);
        ctx.fillStyle = COLORS.yellow;
        ctx.fillRect(x - 3, y - 6, 6, 4);
        break;
    }
  }

  return {
    update(dt) {
      time += dt;
      particles.update(dt);
      floatTexts = floatTexts.filter((ft) => {
        ft.y -= 28 * dt;
        ft.life -= dt;
        return ft.life > 0;
      });

      switch (state) {
        case 'ready':
          stateTimer -= dt;
          if (stateTimer <= 0) state = 'play';
          break;
        case 'play':
          updatePlay(dt);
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
      const th = theme();
      const roadW = cfg.lanes * cfg.laneW;
      const halfW = roadW / 2;

      ctx.save();
      if (shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      }

      // Fundo base
      ctx.fillStyle = th.grass1;
      ctx.fillRect(0, 0, g.width, g.height);

      // Faixas de rolagem da pista e acostamento em tiras horizontais
      for (let sy = 0; sy < g.height; sy += STRIP_H) {
        const wy = scrollDist + (PLAYER_Y - sy);
        if (Math.floor(wy / 36) % 2 === 0) {
          ctx.fillStyle = th.grass2;
          ctx.fillRect(0, sy, g.width, STRIP_H);
        }

        const cx = roadCenterAt(wy);
        // Acostamento / zebra
        ctx.fillStyle = Math.floor(wy / 24) % 2 === 0 ? th.curb1 : th.curb2;
        ctx.fillRect(cx - halfW - 7, sy, roadW + 14, STRIP_H);

        // Asfalto
        ctx.fillStyle = th.road;
        ctx.fillRect(cx - halfW, sy, roadW, STRIP_H);

        // Faixas tracejadas
        if (Math.floor(wy / 22) % 2 === 0) {
          ctx.fillStyle = th.roadLine;
          for (let l = 1; l < cfg.lanes; l++) {
            const lx = cx - halfW + l * cfg.laneW;
            ctx.fillRect(lx - 1, sy, 2, STRIP_H);
          }
        }
      }

      // Linha de chegada visível perto da meta
      const finishRelY = cfg.targetDist - scrollDist;
      if (finishRelY > -80 && finishRelY < PLAYER_Y + 20) {
        const fy = PLAYER_Y - finishRelY;
        const fcx = roadCenterAt(cfg.targetDist);
        const sq = 8;
        const cols = Math.floor(roadW / sq);
        for (let row = 0; row < 2; row++) {
          for (let c = 0; c < cols; c++) {
            ctx.fillStyle = (row + c) % 2 === 0 ? COLORS.white : '#11111d';
            ctx.fillRect(fcx - halfW + c * sq, fy + row * sq, sq, sq);
          }
        }
      }

      // Decoração lateral (árvores, cactos, postes)
      const firstProp = Math.floor((scrollDist - 100) / 130) * 130;
      const lastProp = scrollDist + PLAYER_Y + 40;
      for (let wy = firstProp; wy <= lastProp; wy += 130) {
        const sy = PLAYER_Y - (wy - scrollDist);
        const cx = roadCenterAt(wy);
        drawRoadsideProp(cx - halfW - 26, sy, th.propType);
        drawRoadsideProp(cx + halfW + 26, sy, th.propType);
      }

      // Manchas de óleo, cones e galões 'F'
      for (const it of items) {
        if (it.collected) continue;
        const sy = PLAYER_Y - (it.wy - scrollDist);
        if (sy < -30 || sy > g.height + 30) continue;
        const ix = laneXAt(it.wy, it.lane);

        if (it.kind === 'oil') {
          ctx.fillStyle = '#090712';
          ctx.beginPath();
          ctx.ellipse(ix, sy, 13, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3f286e';
          ctx.beginPath();
          ctx.ellipse(ix - 3, sy - 2, 6, 3, -0.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (it.kind === 'cone') {
          drawSprite(ctx, CONE_SPRITE, ix - 8, sy - 7, PIXEL_SCALE, {
            O: COLORS.orange,
            W: COLORS.white,
            K: '#1b192e',
          });
        } else if (it.kind === 'fuel') {
          const pulse = Math.floor(time * 8) % 2 === 0;
          ctx.save();
          ctx.shadowColor = COLORS.yellow;
          ctx.shadowBlur = pulse ? 12 : 6;
          drawSprite(ctx, FUEL_SPRITE, ix - 11, sy - 11, PIXEL_SCALE, {
            K: '#141224',
            Y: COLORS.yellow,
            R: COLORS.red,
            W: COLORS.white,
          });
          ctx.restore();
        }
      }

      // Carros rivais
      for (const r of rivals) {
        const sy = PLAYER_Y - (r.wy - scrollDist);
        if (sy < -45 || sy > g.height + 45) continue;
        const rx = laneXAt(r.wy, r.laneFloat);
        const pal = RIVAL_PALETTES[r.paletteIdx];
        const spr = r.truck ? TRUCK_SPRITE : RIVAL_SPRITE;
        const w = (spr[0].length * PIXEL_SCALE) / 2;
        const h = (spr.length * PIXEL_SCALE) / 2;

        if (th.night) {
          ctx.fillStyle = 'rgba(255, 240, 170, 0.12)';
          ctx.beginPath();
          ctx.moveTo(rx - 6, sy - h);
          ctx.lineTo(rx - 16, sy - h - 46);
          ctx.lineTo(rx + 16, sy - h - 46);
          ctx.lineTo(rx + 6, sy - h);
          ctx.closePath();
          ctx.fill();
        }

        drawSprite(ctx, spr, rx - w, sy - h, PIXEL_SCALE, pal);

        // Pisca-alerta de troca de faixa
        if (r.switchState === 'signal' && Math.floor(time * 16) % 2 === 0) {
          const dir = r.targetLane > r.lane ? 1 : -1;
          ctx.fillStyle = COLORS.yellow;
          ctx.fillRect(rx + dir * (w + 1) - 2, sy - 4, 4, 6);
        }
      }

      // Carro do jogador
      const playerVisible = !(invulnTimer > 0 && Math.floor(time * 16) % 2 === 0);
      if (playerVisible) {
        if (th.night) {
          ctx.fillStyle = 'rgba(255, 245, 200, 0.18)';
          ctx.beginPath();
          ctx.moveTo(playerX - 7, PLAYER_Y - 14);
          ctx.lineTo(playerX - 28, PLAYER_Y - 110);
          ctx.lineTo(playerX + 28, PLAYER_Y - 110);
          ctx.lineTo(playerX + 7, PLAYER_Y - 14);
          ctx.closePath();
          ctx.fill();
        }

        ctx.save();
        ctx.translate(playerX, PLAYER_Y);
        ctx.rotate(playerTilt);
        drawSprite(ctx, PLAYER_SPRITE, -CAR_W / 2, -CAR_H / 2, PIXEL_SCALE, {
          R: COLORS.red,
          K: '#19172b',
          B: COLORS.blue,
          W: COLORS.white,
          Y: input.down('up') ? COLORS.orange : COLORS.yellow,
        });
        if (input.down('up') && state === 'play') {
          ctx.fillStyle = Math.floor(time * 30) % 2 === 0 ? COLORS.yellow : COLORS.orange;
          ctx.fillRect(-5, CAR_H / 2, 3, 5);
          ctx.fillRect(2, CAR_H / 2, 3, 5);
        }
        ctx.restore();
      }

      particles.render(ctx);

      for (const ft of floatTexts) {
        drawText(ctx, ft.text, ft.x, ft.y, {
          size: 7,
          color: ft.color,
          align: 'center',
          alpha: clamp(ft.life / ft.max, 0, 1),
        });
      }

      ctx.restore();

      // Medidor de combustível e telemetria no canvas
      ctx.fillStyle = 'rgba(7, 6, 15, 0.78)';
      ctx.fillRect(6, 6, 156, 26);
      ctx.fillRect(g.width - 118, 6, 112, 26);

      const lowFuel = fuel < 25;
      const fuelCol = lowFuel
        ? Math.floor(time * 8) % 2 === 0
          ? COLORS.red
          : COLORS.orange
        : fuel < 50
          ? COLORS.yellow
          : COLORS.green;

      drawText(ctx, 'COMB', 11, 9, { size: 7, color: lowFuel ? COLORS.red : COLORS.white });
      const barX = 46;
      const barY = 9;
      const barW = 72;
      const barH = 8;
      ctx.fillStyle = COLORS.darkGray;
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = fuelCol;
      ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * (fuel / 100)), barH - 2);
      drawText(ctx, `${Math.ceil(fuel)}%`, barX + barW + 4, 9, { size: 7, color: fuelCol });
      drawText(ctx, `F${level} ${th.name}`, 11, 20, { size: 6, color: COLORS.gray });

      const kmh = Math.round(playerSpeed * 0.65);
      const distM = Math.floor(scrollDist / 16);
      const goalM = Math.floor(cfg.targetDist / 16);
      drawText(ctx, `${kmh} KM/H`, g.width - 12, 9, { size: 7, color: COLORS.blue, align: 'right' });
      drawText(ctx, `${distM}/${goalM}M`, g.width - 12, 20, { size: 6, color: COLORS.gray, align: 'right' });

      if (state === 'ready' && stateTimer !== Infinity) {
        drawText(ctx, 'PRONTO!', g.width / 2, g.height / 2 - 22, {
          size: 16,
          color: COLORS.yellow,
          align: 'center',
          glow: 12,
        });
        drawText(ctx, '← → VIRA  •  ↑ ACELERA', g.width / 2, g.height / 2 + 8, {
          size: 7,
          color: COLORS.white,
          align: 'center',
        });
      } else if (state === 'over' && outOfFuel) {
        drawText(ctx, 'SEM COMBUSTÍVEL!', g.width / 2, g.height / 2 - 12, {
          size: 12,
          color: COLORS.red,
          align: 'center',
          glow: 10,
        });
      }
    },
  };
};

export default createRacing;
