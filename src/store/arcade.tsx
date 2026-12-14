import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { music, setAudioSettings } from '../audio/sfx';
import {
  checkConnection,
  findPlayer,
  flushPendingSessions,
  getPendingSessions,
  fetchGameTopScores,
  fetchGlobalRankings,
  fetchPlayerGlobalRank,
  fetchPlayerRecords,
  registerPlayer,
  submitGameSession,
  touchPlayer,
} from '../lib/api';
import { isSupabaseConfigured } from '../lib/supabase';
import type {
  ArcadeSettings,
  DbStatus,
  GlobalRankingEntry,
  Player,
  PlayerRecord,
  SubmitSessionResponse,
} from '../lib/types';
import type { Difficulty } from '../engine/types';

const PLAYER_KEY = 'arcade_player_v1';
const SETTINGS_KEY = 'arcade_settings_v1';

const DEFAULT_SETTINGS: ArcadeSettings = {
  difficulty: 'normal',
  sfxVolume: 0.65,
  musicVolume: 0.28,
  musicEnabled: false,
  muted: false,
  crtEnabled: true,
};

function loadSavedPlayer(): Player | null {
  try {
    const raw = localStorage.getItem(PLAYER_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Player;
    return p?.id && p?.nickname ? p : null;
  } catch {
    return null;
  }
}

function loadSavedSettings(): ArcadeSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<ArcadeSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface ArcadeContextValue {
  player: Player | null;
  playerModalOpen: boolean;
  openPlayerModal: (onReady?: () => void) => void;
  closePlayerModal: () => void;
  requirePlayer: (onReady: () => void) => void;
  identifyPlayer: (nickname: string) => Promise<{ status: 'created' | 'existing'; player: Player }>;
  confirmExistingPlayer: (player: Player) => Promise<void>;
  recoverPlayer: (query: string) => Promise<Player | null>;
  logoutPlayer: () => void;

  settings: ArcadeSettings;
  updateSettings: (patch: Partial<ArcadeSettings>) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;

  dbStatus: DbStatus;
  dbError: string | null;
  pendingCount: number;
  syncPending: () => Promise<void>;

  playerRecords: Record<string, PlayerRecord>;
  playerGlobalRank: GlobalRankingEntry | null;
  gameTopScores: Record<string, { best_score: number; best_level: number; nickname: string }>;
  topThree: GlobalRankingEntry[];
  loadingData: boolean;
  refreshData: () => Promise<void>;

  recordCompletedMatch: (params: {
    gameSlug: string;
    rawScore: number;
    levelReached: number;
    duration: number;
    difficulty: Difficulty;
    won: boolean;
  }) => Promise<SubmitSessionResponse>;
}

const ArcadeContext = createContext<ArcadeContextValue | null>(null);

export const ArcadeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [player, setPlayer] = useState<Player | null>(loadSavedPlayer);
  const [settings, setSettings] = useState<ArcadeSettings>(loadSavedSettings);
  const [playerModalOpen, setPlayerModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [dbStatus, setDbStatus] = useState<DbStatus>(isSupabaseConfigured ? 'connected' : 'unconfigured');
  const [dbError, setDbError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(() => getPendingSessions().length);

  const [playerRecords, setPlayerRecords] = useState<Record<string, PlayerRecord>>({});
  const [playerGlobalRank, setPlayerGlobalRank] = useState<GlobalRankingEntry | null>(null);
  const [gameTopScores, setGameTopScores] = useState<Record<string, { best_score: number; best_level: number; nickname: string }>>({});
  const [topThree, setTopThree] = useState<GlobalRankingEntry[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Sincroniza configurações de áudio e persiste no navegador
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
    setAudioSettings({
      sfxVolume: settings.sfxVolume,
      musicVolume: settings.musicVolume,
      muted: settings.muted,
    });
    if (settings.musicEnabled && !settings.muted) {
      music.start();
    } else {
      music.stop();
    }
  }, [settings]);

  // Libera Web Audio no primeiro gesto do usuário se a música estiver habilitada
  useEffect(() => {
    const unlock = () => {
      if (settings.musicEnabled && !settings.muted) music.start();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [settings.musicEnabled, settings.muted]);

  const updateSettings = useCallback((patch: Partial<ArcadeSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const persistPlayer = useCallback((p: Player | null) => {
    setPlayer(p);
    try {
      if (p) localStorage.setItem(PLAYER_KEY, JSON.stringify(p));
      else localStorage.removeItem(PLAYER_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshData = useCallback(
    async (activePlayerId?: string | null) => {
      const pid = activePlayerId === undefined ? player?.id : activePlayerId;
      if (!isSupabaseConfigured) {
        setDbStatus('unconfigured');
        return;
      }
      setLoadingData(true);
      try {
        const [top3, topGames] = await Promise.all([fetchGlobalRankings(3), fetchGameTopScores()]);
        setTopThree(top3);
        setGameTopScores(topGames);

        if (pid) {
          const [recs, rank] = await Promise.all([fetchPlayerRecords(pid), fetchPlayerGlobalRank(pid)]);
          const recMap: Record<string, PlayerRecord> = {};
          for (const r of recs) recMap[r.game_slug] = r;
          setPlayerRecords(recMap);
          setPlayerGlobalRank(rank);
        } else {
          setPlayerRecords({});
          setPlayerGlobalRank(null);
        }
        setDbStatus('connected');
        setDbError(null);
      } catch (err) {
        setDbStatus('error');
        setDbError(err instanceof Error ? err.message : 'Falha ao conectar ao Supabase.');
      } finally {
        setLoadingData(false);
      }
    },
    [player?.id],
  );

  const syncPending = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { remaining } = await flushPendingSessions();
    setPendingCount(remaining);
    await refreshData();
  }, [refreshData]);

  // Inicialização: verifica conexão, valida jogador salvo e sincroniza fila offline
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSupabaseConfigured) {
        setDbStatus('unconfigured');
        return;
      }
      try {
        const ok = await checkConnection();
        if (cancelled) return;
        if (!ok) {
          setDbStatus('error');
          setDbError('Não foi possível conectar ao Supabase. Verifique suas credenciais ou rede.');
          return;
        }
        setDbStatus('connected');
        await flushPendingSessions();
        if (cancelled) return;
        setPendingCount(getPendingSessions().length);

        const saved = loadSavedPlayer();
        if (saved) {
          const verified = await touchPlayer(saved.id);
          if (cancelled) return;
          if (verified) {
            persistPlayer(verified);
            await refreshData(verified.id);
          } else {
            persistPlayer(null);
            await refreshData(null);
          }
        } else {
          await refreshData(null);
        }
      } catch (err) {
        if (!cancelled) {
          setDbStatus('error');
          setDbError(err instanceof Error ? err.message : 'Erro de conexão com o banco.');
        }
      }
    })();

    const onOnline = () => {
      void syncPending();
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
    };
  }, [persistPlayer, refreshData, syncPending]);

  const openPlayerModal = useCallback((onReady?: () => void) => {
    setPendingAction(() => onReady ?? null);
    setPlayerModalOpen(true);
  }, []);

  const closePlayerModal = useCallback(() => {
    setPlayerModalOpen(false);
    setPendingAction(null);
  }, []);

  const requirePlayer = useCallback(
    (onReady: () => void) => {
      if (player) {
        onReady();
      } else {
        openPlayerModal(onReady);
      }
    },
    [player, openPlayerModal],
  );

  const completeOnboarding = useCallback(
    async (p: Player) => {
      persistPlayer(p);
      setPlayerModalOpen(false);
      const cb = pendingAction;
      setPendingAction(null);
      await refreshData(p.id);
      if (cb) cb();
    },
    [pendingAction, persistPlayer, refreshData],
  );

  const identifyPlayer = useCallback(
    async (nickname: string) => {
      const res = await registerPlayer(nickname);
      if (res.status === 'created') {
        await completeOnboarding(res.player);
      }
      return res;
    },
    [completeOnboarding],
  );

  const confirmExistingPlayer = useCallback(
    async (existing: Player) => {
      const updated = (await touchPlayer(existing.id)) ?? existing;
      await completeOnboarding(updated);
    },
    [completeOnboarding],
  );

  const recoverPlayer = useCallback(async (query: string) => {
    return findPlayer(query);
  }, []);

  const logoutPlayer = useCallback(() => {
    persistPlayer(null);
    setPlayerRecords({});
    setPlayerGlobalRank(null);
  }, [persistPlayer]);

  const recordCompletedMatch = useCallback(
    async (params: {
      gameSlug: string;
      rawScore: number;
      levelReached: number;
      duration: number;
      difficulty: Difficulty;
      won: boolean;
    }): Promise<SubmitSessionResponse> => {
      if (!player) {
        throw new Error('Identifique seu jogador antes de salvar a partida.');
      }
      const prevRec = playerRecords[params.gameSlug]?.best_score ?? 0;
      const res = await submitGameSession({
        playerId: player.id,
        ...params,
      });
      setPendingCount(getPendingSessions().length);
      if (res.queuedOffline) {
        setDbStatus(isSupabaseConfigured ? 'error' : 'unconfigured');
        return {
          ...res,
          previous_best: prevRec,
          new_best: Math.max(prevRec, res.score),
          is_new_record: res.score > prevRec,
        };
      }
      await refreshData(player.id);
      return res;
    },
    [player, playerRecords, refreshData],
  );

  return (
    <ArcadeContext.Provider
      value={{
        player,
        playerModalOpen,
        openPlayerModal,
        closePlayerModal,
        requirePlayer,
        identifyPlayer,
        confirmExistingPlayer,
        recoverPlayer,
        logoutPlayer,
        settings,
        updateSettings,
        settingsOpen,
        setSettingsOpen,
        dbStatus,
        dbError,
        pendingCount,
        syncPending,
        playerRecords,
        playerGlobalRank,
        gameTopScores,
        topThree,
        loadingData,
        refreshData,
        recordCompletedMatch,
      }}
    >
      {children}
    </ArcadeContext.Provider>
  );
};

export function useArcade() {
  const ctx = useContext(ArcadeContext);
  if (!ctx) throw new Error('useArcade deve ser usado dentro de ArcadeProvider');
  return ctx;
}
