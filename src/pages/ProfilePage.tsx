import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Check, Copy, History, Loader2, LogOut, Trophy, User } from 'lucide-react';
import { DIFFICULTIES } from '../engine/difficulty';
import { GAMES } from '../games/registry';
import { fetchPlayerRecords, fetchPlayerSessions, formatPlayerCode } from '../lib/api';
import type { GameSessionItem, PlayerRecord } from '../lib/types';
import { useArcade } from '../store/arcade';
import { PixelSprite } from '../components/PixelSprite';
import { SupabaseNotice } from '../components/SupabaseNotice';

export const ProfilePage: React.FC = () => {
  const { player, playerGlobalRank, openPlayerModal, logoutPlayer } = useArcade();
  const [records, setRecords] = useState<PlayerRecord[]>([]);
  const [sessions, setSessions] = useState<GameSessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!player) return;
    let active = true;
    setLoading(true);
    Promise.all([fetchPlayerRecords(player.id), fetchPlayerSessions(player.id, 'all', 25)])
      .then(([recs, sess]) => {
        if (!active) return;
        setRecords(recs);
        setSessions(sess);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [player]);

  const copyCode = async () => {
    if (!player) return;
    try {
      await navigator.clipboard.writeText(formatPlayerCode(player.id));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  if (!player) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-12 animate-page-enter">
        <SupabaseNotice />
        <div className="pixel-card rounded-xl p-8 text-center space-y-4">
          <User className="w-12 h-12 text-[#b14cff] mx-auto" />
          <h1 className="font-pixel text-base text-white">SEU PERFIL ARCADE</h1>
          <p className="text-lg text-[#c8c4e8]">
            Informe seu apelido para criar ou recuperar seu perfil e acompanhar seus recordes.
          </p>
          <button
            type="button"
            onClick={() => openPlayerModal()}
            className="pixel-btn px-6 py-3 rounded-lg border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-xs cursor-pointer"
          >
            IDENTIFICAR JOGADOR
          </button>
        </div>
      </main>
    );
  }

  const totalMatches = records.reduce((acc, r) => acc + r.games_played, 0);

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-6 animate-page-enter">
      <SupabaseNotice />

      {/* Cabeçalho do perfil */}
      <section className="pixel-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-xl border-2 border-[#39ff14] bg-[#39ff14]/15 flex items-center justify-center shrink-0">
            <User className="w-8 h-8 text-[#39ff14]" />
          </div>
          <div>
            <h1 className="font-pixel text-lg sm:text-xl text-white">{player.nickname}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="text-sm text-[#00e5ff] bg-[#00e5ff]/10 border border-[#00e5ff]/40 px-2 py-0.5 rounded">
                ID: {formatPlayerCode(player.id)}
              </span>
              <button
                type="button"
                onClick={() => void copyCode()}
                className="inline-flex items-center gap-1 text-xs text-[#c8c4e8] hover:text-white cursor-pointer"
                title="Copiar código para entrar em outro dispositivo"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#39ff14]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiado!' : 'Copiar código'}</span>
              </button>
            </div>
            <div className="text-xs text-[#9e98cc] mt-1">
              Membro desde {new Date(player.created_at).toLocaleDateString('pt-BR')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-[#0b091a] border border-[#2d2759]">
            <div className="text-xs text-[#9e98cc]">RANKING GERAL</div>
            <div className="font-pixel text-sm text-[#ffe600]">
              {playerGlobalRank ? `#${playerGlobalRank.position}` : '—'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#0b091a] border border-[#2d2759]">
            <div className="text-xs text-[#9e98cc]">PONTOS GERAIS</div>
            <div className="font-pixel text-sm text-[#39ff14]">
              {playerGlobalRank ? playerGlobalRank.total_score.toLocaleString('pt-BR') : '0'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#0b091a] border border-[#2d2759]">
            <div className="text-xs text-[#9e98cc]">PARTIDAS</div>
            <div className="font-pixel text-sm text-[#00e5ff]">{totalMatches}</div>
          </div>
          <div className="p-3 rounded-lg bg-[#0b091a] border border-[#2d2759]">
            <div className="text-xs text-[#9e98cc]">MELHOR JOGO</div>
            <div className="text-sm font-bold text-[#b14cff] truncate">
              {playerGlobalRank?.best_game_name ?? '—'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openPlayerModal()}
            className="px-3.5 py-2 rounded border border-[#00e5ff] text-[#00e5ff] hover:bg-[#00e5ff]/15 text-base cursor-pointer"
          >
            Trocar Perfil
          </button>
          <button
            type="button"
            onClick={logoutPlayer}
            className="px-3.5 py-2 rounded border border-[#ff2e63]/60 text-[#ff2e63] hover:bg-[#ff2e63]/15 text-base flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair</span>
          </button>
        </div>
      </section>

      {/* Recordes por jogo */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-pixel text-sm text-[#39ff14] flex items-center gap-2">
            <Award className="w-5 h-5" />
            <span>RECORDES POR JOGO</span>
          </h2>
          <Link to="/rankings" className="text-base text-[#00e5ff] hover:underline flex items-center gap-1">
            <Trophy className="w-4 h-4" />
            <span>Ver rankings completos</span>
          </Link>
        </div>

        {loading ? (
          <div className="pixel-card rounded-xl p-8 text-center text-[#00e5ff]">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
            Carregando recordes...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {GAMES.map((g) => {
              const rec = records.find((r) => r.game_slug === g.slug);
              return (
                <div key={g.slug} className="pixel-card rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <PixelSprite rows={g.icon.rows} palette={g.icon.palette} className="w-10 h-10" glowColor={g.color} />
                    <div>
                      <div className="font-pixel text-xs" style={{ color: g.color }}>{g.name}</div>
                      <div className="text-xs text-[#9e98cc]">
                        {rec ? `${rec.games_played} partida(s)` : 'Não jogado ainda'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#26204a] pt-2">
                    <span className="font-pixel text-sm text-white">
                      {rec ? rec.best_score.toLocaleString('pt-BR') : '0'}
                    </span>
                    <span className="text-sm text-[#00e5ff]">
                      {rec ? `Fase ${rec.best_level}/10` : '—'}
                    </span>
                  </div>
                  <Link
                    to={`/jogar/${g.slug}`}
                    className="text-center py-1.5 rounded border border-[#38316e] hover:border-white text-sm text-white"
                  >
                    Jogar
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Partidas recentes */}
      <section className="space-y-3">
        <h2 className="font-pixel text-sm text-[#00e5ff] flex items-center gap-2">
          <History className="w-5 h-5" />
          <span>ÚLTIMAS PARTIDAS</span>
        </h2>

        {sessions.length === 0 ? (
          <div className="pixel-card rounded-xl p-8 text-center text-[#c8c4e8]">
            Nenhuma partida finalizada ainda. Escolha um jogo no catálogo e comece a competir!
          </div>
        ) : (
          <div className="pixel-card rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#2d2759] text-xs font-pixel text-[#9e98cc]">
                  <th className="py-3 px-4">JOGO</th>
                  <th className="py-3 px-4">PONTUAÇÃO</th>
                  <th className="py-3 px-4">FASE</th>
                  <th className="py-3 px-4">DIFICULDADE</th>
                  <th className="py-3 px-4">DATA</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className="border-b border-[#1f1b3d]">
                    <td className="py-2.5 px-4 font-bold text-white">{s.game_name}</td>
                    <td className="py-2.5 px-4 font-pixel text-xs text-[#39ff14]">
                      {s.score.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2.5 px-4 text-[#00e5ff]">{s.level_reached}/10</td>
                    <td className="py-2.5 px-4 text-sm">{DIFFICULTIES[s.difficulty]?.label ?? 'NORMAL'}</td>
                    <td className="py-2.5 px-4 text-sm text-[#9e98cc]">
                      {new Date(s.completed_at).toLocaleString('pt-BR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
};
