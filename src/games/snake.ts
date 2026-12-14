/* ==========================================================================
 * SNAKE – A cobrinha clássica com 10 cenários progressivos.
 * Pontuação: fruta = 10 × fase | fruta dourada = 50 × fase | bônus de fase = 200 × fase.
 * ========================================================================== */
import type { GameFactory } from '../engine/types';
import { MAX_LEVEL } from '../engine/types';
import { COLORS, Particles, clear, drawText } from '../engine/draw';

const CELL = 16;
const COLS = 30;
const ROWS = 22;
const START = { x: 4, y: 18 };

type Cell = { x: number; y: number };
type Dir = { x: number; y: number };

const THEMES = [
  { bg: '#05110a', grid: '#0b2214', wall: '#1f7a3a', snake: '#39ff14', name: 'JARDIM' },
  { bg: '#060b16', grid: '#0d1a33', wall: '#1f5fbf', snake: '#00e5ff', name: 'LAGO' },
  { bg: '#10060f', grid: '#24102a', wall: '#8a2be2', snake: '#ff6ec7', name: 'CRISTAIS' },
  { bg: '#120a03', grid: '#2a1a08', wall: '#b86b14', snake: '#ffe600', name: 'DESERTO' },
  { bg: '#03100f', grid: '#0a2624', wall: '#138a7e', snake: '#39ff14', name: 'RUÍNAS' },
  { bg: '#0d0d0d', grid: '#1f1f1f', wall: '#7a7a7a', snake: '#ff9f1c', name: 'FÁBRICA' },
  { bg: '#0a0614', grid: '#1a1030', wall: '#5b2bd1', snake: '#00e5ff', name: 'LABIRINTO' },
  { bg: '#140404', grid: '#2e0b0b', wall: '#c0392b', snake: '#ffe600', name: 'VULCÃO' },
  { bg: '#04080f', grid: '#0c1626', wall: '#5dade2', snake: '#f4f4ff', name: 'GELEIRA' },
  { bg: '#0b0016', grid: '#1d0533', wall: '#ff2e63', snake: '#39ff14', name: 'NÚCLEO' },
];

/** Cenários (obstáculos fixos) para cada fase. */
function layout(level: number): Cell[] {
  const cells: Cell[] = [];
  const add = (x: number, y: number) => cells.push({ x, y });
  const hline = (y: number, x0: number, x1: number) => {
    for (let x = x0; x <= x1; x++) add(x, y);
  };
  const vline = (x: number, y0: number, y1: number) => {
    for (let y = y0; y <= y1; y++) add(x, y);
  };
  const block = (x: number, y: number, w: number, h: number) => {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) add(x + i, y + j);
  };
  switch (level) {
    case 1:
      break;
    case 2:
      block(7, 5, 2, 2);
      block(21, 5, 2, 2);
      block(21, 15, 2, 2);
      block(14, 10, 2, 2);
      break;
    case 3:
      hline(10, 10, 19);
      vline(15, 5, 15);
      break;
    case 4:
      hline(6, 4, 25);
      hline(14, 4, 25);
      break;
    case 5: {
      // moldura com aberturas
      for (let x = 6; x <= 23; x++) if (x < 13 || x > 16) { add(x, 4); add(x, 17); }
      for (let y = 4; y <= 17; y++) if (y < 9 || y > 12) { add(6, y); add(23, y); }
      break;
    }
    case 6:
      vline(8, 0, 12);
      vline(15, 8, 21);
      vline(22, 0, 12);
      break;
    case 7:
      hline(4, 3, 26);
      vline(26, 4, 12);
      hline(12, 8, 26);
      vline(8, 8, 12);
      hline(8, 8, 20);
      vline(3, 4, 9);
      break;
    case 8:
      for (let x = 5; x < COLS - 2; x += 5) for (let y = 3; y < ROWS - 2; y += 5) block(x, y, 2, 2);
      break;
    case 9:
      for (let i = 0; i < 8; i++) {
        add(4 + i, 2 + i);
        add(25 - i, 2 + i);
        add(25 - i, 19 - i);
      }
      hline(11, 12, 17);
      vline(14, 6, 15);
      break;
    case 10:
      for (let x = 4; x <= 25; x++) if (x < 13 || x > 16) { add(x, 3); }
      vline(4, 3, 9);
      vline(25, 3, 9);
      vline(25, 13, 19);
      hline(19, 15, 25);
      for (let x = 9; x < 22; x += 4) block(x, 8, 2, 2);
      hline(13, 8, 20);
      break;
  }
  // garante a área de partida livre
  return cells.filter((c) => !(c.x <= 12 && c.y >= 15 && c.y <= 21) && c.x >= 0 && c.x < COLS && c.y >= 0 && c.y < ROWS);
}

const createSnake: GameFactory = (g) => {
  const { ctx, diff, events, input, sfx } = g;
  const particles = new Particles();

  let level = 1;
  let score = 0;
  let lives = Math.max(1, 3 + diff.extraLives);
  let snake: Cell[] = [];
  let dir: Dir = { x: 1, y: 0 };
  let queue: Dir[] = [];
  let grow = 0;
  let walls = new Set<number>();
  let food: Cell = { x: 0, y: 0 };
  let golden: { cell: Cell; ttl: number } | null = null;
  let eaten = 0;
  let stepTimer = 0;
  let state: 'ready' | 'play' | 'dead' | 'levelDone' | 'over' = 'ready';
  let stateTimer = 1.5;
  let time = 0;

  const key = (x: number, y: number) => y * COLS + x;
  const target = () => 5 + level; // frutas para concluir a fase
  const stepInterval = () => 1 / Math.min(16, (6.5 + level * 0.55) * diff.speed);
  const theme = () => THEMES[(level - 1) % THEMES.length];

  function occupied(x: number, y: number) {
    if (walls.has(key(x, y))) return true;
    return snake.some((s) => s.x === x && s.y === y);
  }

  /** Células livres alcançáveis a partir da cabeça (evita frutas presas). */
  function reachableFree(): Cell[] {
    const head = snake[0];
    const seen = new Uint8Array(COLS * ROWS);
    const body = new Set(snake.map((s) => key(s.x, s.y)));
    const out: Cell[] = [];
    const stack: Cell[] = [head];
    seen[key(head.x, head.y)] = 1;
    while (stack.length) {
      const c = stack.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = c.x + dx;
        const ny = c.y + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const k = key(nx, ny);
        if (seen[k] || walls.has(k)) continue;
        seen[k] = 1;
        if (!body.has(k)) out.push({ x: nx, y: ny });
        stack.push({ x: nx, y: ny });
      }
    }
    return out;
  }

  function placeFood() {
    const free = reachableFree().filter((c) => !(golden && golden.cell.x === c.x && golden.cell.y === c.y));
    const far = free.filter((c) => Math.abs(c.x - snake[0].x) + Math.abs(c.y - snake[0].y) > 3);
    const pool = far.length ? far : free;
    food = pool[Math.floor(Math.random() * pool.length)] ?? { x: 15, y: 2 };
  }

  function maybeGolden() {
    if (golden || Math.random() > 0.22 + level * 0.01) return;
    const free = reachableFree().filter((c) => !(c.x === food.x && c.y === food.y));
    if (!free.length) return;
    golden = { cell: free[Math.floor(Math.random() * free.length)], ttl: Math.max(3.5, 6 - level * 0.2) };
  }

  /** A partir da fase 6, cada fruta faz surgir um novo obstáculo longe da cabeça. */
  function addDynamicObstacle() {
    if (level < 6) return;
    const count = level >= 9 ? 2 : 1;
    for (let n = 0; n < Math.round(count * diff.density); n++) {
      const head = snake[0];
      for (let tries = 0; tries < 50; tries++) {
        const x = Math.floor(Math.random() * COLS);
        const y = Math.floor(Math.random() * ROWS);
        if (Math.abs(x - head.x) + Math.abs(y - head.y) < 6) continue;
        if (x <= 12 && y >= 15) continue;
        if (occupied(x, y) || (x === food.x && y === food.y)) continue;
        if (golden && golden.cell.x === x && golden.cell.y === y) continue;
        // evita fechar corredores: precisa de pelo menos 3 vizinhos livres
        let freeN = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && !walls.has(key(nx, ny))) freeN++;
        }
        if (freeN < 3) continue;
        walls.add(key(x, y));
        particles.burst(x * CELL + CELL / 2, y * CELL + CELL / 2, theme().wall, 8, 50);
        break;
      }
    }
  }

  function resetSnake() {
    snake = [
      { x: START.x, y: START.y },
      { x: START.x - 1, y: START.y },
      { x: START.x - 2, y: START.y },
    ];
    dir = { x: 1, y: 0 };
    queue = [];
    grow = 1;
    stepTimer = 0;
  }

  function setupLevel() {
    walls = new Set(layout(level).map((c) => key(c.x, c.y)));
    eaten = 0;
    golden = null;
    resetSnake();
    placeFood();
    events.level(level);
    events.progress(0);
    events.message(`FASE ${level}`, theme().name, 1500);
    state = 'ready';
    stateTimer = 1.6;
  }

  function die() {
    sfx.play('die');
    const h = snake[0];
    particles.burst(h.x * CELL + CELL / 2, h.y * CELL + CELL / 2, COLORS.red, 24, 120, 3);
    lives--;
    events.lives(lives);
    if (lives <= 0) {
      state = 'over';
      stateTimer = 1.2;
    } else {
      state = 'dead';
      stateTimer = 1.3;
    }
  }

  function step() {
    if (queue.length) {
      const nd = queue.shift()!;
      if (nd.x !== -dir.x || nd.y !== -dir.y) dir = nd;
    }
    const head = snake[0];
    const nx = head.x + dir.x;
    const ny = head.y + dir.y;
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || walls.has(key(nx, ny))) return die();
    // a cauda sai antes da cabeça entrar (exceto se estiver crescendo)
    const bodyToCheck = grow > 0 ? snake : snake.slice(0, -1);
    if (bodyToCheck.some((s) => s.x === nx && s.y === ny)) return die();

    snake.unshift({ x: nx, y: ny });
    if (grow > 0) grow--;
    else snake.pop();

    let ate = false;
    if (nx === food.x && ny === food.y) {
      score += 10 * level;
      grow += 2;
      ate = true;
      sfx.play('eat');
      particles.burst(nx * CELL + CELL / 2, ny * CELL + CELL / 2, COLORS.red, 10, 70);
    } else if (golden && nx === golden.cell.x && ny === golden.cell.y) {
      score += 50 * level;
      grow += 3;
      ate = true;
      golden = null;
      sfx.play('coin');
      particles.burst(nx * CELL + CELL / 2, ny * CELL + CELL / 2, COLORS.yellow, 18, 100);
    }
    if (ate) {
      eaten++;
      events.score(score);
      events.progress(Math.min(1, eaten / target()));
      if (eaten >= target()) {
        score += 200 * level;
        events.score(score);
        if (level >= MAX_LEVEL) {
          state = 'over';
          stateTimer = 1.5;
          sfx.play('win');
          winning = true;
        } else {
          events.levelComplete(level);
          state = 'levelDone';
          stateTimer = 2;
        }
        return;
      }
      if (nx === food.x && ny === food.y) placeFood();
      addDynamicObstacle();
      maybeGolden();
    }
  }

  let winning = false;

  function readInput() {
    const dirs: [Parameters<typeof input.pressed>[0], Dir][] = [
      ['up', { x: 0, y: -1 }],
      ['down', { x: 0, y: 1 }],
      ['left', { x: -1, y: 0 }],
      ['right', { x: 1, y: 0 }],
    ];
    for (const [a, d] of dirs) {
      if (input.pressed(a)) {
        const last = queue.length ? queue[queue.length - 1] : dir;
        if ((d.x !== last.x || d.y !== last.y) && (d.x !== -last.x || d.y !== -last.y) && queue.length < 3) {
          queue.push(d);
        }
      }
    }
  }

  setupLevel();
  events.score(0);
  events.lives(lives);

  return {
    update(dt) {
      time += dt;
      particles.update(dt);
      if (golden && state === 'play') {
        golden.ttl -= dt;
        if (golden.ttl <= 0) golden = null;
      }
      switch (state) {
        case 'ready':
          readInput();
          stateTimer -= dt;
          if (stateTimer <= 0) state = 'play';
          break;
        case 'play':
          readInput();
          stepTimer += dt;
          // permite "acelerar" segurando a direção atual
          {
            const boost =
              (dir.x === 1 && input.down('right')) ||
              (dir.x === -1 && input.down('left')) ||
              (dir.y === 1 && input.down('down')) ||
              (dir.y === -1 && input.down('up'));
            const interval = stepInterval() * (boost ? 0.6 : 1);
            while (stepTimer >= interval && state === 'play') {
              stepTimer -= interval;
              step();
            }
          }
          break;
        case 'dead':
          stateTimer -= dt;
          if (stateTimer <= 0) {
            resetSnake();
            state = 'ready';
            stateTimer = 1.2;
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
      const t = theme();
      clear(ctx, g.width, g.height, CELL, t.bg);
      // grade sutil já desenhada; borda neon
      ctx.strokeStyle = t.wall;
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, g.width - 2, g.height - 2);

      // obstáculos
      for (const k of walls) {
        const x = (k % COLS) * CELL;
        const y = Math.floor(k / COLS) * CELL;
        ctx.fillStyle = t.wall;
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x + 1, y + 1, CELL - 2, 3);
      }

      // fruta
      const pulse = 1 + Math.sin(time * 8) * 0.12;
      const fx = food.x * CELL + CELL / 2;
      const fy = food.y * CELL + CELL / 2;
      ctx.save();
      ctx.shadowColor = COLORS.red;
      ctx.shadowBlur = 10;
      ctx.fillStyle = COLORS.red;
      ctx.fillRect(fx - 5 * pulse, fy - 4 * pulse, 10 * pulse, 9 * pulse);
      ctx.restore();
      ctx.fillStyle = COLORS.green;
      ctx.fillRect(fx - 1, fy - 8, 3, 4);

      if (golden) {
        const gx = golden.cell.x * CELL + CELL / 2;
        const gy = golden.cell.y * CELL + CELL / 2;
        const blink = golden.ttl < 1.5 && Math.floor(time * 10) % 2 === 0;
        if (!blink) {
          ctx.save();
          ctx.shadowColor = COLORS.yellow;
          ctx.shadowBlur = 14;
          ctx.fillStyle = COLORS.yellow;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const r = i % 2 === 0 ? 7 * pulse : 3;
            const a = (i / 10) * Math.PI * 2 - Math.PI / 2 + time;
            ctx.lineTo(gx + Math.cos(a) * r, gy + Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // cobra
      const visible = !(state === 'dead' && Math.floor(time * 10) % 2 === 0);
      if (visible) {
        snake.forEach((s, i) => {
          const x = s.x * CELL;
          const y = s.y * CELL;
          const shade = i === 0 ? 1 : Math.max(0.45, 1 - i / (snake.length + 6));
          ctx.globalAlpha = shade;
          ctx.fillStyle = t.snake;
          if (i === 0) {
            ctx.save();
            ctx.shadowColor = t.snake;
            ctx.shadowBlur = 10;
            ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
            ctx.restore();
          } else {
            ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
          }
          ctx.globalAlpha = 1;
        });
        // olhos
        const h = snake[0];
        if (h) {
          ctx.fillStyle = COLORS.bg;
          const cx = h.x * CELL + CELL / 2;
          const cy = h.y * CELL + CELL / 2;
          const px = dir.y !== 0 ? 3 : 0;
          const py = dir.x !== 0 ? 3 : 0;
          ctx.fillRect(cx + dir.x * 3 - px - 1, cy + dir.y * 3 - py - 1, 3, 3);
          ctx.fillRect(cx + dir.x * 3 + px - 1, cy + dir.y * 3 + py - 1, 3, 3);
        }
      }

      particles.render(ctx);

      // HUD interno: frutas da fase
      drawText(ctx, `${eaten}/${target()}`, g.width - 8, 6, { size: 8, color: COLORS.white, align: 'right', alpha: 0.8 });

      if (state === 'ready' && stateTimer !== Infinity) {
        drawText(ctx, 'PRONTO!', g.width / 2, g.height / 2 - 20, {
          size: 18,
          color: COLORS.yellow,
          align: 'center',
          glow: 12,
        });
        drawText(ctx, 'USE AS SETAS / WASD', g.width / 2, g.height / 2 + 10, { size: 8, color: COLORS.white, align: 'center' });
      }
    },
  };
};

export default createSnake;
