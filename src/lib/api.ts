import { isSupabaseConfigured, supabase } from './supabase';
import type { Difficulty } from '../engine/types';
import { adjustedScore } from '../engine/difficulty';
import type {
  GameRankingEntry,
  GameSessionItem,
  GlobalRankingEntry,
  PendingSession,
  Player,
  PlayerRecord,
  SubmitSessionResponse,
} from './types';

const PENDING_KEY = 'arcade_pending_sessions_v1';

export function formatPlayerCode(id: string): string {
  return `ARC-${id.slice(0, 8).toUpperCase()}`;
}

export function validateNickname(raw: string): { ok: boolean; clean: string; error?: string } {
  const clean = raw.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) {
    return { ok: false, clean, error: 'Informe pelo menos 2 caracteres para seu apelido.' };
  }
  if (clean.length > 20) {
    return { ok: false, clean, error: 'O apelido pode ter no máximo 20 caracteres.' };
  }
  if (!/^[A-Za-zÀ-ÿ0-9 _.-]+$/.test(clean)) {
    return { ok: false, clean, error: 'Use apenas letras, números, espaços ou _ . -' };
  }
  return { ok: true, clean };
}

/* --------------------- Fila offline de partidas --------------------- */

export function getPendingSessions(): PendingSession[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingSessions(items: PendingSession[]) {
  try {
    if (items.length === 0) localStorage.removeItem(PENDING_KEY);
    else localStorage.setItem(PENDING_KEY, JSON.stringify(items));
  } catch {
    /* ignore storage quota errors */
  }
}

export function enqueuePendingSession(item: PendingSession) {
  const list = getPendingSessions();
  if (!list.some((x) => x.clientSessionId === item.clientSessionId)) {
    list.push(item);
    savePendingSessions(list);
  }
}

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/* --------------------- Jogadores --------------------- */

export async function registerPlayer(
  nickname: string,
): Promise<{ status: 'created' | 'existing'; player: Player }> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase não configurado (.env.local).');
  }
  const v = validateNickname(nickname);
  if (!v.ok) throw new Error(v.error);

  const { data, error } = await supabase.rpc('register_player', { p_nickname: v.clean });
  if (error) throw new Error(error.message);
  if (!data || !data.player) throw new Error('Resposta inválida do servidor ao registrar jogador.');
  return data as { status: 'created' | 'existing'; player: Player };
}

export async function touchPlayer(playerId: string): Promise<Player | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const { data, error } = await supabase.rpc('touch_player', { p_player_id: playerId });
  if (error) throw new Error(error.message);
  return (data as Player | null) ?? null;
}

export async function findPlayer(query: string): Promise<Player | null> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase não configurado (.env.local).');
  }
  const clean = query.trim();
  if (!clean) return null;
  const { data, error } = await supabase.rpc('find_player', { p_query: clean });
  if (error) throw new Error(error.message);
  return (data as Player | null) ?? null;
}

/* --------------------- Envio de partidas --------------------- */

export async function submitGameSession(params: {
  playerId: string;
  gameSlug: string;
  rawScore: number;
  levelReached: number;
  duration: number;
  difficulty: Difficulty;
  won: boolean;
  clientSessionId?: string;
}): Promise<SubmitSessionResponse> {
  const clientSessionId = params.clientSessionId ?? createUuid();
  const safeScore = Math.max(0, Math.round(params.rawScore));
  const safeLevel = Math.max(1, Math.min(10, Math.round(params.levelReached)));
  const safeDuration = Math.max(1, Math.min(14400, Math.round(params.duration)));

  if (!supabase || !isSupabaseConfigured) {
    enqueuePendingSession({
      clientSessionId,
      playerId: params.playerId,
      gameSlug: params.gameSlug,
      rawScore: safeScore,
      levelReached: safeLevel,
      duration: safeDuration,
      difficulty: params.difficulty,
      won: params.won,
      createdAt: new Date().toISOString(),
    });
    const norm = adjustedScore(safeScore, params.difficulty);
    return {
      session_id: null,
      raw_score: safeScore,
      score: norm,
      previous_best: 0,
      new_best: norm,
      is_new_record: false,
      game_position: null,
      global_position: null,
      queuedOffline: true,
      errorMessage: 'Supabase não configurado: partida salva na fila local.',
    };
  }

  try {
    const { data, error } = await supabase.rpc('submit_game_session', {
      p_player_id: params.playerId,
      p_game_slug: params.gameSlug,
      p_raw_score: safeScore,
      p_level_reached: safeLevel,
      p_duration: safeDuration,
      p_difficulty: params.difficulty,
      p_won: params.won,
      p_client_session_id: clientSessionId,
    });
    if (error) throw error;
    return data as SubmitSessionResponse;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro de conexão ao salvar partida.';
    // Se for erro de validação explícita do servidor, não reenvia em loop; só guarda se parecer falha de rede/banco
    const isRejected = msg.includes('rejeitada') || msg.includes('inválid');
    if (!isRejected) {
      enqueuePendingSession({
        clientSessionId,
        playerId: params.playerId,
        gameSlug: params.gameSlug,
        rawScore: safeScore,
        levelReached: safeLevel,
        duration: safeDuration,
        difficulty: params.difficulty,
        won: params.won,
        createdAt: new Date().toISOString(),
      });
    }
    const norm = adjustedScore(safeScore, params.difficulty);
    return {
      session_id: null,
      raw_score: safeScore,
      score: norm,
      previous_best: 0,
      new_best: norm,
      is_new_record: false,
      game_position: null,
      global_position: null,
      queuedOffline: !isRejected,
      errorMessage: msg,
    };
  }
}

export async function flushPendingSessions(): Promise<{ synced: number; remaining: number }> {
  const queue = getPendingSessions();
  if (!queue.length || !supabase || !isSupabaseConfigured) {
    return { synced: 0, remaining: queue.length };
  }

  let synced = 0;
  const remaining: PendingSession[] = [];

  for (const item of queue) {
    try {
      const { error } = await supabase.rpc('submit_game_session', {
        p_player_id: item.playerId,
        p_game_slug: item.gameSlug,
        p_raw_score: item.rawScore,
        p_level_reached: item.levelReached,
        p_duration: item.duration,
        p_difficulty: item.difficulty,
        p_won: item.won,
        p_client_session_id: item.clientSessionId,
      });
      if (error) {
        const msg = error.message ?? '';
        // Se rejeitado permanentemente pelo servidor, descarta para não travar a fila
        if (msg.includes('rejeitada') || msg.includes('não encontrado') || msg.includes('inválid')) {
          continue;
        }
        remaining.push(item);
      } else {
        synced++;
      }
    } catch {
      remaining.push(item);
    }
  }

  savePendingSessions(remaining);
  return { synced, remaining: remaining.length };
}

/* --------------------- Consultas de ranking e histórico --------------------- */

export async function checkConnection(): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  const { error } = await supabase.from('games').select('id').limit(1);
  return !error;
}

export async function fetchGlobalRankings(limit = 50): Promise<GlobalRankingEntry[]> {
  if (!supabase || !isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('global_rankings')
    .select('player_id, total_score, position, records_count, top_records_count, best_game_slug, best_game_name, updated_at, players!inner(nickname)')
    .order('position', { ascending: true })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const p = Array.isArray(row.players) ? row.players[0] : row.players;
    return {
      player_id: row.player_id as string,
      nickname: (p as { nickname: string } | null)?.nickname ?? 'JOGADOR',
      total_score: row.total_score as number,
      position: row.position as number,
      records_count: row.records_count as number,
      top_records_count: row.top_records_count as number,
      best_game_slug: row.best_game_slug as string | null,
      best_game_name: row.best_game_name as string | null,
      updated_at: row.updated_at as string,
    };
  });
}

export async function fetchPlayerGlobalRank(playerId: string): Promise<GlobalRankingEntry | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('global_rankings')
    .select('player_id, total_score, position, records_count, top_records_count, best_game_slug, best_game_name, updated_at, players!inner(nickname)')
    .eq('player_id', playerId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  const p = Array.isArray(data.players) ? data.players[0] : data.players;
  return {
    player_id: data.player_id as string,
    nickname: (p as { nickname: string } | null)?.nickname ?? 'JOGADOR',
    total_score: data.total_score as number,
    position: data.position as number,
    records_count: data.records_count as number,
    top_records_count: data.top_records_count as number,
    best_game_slug: data.best_game_slug as string | null,
    best_game_name: data.best_game_name as string | null,
    updated_at: data.updated_at as string,
  };
}

export async function fetchGameRankings(
  gameSlug: string,
  difficulty: Difficulty | 'all' = 'all',
  limit = 50,
): Promise<GameRankingEntry[]> {
  if (!supabase || !isSupabaseConfigured) return [];

  if (difficulty === 'all') {
    const { data, error } = await supabase
      .from('player_records')
      .select('player_id, best_score, best_level, best_difficulty, games_played, updated_at, players!inner(nickname), games!inner(slug)')
      .eq('games.slug', gameSlug)
      .order('best_score', { ascending: false })
      .order('updated_at', { ascending: true })
      .limit(limit);

    if (error) throw new Error(error.message);
    return (data ?? []).map((row, idx) => {
      const p = Array.isArray(row.players) ? row.players[0] : row.players;
      return {
        position: idx + 1,
        player_id: row.player_id as string,
        nickname: (p as { nickname: string } | null)?.nickname ?? 'JOGADOR',
        best_score: row.best_score as number,
        best_level: row.best_level as number,
        best_difficulty: row.best_difficulty as Difficulty,
        games_played: row.games_played as number,
        updated_at: row.updated_at as string,
      };
    });
  }

  const { data, error } = await supabase
    .from('player_difficulty_records')
    .select('player_id, best_score, best_level, difficulty, updated_at, players!inner(nickname), games!inner(slug)')
    .eq('games.slug', gameSlug)
    .eq('difficulty', difficulty)
    .order('best_score', { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row, idx) => {
    const p = Array.isArray(row.players) ? row.players[0] : row.players;
    return {
      position: idx + 1,
      player_id: row.player_id as string,
      nickname: (p as { nickname: string } | null)?.nickname ?? 'JOGADOR',
      best_score: row.best_score as number,
      best_level: row.best_level as number,
      best_difficulty: row.difficulty as Difficulty,
      updated_at: row.updated_at as string,
    };
  });
}

export async function fetchGameTopScores(): Promise<
  Record<string, { best_score: number; best_level: number; nickname: string }>
> {
  if (!supabase || !isSupabaseConfigured) return {};
  const { data, error } = await supabase
    .from('game_top_scores')
    .select('game_slug, best_score, best_level, nickname');

  if (error) throw new Error(error.message);
  const map: Record<string, { best_score: number; best_level: number; nickname: string }> = {};
  for (const row of data ?? []) {
    map[row.game_slug as string] = {
      best_score: row.best_score as number,
      best_level: row.best_level as number,
      nickname: row.nickname as string,
    };
  }
  return map;
}

export async function fetchPlayerRecords(playerId: string): Promise<PlayerRecord[]> {
  if (!supabase || !isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('player_records')
    .select('id, player_id, game_id, best_score, best_level, best_difficulty, games_played, updated_at, games!inner(slug, name)')
    .eq('player_id', playerId)
    .order('best_score', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const gm = Array.isArray(row.games) ? row.games[0] : row.games;
    return {
      id: row.id as string,
      player_id: row.player_id as string,
      game_id: row.game_id as string,
      game_slug: (gm as { slug: string } | null)?.slug ?? '',
      game_name: (gm as { name: string } | null)?.name ?? '',
      best_score: row.best_score as number,
      best_level: row.best_level as number,
      best_difficulty: row.best_difficulty as Difficulty,
      games_played: row.games_played as number,
      updated_at: row.updated_at as string,
    };
  });
}

export async function fetchPlayerSessions(
  playerId: string,
  gameSlug?: string,
  limit = 60,
): Promise<GameSessionItem[]> {
  if (!supabase || !isSupabaseConfigured) return [];
  let query = supabase
    .from('game_sessions')
    .select('id, player_id, game_id, score, raw_score, difficulty, level_reached, duration, won, completed_at, games!inner(slug, name)')
    .eq('player_id', playerId)
    .order('completed_at', { ascending: false })
    .limit(limit);

  if (gameSlug && gameSlug !== 'all') {
    query = query.eq('games.slug', gameSlug);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const gm = Array.isArray(row.games) ? row.games[0] : row.games;
    return {
      id: row.id as string,
      player_id: row.player_id as string,
      game_id: row.game_id as string,
      game_slug: (gm as { slug: string } | null)?.slug ?? '',
      game_name: (gm as { name: string } | null)?.name ?? '',
      score: row.score as number,
      raw_score: row.raw_score as number,
      difficulty: row.difficulty as Difficulty,
      level_reached: row.level_reached as number,
      duration: row.duration as number,
      won: row.won as boolean,
      completed_at: row.completed_at as string,
    };
  });
}
