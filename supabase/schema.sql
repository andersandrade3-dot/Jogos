-- ============================================================================
-- ARCADE RETRO – Central de Minigames
-- Schema completo do Supabase (PostgreSQL + RLS + RPCs seguras)
-- Execute este arquivo no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABELAS PRINCIPAIS
-- ----------------------------------------------------------------------------

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  constraint players_nickname_len check (char_length(trim(nickname)) between 2 and 20),
  constraint players_nickname_chars check (trim(nickname) ~ '^[A-Za-zÀ-ÿ0-9 _.-]+$')
);

create unique index if not exists idx_players_nickname_ci
  on public.players (lower(trim(nickname)));

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null,
  is_active boolean not null default true
);

create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  score integer not null check (score >= 0),
  raw_score integer not null check (raw_score >= 0),
  difficulty text not null default 'normal' check (difficulty in ('easy', 'normal', 'hard')),
  level_reached integer not null check (level_reached between 1 and 10),
  duration integer not null check (duration between 1 and 14400),
  won boolean not null default false,
  client_session_id uuid unique,
  completed_at timestamptz not null default now()
);

create index if not exists idx_sessions_player_date
  on public.game_sessions (player_id, completed_at desc);

create index if not exists idx_sessions_game_score
  on public.game_sessions (game_id, score desc);

create table if not exists public.player_records (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  best_score integer not null default 0 check (best_score >= 0),
  best_level integer not null default 1 check (best_level between 1 and 10),
  best_difficulty text not null default 'normal' check (best_difficulty in ('easy', 'normal', 'hard')),
  games_played integer not null default 0 check (games_played >= 0),
  updated_at timestamptz not null default now(),
  unique (player_id, game_id)
);

create index if not exists idx_records_game_best
  on public.player_records (game_id, best_score desc, updated_at asc);

create table if not exists public.player_difficulty_records (
  player_id uuid not null references public.players(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  difficulty text not null check (difficulty in ('easy', 'normal', 'hard')),
  best_score integer not null default 0 check (best_score >= 0),
  best_raw_score integer not null default 0 check (best_raw_score >= 0),
  best_level integer not null default 1 check (best_level between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (player_id, game_id, difficulty)
);

create table if not exists public.global_rankings (
  player_id uuid primary key references public.players(id) on delete cascade,
  total_score integer not null default 0 check (total_score >= 0),
  position integer not null default 0 check (position >= 0),
  records_count integer not null default 0 check (records_count >= 0),
  top_records_count integer not null default 0 check (top_records_count >= 0),
  best_game_slug text,
  best_game_name text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_global_rankings_pos
  on public.global_rankings (position asc, total_score desc);

-- ----------------------------------------------------------------------------
-- 2. SEED DOS 8 JOGOS OFICIAIS
-- ----------------------------------------------------------------------------

insert into public.games (name, slug, description, is_active) values
  ('TETRIS', 'tetris', 'Encaixe as peças, complete linhas e sobreviva à velocidade crescente.', true),
  ('SPACE INVADERS', 'invaders', 'Defenda a Terra das ondas alienígenas e enfrente chefes gigantes.', true),
  ('BREAKOUT', 'breakout', 'Rebata a bola, destrua os blocos e colete power-ups.', true),
  ('SNAKE', 'snake', 'Coma, cresça e desvie dos obstáculos em cenários cada vez mais apertados.', true),
  ('RETRO RACING', 'racing', 'Acelere, ultrapasse rivais e gerencie o combustível na estrada.', true),
  ('PAC-MAN', 'pacman', 'Coma todas as pastilhas e fuja dos fantasmas no labirinto.', true),
  ('PONG', 'pong', 'O clássico duelo de raquetes: contra a CPU ou contra um amigo.', true),
  ('FROGGER', 'frogger', 'Atravesse a avenida e o rio para levar os sapos até suas tocas.', true)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  is_active = excluded.is_active;

-- ----------------------------------------------------------------------------
-- 3. FUNÇÕES AUXILIARES & RECÁLCULO DO RANKING GERAL
-- ----------------------------------------------------------------------------

create or replace function public.recompute_global_rankings()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  with active_games as (
    select id, slug, name
    from public.games
    where is_active = true
  ),
  game_leaders as (
    select
      pr.game_id,
      max(pr.best_score) as top_score
    from public.player_records pr
    join active_games ag on ag.id = pr.game_id
    group by pr.game_id
  ),
  per_player_game as (
    select
      pr.player_id,
      ag.slug as game_slug,
      ag.name as game_name,
      pr.best_score,
      case
        when coalesce(gl.top_score, 0) > 0
          then round((pr.best_score::numeric / gl.top_score::numeric) * 1000)::integer
        else 0
      end as norm_pts,
      case
        when pr.best_score > 0 and pr.best_score = gl.top_score then 1
        else 0
      end as is_leader
    from public.player_records pr
    join active_games ag on ag.id = pr.game_id
    left join game_leaders gl on gl.game_id = pr.game_id
  ),
  aggregated as (
    select
      p.id as player_id,
      coalesce(sum(ppg.norm_pts), 0)::integer as total_score,
      count(*) filter (where ppg.best_score > 0)::integer as records_count,
      coalesce(sum(ppg.is_leader), 0)::integer as top_records_count,
      (array_agg(ppg.game_slug order by ppg.norm_pts desc, ppg.best_score desc, ppg.game_slug asc))[1] as best_game_slug,
      (array_agg(ppg.game_name order by ppg.norm_pts desc, ppg.best_score desc, ppg.game_slug asc))[1] as best_game_name
    from public.players p
    left join per_player_game ppg on ppg.player_id = p.id
    group by p.id
    having count(ppg.player_id) > 0
  ),
  ranked as (
    select
      a.*,
      row_number() over (
        order by a.total_score desc, a.top_records_count desc, a.records_count desc, a.player_id asc
      )::integer as pos
    from aggregated a
  )
  insert into public.global_rankings (
    player_id, total_score, position, records_count, top_records_count, best_game_slug, best_game_name, updated_at
  )
  select
    r.player_id, r.total_score, r.pos, r.records_count, r.top_records_count, r.best_game_slug, r.best_game_name, now()
  from ranked r
  on conflict (player_id) do update set
    total_score = excluded.total_score,
    position = excluded.position,
    records_count = excluded.records_count,
    top_records_count = excluded.top_records_count,
    best_game_slug = excluded.best_game_slug,
    best_game_name = excluded.best_game_name,
    updated_at = now();

  delete from public.global_rankings gr
  where not exists (
    select 1 from public.player_records pr where pr.player_id = gr.player_id
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. RPC: CADASTRO / RECUPERAÇÃO RÁPIDA DE JOGADOR (SEM SENHA)
-- ----------------------------------------------------------------------------

create or replace function public.register_player(p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text;
  v_existing public.players%rowtype;
  v_created public.players%rowtype;
begin
  v_clean := regexp_replace(trim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  if char_length(v_clean) < 2 or char_length(v_clean) > 20 then
    raise exception 'Apelido deve ter entre 2 e 20 caracteres.';
  end if;
  if v_clean !~ '^[A-Za-zÀ-ÿ0-9 _.-]+$' then
    raise exception 'Apelido contém caracteres inválidos.';
  end if;

  select * into v_existing
  from public.players
  where lower(trim(nickname)) = lower(v_clean)
  limit 1;

  if found then
    return jsonb_build_object(
      'status', 'existing',
      'player', jsonb_build_object(
        'id', v_existing.id,
        'nickname', v_existing.nickname,
        'created_at', v_existing.created_at,
        'last_seen', v_existing.last_seen
      )
    );
  end if;

  insert into public.players (nickname)
  values (v_clean)
  returning * into v_created;

  return jsonb_build_object(
    'status', 'created',
    'player', jsonb_build_object(
      'id', v_created.id,
      'nickname', v_created.nickname,
      'created_at', v_created.created_at,
      'last_seen', v_created.last_seen
    )
  );
end;
$$;

create or replace function public.touch_player(p_player_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
begin
  update public.players
  set last_seen = now()
  where id = p_player_id
  returning * into v_player;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_player.id,
    'nickname', v_player.nickname,
    'created_at', v_player.created_at,
    'last_seen', v_player.last_seen
  );
end;
$$;

create or replace function public.find_player(p_query text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text;
  v_player public.players%rowtype;
begin
  v_clean := trim(coalesce(p_query, ''));
  if v_clean = '' then
    return null;
  end if;

  -- Busca por UUID exato, prefixo do ID (código curto de 8 caracteres) ou apelido
  select * into v_player
  from public.players
  where id::text = lower(v_clean)
     or upper(left(id::text, 8)) = upper(replace(v_clean, 'ARC-', ''))
     or lower(trim(nickname)) = lower(v_clean)
  limit 1;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_player.id,
    'nickname', v_player.nickname,
    'created_at', v_player.created_at,
    'last_seen', v_player.last_seen
  );
end;
$$;

create or replace view public.game_top_scores as
select distinct on (g.id)
  g.slug as game_slug,
  g.name as game_name,
  pr.best_score,
  pr.best_level,
  p.id as player_id,
  p.nickname
from public.games g
join public.player_records pr on pr.game_id = g.id
join public.players p on p.id = pr.player_id
where g.is_active = true
order by g.id, pr.best_score desc, pr.updated_at asc;

-- ----------------------------------------------------------------------------
-- 5. RPC: ENVIO E VALIDAÇÃO SEGURA DE PONTUAÇÃO NO SERVIDOR
-- ----------------------------------------------------------------------------

create or replace function public.submit_game_session(
  p_player_id uuid,
  p_game_slug text,
  p_raw_score integer,
  p_level_reached integer,
  p_duration integer,
  p_difficulty text default 'normal',
  p_won boolean default false,
  p_client_session_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game public.games%rowtype;
  v_player public.players%rowtype;
  v_existing_session public.game_sessions%rowtype;
  v_rate integer;
  v_mult numeric;
  v_norm_score integer;
  v_prev_best integer := 0;
  v_new_best integer;
  v_is_new_record boolean := false;
  v_session_id uuid;
  v_game_pos integer := 0;
  v_global_pos integer := 0;
begin
  select * into v_player from public.players where id = p_player_id;
  if not found then
    raise exception 'Jogador não encontrado.';
  end if;

  select * into v_game from public.games where slug = p_game_slug and is_active = true;
  if not found then
    raise exception 'Jogo inválido ou inativo.';
  end if;

  if p_difficulty not in ('easy', 'normal', 'hard') then
    raise exception 'Dificuldade inválida.';
  end if;

  if p_raw_score is null or p_raw_score < 0 then
    raise exception 'Pontuação inválida.';
  end if;

  if p_level_reached is null or p_level_reached < 1 or p_level_reached > 10 then
    raise exception 'Fase alcançada inválida.';
  end if;

  if p_duration is null or p_duration < 1 or p_duration > 14400 then
    raise exception 'Duração de partida inválida.';
  end if;

  -- Idempotência para fila offline / reenvio seguro
  if p_client_session_id is not null then
    select * into v_existing_session
    from public.game_sessions
    where client_session_id = p_client_session_id;
    if found then
      select best_score into v_new_best
      from public.player_records
      where player_id = p_player_id and game_id = v_game.id;

      select position into v_global_pos
      from public.global_rankings
      where player_id = p_player_id;

      return jsonb_build_object(
        'session_id', v_existing_session.id,
        'duplicate', true,
        'raw_score', v_existing_session.raw_score,
        'score', v_existing_session.score,
        'previous_best', coalesce(v_new_best, v_existing_session.score),
        'new_best', coalesce(v_new_best, v_existing_session.score),
        'is_new_record', false,
        'game_position', null,
        'global_position', v_global_pos
      );
    end if;
  end if;

  -- Validação antifraude no servidor (taxa máxima plausível por segundo)
  v_rate := case p_game_slug
    when 'tetris' then 2500
    when 'invaders' then 400
    when 'breakout' then 400
    when 'snake' then 150
    when 'racing' then 300
    when 'pacman' then 600
    when 'pong' then 200
    when 'frogger' then 300
    else 200
  end;

  if p_raw_score > (5000 + v_rate * p_duration) then
    raise exception 'Pontuação rejeitada pela validação do servidor.';
  end if;

  if p_level_reached > (1 + floor(p_duration / 4.0)::integer) then
    raise exception 'Progressão de fase rejeitada pela validação do servidor.';
  end if;

  -- Normalização transparente da dificuldade calculada no servidor
  v_mult := case p_difficulty
    when 'easy' then 0.75
    when 'hard' then 1.30
    else 1.00
  end;
  v_norm_score := round(p_raw_score::numeric * v_mult)::integer;

  -- Atualiza último acesso do jogador
  update public.players set last_seen = now() where id = p_player_id;

  -- Registra sessão
  insert into public.game_sessions (
    player_id, game_id, score, raw_score, difficulty, level_reached, duration, won, client_session_id
  )
  values (
    p_player_id, v_game.id, v_norm_score, p_raw_score, p_difficulty, p_level_reached, p_duration, coalesce(p_won, false), p_client_session_id
  )
  returning id into v_session_id;

  -- Busca recorde anterior
  select best_score into v_prev_best
  from public.player_records
  where player_id = p_player_id and game_id = v_game.id;

  if not found then
    v_prev_best := 0;
    v_is_new_record := v_norm_score > 0;
    insert into public.player_records (
      player_id, game_id, best_score, best_level, best_difficulty, games_played, updated_at
    )
    values (
      p_player_id, v_game.id, v_norm_score, p_level_reached, p_difficulty, 1, now()
    );
    v_new_best := v_norm_score;
  else
    v_is_new_record := v_norm_score > v_prev_best;
    v_new_best := greatest(v_prev_best, v_norm_score);
    update public.player_records
    set
      best_score = greatest(best_score, v_norm_score),
      best_level = greatest(best_level, p_level_reached),
      best_difficulty = case when v_norm_score > best_score then p_difficulty else best_difficulty end,
      games_played = games_played + 1,
      updated_at = case when v_norm_score > best_score then now() else updated_at end
    where player_id = p_player_id and game_id = v_game.id;
  end if;

  -- Recorde por dificuldade (para filtros por dificuldade)
  insert into public.player_difficulty_records (
    player_id, game_id, difficulty, best_score, best_raw_score, best_level, updated_at
  )
  values (
    p_player_id, v_game.id, p_difficulty, v_norm_score, p_raw_score, p_level_reached, now()
  )
  on conflict (player_id, game_id, difficulty) do update set
    best_score = greatest(player_difficulty_records.best_score, excluded.best_score),
    best_raw_score = greatest(player_difficulty_records.best_raw_score, excluded.best_raw_score),
    best_level = greatest(player_difficulty_records.best_level, excluded.best_level),
    updated_at = case
      when excluded.best_score > player_difficulty_records.best_score then now()
      else player_difficulty_records.updated_at
    end;

  -- Recalcula ranking geral
  perform public.recompute_global_rankings();

  -- Posição atual no jogo
  select pos into v_game_pos
  from (
    select
      player_id,
      row_number() over (order by best_score desc, updated_at asc)::integer as pos
    from public.player_records
    where game_id = v_game.id
  ) ranked_game
  where player_id = p_player_id;

  -- Posição atual no ranking geral
  select position into v_global_pos
  from public.global_rankings
  where player_id = p_player_id;

  return jsonb_build_object(
    'session_id', v_session_id,
    'duplicate', false,
    'raw_score', p_raw_score,
    'score', v_norm_score,
    'previous_best', v_prev_best,
    'new_best', v_new_best,
    'is_new_record', v_is_new_record,
    'game_position', coalesce(v_game_pos, 1),
    'global_position', coalesce(v_global_pos, 1)
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. POLÍTICAS DE SEGURANÇA RLS (Row Level Security)
-- ----------------------------------------------------------------------------

alter table public.players enable row level security;
alter table public.games enable row level security;
alter table public.game_sessions enable row level security;
alter table public.player_records enable row level security;
alter table public.player_difficulty_records enable row level security;
alter table public.global_rankings enable row level security;

-- Leitura pública para rankings, perfis e histórico;
-- Nenhuma escrita direta pela chave anon — somente pelas RPCs SECURITY DEFINER validadas.
drop policy if exists "public_read_players" on public.players;
create policy "public_read_players" on public.players for select using (true);

drop policy if exists "public_read_games" on public.games;
create policy "public_read_games" on public.games for select using (true);

drop policy if exists "public_read_sessions" on public.game_sessions;
create policy "public_read_sessions" on public.game_sessions for select using (true);

drop policy if exists "public_read_records" on public.player_records;
create policy "public_read_records" on public.player_records for select using (true);

drop policy if exists "public_read_diff_records" on public.player_difficulty_records;
create policy "public_read_diff_records" on public.player_difficulty_records for select using (true);

drop policy if exists "public_read_global_rankings" on public.global_rankings;
create policy "public_read_global_rankings" on public.global_rankings for select using (true);

-- Permissões de execução das RPCs para anon/authenticated
grant usage on schema public to anon, authenticated;
grant select on public.players, public.games, public.game_sessions, public.player_records, public.player_difficulty_records, public.global_rankings, public.game_top_scores to anon, authenticated;
grant execute on function public.register_player(text) to anon, authenticated;
grant execute on function public.touch_player(uuid) to anon, authenticated;
grant execute on function public.find_player(text) to anon, authenticated;
grant execute on function public.submit_game_session(uuid, text, integer, integer, integer, text, boolean, uuid) to anon, authenticated;
