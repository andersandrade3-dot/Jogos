/* ==========================================================================
 * ARCADE RETRO – contratos compartilhados entre a plataforma e os jogos.
 * Cada jogo é um módulo independente que exporta (default) uma GameFactory.
 * ========================================================================== */
import type { Input } from './input';
import type { Sfx } from '../audio/sfx';

export type Difficulty = 'easy' | 'normal' | 'hard';

/** Ações lógicas (teclado + controles de toque). */
export type Action = 'up' | 'down' | 'left' | 'right' | 'a' | 'b';

export interface DifficultyProfile {
  id: Difficulty;
  label: string;
  /** Multiplicador transparente aplicado no servidor para normalizar o ranking. */
  multiplier: number;
  /** Escala de velocidade geral (inimigos, bola, queda...). 0.8 | 1 | 1.2 */
  speed: number;
  /** Vidas extras somadas à quantidade base do jogo (+1 | 0 | -1). */
  extraLives: number;
  /** Habilidade da IA / agressividade de inimigos. 0.7 | 1 | 1.3 */
  ai: number;
  /** Densidade de obstáculos/inimigos. 0.8 | 1 | 1.2 */
  density: number;
}

export interface GameResult {
  score: number;
  level: number;
  /** true quando o jogador concluiu todas as fases. */
  won?: boolean;
  /** Quando false, a partida não é enviada ao ranking (ex.: Pong 2 jogadores). */
  ranked?: boolean;
  /** Texto opcional exibido no game over (ex.: "JOGADOR 2 VENCEU"). */
  summary?: string;
}

/** Eventos que o jogo emite para a interface (HUD, mensagens e fim de jogo). */
export interface GameEvents {
  score(score: number): void;
  level(level: number): void;
  /** null = o jogo não usa vidas. */
  lives(lives: number | null): void;
  /** Progresso da fase atual 0..1 (null esconde a barra). */
  progress(p: number | null): void;
  /** Mensagem temporária sobreposta ao jogo (ex.: "FASE 3", "CHEFE!"). */
  message(title: string, subtitle?: string, ms?: number): void;
  /** Chame ao concluir uma fase (mostra banner + som). */
  levelComplete(completedLevel: number): void;
  /** Encerra a partida. Chame apenas uma vez. */
  gameOver(result: GameResult): void;
}

export interface GameContext {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Resolução lógica (o canvas já está escalado – desenhe nessas coordenadas). */
  width: number;
  height: number;
  input: Input;
  sfx: Sfx;
  difficulty: Difficulty;
  diff: DifficultyProfile;
  events: GameEvents;
  /** Opções escolhidas na tela inicial do jogo (ex.: { mode: '1p' }). */
  options: Record<string, string>;
}

export interface GameInstance {
  /** Passo fixo de simulação; dt em segundos (normalmente 1/60). Não é chamado em pausa. */
  update(dt: number): void;
  /** Desenha o quadro atual. É chamado inclusive em pausa. */
  render(): void;
  destroy?(): void;
}

export type GameFactory = (g: GameContext) => GameInstance;

/** Número de fases "oficiais" de cada jogo. Concluir a última = vitória. */
export const MAX_LEVEL = 10;
