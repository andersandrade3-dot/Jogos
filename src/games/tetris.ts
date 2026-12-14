/* ==========================================================================
 * TETRIS – Encaixe clássico com rotação SRS, 7-bag, peça fantasma e lixo.
 * Pontuação: 100/300/500/800 × fase | queda suave +1/célula | rápida +2/célula.
 * 10 fases (10 linhas por fase, 100 linhas para vencer).
 * ========================================================================== */
import type { GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import { COLORS, Particles, bevelBlock, clear, drawText } from '../engine/draw';

const COLS = 10;
const VISIBLE_ROWS = 20;
const BUFFER_ROWS = 2;
const TOTAL_ROWS = VISIBLE_ROWS + BUFFER_ROWS;
const CELL = 18;
const BOARD_X = 10;
const BOARD_Y = 20;
const BOARD_W = COLS * CELL;
const BOARD_H = VISIBLE_ROWS * CELL;
const PANEL_X = 200;
const PANEL_W = 90;
const LINES_PER_LEVEL = 10;
const TOTAL_GOAL_LINES = MAX_LEVEL * LINES_PER_LEVEL;
const MAX_LOCK_RESETS = 14;

type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
type CellColor = string | null;

const PIECE_TYPES: readonly PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const PIECE_COLORS: Record<PieceType, string> = {
  I: COLORS.blue,
  O: COLORS.yellow,
  T: COLORS.purple,
  S: COLORS.green,
  Z: COLORS.red,
  J: '#3d7eff',
  L: COLORS.orange,
};

const GARBAGE_COLOR = '#625e8c';

// Matrizes em 4 estados de rotação (0=spawn, 1=R, 2=2, 3=L)
const SHAPES: Record<PieceType, readonly (readonly (readonly number[])[])[]> = {
  I: [
    [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    [
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0],
    ],
    [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
    ],
    [
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
    ],
  ],
  O: [
    [
      [1, 1],
      [1, 1],
    ],
    [
      [1, 1],
      [1, 1],
    ],
    [
      [1, 1],
      [1, 1],
    ],
    [
      [1, 1],
      [1, 1],
    ],
  ],
  T: [
    [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    [
      [0, 1, 0],
      [0, 1, 1],
      [0, 1, 0],
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [0, 1, 0],
    ],
    [
      [0, 1, 0],
      [1, 1, 0],
      [0, 1, 0],
    ],
  ],
  S: [
    [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    [
      [0, 1, 0],
      [0, 1, 1],
      [0, 0, 1],
    ],
    [
      [0, 0, 0],
      [0, 1, 1],
      [1, 1, 0],
    ],
    [
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ],
  ],
  Z: [
    [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
    [
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    [
      [0, 0, 0],
      [1, 1, 0],
      [0, 1, 1],
    ],
    [
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
  ],
  J: [
    [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    [
      [0, 1, 1],
      [0, 1, 0],
      [0, 1, 0],
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  ],
  L: [
    [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
    [
      [0, 1, 0],
      [0, 1, 0],
      [0, 1, 1],
    ],
    [
      [0, 0, 0],
      [1, 1, 1],
      [1, 0, 0],
    ],
    [
      [1, 1, 0],
      [0, 1, 0],
      [0, 1, 0],
    ],
  ],
};

// Offsets SRS em coordenadas de tela (+y para baixo)
type Kick = readonly [number, number];

const JLSTZ_KICKS: Record<string, readonly Kick[]> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

const I_KICKS: Record<string, readonly Kick[]> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

const LINE_SCORES = [0, 100, 300, 500, 800];
const FALL_INTERVALS = [0.78, 0.66, 0.55, 0.45, 0.36, 0.29, 0.23, 0.18, 0.14, 0.11];
const GARBAGE_INTERVALS = [0, 0, 0, 18, 14.5, 12, 10, 8.5, 7.2, 6.2];
const INITIAL_GARBAGE_ROWS = [0, 0, 0, 0, 0, 2, 3, 4, 5, 6];

interface ActivePiece {
  type: PieceType;
  rot: number;
  x: number;
  y: number;
  lowestY: number;
}

const createTetris: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const particles = new Particles();

  let board: CellColor[][] = [];
  let bag: PieceType[] = [];
  let nextType: PieceType = 'T';
  let active: ActivePiece | null = null;

  let level = 1;
  let score = 0;
  let totalLines = 0;
  let scoreChanged = false;

  let fallTimer = 0;
  let softDropTimer = 0;
  let lockTimer = 0;
  let lockResets = 0;
  let garbageTimer = 0;
  let lastHole = -1;

  let clearingRows: number[] = [];
  let clearTimer = 0;

  let state: 'ready' | 'play' | 'clearing' | 'levelDone' | 'over' = 'ready';
  let stateTimer = 1.4;
  let winning = false;
  let gameEnded = false;
  let time = 0;

  let bannerText = '';
  let bannerColor: string = COLORS.yellow;
  let bannerTimer = 0;

  function makeEmptyBoard(): CellColor[][] {
    return Array.from({ length: TOTAL_ROWS }, () => Array<CellColor>(COLS).fill(null));
  }

  function refillBag() {
    bag = [...PIECE_TYPES];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }
  }

  function pullFromBag(): PieceType {
    if (bag.length === 0) refillBag();
    return bag.pop()!;
  }

  function fallInterval(): number {
    const base = FALL_INTERVALS[Math.min(level - 1, FALL_INTERVALS.length - 1)];
    return base / diff.speed;
  }

  function lockDelayLimit(): number {
    return Math.max(0.24, 0.5 - (level - 1) * 0.025);
  }

  function garbageInterval(): number {
    const base = GARBAGE_INTERVALS[level - 1] ?? 0;
    if (base <= 0) return 0;
    return base / diff.density;
  }

  function phaseLines(): number {
    if (totalLines >= TOTAL_GOAL_LINES) return LINES_PER_LEVEL;
    return totalLines % LINES_PER_LEVEL;
  }

  function addScore(pts: number) {
    if (pts <= 0) return;
    score += pts;
    scoreChanged = true;
  }

  function flushScore() {
    if (scoreChanged) {
      scoreChanged = false;
      events.score(score);
    }
  }

  function canPlace(type: PieceType, rot: number, px: number, py: number): boolean {
    const shape = SHAPES[type][rot];
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = px + c;
        const ny = py + r;
        if (nx < 0 || nx >= COLS || ny >= TOTAL_ROWS) return false;
        if (ny >= 0 && board[ny][nx] !== null) return false;
      }
    }
    return true;
  }

  function createGarbageRow(): CellColor[] {
    let hole = Math.floor(Math.random() * COLS);
    if (hole === lastHole) hole = (hole + 1 + Math.floor(Math.random() * (COLS - 1))) % COLS;
    lastHole = hole;
    const row: CellColor[] = Array<CellColor>(COLS).fill(GARBAGE_COLOR);
    row[hole] = null;
    return row;
  }

  function triggerGameOver(won: boolean) {
    if (state === 'over' || gameEnded) return;
    winning = won;
    state = 'over';
    stateTimer = won ? 1.3 : 1.1;
    active = null;
    sfx.play(won ? 'win' : 'gameover');
    if (!won) {
      particles.burst(BOARD_X + BOARD_W / 2, BOARD_Y + 40, COLORS.red, 26, 120, 3);
    }
  }

  function spawnPiece(): boolean {
    const type = nextType;
    nextType = pullFromBag();
    const x = type === 'O' ? 4 : 3;
    const y = type === 'I' ? BUFFER_ROWS - 1 : BUFFER_ROWS;
    if (!canPlace(type, 0, x, y)) {
      triggerGameOver(false);
      return false;
    }
    active = { type, rot: 0, x, y, lowestY: y };
    fallTimer = 0;
    softDropTimer = 0;
    lockTimer = 0;
    lockResets = 0;
    return true;
  }

  function setupLevel(isInitial = false) {
    board = makeEmptyBoard();
    clearingRows = [];
    clearTimer = 0;
    lastHole = -1;

    // Fases altas começam com linhas de lixo pré-preenchidas
    const baseInit = INITIAL_GARBAGE_ROWS[level - 1] ?? 0;
    const initRows = baseInit > 0 ? Math.max(1, Math.round(baseInit * diff.density)) : 0;
    for (let i = 0; i < initRows; i++) {
      board[TOTAL_ROWS - 1 - i] = createGarbageRow();
    }

    garbageTimer = garbageInterval();
    if (isInitial) {
      bag = [];
      refillBag();
      nextType = pullFromBag();
    }
    active = null;
    events.level(level);
    events.progress(phaseLines() / LINES_PER_LEVEL);

    let sub = 'ENCAIXE AS PEÇAS';
    if (level >= 6) sub = 'LIXO INICIAL + SUBIDA';
    else if (level >= 4) sub = 'LINHAS DE LIXO ATIVAS';
    events.message(`FASE ${level}`, sub, 1400);

    state = 'ready';
    stateTimer = 1.4;
  }

  function showBanner(text: string, color: string) {
    bannerText = text;
    bannerColor = color;
    bannerTimer = 1.1;
  }

  function pushGarbageRow() {
    // Se há blocos no topo absoluto do buffer, não há mais espaço
    if (board[0].some((cell) => cell !== null)) {
      triggerGameOver(false);
      return;
    }
    for (let r = 0; r < TOTAL_ROWS - 1; r++) {
      board[r] = board[r + 1];
    }
    board[TOTAL_ROWS - 1] = createGarbageRow();

    if (active && !canPlace(active.type, active.rot, active.x, active.y)) {
      if (canPlace(active.type, active.rot, active.x, active.y - 1)) {
        active.y -= 1;
        active.lowestY = Math.min(active.lowestY, active.y);
      } else {
        triggerGameOver(false);
        return;
      }
    }
    sfx.play('step');
    particles.burst(BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H - 4, COLORS.orange, 10, 60, 2);
  }

  function tryMove(dx: number, dy: number): boolean {
    if (!active) return false;
    if (!canPlace(active.type, active.rot, active.x + dx, active.y + dy)) return false;
    active.x += dx;
    active.y += dy;
    if (active.y > active.lowestY) {
      active.lowestY = active.y;
      lockTimer = 0;
      lockResets = 0;
    } else if (dx !== 0 && !canPlace(active.type, active.rot, active.x, active.y + 1)) {
      if (lockResets < MAX_LOCK_RESETS) {
        lockTimer = 0;
        lockResets++;
      }
    }
    return true;
  }

  function tryRotate(dir: 1 | -1): boolean {
    if (!active) return false;
    if (active.type === 'O') {
      sfx.play('rotate');
      return true;
    }
    const oldRot = active.rot;
    const newRot = (oldRot + dir + 4) % 4;
    const key = `${oldRot}>${newRot}`;
    const kicks = active.type === 'I' ? I_KICKS[key] : JLSTZ_KICKS[key];
    for (const [kx, ky] of kicks) {
      if (canPlace(active.type, newRot, active.x + kx, active.y + ky)) {
        active.rot = newRot;
        active.x += kx;
        active.y += ky;
        if (active.y > active.lowestY) {
          active.lowestY = active.y;
          lockTimer = 0;
          lockResets = 0;
        } else if (!canPlace(active.type, active.rot, active.x, active.y + 1)) {
          if (lockResets < MAX_LOCK_RESETS) {
            lockTimer = 0;
            lockResets++;
          }
        }
        sfx.play('rotate');
        return true;
      }
    }
    return false;
  }

  function lockPiece() {
    if (!active) return;
    const shape = SHAPES[active.type][active.rot];
    const color = PIECE_COLORS[active.type];
    let anyVisible = false;

    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const bx = active.x + c;
        const by = active.y + r;
        if (by >= BUFFER_ROWS) anyVisible = true;
        if (by >= 0 && by < TOTAL_ROWS && bx >= 0 && bx < COLS) {
          board[by][bx] = color;
        }
      }
    }
    active = null;

    if (!anyVisible) {
      triggerGameOver(false);
      return;
    }

    const full: number[] = [];
    for (let r = 0; r < TOTAL_ROWS; r++) {
      if (board[r].every((cell) => cell !== null)) full.push(r);
    }

    if (full.length > 0) {
      clearingRows = full;
      clearTimer = 0.32;
      state = 'clearing';
      sfx.play(full.length === 4 ? 'powerup' : 'line');
      for (const r of full) {
        if (r < BUFFER_ROWS) continue;
        const py = BOARD_Y + (r - BUFFER_ROWS) * CELL + CELL / 2;
        for (let k = 0; k < 3; k++) {
          particles.burst(BOARD_X + ((k + 0.5) * BOARD_W) / 3, py, COLORS.white, 6, 85, 2);
        }
      }
      if (full.length === 4) showBanner('TETRIS!', COLORS.blue);
      else if (full.length === 3) showBanner('TRIPLA!', COLORS.purple);
      else if (full.length === 2) showBanner('DUPLA!', COLORS.green);
    } else {
      spawnPiece();
    }
  }

  function finishLineClear() {
    const count = clearingRows.length;
    const clearSet = new Set(clearingRows);
    const kept = board.filter((_, idx) => !clearSet.has(idx));
    while (kept.length < TOTAL_ROWS) {
      kept.unshift(Array<CellColor>(COLS).fill(null));
    }
    board = kept;
    clearingRows = [];

    const pts = (LINE_SCORES[count] ?? 800) * level;
    addScore(pts);
    flushScore();

    totalLines += count;
    const nextLvl = Math.min(MAX_LEVEL, Math.floor(totalLines / LINES_PER_LEVEL) + 1);

    if (totalLines >= TOTAL_GOAL_LINES) {
      events.progress(1);
      triggerGameOver(true);
      return;
    }

    if (nextLvl > level) {
      events.progress(1);
      events.levelComplete(level);
      sfx.play('levelup');
      level = nextLvl;
      state = 'levelDone';
      stateTimer = 1.6;
      return;
    }

    events.progress(phaseLines() / LINES_PER_LEVEL);
    spawnPiece();
    if (state !== 'over') state = 'play';
  }

  function hardDrop() {
    if (!active) return;
    let dropped = 0;
    while (canPlace(active.type, active.rot, active.x, active.y + 1)) {
      active.y++;
      dropped++;
    }
    if (dropped > 0) addScore(dropped * 2);
    sfx.play('drop');
    const shape = SHAPES[active.type][active.rot];
    const color = PIECE_COLORS[active.type];
    const cx = BOARD_X + (active.x + shape[0].length / 2) * CELL;
    const cy = BOARD_Y + (active.y - BUFFER_ROWS + shape.length / 2) * CELL;
    particles.burst(cx, cy, color, 10, 70, 2);
    lockPiece();
  }

  function ghostY(): number {
    if (!active) return 0;
    let gy = active.y;
    while (canPlace(active.type, active.rot, active.x, gy + 1)) gy++;
    return gy;
  }

  function handlePlayInput(dt: number) {
    if (!active) return;

    if (input.repeat('left', 0.16, 0.045)) {
      if (tryMove(-1, 0)) sfx.play('move');
    }
    if (input.repeat('right', 0.16, 0.045)) {
      if (tryMove(1, 0)) sfx.play('move');
    }

    if (input.keyPressed('KeyZ')) {
      tryRotate(-1);
    } else if (input.pressed('up') || input.pressed('b') || input.keyPressed('KeyX')) {
      tryRotate(1);
    }

    if (input.pressed('a')) {
      hardDrop();
      return;
    }

    if (input.down('down')) {
      if (input.pressed('down')) {
        if (tryMove(0, 1)) {
          addScore(1);
          fallTimer = 0;
          softDropTimer = 0;
        }
      } else {
        softDropTimer += dt;
        const softInt = Math.min(fallInterval(), 0.045);
        while (softDropTimer >= softInt && active) {
          softDropTimer -= softInt;
          if (tryMove(0, 1)) {
            addScore(1);
            fallTimer = 0;
          } else {
            break;
          }
        }
      }
    } else {
      softDropTimer = 0;
    }
  }

  setupLevel(true);
  events.score(0);
  events.lives(null);

  return {
    update(dt) {
      time += dt;
      particles.update(dt);
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);

      switch (state) {
        case 'ready':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            if (spawnPiece()) state = 'play';
          }
          break;

        case 'play': {
          handlePlayInput(dt);
          if (state !== 'play' || !active) break;

          // Subida de linhas de lixo a partir da fase 4
          const gInt = garbageInterval();
          if (gInt > 0) {
            garbageTimer -= dt;
            if (garbageTimer <= 0) {
              garbageTimer += gInt;
              pushGarbageRow();
              if (state !== 'play' || !active) break;
            }
          }

          // Gravidade e lock delay
          if (canPlace(active.type, active.rot, active.x, active.y + 1)) {
            lockTimer = 0;
            fallTimer += dt;
            const fInt = fallInterval();
            while (fallTimer >= fInt && active && canPlace(active.type, active.rot, active.x, active.y + 1)) {
              fallTimer -= fInt;
              active.y++;
              if (active.y > active.lowestY) {
                active.lowestY = active.y;
                lockResets = 0;
              }
            }
          } else {
            fallTimer = 0;
            lockTimer += dt;
            if (lockTimer >= lockDelayLimit()) {
              sfx.play('step');
              lockPiece();
            }
          }
          break;
        }

        case 'clearing':
          clearTimer -= dt;
          if (clearTimer <= 0) finishLineClear();
          break;

        case 'levelDone':
          stateTimer -= dt;
          if (stateTimer <= 0) setupLevel(false);
          break;

        case 'over':
          stateTimer -= dt;
          if (stateTimer <= 0 && !gameEnded) {
            gameEnded = true;
            events.gameOver({ score, level, won: winning });
          }
          break;
      }

      flushScore();
    },

    render() {
      clear(ctx, g.width, g.height, 0, COLORS.bg);

      // Fundo e grade do tabuleiro
      ctx.fillStyle = COLORS.bg2;
      ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);

      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < COLS; c++) {
        const x = BOARD_X + c * CELL + 0.5;
        ctx.moveTo(x, BOARD_Y);
        ctx.lineTo(x, BOARD_Y + BOARD_H);
      }
      for (let r = 1; r < VISIBLE_ROWS; r++) {
        const y = BOARD_Y + r * CELL + 0.5;
        ctx.moveTo(BOARD_X, y);
        ctx.lineTo(BOARD_X + BOARD_W, y);
      }
      ctx.stroke();

      // Recorte para desenhar blocos dentro da área visível
      ctx.save();
      ctx.beginPath();
      ctx.rect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
      ctx.clip();

      const clearingSet = new Set(clearingRows);

      // Blocos fixos no tabuleiro
      for (let r = BUFFER_ROWS; r < TOTAL_ROWS; r++) {
        const isClearing = clearingSet.has(r);
        for (let c = 0; c < COLS; c++) {
          const col = board[r][c];
          if (!col) continue;
          const px = BOARD_X + c * CELL;
          const py = BOARD_Y + (r - BUFFER_ROWS) * CELL;
          if (isClearing) {
            const flash = Math.floor(clearTimer * 30) % 2 === 0;
            ctx.fillStyle = flash ? COLORS.white : col;
            ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
          } else {
            bevelBlock(ctx, px + 1, py + 1, CELL - 2, CELL - 2, col);
          }
        }
      }

      // Peça fantasma e peça ativa
      if (active && state === 'play') {
        const shape = SHAPES[active.type][active.rot];
        const color = PIECE_COLORS[active.type];
        const gy = ghostY();

        if (gy > active.y) {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
              if (!shape[r][c]) continue;
              const px = BOARD_X + (active.x + c) * CELL;
              const py = BOARD_Y + (gy + r - BUFFER_ROWS) * CELL;
              ctx.globalAlpha = 0.14;
              ctx.fillStyle = color;
              ctx.fillRect(px + 2, py + 2, CELL - 4, CELL - 4);
              ctx.globalAlpha = 0.55;
              ctx.strokeRect(px + 2, py + 2, CELL - 4, CELL - 4);
            }
          }
          ctx.restore();
        }

        // Peça ativa
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 7;
        for (let r = 0; r < shape.length; r++) {
          for (let c = 0; c < shape[r].length; c++) {
            if (!shape[r][c]) continue;
            const px = BOARD_X + (active.x + c) * CELL;
            const py = BOARD_Y + (active.y + r - BUFFER_ROWS) * CELL;
            bevelBlock(ctx, px + 1, py + 1, CELL - 2, CELL - 2, color);
          }
        }
        ctx.restore();
      }

      ctx.restore();

      // Borda neon do tabuleiro (pisca laranja se lixo está prestes a subir)
      const gInt = garbageInterval();
      const garbageWarn = gInt > 0 && state === 'play' && garbageTimer < 2.5 && Math.floor(time * 8) % 2 === 0;
      ctx.strokeStyle = garbageWarn ? COLORS.orange : COLORS.purple;
      ctx.lineWidth = 2;
      ctx.strokeRect(BOARD_X - 1, BOARD_Y - 1, BOARD_W + 2, BOARD_H + 2);

      // Painel lateral direito
      drawText(ctx, 'PRÓXIMA', PANEL_X + PANEL_W / 2, 22, { size: 8, color: COLORS.gray, align: 'center' });
      ctx.fillStyle = COLORS.bg2;
      ctx.fillRect(PANEL_X, 36, PANEL_W, 68);
      ctx.strokeStyle = COLORS.darkGray;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(PANEL_X, 36, PANEL_W, 68);

      // Desenho da próxima peça centralizada na caixa
      {
        const nextShape = SHAPES[nextType][0];
        const nextCol = PIECE_COLORS[nextType];
        const previewCell = 14;
        let minR = 4, maxR = -1, minC = 4, maxC = -1;
        for (let r = 0; r < nextShape.length; r++) {
          for (let c = 0; c < nextShape[r].length; c++) {
            if (nextShape[r][c]) {
              if (r < minR) minR = r;
              if (r > maxR) maxR = r;
              if (c < minC) minC = c;
              if (c > maxC) maxC = c;
            }
          }
        }
        const pw = (maxC - minC + 1) * previewCell;
        const ph = (maxR - minR + 1) * previewCell;
        const ox = PANEL_X + (PANEL_W - pw) / 2 - minC * previewCell;
        const oy = 36 + (68 - ph) / 2 - minR * previewCell;
        for (let r = minR; r <= maxR; r++) {
          for (let c = minC; c <= maxC; c++) {
            if (nextShape[r][c]) {
              bevelBlock(ctx, ox + c * previewCell + 1, oy + r * previewCell + 1, previewCell - 2, previewCell - 2, nextCol);
            }
          }
        }
      }

      // Fase
      drawText(ctx, 'FASE', PANEL_X + PANEL_W / 2, 122, { size: 8, color: COLORS.gray, align: 'center' });
      drawText(ctx, `${level}/${MAX_LEVEL}`, PANEL_X + PANEL_W / 2, 136, {
        size: 13,
        color: COLORS.yellow,
        align: 'center',
        glow: 6,
      });

      // Linhas
      drawText(ctx, 'LINHAS', PANEL_X + PANEL_W / 2, 170, { size: 8, color: COLORS.gray, align: 'center' });
      drawText(ctx, `${phaseLines()}/${LINES_PER_LEVEL}`, PANEL_X + PANEL_W / 2, 184, {
        size: 12,
        color: COLORS.blue,
        align: 'center',
        glow: 6,
      });
      drawText(ctx, `TOTAL ${totalLines}`, PANEL_X + PANEL_W / 2, 204, {
        size: 7,
        color: COLORS.gray,
        align: 'center',
      });

      // Barra de lixo (a partir da fase 4) ou velocidade
      if (gInt > 0) {
        drawText(ctx, 'LIXO', PANEL_X + PANEL_W / 2, 234, {
          size: 8,
          color: garbageWarn ? COLORS.orange : COLORS.red,
          align: 'center',
        });
        const barW = PANEL_W - 12;
        const barX = PANEL_X + 6;
        const barY = 248;
        const fill = Math.max(0, Math.min(1, 1 - garbageTimer / gInt));
        ctx.fillStyle = COLORS.bg2;
        ctx.fillRect(barX, barY, barW, 8);
        ctx.fillStyle = fill > 0.78 ? COLORS.red : COLORS.orange;
        ctx.fillRect(barX + 1, barY + 1, Math.floor((barW - 2) * fill), 6);
        ctx.strokeStyle = COLORS.darkGray;
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barW, 8);
      } else {
        drawText(ctx, 'VELOC.', PANEL_X + PANEL_W / 2, 234, { size: 8, color: COLORS.gray, align: 'center' });
        drawText(ctx, `${(0.78 / fallInterval()).toFixed(1)}x`, PANEL_X + PANEL_W / 2, 248, {
          size: 10,
          color: COLORS.green,
          align: 'center',
        });
      }

      // Aviso de jogada (TETRIS / DUPLA / TRIPLA)
      if (bannerTimer > 0) {
        drawText(ctx, bannerText, PANEL_X + PANEL_W / 2, 282, {
          size: 9,
          color: bannerColor,
          align: 'center',
          glow: 8,
          alpha: Math.min(1, bannerTimer * 1.5),
        });
      }

      // Controles compactos no painel
      drawText(ctx, '↑/X GIRA', PANEL_X + PANEL_W / 2, 334, { size: 7, color: COLORS.gray, align: 'center' });
      drawText(ctx, 'Z ANTI-H', PANEL_X + PANEL_W / 2, 347, { size: 7, color: COLORS.gray, align: 'center' });
      drawText(ctx, 'ESP CAIR', PANEL_X + PANEL_W / 2, 360, { size: 7, color: COLORS.gray, align: 'center' });

      particles.render(ctx);

      if (state === 'ready') {
        drawText(ctx, 'PRONTO!', BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H / 2 - 14, {
          size: 16,
          color: COLORS.yellow,
          align: 'center',
          glow: 12,
        });
        drawText(ctx, `FASE ${level}`, BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H / 2 + 10, {
          size: 10,
          color: COLORS.white,
          align: 'center',
        });
      }
    },
  };
};

export default createTetris;
