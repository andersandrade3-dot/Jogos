/* ==========================================================================
 * Áudio retrô 100% sintetizado com Web Audio API (sem arquivos externos).
 * Efeitos sonoros (Sfx) + música de fundo chiptune opcional (Music).
 * ========================================================================== */

export type SfxName =
  | 'move'
  | 'rotate'
  | 'drop'
  | 'line'
  | 'shoot'
  | 'enemyShoot'
  | 'explode'
  | 'hit'
  | 'bounce'
  | 'powerup'
  | 'eat'
  | 'die'
  | 'levelup'
  | 'coin'
  | 'select'
  | 'gameover'
  | 'win'
  | 'step'
  | 'splash'
  | 'boss'
  | 'tick';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

const state = { sfxVolume: 0.6, musicVolume: 0.35, muted: false };

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = state.muted ? 0 : 1;
    master.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = state.sfxVolume;
    sfxGain.connect(master);
    musicGain = ctx.createGain();
    musicGain.gain.value = state.musicVolume;
    musicGain.connect(master);
    // Buffer de ruído branco para explosões
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setAudioSettings(s: { sfxVolume?: number; musicVolume?: number; muted?: boolean }) {
  Object.assign(state, s);
  if (master) master.gain.value = state.muted ? 0 : 1;
  if (sfxGain) sfxGain.gain.value = state.sfxVolume;
  if (musicGain) musicGain.gain.value = state.musicVolume;
}

function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; slideTo?: number; vol?: number; delay?: number; out?: GainNode | null } = {},
) {
  const ac = getAudioContext();
  const out = opts.out ?? sfxGain;
  if (!ac || !out) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? 'square';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
  const v = opts.vol ?? 0.18;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, opts: { vol?: number; filter?: number; delay?: number } = {}) {
  const ac = getAudioContext();
  if (!ac || !sfxGain || !noiseBuffer) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(opts.filter ?? 2000, t0);
  f.frequency.exponentialRampToValueAtTime(80, t0 + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(opts.vol ?? 0.3, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(sfxGain);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const lastPlayed: Partial<Record<SfxName, number>> = {};

export class Sfx {
  play(name: SfxName) {
    if (state.muted) return;
    // Evita "metralhadora" do mesmo som no mesmo instante
    const now = performance.now();
    if ((lastPlayed[name] ?? 0) > now - 25) return;
    lastPlayed[name] = now;
    switch (name) {
      case 'move':
        tone(220, 0.04, { vol: 0.08 });
        break;
      case 'rotate':
        tone(440, 0.05, { vol: 0.1, slideTo: 660 });
        break;
      case 'drop':
        tone(180, 0.1, { vol: 0.16, slideTo: 60 });
        break;
      case 'line':
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.09, { delay: i * 0.05, vol: 0.14 }));
        break;
      case 'shoot':
        tone(880, 0.12, { slideTo: 220, vol: 0.1 });
        break;
      case 'enemyShoot':
        tone(300, 0.12, { slideTo: 120, vol: 0.07, type: 'sawtooth' });
        break;
      case 'explode':
        noise(0.35, { vol: 0.35, filter: 3000 });
        break;
      case 'hit':
        tone(160, 0.08, { vol: 0.16, type: 'triangle', slideTo: 90 });
        noise(0.08, { vol: 0.12 });
        break;
      case 'bounce':
        tone(520, 0.05, { vol: 0.12 });
        break;
      case 'powerup':
        [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.07, { delay: i * 0.04, vol: 0.12, type: 'triangle' }));
        break;
      case 'eat':
        tone(660, 0.06, { vol: 0.12, slideTo: 990 });
        break;
      case 'coin':
        tone(988, 0.06, { vol: 0.12 });
        tone(1319, 0.14, { vol: 0.12, delay: 0.06 });
        break;
      case 'die':
        tone(600, 0.6, { slideTo: 60, vol: 0.18, type: 'sawtooth' });
        noise(0.4, { vol: 0.15, delay: 0.1 });
        break;
      case 'levelup':
        [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.1, { delay: i * 0.08, vol: 0.13 }));
        break;
      case 'select':
        tone(740, 0.05, { vol: 0.1 });
        tone(988, 0.07, { vol: 0.1, delay: 0.05 });
        break;
      case 'gameover':
        [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, { delay: i * 0.22, vol: 0.15, type: 'triangle' }));
        break;
      case 'win':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.16, { delay: i * 0.11, vol: 0.14 }));
        break;
      case 'step':
        tone(330, 0.035, { vol: 0.07, type: 'triangle' });
        break;
      case 'splash':
        noise(0.3, { vol: 0.25, filter: 900 });
        break;
      case 'boss':
        [110, 98, 110, 98].forEach((f, i) => tone(f, 0.2, { delay: i * 0.2, vol: 0.18, type: 'sawtooth' }));
        break;
      case 'tick':
        tone(1200, 0.02, { vol: 0.05 });
        break;
    }
  }
}

export const sfx = new Sfx();

/* ---------------------------- Música chiptune ---------------------------- */

// Notas em semitons relativos a A4 (440Hz). null = pausa.
const n = (s: number) => 440 * Math.pow(2, s / 12);
const MELODY: (number | null)[] = [
  3, null, 10, null, 8, 7, 5, null, 3, null, 7, null, 5, 3, 2, null,
  0, null, 7, null, 5, 3, 2, null, 3, 5, 7, 8, 7, 5, 3, null,
  3, null, 10, null, 12, 10, 8, null, 7, null, 10, null, 8, 7, 5, null,
  3, 5, 7, null, 5, 3, 2, null, 0, 2, 3, null, 3, null, null, null,
];
const BASS: number[] = [-21, -21, -14, -14, -16, -16, -19, -19];

class Music {
  private timer: number | null = null;
  private step = 0;
  private nextTime = 0;
  playing = false;

  start() {
    const ac = getAudioContext();
    if (!ac || this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextTime = ac.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  stop() {
    this.playing = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const ac = getAudioContext();
    if (!ac || !musicGain) return;
    const stepDur = 0.15;
    while (this.nextTime < ac.currentTime + 0.25) {
      const delay = this.nextTime - ac.currentTime;
      const m = MELODY[this.step % MELODY.length];
      if (m !== null) tone(n(m), stepDur * 0.9, { vol: 0.07, delay, out: musicGain, type: 'square' });
      if (this.step % 2 === 0) {
        const b = BASS[Math.floor(this.step / 8) % BASS.length];
        tone(n(b), stepDur * 1.6, { vol: 0.09, delay, out: musicGain, type: 'triangle' });
      }
      if (this.step % 4 === 2) tone(n(-30), 0.03, { vol: 0.04, delay, out: musicGain, type: 'square' });
      this.step++;
      this.nextTime += stepDur;
    }
  }
}

export const music = new Music();
