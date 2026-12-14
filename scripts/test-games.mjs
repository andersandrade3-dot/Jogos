import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

// Stub mínimo de CanvasRenderingContext2D e document para rodar os jogos em Node
function createMockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy(
    {
      canvas: { width: 480, height: 480 },
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      globalAlpha: 1,
      shadowBlur: 0,
      shadowColor: '#000',
      font: '10px monospace',
      textAlign: 'left',
      textBaseline: 'top',
      imageSmoothingEnabled: false,
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      measureText: (t = '') => ({ width: String(t).length * 8 }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      },
    },
  );
}

globalThis.document = {
  createElement: (tag) => {
    if (tag === 'canvas') {
      const ctx = createMockCtx();
      return { width: 400, height: 400, getContext: () => ctx };
    }
    return {};
  },
};

// Compila um bundle único expondo registry, DIFFICULTIES e todos os jogos
const entrySource = `
  export { GAMES, GAMES_BY_SLUG } from './src/games/registry.ts';
  export { DIFFICULTIES } from './src/engine/difficulty.ts';
  export { Sfx } from './src/audio/sfx.ts';
  export { default as tetris } from './src/games/tetris.ts';
  export { default as invaders } from './src/games/invaders.ts';
  export { default as breakout } from './src/games/breakout.ts';
  export { default as snake } from './src/games/snake.ts';
  export { default as racing } from './src/games/racing.ts';
  export { default as pacman } from './src/games/pacman.ts';
  export { default as pong } from './src/games/pong.ts';
  export { default as frogger } from './src/games/frogger.ts';
`;

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'arcade-test-'));
const outFile = path.join(tmpDir, 'games-bundle.mjs');

await esbuild.build({
  stdin: {
    contents: entrySource,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  outfile: outFile,
});

const mod = await import(pathToFileURL(outFile).href);

class MockInput {
  held = new Set();
  justPressed = new Set();
  keysHeld = new Set();
  keysJust = new Set();
  pointer = null;
  pointers = [];
  tapped = false;
  enabled = true;

  pressAction(a) {
    if (!this.held.has(a)) this.justPressed.add(a);
    this.held.add(a);
  }
  releaseAction(a) {
    this.held.delete(a);
  }
  tapAction(a) {
    this.justPressed.add(a);
  }
  pressKey(code) {
    if (!this.keysHeld.has(code)) this.keysJust.add(code);
    this.keysHeld.add(code);
  }
  releaseKey(code) {
    this.keysHeld.delete(code);
  }
  down(a) {
    return this.held.has(a);
  }
  pressed(a) {
    return this.justPressed.has(a);
  }
  repeat(a) {
    return this.justPressed.has(a);
  }
  key(c) {
    return this.keysHeld.has(c);
  }
  keyPressed(c) {
    return this.keysJust.has(c);
  }
  axisX() {
    return (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0);
  }
  axisY() {
    return (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0);
  }
  endFrame() {
    this.justPressed.clear();
    this.keysJust.clear();
    this.tapped = false;
  }
}

function runSim(slug, opts = {}, scriptFn = () => {}, maxFrames = 60 * 35) {
  const meta = mod.GAMES_BY_SLUG[slug];
  const factory = mod[slug];
  assert.ok(meta && factory, `Jogo ${slug} deve existir`);

  const difficulty = opts.difficulty ?? 'normal';
  const input = new MockInput();
  const sfxLog = [];
  const state = {
    score: -1,
    level: -1,
    lives: undefined,
    progress: undefined,
    gameOvers: [],
    levelsCompleted: [],
  };

  const ctx = createMockCtx();
  ctx.canvas = { width: meta.width, height: meta.height };

  const instance = factory({
    canvas: ctx.canvas,
    ctx,
    width: meta.width,
    height: meta.height,
    input,
    sfx: { play: (n) => sfxLog.push(n) },
    difficulty,
    diff: mod.DIFFICULTIES[difficulty],
    options: opts.gameOptions ?? { mode: '1p' },
    events: {
      score: (s) => (state.score = s),
      level: (l) => (state.level = l),
      lives: (v) => (state.lives = v),
      progress: (p) => (state.progress = p),
      message: () => {},
      levelComplete: (l) => state.levelsCompleted.push(l),
      gameOver: (res) => state.gameOvers.push(res),
    },
  });

  assert.equal(state.score, 0, `${slug}: score inicial deve ser 0`);
  assert.equal(state.level, 1, `${slug}: level inicial deve ser 1`);

  let frames = 0;
  for (let f = 0; f < maxFrames; f++) {
    scriptFn(f, input, state, meta);
    instance.update(1 / 60);
    instance.render();
    input.endFrame();
    frames++;
    if (state.gameOvers.length > 0) break;
  }

  instance.destroy?.();
  return { state, sfxLog, frames };
}

// 1. TETRIS: move, gira, hard drop -> gera pontos e chega ao game over ao empilhar no topo
{
  const res = runSim('tetris', {}, (f, input) => {
    if (f > 95 && f % 14 === 0) input.tapAction('b');
    if (f > 95 && f % 14 === 2) input.tapAction('left');
    if (f > 95 && f % 14 === 6) input.tapAction('a');
  }, 60 * 30);
  assert.ok(res.state.score > 0, `Tetris deve pontuar com hard drop (score=${res.state.score})`);
  assert.equal(res.state.gameOvers.length, 1, 'Tetris deve acionar gameOver ao lotar o topo');
  assert.equal(res.state.lives, null, 'Tetris não usa vidas');
  console.log(`✓ TETRIS OK (score=${res.state.score}, level=${res.state.level}, frames=${res.frames})`);
}

// 2. SPACE INVADERS: move e atira -> destrói invasores e pontua
{
  const res = runSim('invaders', {}, (f, input) => {
    if (f % 18 === 0) input.tapAction('a');
    if (f % 120 < 60) {
      input.releaseAction('left');
      input.pressAction('right');
    } else {
      input.releaseAction('right');
      input.pressAction('left');
    }
  }, 60 * 25);
  assert.ok(res.state.score > 0, `Space Invaders deve pontuar ao destruir inimigos (score=${res.state.score})`);
  assert.ok(res.state.progress > 0, 'Progresso deve aumentar ao abater invasores');
  console.log(`✓ SPACE INVADERS OK (score=${res.state.score}, progress=${res.state.progress?.toFixed(2)})`);
}

// 3. BREAKOUT: lança bola, move plataforma seguindo o tempo -> acerta blocos e pontua
{
  const res = runSim('breakout', {}, (f, input, _st, meta) => {
    if (f === 80) input.tapAction('a');
    // varre plataforma horizontalmente via ponteiro para rebater
    const px = meta.width / 2 + Math.sin(f * 0.08) * 140;
    input.pointer = { x: px, y: 400, down: false, moved: f * 16 + 1 };
  }, 60 * 20);
  assert.ok(res.state.score > 0, `Breakout deve pontuar ao quebrar blocos (score=${res.state.score})`);
  assert.ok(res.sfxLog.includes('bounce') || res.sfxLog.includes('hit'), 'Breakout deve emitir sons de colisão');
  console.log(`✓ BREAKOUT OK (score=${res.state.score}, progress=${res.state.progress?.toFixed(2)})`);
}

// 4. SNAKE: vira e colide com parede -> perde vidas e encerra corretamente
{
  const res = runSim('snake', { difficulty: 'hard' }, (f, input) => {
    if (f === 110) input.tapAction('down'); // desce contra borda inferior
  }, 60 * 20);
  assert.equal(res.state.gameOvers.length, 1, 'Snake deve encerrar quando todas as vidas acabam');
  assert.equal(res.state.gameOvers[0].won, false);
  console.log(`✓ SNAKE OK (hard lives -> gameOver em ${res.frames} quadros)`);
}

// 5. RETRO RACING: acelera e desvia suavemente -> ganha pontos por distância e progride
{
  const res = runSim('racing', {}, (f, input) => {
    input.pressAction('up');
    if (f % 80 < 35) {
      input.releaseAction('right');
      input.pressAction('left');
    } else if (f % 80 < 70) {
      input.releaseAction('left');
      input.pressAction('right');
    } else {
      input.releaseAction('left');
      input.releaseAction('right');
    }
  }, 60 * 15);
  assert.ok(res.state.score > 0, `Retro Racing deve pontuar por distância (score=${res.state.score})`);
  assert.ok(res.state.progress > 0, 'Progresso da corrida deve avançar');
  console.log(`✓ RETRO RACING OK (score=${res.state.score}, progress=${res.state.progress?.toFixed(2)})`);
}

// 6. PAC-MAN: move pelo corredor inicial -> come pastilhas e pontua
{
  const res = runSim('pacman', {}, (f, input) => {
    if (f === 120) input.tapAction('left');
    if (f === 220) input.tapAction('up');
    if (f === 300) input.tapAction('right');
  }, 60 * 12);
  assert.ok(res.state.score >= 20, `Pac-Man deve comer pastilhas e pontuar (score=${res.state.score})`);
  assert.ok(res.state.progress > 0, 'Progresso de pastilhas deve subir');
  console.log(`✓ PAC-MAN OK (score=${res.state.score}, progress=${res.state.progress?.toFixed(3)})`);
}

// 7. PONG: modos 1P (IA) e 2P (ranked: false)
{
  const p1 = runSim('pong', { gameOptions: { mode: '1p' } }, (f, input) => {
    // Segue movimento vertical alternado
    if (f % 90 < 45) {
      input.releaseAction('down');
      input.pressAction('up');
    } else {
      input.releaseAction('up');
      input.pressAction('down');
    }
  }, 60 * 40);
  assert.ok(p1.sfxLog.includes('bounce') || p1.sfxLog.includes('coin') || p1.state.gameOvers.length === 1, 'Pong 1P deve simular bola e rebatidas/gols');

  // 2P sem mexer: bola deve pontuar e eventualmente encerrar com ranked: false
  const p2 = runSim('pong', { gameOptions: { mode: '2p' } }, () => {}, 60 * 60);
  assert.equal(p2.state.gameOvers.length, 1, 'Pong 2P deve concluir partida até 7 pontos');
  assert.equal(p2.state.gameOvers[0].ranked, false, 'Pong 2P não deve contar para o ranking');
  console.log(`✓ PONG 1P e 2P OK (2P summary="${p2.state.gameOvers[0].summary}")`);
}

// 8. FROGGER: pula para frente na avenida -> ganha pontos por nova linha e detecta colisões
{
  const res = runSim('frogger', {}, (f, input) => {
    if (f === 85 || f === 105 || f === 125 || f === 145) input.tapAction('up');
  }, 60 * 15);
  assert.ok(res.state.score >= 10, `Frogger deve pontuar ao avançar linhas (score=${res.state.score})`);
  assert.ok(res.sfxLog.includes('step'), 'Frogger deve tocar som de salto');
  console.log(`✓ FROGGER OK (score=${res.state.score}, lives=${res.state.lives})`);
}

// 9. Smoke test das 3 dificuldades em todos os 8 jogos
for (const slug of ['tetris', 'invaders', 'breakout', 'snake', 'racing', 'pacman', 'pong', 'frogger']) {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    runSim(slug, { difficulty }, () => {}, 180);
  }
}
console.log('✓ Smoke test das 3 dificuldades (easy/normal/hard) nos 8 jogos OK');

await fs.rm(tmpDir, { recursive: true, force: true });
console.log('TODOS OS TESTES DOS 8 JOGOS PASSARAM!');
process.exit(0);
