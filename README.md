# ARCADE RETRO – Central de Minigames

> **“Os clássicos nunca saem de moda.”**

Plataforma web responsiva de minigames arcade retrô com estética neon/CRT, áudio chiptune sintetizado, 8 jogos jogáveis com 10 fases progressivas cada e persistência/rankings em tempo real com Supabase.

## Catálogo de Jogos

1. **TETRIS** – Encaixe de blocos com 7 peças, *wall kicks*, peça fantasma, linhas de lixo em fases avançadas e 10 níveis.
2. **SPACE INVADERS** – Combate espacial com barreiras destrutíveis, discos bônus e naves-chefe nas fases 3, 6, 9 e 10.
3. **BREAKOUT** – Quebra-blocos com 10 layouts, blocos multi-resistência, blocos indestrutíveis e power-ups (plataforma larga, multibola, lenta, rápida, vida extra).
4. **SNAKE** – Cobrinha com 10 cenários diferentes, frutas douradas temporárias e obstáculos dinâmicos nas fases mais altas.
5. **RETRO RACING** – Corrida arcade vertical com pista sinuosa, ultrapassagens, gerenciamento de combustível, manchas de óleo e barreiras.
6. **PAC-MAN** – Labirintos com túneis, pastilhas de poder, fantasmas com comportamentos clássicos e frutas bônus.
7. **PONG** – Duelo de raquetes contra IA progressiva (10 fases) ou modo local para 2 jogadores no mesmo dispositivo.
8. **FROGGER** – Travessia por avenida e rio com carros, caminhões, troncos, tartarugas que mergulham, crocodilos e moscas bônus.

## Configuração do Supabase

1. Crie um projeto no [Supabase](https://supabase.com/).
2. Abra o **SQL Editor** do projeto e execute o arquivo `supabase/schema.sql`.
   - Ele cria as tabelas `players`, `games`, `game_sessions`, `player_records`, `player_difficulty_records` e `global_rankings`.
   - Semeia os 8 jogos oficiais e configura políticas **RLS** que impedem inserção direta pela chave pública `anon`.
   - Cria funções RPC seguras (`register_player`, `touch_player`, `find_player`, `submit_game_session`) com validação antifraude no servidor, normalização transparente por dificuldade (`0.75x` Fácil, `1.0x` Normal, `1.3x` Difícil) e cálculo multi-jogo do ranking geral.
3. Copie `.env.example` para `.env.local` e preencha:
   ```env
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
   ```

## Scripts

```bash
npm install
npm run dev        # Servidor de desenvolvimento
npm run typecheck  # Verificação TypeScript
npm run test:sql   # Testa o schema SQL, RLS e rankings em PostgreSQL local (PGlite)
npm run build      # Build de produção
```
