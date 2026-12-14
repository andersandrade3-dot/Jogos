import type { Difficulty } from '../engine/types';

export interface Player {
  id: string;
  nickname: string;
  created_at: string;
  last_seen: string;
}

export interface PlayerRecord {
  id: string;
  player_id: string;
  game_id: string;
  game_slug: string;
  game_name: string;
  best_score: number;
  best_level: number;
  best_difficulty: Difficulty;
  games_played: number;
  updated_at: string;
}

export interface GameSessionItem {
  id: string;
  player_id: string;
  player_nickname?: string;
  game_id: string;
  game_slug: string;
  game_name: string;
  score: number;
  raw_score: number;
  difficulty: Difficulty;
  level_reached: number;
  duration: number;
  won: boolean;
  completed_at: string;
}

export interface GlobalRankingEntry {
  player_id: string;
  nickname: string;
  total_score: number;
  position: number;
  records_count: number;
  top_records_count: number;
  best_game_slug: string | null;
  best_game_name: string | null;
  updated_at: string;
}

export interface GameRankingEntry {
  position: number;
  player_id: string;
  nickname: string;
  best_score: number;
  best_level: number;
  best_difficulty: Difficulty;
  games_played?: number;
  updated_at: string;
}

export interface PendingSession {
  clientSessionId: string;
  playerId: string;
  gameSlug: string;
  rawScore: number;
  levelReached: number;
  duration: number;
  difficulty: Difficulty;
  won: boolean;
  createdAt: string;
}

export interface SubmitSessionResponse {
  session_id: string | null;
  duplicate?: boolean;
  raw_score: number;
  score: number;
  previous_best: number;
  new_best: number;
  is_new_record: boolean;
  game_position: number | null;
  global_position: number | null;
  queuedOffline?: boolean;
  errorMessage?: string;
}

export interface ArcadeSettings {
  difficulty: Difficulty;
  sfxVolume: number;
  musicVolume: number;
  musicEnabled: boolean;
  muted: boolean;
  crtEnabled: boolean;
}

export type DbStatus = 'connected' | 'unconfigured' | 'error';
