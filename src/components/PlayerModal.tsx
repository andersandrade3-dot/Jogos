import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, LogOut, Search, Sparkles, UserCheck, X } from 'lucide-react';
import { useArcade } from '../store/arcade';
import { formatPlayerCode, validateNickname } from '../lib/api';
import { isSupabaseConfigured } from '../lib/supabase';
import type { Player } from '../lib/types';

export const PlayerModal: React.FC = () => {
  const {
    player,
    playerModalOpen,
    closePlayerModal,
    identifyPlayer,
    confirmExistingPlayer,
    recoverPlayer,
    logoutPlayer,
  } = useArcade();

  const [tab, setTab] = useState<'new' | 'recover'>('new');
  const [nickname, setNickname] = useState('');
  const [recoveryQuery, setRecoveryQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingMatch, setExistingMatch] = useState<Player | null>(null);

  useEffect(() => {
    if (playerModalOpen) {
      setError(null);
      setExistingMatch(null);
      setNickname('');
      setRecoveryQuery('');
      setTab('new');
    }
  }, [playerModalOpen]);

  if (!playerModalOpen) return null;

  const handleCreateOrJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const v = validateNickname(nickname);
    if (!v.ok) {
      setError(v.error ?? 'Apelido inválido.');
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Configure o Supabase em .env.local para registrar jogadores no banco real.');
      return;
    }
    setBusy(true);
    try {
      const res = await identifyPlayer(v.clean);
      if (res.status === 'existing') {
        setExistingMatch(res.player);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar jogador.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmExisting = async () => {
    if (!existingMatch) return;
    setBusy(true);
    setError(null);
    try {
      await confirmExistingPlayer(existingMatch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar no perfil.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const q = recoveryQuery.trim();
    if (!q) {
      setError('Informe seu apelido ou código ARC-XXXXXXXX.');
      return;
    }
    setBusy(true);
    try {
      const found = await recoverPlayer(q);
      if (!found) {
        setError('Nenhum jogador encontrado com esse apelido ou código.');
        setExistingMatch(null);
      } else {
        setExistingMatch(found);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao buscar perfil.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-modal-title"
    >
      <div className="pixel-card w-full max-w-md rounded-lg p-5 sm:p-6 relative animate-page-enter">
        <button
          type="button"
          onClick={closePlayerModal}
          aria-label="Fechar janela de jogador"
          className="absolute top-3 right-3 p-1.5 rounded border border-[#322b63] text-[#c8c4e8] hover:text-white hover:border-[#ff2e63] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-2">
          <Sparkles className="w-5 h-5 text-[#39ff14]" />
          <h2 id="player-modal-title" className="font-pixel text-sm text-[#39ff14] neon-text-green">
            IDENTIFICAÇÃO DO JOGADOR
          </h2>
        </div>
        <p className="text-[#c8c4e8] text-base mb-4">
          Sem senha! Escolha um apelido para salvar seus recordes e competir no ranking.
        </p>

        {player && (
          <div className="mb-4 p-3 rounded border border-[#00e5ff]/40 bg-[#00e5ff]/10 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[#00e5ff]">PERFIL ATUAL</div>
              <div className="text-lg font-bold text-white">{player.nickname}</div>
              <div className="text-xs text-[#c8c4e8]">ID: {formatPlayerCode(player.id)}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                logoutPlayer();
                setExistingMatch(null);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#ff2e63]/60 text-[#ff2e63] hover:bg-[#ff2e63]/15 text-sm cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Trocar</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => {
              setTab('new');
              setExistingMatch(null);
              setError(null);
            }}
            className={`py-2 px-3 rounded border text-base cursor-pointer ${
              tab === 'new'
                ? 'border-[#39ff14] bg-[#39ff14]/15 text-[#39ff14]'
                : 'border-[#2d2759] text-[#a8a3d1] hover:text-white'
            }`}
          >
            Novo / Apelido
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('recover');
              setExistingMatch(null);
              setError(null);
            }}
            className={`py-2 px-3 rounded border text-base cursor-pointer ${
              tab === 'recover'
                ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff]'
                : 'border-[#2d2759] text-[#a8a3d1] hover:text-white'
            }`}
          >
            Já tenho perfil
          </button>
        </div>

        {tab === 'new' && !existingMatch && (
          <form onSubmit={handleCreateOrJoin} className="space-y-3">
            <div>
              <label htmlFor="nickname-input" className="block text-sm text-[#c8c4e8] mb-1">
                Apelido (2 a 20 caracteres)
              </label>
              <input
                id="nickname-input"
                type="text"
                maxLength={20}
                autoFocus
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ex: CyberFox_99"
                className="w-full px-3 py-2.5 rounded border-2 border-[#362f6b] bg-[#080713] text-white text-lg focus:border-[#39ff14] focus:outline-none"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 p-2.5 rounded border border-[#ff2e63]/60 bg-[#ff2e63]/15 text-[#ff8aa8] text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="pixel-btn w-full py-2.5 px-4 rounded border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-xs cursor-pointer disabled:opacity-60"
            >
              {busy ? 'VERIFICANDO...' : 'ENTRAR NO FLIPERAMA'}
            </button>
          </form>
        )}

        {tab === 'recover' && !existingMatch && (
          <form onSubmit={handleRecover} className="space-y-3">
            <div>
              <label htmlFor="recover-input" className="block text-sm text-[#c8c4e8] mb-1">
                Digite seu apelido ou código único (ex: ARC-1A2B3C4D)
              </label>
              <input
                id="recover-input"
                type="text"
                autoFocus
                value={recoveryQuery}
                onChange={(e) => setRecoveryQuery(e.target.value)}
                placeholder="Apelido ou ARC-..."
                className="w-full px-3 py-2.5 rounded border-2 border-[#362f6b] bg-[#080713] text-white text-lg focus:border-[#00e5ff] focus:outline-none"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 p-2.5 rounded border border-[#ff2e63]/60 bg-[#ff2e63]/15 text-[#ff8aa8] text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="pixel-btn w-full py-2.5 px-4 rounded border-2 border-[#00e5ff] bg-[#00e5ff] text-[#07060f] font-pixel text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Search className="w-4 h-4" />
              <span>{busy ? 'BUSCANDO...' : 'LOCALIZAR PERFIL'}</span>
            </button>
          </form>
        )}

        {existingMatch && (
          <div className="space-y-3 p-3.5 rounded border-2 border-[#ffe600]/60 bg-[#ffe600]/10">
            <div className="flex items-center gap-2 text-[#ffe600]">
              <UserCheck className="w-5 h-5 shrink-0" />
              <span className="font-bold text-lg">Perfil encontrado!</span>
            </div>
            <p className="text-base text-[#e6e3ff]">
              Já existe um jogador cadastrado como <strong>{existingMatch.nickname}</strong> (Código{' '}
              <code className="text-[#00e5ff]">{formatPlayerCode(existingMatch.id)}</code>). Deseja continuar usando este perfil?
            </p>
            {error && (
              <div className="text-sm text-[#ff8aa8]">{error}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmExisting()}
                className="pixel-btn py-2 px-3 rounded border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>SIM, SOU EU</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setExistingMatch(null);
                  setError(null);
                }}
                className="py-2 px-3 rounded border border-[#4a4285] bg-[#161331] text-white text-base hover:border-white cursor-pointer"
              >
                Usar outro apelido
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
