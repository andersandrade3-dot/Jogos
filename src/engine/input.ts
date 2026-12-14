import type { Action } from './types';

/** Mapeamento de teclas -> ações lógicas. */
const KEY_ACTIONS: Record<string, Action> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'a',
  KeyJ: 'a',
  KeyX: 'b',
  KeyK: 'b',
};

/** Teclas cujo comportamento padrão do navegador (rolagem) deve ser bloqueado. */
const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

const ACTIONS: Action[] = ['up', 'down', 'left', 'right', 'a', 'b'];

export interface PointerState {
  id: number;
  x: number;
  y: number;
}

/**
 * Entrada unificada: teclado, botões virtuais (toque), mouse e gestos de deslize.
 *
 * - down(action) / key(code): tecla mantida pressionada.
 * - pressed(action) / keyPressed(code): verdadeiro apenas no quadro em que foi pressionada.
 * - repeat(action): auto-repetição estilo arcade (ótimo para mover peças).
 * - pointer: posição do mouse/dedo em coordenadas lógicas do jogo.
 * - pointers: todos os toques ativos (multitoque, ex.: Pong 2 jogadores).
 */
export class Input {
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private virtualDown = new Set<Action>();
  private virtualPressed = new Set<Action>();
  private held: Record<Action, number> = { up: 0, down: 0, left: 0, right: 0, a: 0, b: 0 };
  private lastDt = 1 / 60;

  /** Posição do ponteiro principal (null se nunca usado). */
  pointer: { x: number; y: number; down: boolean; moved: number } | null = null;
  pointers: PointerState[] = [];
  /** Verdadeiro no quadro em que houve clique/toque no canvas. */
  tapped = false;

  private logicalW = 1;
  private logicalH = 1;
  private swipeStart: { x: number; y: number; t: number } | null = null;
  private cleanup: (() => void)[] = [];
  enabled = true;

  attach(canvas: HTMLCanvasElement, logicalW: number, logicalH: number) {
    this.detach();
    this.logicalW = logicalW;
    this.logicalH = logicalH;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (!this.enabled) return;
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      if (!this.keysDown.has(e.code)) this.keysPressed.add(e.code);
      this.keysDown.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
    };
    const onBlur = () => this.reset();

    const toLogical = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * this.logicalW,
        y: ((e.clientY - r.top) / r.height) * this.logicalH,
      };
    };
    const upsertPointer = (e: PointerEvent) => {
      const p = toLogical(e);
      const existing = this.pointers.find((pp) => pp.id === e.pointerId);
      if (existing) {
        existing.x = p.x;
        existing.y = p.y;
      } else if (e.pointerType !== 'mouse' || e.buttons) {
        this.pointers.push({ id: e.pointerId, x: p.x, y: p.y });
      }
      return p;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!this.enabled) return;
      const p = upsertPointer(e);
      this.pointer = { x: p.x, y: p.y, down: true, moved: performance.now() };
      this.tapped = true;
      this.swipeStart = { x: e.clientX, y: e.clientY, t: performance.now() };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.enabled) return;
      const p = toLogical(e);
      const existing = this.pointers.find((pp) => pp.id === e.pointerId);
      if (existing) {
        existing.x = p.x;
        existing.y = p.y;
      }
      this.pointer = { x: p.x, y: p.y, down: this.pointer?.down ?? false, moved: performance.now() };
      // Gesto de deslize contínuo: dispara uma direção a cada ~30px.
      if (this.swipeStart && e.pointerType !== 'mouse') {
        const dx = e.clientX - this.swipeStart.x;
        const dy = e.clientY - this.swipeStart.y;
        const th = 28;
        if (Math.abs(dx) > th || Math.abs(dy) > th) {
          const dir: Action = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
          this.virtualPressed.add(dir);
          this.swipeStart = { x: e.clientX, y: e.clientY, t: performance.now() };
        }
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      this.pointers = this.pointers.filter((pp) => pp.id !== e.pointerId);
      if (this.pointer) this.pointer.down = this.pointers.length > 0;
      this.swipeStart = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerUp);
    this.cleanup.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerUp);
    });
  }

  detach() {
    this.cleanup.forEach((fn) => fn());
    this.cleanup = [];
    this.reset();
  }

  reset() {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.virtualDown.clear();
    this.virtualPressed.clear();
    this.pointers = [];
    this.tapped = false;
    ACTIONS.forEach((a) => (this.held[a] = 0));
  }

  /* ---------- botões virtuais (controles de toque) ---------- */
  virtualPress(a: Action) {
    if (!this.virtualDown.has(a)) this.virtualPressed.add(a);
    this.virtualDown.add(a);
  }
  virtualRelease(a: Action) {
    this.virtualDown.delete(a);
  }

  /* ---------- consultas ---------- */
  key(code: string) {
    return this.keysDown.has(code);
  }
  keyPressed(code: string) {
    return this.keysPressed.has(code);
  }
  down(a: Action) {
    if (this.virtualDown.has(a)) return true;
    for (const code of this.keysDown) if (KEY_ACTIONS[code] === a) return true;
    return false;
  }
  pressed(a: Action) {
    if (this.virtualPressed.has(a)) return true;
    for (const code of this.keysPressed) if (KEY_ACTIONS[code] === a) return true;
    return false;
  }
  /** Auto-repetição: true ao pressionar e depois a cada `rate`s após `delay`s mantido. */
  repeat(a: Action, delay = 0.17, rate = 0.05) {
    if (this.pressed(a)) return true;
    if (!this.down(a)) return false;
    const h = this.held[a];
    const p = h - this.lastDt;
    if (h < delay) return false;
    const n1 = Math.floor((h - delay) / rate);
    const n0 = p < delay ? -1 : Math.floor((p - delay) / rate);
    return n1 > n0;
  }
  /** Direção horizontal (-1, 0, 1). */
  axisX() {
    return (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0);
  }
  axisY() {
    return (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0);
  }

  /* ---------- ciclo de quadro (chamado pelo GameShell) ---------- */
  beginFrame(dt: number) {
    this.lastDt = dt;
    for (const a of ACTIONS) this.held[a] = this.down(a) ? this.held[a] + dt : 0;
  }
  endFrame() {
    this.keysPressed.clear();
    this.virtualPressed.clear();
    this.tapped = false;
  }
}
