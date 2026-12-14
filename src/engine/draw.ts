/* Utilitários de desenho para os jogos em Canvas (estética pixel art + neon). */

export const COLORS = {
  bg: '#07060f',
  bg2: '#0e0c1f',
  grid: '#1a1733',
  green: '#39ff14',
  blue: '#00e5ff',
  purple: '#b14cff',
  red: '#ff2e63',
  yellow: '#ffe600',
  orange: '#ff9f1c',
  pink: '#ff6ec7',
  white: '#f4f4ff',
  gray: '#8a86b0',
  darkGray: '#3a3660',
} as const;

export const PIXEL_FONT = '"Press Start 2P", "Courier New", monospace';

export interface TextOpts {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  glow?: number;
  alpha?: number;
}

export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, o: TextOpts = {}) {
  ctx.save();
  ctx.font = `${o.size ?? 10}px ${PIXEL_FONT}`;
  ctx.fillStyle = o.color ?? COLORS.white;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.baseline ?? 'top';
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  if (o.glow) {
    ctx.shadowColor = o.color ?? COLORS.white;
    ctx.shadowBlur = o.glow;
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Preenche o fundo com a cor base e uma grade sutil opcional. */
export function clear(ctx: CanvasRenderingContext2D, w: number, h: number, grid = 0, color: string = COLORS.bg) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  if (grid > 0) {
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += grid) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = 0; y <= h; y += grid) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
  }
}

/** Retângulo com brilho neon. */
export function glowRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, blur = 8) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Bloco estilo pixel com realce (topo claro) e sombra (base escura). */
export function bevelBlock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  const b = Math.max(1, Math.floor(Math.min(w, h) / 6));
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x, y, w, b);
  ctx.fillRect(x, y, b, h);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, y + h - b, w, b);
  ctx.fillRect(x + w - b, y, b, h);
}

/**
 * Desenha um sprite a partir de uma matriz de caracteres.
 * Cada caractere é procurado na paleta; '.' ou ' ' = transparente.
 */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  scale: number,
  palette: Record<string, string>,
  flipX = false,
) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[flipX ? row.length - 1 - c : c];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x + c * scale), Math.round(y + r * scale), Math.ceil(scale), Math.ceil(scale));
    }
  }
}

/** Partículas simples para explosões/efeitos. */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

export class Particles {
  list: Particle[] = [];
  burst(x: number, y: number, color: string, count = 14, speed = 90, size = 2) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      const life = 0.35 + Math.random() * 0.45;
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, color, size });
    }
  }
  update(dt: number) {
    for (const p of this.list) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  render(ctx: CanvasRenderingContext2D) {
    for (const p of this.list) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  clear() {
    this.list = [];
  }
}

/** Interseção de retângulos (AABB). */
export function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const randInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
export const choice = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
