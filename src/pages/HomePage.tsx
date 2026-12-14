import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Award, Crown, Flame, Gamepad2, History, Play, Sparkles, Trophy, User } from 'lucide-react';
import { GAMES } from '../games/registry';
import { useArcade } from '../store/arcade';
import { formatPlayerCode } from '../lib/api';
import { PixelSprite } from '../components/PixelSprite';
import { SupabaseNotice } from '../components/SupabaseNotice';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    player,
    requirePlayer,
    openPlayerModal,
    playerRecords,
    playerGlobalRank,
    gameTopScores,
    topThree,
    loadingData,
  } = useArcade();

  const handlePlayNow = () => {
    const catalog = document.getElementById('catalogo-jogos');
    if (!player) {
      requirePlayer(() => catalog?.scrollIntoView({ behavior: 'smooth' }));
    } else {
      catalog?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handlePlayGame = (slug: string) => {
    navigate(`/jogar/${slug}`);
  };

  const podiumColors = [
    { border: 'border-[#ffe600]', text: 'text-[#ffe600]', bg: 'bg-[#ffe600]/10', label: '1º LUGAR' },
    { border: 'border-[#00e5ff]', text: 'text-[#00e5ff]', bg: 'bg-[#00e5ff]/10', label: '2º LUGAR' },
    { border: 'border-[#b14cff]', text: 'text-[#b14cff]', bg: 'bg-[#b14cff]/10', label: '3º LUGAR' },
  ];

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-8 animate-page-enter">
      <SupabaseNotice />

      {/* HERO */}
      <section className="pixel-card rounded-2xl p-6 sm:p-10 relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-56 h-56 rounded-full bg-[#b14cff]/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-8 -bottom-8 w-56 h-56 rounded-full bg-[#39ff14]/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#39ff14]/50 bg-[#39ff14]/10 text-[#39ff14] text-sm">
              <Sparkles className="w-4 h-4" />
              <span>8 JOGOS CLÁSSICOS • 10 FASES CADA • RANKING ONLINE</span>
            </div>

            <h1 className="font-pixel text-2xl sm:text-4xl text-white leading-snug">
              <span className="text-[#39ff14] neon-text-green">ARCADE</span>{' '}
              <span className="text-[#00e5ff] neon-text-blue">RETRO</span>
            </h1>

            <p className="text-xl sm:text-2xl text-[#ffe600] neon-text-yellow">
              “Os clássicos nunca saem de moda.”
            </p>

            <p className="text-lg text-[#d2cef2]">
              Escolha seu apelido, enfrente 10 fases de dificuldade crescente em 8 minigames lendários
              e dispute o topo do ranking geral entre jogadores de todos os dispositivos.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handlePlayNow}
                className="pixel-btn px-6 py-3.5 rounded-lg border-2 border-white bg-[#39ff14] text-[#07060f] font-pixel text-xs sm:text-sm flex items-center gap-2.5 cursor-pointer"
              >
                <Gamepad2 className="w-5 h-5" />
                <span>JOGAR AGORA</span>
              </button>

              <Link
                to="/rankings"
                className="pixel-btn px-5 py-3.5 rounded-lg border-2 border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff] font-pixel text-xs flex items-center gap-2"
              >
                <Trophy className="w-4 h-4" />
                <span>RANKING GERAL</span>
              </Link>

              <Link
                to="/perfil"
                className="pixel-btn px-5 py-3.5 rounded-lg border-2 border-[#b14cff] bg-[#b14cff]/15 text-[#e6c4ff] font-pixel text-xs flex items-center gap-2"
              >
                <History className="w-4 h-4" />
                <span>HISTÓRICO PESSOAL</span>
              </Link>
            </div>
          </div>

          {/* Card de Identificação do Jogador Atual */}
          <div className="w-full lg:w-80 shrink-0 rounded-xl border-2 border-[#362f6b] bg-[#0a0818]/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-[10px] text-[#00e5ff]">JOGADOR ATUAL</span>
              <button
                type="button"
                onClick={() => openPlayerModal()}
                className="text-sm text-[#ffe600] hover:underline cursor-pointer"
              >
                {player ? 'Trocar perfil' : 'Identificar-se'}
              </button>
            </div>

            {player ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg border-2 border-[#39ff14] bg-[#39ff14]/15 flex items-center justify-center shrink-0">
                    <User className="w-6 h-6 text-[#39ff14]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xl font-bold text-white truncate">{player.nickname}</div>
                    <div className="text-xs text-[#9e98cc]">Código: {formatPlayerCode(player.id)}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2.5 rounded bg-[#13102b] border border-[#2b2556]">
                    <div className="text-xs text-[#9e98cc]">POSIÇÃO GERAL</div>
                    <div className="font-pixel text-sm text-[#ffe600]">
                      {playerGlobalRank ? `#${playerGlobalRank.position}` : '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-[#13102b] border border-[#2b2556]">
                    <div className="text-xs text-[#9e98cc]">PONTUAÇÃO</div>
                    <div className="font-pixel text-sm text-[#39ff14]">
                      {playerGlobalRank ? playerGlobalRank.total_score.toLocaleString('pt-BR') : '0'}
                    </div>
                  </div>
                </div>

                <Link
                  to="/perfil"
                  className="block text-center py-2 rounded border border-[#3d3673] bg-[#161333] hover:border-[#00e5ff] text-base text-white"
                >
                  Ver meus recordes ({Object.keys(playerRecords).length}/8 jogos)
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-base text-[#c8c4e8]">
                  Nenhum jogador ativo ainda. Crie seu apelido rápido (sem senha) para registrar seus recordes!
                </p>
                <button
                  type="button"
                  onClick={() => openPlayerModal()}
                  className="pixel-btn w-full py-2.5 rounded border-2 border-[#b14cff] bg-[#b14cff] text-white font-pixel text-xs cursor-pointer"
                >
                  INFORMAR APELIDO
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* DESTAQUE TOP 3 JOGADORES */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Crown className="w-6 h-6 text-[#ffe600]" />
            <h2 className="font-pixel text-sm sm:text-base text-[#ffe600] neon-text-yellow">
              TOP 3 DO FLIPERAMA
            </h2>
          </div>
          <Link to="/rankings" className="text-base text-[#00e5ff] hover:underline flex items-center gap-1">
            <span>Ver classificação completa</span>
            <span>→</span>
          </Link>
        </div>

        {loadingData && topThree.length === 0 ? (
          <div className="pixel-card rounded-xl p-6 text-center text-[#9e98cc]">
            Carregando pódio do ranking geral...
          </div>
        ) : topThree.length === 0 ? (
          <div className="pixel-card rounded-xl p-6 text-center text-[#c8c4e8]">
            O pódio ainda está vazio — complete uma partida para inaugurar o ranking oficial!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topThree.map((entry, idx) => {
              const style = podiumColors[idx] ?? podiumColors[2];
              return (
                <div
                  key={entry.player_id}
                  className={`pixel-card rounded-xl p-4 border-2 ${style.border} ${style.bg} flex items-center justify-between gap-3`}
                >
                  <div className="min-w-0">
                    <div className={`font-pixel text-[10px] ${style.text} flex items-center gap-1.5`}>
                      <Award className="w-4 h-4" />
                      <span>{style.label}</span>
                    </div>
                    <div className="text-2xl font-bold text-white truncate mt-1">{entry.nickname}</div>
                    <div className="text-sm text-[#d2cef2]">
                      Melhor: {entry.best_game_name ?? '—'} • {entry.records_count}/8 jogos
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-[#9e98cc]">GERAL</div>
                    <div className={`font-pixel text-sm sm:text-base ${style.text}`}>
                      {entry.total_score.toLocaleString('pt-BR')}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* CATÁLOGO DE JOGOS */}
      <section id="catalogo-jogos" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Flame className="w-6 h-6 text-[#ff2e63]" />
            <h2 className="font-pixel text-sm sm:text-base text-white">
              CATÁLOGO DE JOGOS ({GAMES.length})
            </h2>
          </div>
          <span className="text-base text-[#9e98cc]">
            Todos os jogos têm 10 fases progressivas e salvamento automático
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {GAMES.map((game) => {
            const personal = playerRecords[game.slug];
            const bestOverall = gameTopScores[game.slug];
            return (
              <article
                key={game.slug}
                className="pixel-card rounded-xl p-4 flex flex-col justify-between gap-4 hover:-translate-y-1 transition-transform border-2 hover:border-white/60"
                style={{ borderColor: `${game.color}55` }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className="w-16 h-16 rounded-lg border-2 bg-[#080714] flex items-center justify-center shrink-0"
                      style={{ borderColor: game.color }}
                    >
                      <PixelSprite
                        rows={game.icon.rows}
                        palette={game.icon.palette}
                        className="w-12 h-12"
                        glowColor={game.color}
                        label={`Ícone de ${game.name}`}
                      />
                    </div>
                    <div className="text-right min-w-0">
                      <span
                        className="inline-block px-2 py-0.5 rounded text-xs font-bold border"
                        style={{ color: game.color, borderColor: `${game.color}66`, backgroundColor: `${game.color}15` }}
                      >
                        {game.subtitle}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-pixel text-sm text-white leading-snug" style={{ color: game.color }}>
                      {game.name}
                    </h3>
                    <p className="text-base text-[#d2cef2] mt-1 leading-snug">{game.description}</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-sm pt-2 border-t border-[#26204a]">
                    <div>
                      <div className="text-xs text-[#9e98cc]">SEU RECORDE</div>
                      <div className="font-pixel text-xs text-[#39ff14]">
                        {personal ? personal.best_score.toLocaleString('pt-BR') : '—'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[#9e98cc]">MELHOR GERAL</div>
                      <div className="font-pixel text-xs text-[#ffe600]">
                        {bestOverall ? bestOverall.best_score.toLocaleString('pt-BR') : '—'}
                      </div>
                      {bestOverall && (
                        <div className="text-[11px] text-[#c8c4e8] truncate">{bestOverall.nickname}</div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePlayGame(game.slug)}
                    className="pixel-btn w-full py-2.5 px-4 rounded-lg border-2 font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer"
                    style={{
                      backgroundColor: game.color,
                      borderColor: '#ffffff',
                      color: '#07060f',
                    }}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>JOGAR</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
};
