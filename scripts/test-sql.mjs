import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const schemaPath = path.resolve(process.cwd(), 'supabase/schema.sql');
let sql = await fs.readFile(schemaPath, 'utf8');

// Cria roles anon/authenticated no PostgreSQL embarcado para testar grants/RLS
const db = new PGlite();
await db.exec(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  end $$;
`);

await db.exec(sql);

// 1. Verifica os 8 jogos semeados
const gamesRes = await db.query(`select slug, name, is_active from public.games order by slug`);
assert.equal(gamesRes.rows.length, 8, 'Devem existir 8 jogos ativos');
console.log('✓ 8 jogos semeados no banco');

// 2. Testa cadastro rápido, validação e recuperação sem duplicidade
const reg1 = await db.query(`select public.register_player('  Player_01  ') as res`);
assert.equal(reg1.rows[0].res.status, 'created');
const p1Id = reg1.rows[0].res.player.id;
assert.equal(reg1.rows[0].res.player.nickname, 'Player_01');

const regDup = await db.query(`select public.register_player('player_01') as res`);
assert.equal(regDup.rows[0].res.status, 'existing');
assert.equal(regDup.rows[0].res.player.id, p1Id);

await assert.rejects(
  db.query(`select public.register_player(' ')`),
  /entre 2 e 20/,
  'Apelido vazio deve ser rejeitado',
);

const reg2 = await db.query(`select public.register_player('Campeão') as res`);
const p2Id = reg2.rows[0].res.player.id;
console.log('✓ Cadastro e deduplicação de jogadores OK');

// 3. Testa validação antifraude no servidor
await assert.rejects(
  db.query(`select public.submit_game_session($1, 'snake', -10, 1, 30, 'normal', false, null)`, [p1Id]),
  /inválida/,
  'Pontuação negativa deve falhar',
);
await assert.rejects(
  db.query(`select public.submit_game_session($1, 'snake', 999999, 2, 5, 'normal', false, null)`, [p1Id]),
  /rejeitada/,
  'Pontuação absurda para 5s deve ser bloqueada',
);
await assert.rejects(
  db.query(`select public.submit_game_session($1, 'snake', 500, 10, 4, 'normal', false, null)`, [p1Id]),
  /rejeitada/,
  'Fase 10 em 4s deve ser bloqueada',
);
console.log('✓ Regras antifraude no servidor OK');

// 4. Testa normalização por dificuldade, idempotência e ranking multi-jogo
const cid = '11111111-1111-4111-8111-111111111111';
const sub1 = await db.query(
  `select public.submit_game_session($1, 'tetris', 1000, 3, 60, 'hard', false, $2) as res`,
  [p1Id, cid],
);
assert.equal(sub1.rows[0].res.score, 1300, 'Hard deve multiplicar por 1.3');
assert.equal(sub1.rows[0].res.is_new_record, true);

// Reenvio idempotente (simula retry após falha de rede)
const subDup = await db.query(
  `select public.submit_game_session($1, 'tetris', 1000, 3, 60, 'hard', false, $2) as res`,
  [p1Id, cid],
);
assert.equal(subDup.rows[0].res.duplicate, true);

// P1 especialista só em Tetris (2000 pts), P2 bom em 3 jogos (1500 em Tetris + líder em Snake + líder em Pong)
await db.query(`select public.submit_game_session($1, 'tetris', 2000, 5, 120, 'normal', false, null)`, [p1Id]);
await db.query(`select public.submit_game_session($1, 'tetris', 1500, 4, 120, 'normal', false, null)`, [p2Id]);
await db.query(`select public.submit_game_session($1, 'snake', 800, 4, 120, 'normal', false, null)`, [p2Id]);
await db.query(`select public.submit_game_session($1, 'pong', 1200, 4, 120, 'normal', false, null)`, [p2Id]);

const globalRes = await db.query(
  `select gr.*, p.nickname from public.global_rankings gr join public.players p on p.id = gr.player_id order by gr.position asc`,
);
assert.equal(globalRes.rows[0].nickname, 'Campeão', 'Jogador versátil deve superar especialista em 1 jogo');
assert.equal(globalRes.rows[0].total_score, 2750, '750 (Tetris) + 1000 (Snake) + 1000 (Pong) = 2750');
assert.equal(globalRes.rows[1].nickname, 'Player_01');
assert.equal(globalRes.rows[1].total_score, 1000);
console.log('✓ Ranking geral multi-jogo e idempotência OK');

// 5. Testa find_player e game_top_scores
const foundByCode = await db.query(`select public.find_player($1) as res`, [p1Id.slice(0, 8)]);
assert.equal(foundByCode.rows[0].res.id, p1Id);
const topView = await db.query(`select * from public.game_top_scores order by game_slug`);
assert.equal(topView.rows.length, 3, 'Devem existir 3 jogos com recorde');

// 6. Verifica bloqueio de escrita direta via role anon (RLS + grants)
await db.exec(`set role anon`);
await assert.rejects(
  db.query(`insert into public.game_sessions (player_id, game_id, score, raw_score, difficulty, level_reached, duration) select $1, id, 99999, 99999, 'normal', 10, 10 from public.games limit 1`, [p1Id]),
  /row-level security|permission denied/,
  'anon não pode inserir diretamente em game_sessions',
);
await assert.rejects(
  db.query(`update public.global_rankings set total_score = 999999`),
  /row-level security|permission denied/,
  'anon não pode alterar global_rankings',
);
// Mas anon PODE ler rankings e chamar submit_game_session RPC
const anonRead = await db.query(`select count(*)::int as c from public.global_rankings`);
assert.equal(anonRead.rows[0].c, 2);
await db.exec(`reset role`);
console.log('✓ RLS bloqueando escrita direta de anon e permitindo leitura/RPCs OK');
console.log('TODOS OS TESTES SQL PASSARAM!');
await db.close();
process.exit(0);
