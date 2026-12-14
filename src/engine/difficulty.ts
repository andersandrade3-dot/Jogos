import type { Difficulty, DifficultyProfile } from './types';

export const DIFFICULTIES: Record<Difficulty, DifficultyProfile> = {
  easy: { id: 'easy', label: 'FÁCIL', multiplier: 0.75, speed: 0.8, extraLives: 1, ai: 0.7, density: 0.8 },
  normal: { id: 'normal', label: 'NORMAL', multiplier: 1, speed: 1, extraLives: 0, ai: 1, density: 1 },
  hard: { id: 'hard', label: 'DIFÍCIL', multiplier: 1.3, speed: 1.2, extraLives: -1, ai: 1.3, density: 1.2 },
};

/** Pontuação de ranking = pontos da partida × multiplicador da dificuldade (arredondado). */
export function adjustedScore(score: number, difficulty: Difficulty) {
  return Math.round(score * DIFFICULTIES[difficulty].multiplier);
}
