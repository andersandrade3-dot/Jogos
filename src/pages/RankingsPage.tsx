import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Crown, Gamepad2, History, Loader2, Medal, RefreshCw, Trophy } from 'lucide-react';
import { DIFFICULTIES } from '../engine/difficulty';
import type { Difficulty } from '../engine/types';
import { GAMES, GAMES_BY_SLUG } from '../games/registry';
import {
  fetchGameRankings,
  fetchGlobalRankings,
  fetchPlayerRecords,
  fetchPlayerSessions,
} from '../lib/api';
import type {
  GameRankingEntry,
  GameSessionItem,
  GlobalRankingEntry,
  PlayerRecord,
} from '../lib/types';
import { useArcade } from '../store/arcade';
import { PixelSprite } from '../components/PixelSprite';
import { SupabaseNotice } from '../components/SupabaseNotice';

type Tab = 'global' | 'game' | 'records' | 'history';

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

export const RankingsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { player, openPlayerModal } = useArcade();

  const initialGame = searchParams.get('game');
  const [tab, setTab] = useState<Tab>(initialGame && GAMES_BY_SLUG[initialGame] ? 'game' : 'global');
  const [selectedGame, setSelectedGame] = useState<string>(
    initialGame && GAMES_BY_SLUG[initialGame] ? initialGame : GAMES[0].slug,
  );
  const [diffFilter, setDiffFilter] = useState<Difficulty | 'all'>('all');
  const [historyGameFilter, setHistoryGameFilter] = useState<string>('all');

  const [globalList, setGlobalList] = useState<GlobalRankingEntry[]>([]);
  const [gameList, setGameList] = useState<GameRankingEntry[]>([]);
  const [myRecords, setMyRecords] = useState<PlayerRecord[]>([]);
  const [myHistory, setMyHistory] = useState<GameSessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTabData = async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'global') {
        setGlobalList(await fetchGlobalRankings(50));
      } else if (tab === 'game') {
        setGameList(await fetchGameRankings(selectedGame, diffFilter, 50));
      } else if (tab === 'records' && player) {
        setMyRecords(await fetchPlayerRecords(player.id));
      } else if (tab === 'history' && player) {
        setMyHistory(await fetchPlayerSessions(player.id, historyGameFilter, 80));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar classificações.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTabData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selectedGame, diffFilter, historyGameFilter, player?.id]);

  const handleSelectGame = (slug: string) => {
    setSelectedGame(slug);
    setSearchParams({ game: slug });
  };

  const renderPodium = (items: { id: string; name: string; score: number; extra: string }[]) => {
    if (items.length === 0) return null;
    const top3 = items.slice(0, 3);
    const styles = [
      { border: 'border-[#ffe600]', text: 'text-[#ffe600]', label: '1º' },
      { border: 'border-[#00e5ff]', text: 'text-[#00e5ff]', label: '2º' },
      { border: 'border-[#b14cff]', text: 'text-[#b14cff]', label: '3º' },
    ];
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        {top3.map((item, idx) => {
          const st = styles[idx];
          return (
            <div key={item.id} className={`pixel-card rounded-xl p-4 border-2 ${st.border} text-center space-y-1`}>
              <div className={`font-pixel text-sm ${st.text} flex items-center justify-center gap-1.5`}>
                {idx === 0 ? <Crown className="w-5 h-5" /> : <Medal className="w-4 h-4" />}
                <span>{st.label} LUGAR</span>
              </div>
              <div className="text-2xl font-bold text-white truncate">{item.name}</div>
              <div className={`font-pixel text-sm ${st.text}`}>{item.score.toLocaleString('pt-BR')} pts</div>
              <div className="text-sm text-[#c8c4e8]">{item.extra}</div>
            </div>
          );
        })}
      </div>
    );
  };

  const tabBtn = (id: Tab, label: string, Icon: React.ComponentType<{ className?: string }>) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 text-base cursor-pointer transition-colors ${
        tab === id
          ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff]'
          : 'border-[#2d2759] bg-[#110e24] text-[#c8c4e8] hover:text-white'
      }`}
    >
      <Icon className="w-4 h-4" />
      <span>{label}</span>
    </button>
  );

  const selectedMeta = GAMES_BY_SLUG[selectedGame] ?? GAMES[0];

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6 animate-page-enter">
      <SupabaseNotice />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-pixel text-lg sm:text-xl text-[#ffe600] neon-text-yellow flex items-center gap-2.5">
            <Trophy className="w-6 h-6" />
            <span>CENTRAL DE RANKINGS</span>
          </h1>
          <p className="text-lg text-[#c8c4e8] mt-1">
            Acompanhe o pódio geral, recordes por jogo e seu histórico completo de partidas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTabData()}
          className="flex items-center gap-2 px-3.5 py-2 rounded border border-[#362f6b] bg-[#14112c] hover:border-[#39ff14] text-white text-base cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Abas */}
      <div className="flex flex-wrap gap-2">
        {tabBtn('global', 'Ranking Geral', Crown)}
        {tabBtn('game', 'Ranking por Jogo', Gamepad2)}
        {tabBtn('records', 'Meus Recordes', Award)}
        {tabBtn('history', 'Histórico de Partidas', History)}
      </div>

      {error && (
        <div className="p-4 rounded-lg border border-[#ff2e63] bg-[#ff2e63]/15 text-[#ffb3c6]">
          {error}
        </div>
      )}

      {/* ABA 1: RANKING GERAL */}
      {tab === 'global' && (
        <section className="space-y-4">
          <div className="p-3.5 rounded-lg border border-[#2d2759] bg-[#100e24] text-base text-[#d2cef2]">
            <strong className="text-[#00e5ff]">Como funciona o Ranking Geral:</strong> cada um dos 8 jogos vale até{' '}
            <strong>1.000 pontos normalizados</strong> (proporcional ao recorde daquele jogo). Apenas seu{' '}
            <strong>melhor resultado individual</strong> em cada jogo conta — quantidade de partidas não infla a pontuação e especialistas em um único jogo não dominam sozinhos.
          </div>

          {loading ? (
            <div className="pixel-card rounded-xl p-10 text-center text-[#00e5ff]">
              <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2" />
              Carregando ranking geral...
            </div>
          ) : globalList.length === 0 ? (
            <div className="pixel-card rounded-xl p-10 text-center text-[#c8c4e8]">
              Ainda não há pontuações registradas no ranking geral.
            </div>
          ) : (
            <>
              {renderPodium(
                globalList.map((e) => ({
                  id: e.player_id,
                  name: e.nickname,
                  score: e.total_score,
                  extra: `${e.records_count}/8 jogos • Melhor: ${e.best_game_name ?? '—'}`,
                })),
              )}

              <div className="pixel-card rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#2d2759] text-xs font-pixel text-[#9e98cc]">
                      <th className="py-3 px-4">POS</th>
                      <th className="py-3 px-4">JOGADOR</th>
                      <th className="py-3 px-4">PONTUAÇÃO GERAL</th>
                      <th className="py-3 px-4">MELHOR JOGO</th>
                      <th className="py-3 px-4">RECORDES</th>
                    </tr>
                  </thead>
                  <tbody>
                    {globalList.map((row) => {
                      const isMe = player?.id === row.player_id;
                      return (
                        <tr
                          key={row.player_id}
                          className={`border-b border-[#1f1b3d] ${
                            isMe ? 'bg-[#39ff14]/10' : 'hover:bg-white/5'
                          }`}
                        >
                          <td className="py-3 px-4 font-pixel text-xs text-[#ffe600]">#{row.position}</td>
                          <td className="py-3 px-4 text-xl font-bold text-white">
                            {row.nickname}
                            {isMe && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-[#39ff14]/20 text-[#39ff14] text-xs">
                                VOCÊ
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-pixel text-xs text-[#39ff14]">
                            {row.total_score.toLocaleString('pt-BR')}
                          </td>
                          <td className="py-3 px-4 text-base text-[#00e5ff]">{row.best_game_name ?? '—'}</td>
                          <td className="py-3 px-4 text-base text-[#e6e3ff]">
                            {row.records_count}/8 jogos
                            {row.top_records_count > 0 && (
                              <span className="ml-2 text-xs text-[#ffe600]">
                                ({row.top_records_count}× #1)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* ABA 2: RANKING INDIVIDUAL POR JOGO */}
      {tab === 'game' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {GAMES.map((g) => (
              <button
                key={g.slug}
                type="button"
                onClick={() => handleSelectGame(g.slug)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border-2 text-base cursor-pointer ${
                  selectedGame === g.slug
                    ? 'bg-white/10 text-white'
                    : 'border-[#2d2759] bg-[#100e24] text-[#b8b3de] hover:text-white'
                }`}
                style={selectedGame === g.slug ? { borderColor: g.color, color: g.color } : undefined}
              >
                <PixelSprite rows={g.icon.rows} palette={g.icon.palette} className="w-5 h-5" />
                <span>{g.name}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-[#9e98cc]">Dificuldade:</span>
              {(['all', 'easy', 'normal', 'hard'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDiffFilter(d)}
                  className={`px-3 py-1 rounded border text-sm cursor-pointer ${
                    diffFilter === d
                      ? 'border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600]'
                      : 'border-[#2d2759] text-[#c8c4e8] hover:text-white'
                  }`}
                >
                  {d === 'all' ? 'Todas (Normalizado)' : DIFFICULTIES[d].label}
                </button>
              ))}
            </div>

            <Link
              to={`/jogar/${selectedMeta.slug}`}
              className="pixel-btn px-4 py-1.5 rounded border-2 font-pixel text-[10px]"
              style={{ backgroundColor: selectedMeta.color, borderColor: '#fff', color: '#07060f' }}
            >
              JOGAR {selectedMeta.name}
            </Link>
          </div>

          {loading ? (
            <div className="pixel-card rounded-xl p-10 text-center text-[#00e5ff]">
              <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2" />
              Carregando ranking de {selectedMeta.name}...
            </div>
          ) : gameList.length === 0 ? (
            <div className="pixel-card rounded-xl p-10 text-center text-[#c8c4e8]">
              Nenhum recorde registrado para {selectedMeta.name} neste filtro ainda.
            </div>
          ) : (
            <>
              {renderPodium(
                gameList.map((e) => ({
                  id: e.player_id,
                  name: e.nickname,
                  score: e.best_score,
                  extra: `Fase ${e.best_level}/10 • ${DIFFICULTIES[e.best_difficulty]?.label ?? 'NORMAL'}`,
                })),
              )}

              <div className="pixel-card rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#2d2759] text-xs font-pixel text-[#9e98cc]">
                      <th className="py-3 px-4">POS</th>
                      <th className="py-3 px-4">JOGADOR</th>
                      <th className="py-3 px-4">RECORDE</th>
                      <th className="py-3 px-4">FASE</th>
                      <th className="py-3 px-4">DIFICULDADE</th>
                      <th className="py-3 px-4">DATA DO RECORDE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gameList.map((row) => {
                      const isMe = player?.id === row.player_id;
                      return (
                        <tr
                          key={row.player_id}
                          className={`border-b border-[#1f1b3d] ${isMe ? 'bg-[#39ff14]/10' : 'hover:bg-white/5'}`}
                        >
                          <td className="py-3 px-4 font-pixel text-xs text-[#ffe600]">#{row.position}</td>
                          <td className="py-3 px-4 text-xl font-bold text-white">
                            {row.nickname}
                            {isMe && <span className="ml-2 text-xs text-[#39ff14]">(VOCÊ)</span>}
                          </td>
                          <td className="py-3 px-4 font-pixel text-xs text-[#39ff14]">
                            {row.best_score.toLocaleString('pt-BR')}
                          </td>
                          <td className="py-3 px-4 text-base text-[#00e5ff]">{row.best_level}/10</td>
                          <td className="py-3 px-4 text-sm text-[#e6e3ff]">
                            {DIFFICULTIES[row.best_difficulty]?.label ?? 'NORMAL'}
                          </td>
                          <td className="py-3 px-4 text-sm text-[#9e98cc]">{formatDate(row.updated_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* ABA 3: MEUS RECORDES */}
      {tab === 'records' && (
        <section>
          {!player ? (
            <div className="pixel-card rounded-xl p-8 text-center space-y-3">
              <p className="text-lg text-[#c8c4e8]">Identifique seu jogador para visualizar seus recordes pessoais.</p>
              <button
                type="button"
                onClick={() => openPlayerModal()}
                className="pixel-btn px-5 py-2.5 rounded border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-xs cursor-pointer"
              >
                ENTRAR / CRIAR APELIDO
              </button>
            </div>
          ) : loading ? (
            <div className="pixel-card rounded-xl p-10 text-center text-[#00e5ff]">
              <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2" />
              Carregando seus recordes...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {GAMES.map((g) => {
                const rec = myRecords.find((r) => r.game_slug === g.slug);
                return (
                  <div key={g.slug} className="pixel-card rounded-xl p-4 space-y-3" style={{ borderColor: `${g.color}55` }}>
                    <div className="flex items-center gap-3">
                      <PixelSprite rows={g.icon.rows} palette={g.icon.palette} className="w-10 h-10" glowColor={g.color} />
                      <div>
                        <div className="font-pixel text-xs" style={{ color: g.color }}>{g.name}</div>
                        <div className="text-xs text-[#9e98cc]">
                          {rec ? `${rec.games_played} partida(s)` : 'Sem partidas ainda'}
                        </div>
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-[#0a0818] border border-[#26204a] space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-[#9e98cc]">Melhor pontuação</span>
                        <span className="font-pixel text-xs text-[#39ff14]">
                          {rec ? rec.best_score.toLocaleString('pt-BR') : '—'}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-[#9e98cc]">Fase máxima</span>
                        <span className="text-[#00e5ff]">{rec ? `${rec.best_level}/10` : '—'}</span>
                      </div>
                      {rec && (
                        <div className="text-xs text-[#9e98cc] pt-1">
                          Data: {formatDate(rec.updated_at)}
                        </div>
                      )}
                    </div>

                    <Link
                      to={`/jogar/${g.slug}`}
                      className="block text-center py-2 rounded border border-[#3c3570] hover:border-white text-base text-white"
                    >
                      Jogar agora
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ABA 4: HISTÓRICO DE PARTIDAS */}
      {tab === 'history' && (
        <section className="space-y-4">
          {!player ? (
            <div className="pixel-card rounded-xl p-8 text-center space-y-3">
              <p className="text-lg text-[#c8c4e8]">Identifique seu jogador para consultar o histórico de partidas.</p>
              <button
                type="button"
                onClick={() => openPlayerModal()}
                className="pixel-btn px-5 py-2.5 rounded border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-xs cursor-pointer"
              >
                ENTRAR / CRIAR APELIDO
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryGameFilter('all')}
                  className={`px-3 py-1.5 rounded border text-sm cursor-pointer ${
                    historyGameFilter === 'all'
                      ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff]'
                      : 'border-[#2d2759] text-[#c8c4e8]'
                  }`}
                >
                  Todos os jogos
                </button>
                {GAMES.map((g) => (
                  <button
                    key={g.slug}
                    type="button"
                    onClick={() => setHistoryGameFilter(g.slug)}
                    className={`px-3 py-1.5 rounded border text-sm cursor-pointer ${
                      historyGameFilter === g.slug
                        ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff]'
                        : 'border-[#2d2759] text-[#c8c4e8]'
                    }`}
                  >
                    {g.name}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="pixel-card rounded-xl p-10 text-center text-[#00e5ff]">
                  <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2" />
                  Carregando histórico...
                </div>
              ) : myHistory.length === 0 ? (
                <div className="pixel-card rounded-xl p-10 text-center text-[#c8c4e8]">
                  Nenhuma partida encontrada para este filtro.
                </div>
              ) : (
                <div className="pixel-card rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b-2 border-[#2d2759] text-xs font-pixel text-[#9e98cc]">
                        <th className="py-3 px-4">JOGO</th>
                        <th className="py-3 px-4">PONTOS (OFICIAL)</th>
                        <th className="py-3 px-4">FASE</th>
                        <th className="py-3 px-4">DIFICULDADE</th>
                        <th className="py-3 px-4">DURAÇÃO</th>
                        <th className="py-3 px-4">RESULTADO</th>
                        <th className="py-3 px-4">DATA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myHistory.map((s) => (
                        <tr key={s.id} className="border-b border-[#1f1b3d] hover:bg-white/5">
                          <td className="py-3 px-4 font-bold text-white">{s.game_name}</td>
                          <td className="py-3 px-4 font-pixel text-xs text-[#39ff14]">
                            {s.score.toLocaleString('pt-BR')}
                            {s.raw_score !== s.score && (
                              <span className="ml-1.5 font-retro text-sm text-[#9e98cc]">
                                (bruto {s.raw_score.toLocaleString('pt-BR')})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-base text-[#00e5ff]">{s.level_reached}/10</td>
                          <td className="py-3 px-4 text-sm text-[#e6e3ff]">
                            {DIFFICULTIES[s.difficulty]?.label ?? 'NORMAL'}
                          </td>
                          <td className="py-3 px-4 text-sm text-[#c8c4e8]">{formatDuration(s.duration)}</td>
                          <td className="py-3 px-4 text-sm">
                            {s.won ? (
                              <span className="px-2 py-0.5 rounded bg-[#39ff14]/20 text-[#39ff14]">VITÓRIA</span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-[#2a2452] text-[#c8c4e8]">CONCLUÍDA</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-sm text-[#9e98cc]">{formatDate(s.completed_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
};
