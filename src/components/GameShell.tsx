import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Gamepad,
  Heart,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Smartphone,
  Trophy,
} from 'lucide-react';
import { sfx, getAudioContext } from '../audio/sfx';
import { DIFFICULTIES, adjustedScore } from '../engine/difficulty';
import { Input } from '../engine/input';
import type { Difficulty, GameFactory, GameInstance, GameResult } from '../engine/types';
import type { GameMeta } from '../games/registry';
import type { SubmitSessionResponse } from '../lib/types';
import { isSupabaseConfigured } from '../lib/supabase';
import { useArcade } from '../store/arcade';
import { PixelSprite } from './PixelSprite';
import { TouchControls } from './TouchControls';

interface GameShellProps {
  meta: GameMeta;
  factory: GameFactory;
}

type ShellPhase = 'intro' | 'playing' | 'paused' | 'gameover';

interface BannerMsg {
  title: string;
  subtitle?: string;
}

export const GameShell: React.FC<GameShellProps> = ({ meta, factory }) => {
  const navigate = useNavigate();
  const {
    player,
    requirePlayer,
    settings,
    updateSettings,
    setSettingsOpen,
    playerRecords,
    gameTopScores,
    recordCompletedMatch,
    syncPending,
  } = useArcade();

  const [phase, setPhase] = useState<ShellPhase>('intro');
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lives, setLives] = useState<number | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [banner, setBanner] = useState<BannerMsg | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline' | 'unranked' | 'guest'>('idle');
  const [saveResponse, setSaveResponse] = useState<SubmitSessionResponse | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(() =>
    typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768),
  );

  // Opções específicas do jogo (ex.: Pong 1P vs 2P)
  const [options, setOptions] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const opt of meta.options ?? []) {
      if (opt.choices[0]) init[opt.id] = opt.choices[0].value;
    }
    return init;
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<Input>(new Input());
  const gameRef = useRef<GameInstance | null>(null);
  const phaseRef = useRef<ShellPhase>('intro');
  const playSecondsRef = useRef(0);
  const bannerTimerRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  phaseRef.current = phase;

  const personalBest = playerRecords[meta.slug]?.best_score ?? 0;
  const globalBest = gameTopScores[meta.slug];

  const showBanner = useCallback((title: string, subtitle?: string, ms = 1600) => {
    setBanner({ title, subtitle });
    if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), ms);
  }, []);

  const destroyCurrentGame = useCallback(() => {
    if (gameRef.current) {
      gameRef.current.destroy?.();
      gameRef.current = null;
    }
    inputRef.current.detach();
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);

  const finishMatch = useCallback(
    async (res: GameResult) => {
      phaseRef.current = 'gameover';
      setPhase('gameover');
      setResult(res);
      setBanner(null);
      inputRef.current.enabled = false;
      sfx.play(res.won ? 'win' : 'gameover');

      if (res.ranked === false) {
        setSaveState('unranked');
        setSaveResponse(null);
        return;
      }

      if (!player) {
        setSaveState('guest');
        setSaveResponse(null);
        return;
      }

      setSaveState('saving');
      try {
        const resp = await recordCompletedMatch({
          gameSlug: meta.slug,
          rawScore: res.score,
          levelReached: res.level,
          duration: Math.max(1, Math.round(playSecondsRef.current)),
          difficulty: settings.difficulty,
          won: Boolean(res.won),
        });
        setSaveResponse(resp);
        setSaveState(resp.queuedOffline ? 'offline' : 'saved');
      } catch {
        setSaveState('offline');
      }
    },
    [meta.slug, player, recordCompletedMatch, settings.difficulty],
  );

  const startGame = useCallback(() => {
    getAudioContext();
    sfx.play('select');
    destroyCurrentGame();

    runIdRef.current += 1;
    const currentRunId = runIdRef.current;

    setScore(0);
    setLevel(1);
    setLives(null);
    setProgress(null);
    setBanner(null);
    setResult(null);
    setSaveState('idle');
    setSaveResponse(null);
    setConfirmLeave(false);
    playSecondsRef.current = 0;

    phaseRef.current = 'playing';
    setPhase('playing');

    // Aguarda um frame para garantir que o <canvas> está montado no DOM
    requestAnimationFrame(() => {
      if (runIdRef.current !== currentRunId) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(meta.width * dpr);
      canvas.height = Math.round(meta.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;

      const inp = inputRef.current;
      inp.enabled = true;
      inp.attach(canvas, meta.width, meta.height);

      let finished = false;
      const diffProf = DIFFICULTIES[settings.difficulty];

      gameRef.current = factory({
        canvas,
        ctx,
        width: meta.width,
        height: meta.height,
        input: inp,
        sfx,
        difficulty: settings.difficulty,
        diff: diffProf,
        options,
        events: {
          score: (n) => setScore(Math.max(0, Math.round(n))),
          level: (n) => setLevel(Math.max(1, Math.round(n))),
          lives: (n) => setLives(n),
          progress: (p) => setProgress(p === null ? null : Math.max(0, Math.min(1, p))),
          message: (title, subtitle, ms) => showBanner(title, subtitle, ms),
          levelComplete: (completed) => {
            sfx.play('levelup');
            showBanner(`FASE ${completed} CONCLUÍDA!`, 'Prepare-se para a próxima...', 1700);
          },
          gameOver: (res) => {
            if (finished || runIdRef.current !== currentRunId) return;
            finished = true;
            void finishMatch(res);
          },
        },
      });
    });
  }, [destroyCurrentGame, factory, finishMatch, meta.height, meta.width, options, settings.difficulty, showBanner]);

  const handleStartClick = () => {
    if (!player && isSupabaseConfigured) {
      requirePlayer(() => startGame());
    } else {
      startGame();
    }
  };

  // Loop de passo fixo (60 Hz)
  useEffect(() => {
    if (phase !== 'playing' && phase !== 'paused') return;

    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;
    const STEP = 1 / 60;

    const frame = (now: number) => {
      const elapsed = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const game = gameRef.current;
      if (game) {
        if (phaseRef.current === 'playing') {
          acc += elapsed;
          while (acc >= STEP) {
            inputRef.current.beginFrame(STEP);
            game.update(STEP);
            inputRef.current.endFrame();
            playSecondsRef.current += STEP;
            acc -= STEP;
            if (phaseRef.current !== 'playing') break;
          }
        }
        game.render();
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [phase]);

  // Pausa automática ao perder o foco da aba ou janela
  useEffect(() => {
    const autoPause = () => {
      if (phaseRef.current === 'playing') {
        inputRef.current.reset();
        phaseRef.current = 'paused';
        setPhase('paused');
      }
    };
    const onVisibility = () => {
      if (document.hidden) autoPause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', autoPause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', autoPause);
    };
  }, []);

  // Atalhos de teclado globais durante a partida (P/Esc para pausa, F para tela cheia)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (phaseRef.current === 'playing') {
          e.preventDefault();
          inputRef.current.reset();
          setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          e.preventDefault();
          setPhase('playing');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Limpeza ao desmontar
  useEffect(() => {
    return () => destroyCurrentGame();
  }, [destroyCurrentGame]);

  // Monitora estado de tela cheia
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      /* ignore browser restrictions */
    }
  };

  const handleBackToMenu = () => {
    if (phase === 'playing' || phase === 'paused') {
      setPhase('paused');
      setConfirmLeave(true);
    } else {
      navigate('/');
    }
  };

  const diffProfile = DIFFICULTIES[settings.difficulty];
  const liveNormalized = adjustedScore(score, settings.difficulty);

  return (
    <div ref={containerRef} className={`max-w-5xl mx-auto px-3 sm:px-6 py-4 ${isFullscreen ? 'bg-[#07060f] min-h-screen overflow-y-auto' : ''}`}>
      {/* Barra superior do jogo */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackToMenu}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#322b63] bg-[#131026] hover:border-[#00e5ff] text-white text-base cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Menu</span>
          </button>
          <div className="flex items-center gap-2">
            <PixelSprite rows={meta.icon.rows} palette={meta.icon.palette} className="w-8 h-8" glowColor={meta.color} />
            <div>
              <h1 className="font-pixel text-xs sm:text-sm" style={{ color: meta.color }}>
                {meta.name}
              </h1>
              <div className="text-xs text-[#9e98cc] leading-none">{meta.subtitle}</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {phase !== 'intro' && (
            <>
              <button
                type="button"
                onClick={() => setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p))}
                disabled={phase === 'gameover'}
                aria-label={phase === 'paused' ? 'Continuar jogo' : 'Pausar jogo'}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#322b63] bg-[#131026] hover:border-[#ffe600] text-white text-sm cursor-pointer disabled:opacity-40"
              >
                {phase === 'paused' ? <Play className="w-4 h-4 text-[#39ff14]" /> : <Pause className="w-4 h-4 text-[#ffe600]" />}
                <span className="hidden sm:inline">{phase === 'paused' ? 'Continuar' : 'Pausar'}</span>
              </button>

              <button
                type="button"
                onClick={startGame}
                aria-label="Reiniciar partida"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#322b63] bg-[#131026] hover:border-[#39ff14] text-white text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden sm:inline">Reiniciar</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowTouchPad((v) => !v)}
            aria-label="Alternar controles virtuais na tela"
            title="Mostrar/ocultar botões virtuais"
            className={`p-2 rounded border ${
              showTouchPad
                ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff]'
                : 'border-[#322b63] bg-[#131026] text-[#c8c4e8]'
            } cursor-pointer`}
          >
            <Smartphone className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Configurações"
            className="p-2 rounded border border-[#322b63] bg-[#131026] text-[#c8c4e8] hover:text-white hover:border-[#b14cff] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Modo tela cheia'}
            title="Tela cheia"
            className="p-2 rounded border border-[#322b63] bg-[#131026] text-[#c8c4e8] hover:text-white hover:border-[#39ff14] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* TELA PRÉ-JOGO */}
      {phase === 'intro' && (
        <div className="pixel-card rounded-xl p-5 sm:p-8 max-w-3xl mx-auto animate-page-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#2b2556]">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-lg border-2 bg-[#090814]" style={{ borderColor: meta.color }}>
                <PixelSprite rows={meta.icon.rows} palette={meta.icon.palette} className="w-16 h-16" glowColor={meta.color} />
              </div>
              <div>
                <h2 className="font-pixel text-lg sm:text-xl" style={{ color: meta.color }}>
                  {meta.name}
                </h2>
                <p className="text-[#c8c4e8] text-lg mt-1">{meta.description}</p>
              </div>
            </div>

            <div className="flex sm:flex-col gap-3 sm:items-end shrink-0">
              <div className="px-3 py-1.5 rounded border border-[#39ff14]/40 bg-[#39ff14]/10 text-right">
                <div className="text-xs text-[#9ef790]">SEU RECORDE</div>
                <div className="font-pixel text-sm text-[#39ff14]">
                  {personalBest.toLocaleString('pt-BR')}
                </div>
              </div>
              {globalBest && (
                <div className="px-3 py-1.5 rounded border border-[#ffe600]/40 bg-[#ffe600]/10 text-right">
                  <div className="text-xs text-[#ffe600]">RECORDE GERAL ({globalBest.nickname})</div>
                  <div className="font-pixel text-xs text-white">
                    {globalBest.best_score.toLocaleString('pt-BR')}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-5">
            <div>
              <h3 className="font-pixel text-xs text-[#00e5ff] mb-2.5">COMO JOGAR</h3>
              <ul className="space-y-1.5 text-base sm:text-lg text-[#e6e3ff]">
                {meta.instructions.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-[#39ff14]">▸</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-pixel text-xs text-[#b14cff] mb-2.5">CONTROLES</h3>
              <div className="space-y-2">
                {meta.controls.map((c, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#0c0a1c] border border-[#25204a]">
                    <kbd className="px-2 py-0.5 rounded bg-[#1d1940] border border-[#453d87] text-[#ffe600] text-sm font-mono">
                      {c.keys}
                    </kbd>
                    <span className="text-base text-[#d7d3f5]">{c.action}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dificuldade & Opções específicas */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#2b2556]">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <div className="text-xs text-[#9e98cc] mb-1">DIFICULDADE</div>
                <div className="inline-flex rounded border border-[#322b63] overflow-hidden">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => updateSettings({ difficulty: d })}
                      className={`px-3 py-1.5 text-sm cursor-pointer ${
                        settings.difficulty === d
                          ? 'bg-[#ffe600] text-[#07060f] font-bold'
                          : 'bg-[#100e24] text-[#c8c4e8] hover:text-white'
                      }`}
                    >
                      {DIFFICULTIES[d].label} ({DIFFICULTIES[d].multiplier}x)
                    </button>
                  ))}
                </div>
              </div>

              {meta.options?.map((opt) => (
                <div key={opt.id}>
                  <div className="text-xs text-[#9e98cc] mb-1">{opt.label}</div>
                  <div className="inline-flex rounded border border-[#322b63] overflow-hidden">
                    {opt.choices.map((ch) => (
                      <button
                        key={ch.value}
                        type="button"
                        onClick={() => setOptions((prev) => ({ ...prev, [opt.id]: ch.value }))}
                        className={`px-3 py-1.5 text-sm cursor-pointer ${
                          options[opt.id] === ch.value
                            ? 'bg-[#00e5ff] text-[#07060f] font-bold'
                            : 'bg-[#100e24] text-[#c8c4e8] hover:text-white'
                        }`}
                      >
                        {ch.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleStartClick}
              className="pixel-btn w-full sm:w-auto px-7 py-3.5 rounded-lg border-2 font-pixel text-xs sm:text-sm flex items-center justify-center gap-2.5 cursor-pointer"
              style={{
                backgroundColor: meta.color,
                borderColor: '#ffffff',
                color: '#07060f',
              }}
            >
              <Gamepad className="w-5 h-5" />
              <span>INICIAR PARTIDA</span>
            </button>
          </div>
        </div>
      )}

      {/* TELA DO JOGO ATIVO */}
      {phase !== 'intro' && (
        <div className="max-w-2xl mx-auto">
          {/* HUD durante a partida */}
          <div className="pixel-card rounded-lg px-3 py-2 mb-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <div>
                  <div className="text-[11px] text-[#9e98cc] leading-none">PONTOS</div>
                  <div className="font-pixel text-sm sm:text-base text-[#39ff14]">
                    {score.toLocaleString('pt-BR')}
                  </div>
                  {settings.difficulty !== 'normal' && (
                    <div className="text-[11px] text-[#ffe600] leading-none">
                      Ranking ({diffProfile.multiplier}x): {liveNormalized.toLocaleString('pt-BR')}
                    </div>
                  )}
                </div>

                <div className="border-l border-[#2d2759] pl-3">
                  <div className="text-[11px] text-[#9e98cc] leading-none">FASE</div>
                  <div className="font-pixel text-sm sm:text-base text-[#00e5ff]">{level}/10</div>
                </div>

                {lives !== null && (
                  <div className="border-l border-[#2d2759] pl-3">
                    <div className="text-[11px] text-[#9e98cc] leading-none">VIDAS</div>
                    <div className="flex items-center gap-1 mt-0.5" aria-label={`${lives} vidas restantes`}>
                      {Array.from({ length: Math.min(6, Math.max(0, lives)) }).map((_, idx) => (
                        <Heart key={idx} className="w-4 h-4 text-[#ff2e63] fill-[#ff2e63]" />
                      ))}
                      {lives === 0 && <span className="text-xs text-[#ff2e63]">0</span>}
                    </div>
                  </div>
                )}
              </div>

              <div className="text-right">
                <span className="inline-block px-2 py-0.5 rounded bg-[#1c183b] border border-[#3a3370] text-xs text-[#ffe600]">
                  {diffProfile.label}
                </span>
                {personalBest > 0 && (
                  <div className="text-xs text-[#9e98cc] mt-0.5">
                    Recorde: {personalBest.toLocaleString('pt-BR')}
                  </div>
                )}
              </div>
            </div>

            {progress !== null && (
              <div className="mt-2 h-2 w-full rounded bg-[#080713] border border-[#2d2759] overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${Math.round(progress * 100)}%`, backgroundColor: meta.color }}
                />
              </div>
            )}
          </div>

          {/* Palco CRT + Canvas */}
          <div className="relative crt-frame rounded-xl overflow-hidden bg-[#07060f] border-2 border-[#302961] mx-auto" style={{ maxWidth: 'min(100%, 640px)' }}>
            <canvas
              ref={canvasRef}
              style={{ aspectRatio: `${meta.width} / ${meta.height}` }}
              className="w-full h-auto block pixelated touch-none"
            />

            {settings.crtEnabled && <div className="crt-overlay absolute inset-0" />}

            {/* Banner temporário (Fase concluída, Chefe, etc.) */}
            {banner && phase === 'playing' && (
              <div className="pointer-events-none absolute inset-x-0 top-1/4 flex flex-col items-center text-center px-4">
                <div className="px-4 py-2.5 rounded-lg border-2 border-[#ffe600] bg-[#07060f]/90 shadow-[0_0_24px_rgba(255,230,0,0.4)]">
                  <div className="font-pixel text-xs sm:text-sm text-[#ffe600]">{banner.title}</div>
                  {banner.subtitle && <div className="text-base text-white mt-1">{banner.subtitle}</div>}
                </div>
              </div>
            )}

            {/* Overlay de Pausa */}
            {phase === 'paused' && (
              <div className="absolute inset-0 bg-[#07060f]/85 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="pixel-card rounded-xl p-6 w-full max-w-xs text-center space-y-4">
                  <div className="font-pixel text-base text-[#ffe600] neon-text-yellow">JOGO PAUSADO</div>
                  {confirmLeave ? (
                    <div className="space-y-3">
                      <p className="text-base text-[#e2dffb]">
                        Deseja voltar ao menu? Partidas já concluídas continuam salvas, mas a partida em andamento não será contabilizada.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => navigate('/')}
                          className="py-2 rounded border-2 border-[#ff2e63] bg-[#ff2e63] text-white font-pixel text-[10px] cursor-pointer"
                        >
                          SAIR
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmLeave(false)}
                          className="py-2 rounded border border-[#4a4285] bg-[#171433] text-white text-base cursor-pointer"
                        >
                          Ficar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setPhase('playing')}
                        className="pixel-btn w-full py-2.5 rounded border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-xs cursor-pointer"
                      >
                        CONTINUAR
                      </button>
                      <button
                        type="button"
                        onClick={startGame}
                        className="w-full py-2 rounded border border-[#4a4285] bg-[#161331] text-white text-base hover:border-[#00e5ff] cursor-pointer"
                      >
                        Reiniciar Partida
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLeave(true)}
                        className="w-full py-2 rounded border border-[#3a3369] text-[#c8c4e8] text-base hover:text-white cursor-pointer"
                      >
                        Voltar ao Menu
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Overlay de Fim de Jogo */}
            {phase === 'gameover' && result && (
              <div className="absolute inset-0 bg-[#07060f]/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
                <div className="pixel-card rounded-xl p-5 sm:p-6 w-full max-w-md text-center space-y-4 animate-page-enter">
                  <div>
                    <div
                      className={`font-pixel text-base sm:text-lg ${
                        result.won ? 'text-[#39ff14] neon-text-green' : 'text-[#ff2e63] neon-text-red'
                      }`}
                    >
                      {result.won ? 'VITÓRIA TOTAL!' : 'GAME OVER'}
                    </div>
                    {result.summary && <div className="text-lg text-[#ffe600] mt-1">{result.summary}</div>}
                  </div>

                  {saveResponse?.is_new_record && (
                    <div className="py-2 px-3 rounded-lg border-2 border-[#ffe600] bg-[#ffe600]/15 flex items-center justify-center gap-2 text-[#ffe600] animate-blink-soft">
                      <Award className="w-5 h-5" />
                      <span className="font-pixel text-xs">NOVO RECORDE PESSOAL!</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 text-left">
                    <div className="p-2.5 rounded bg-[#0c0a1d] border border-[#2a2452]">
                      <div className="text-xs text-[#9e98cc]">PONTUAÇÃO OFICIAL</div>
                      <div className="font-pixel text-sm text-[#39ff14]">
                        {(saveResponse?.score ?? adjustedScore(result.score, settings.difficulty)).toLocaleString('pt-BR')}
                      </div>
                      {settings.difficulty !== 'normal' && (
                        <div className="text-xs text-[#c8c4e8]">
                          Bruto: {result.score.toLocaleString('pt-BR')} × {diffProfile.multiplier}
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 rounded bg-[#0c0a1d] border border-[#2a2452]">
                      <div className="text-xs text-[#9e98cc]">FASE ALCANÇADA</div>
                      <div className="font-pixel text-sm text-[#00e5ff]">{result.level} / 10</div>
                      <div className="text-xs text-[#c8c4e8]">
                        Dificuldade: {diffProfile.label}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-[#0c0a1d] border border-[#2a2452]">
                      <div className="text-xs text-[#9e98cc]">RECORDE ANTERIOR</div>
                      <div className="font-pixel text-xs text-white mt-0.5">
                        {(saveResponse?.previous_best ?? personalBest).toLocaleString('pt-BR')}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-[#0c0a1d] border border-[#2a2452]">
                      <div className="text-xs text-[#9e98cc]">RANKING ATUAL</div>
                      <div className="text-sm text-[#ffe600] font-bold">
                        {saveResponse?.game_position
                          ? `#${saveResponse.game_position} no jogo`
                          : '—'}
                        {saveResponse?.global_position ? ` • #${saveResponse.global_position} geral` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Status do salvamento */}
                  <div className="text-sm">
                    {saveState === 'saving' && (
                      <span className="inline-flex items-center gap-2 text-[#00e5ff]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Validando e salvando no Supabase...</span>
                      </span>
                    )}
                    {saveState === 'saved' && (
                      <span className="inline-flex items-center gap-1.5 text-[#39ff14]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Resultado salvo no ranking oficial!</span>
                      </span>
                    )}
                    {saveState === 'offline' && (
                      <div className="flex flex-col items-center gap-1.5 text-[#ffe600]">
                        <span>
                          {saveResponse?.errorMessage
                            ? `Aviso: ${saveResponse.errorMessage}`
                            : 'Sem conexão agora. Partida guardada para sincronização automática.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void syncPending()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#ffe600] text-xs cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Tentar sincronizar</span>
                        </button>
                      </div>
                    )}
                    {saveState === 'unranked' && (
                      <span className="text-[#c8c4e8]">Partida amistosa (2 jogadores) — não pontua no ranking.</span>
                    )}
                    {saveState === 'guest' && (
                      <span className="text-[#ffe600]">Sem perfil ativo — configure o Supabase e identifique-se para salvar no ranking.</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={startGame}
                      className="pixel-btn py-2.5 px-4 rounded border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-xs cursor-pointer"
                    >
                      JOGAR NOVAMENTE
                    </button>
                    <Link
                      to="/"
                      className="py-2.5 px-4 rounded border-2 border-[#4a4285] bg-[#15122e] hover:border-[#00e5ff] text-white font-pixel text-[11px] flex items-center justify-center"
                    >
                      OUTRO JOGO
                    </Link>
                  </div>

                  <Link
                    to={`/rankings?game=${meta.slug}`}
                    className="inline-flex items-center gap-1.5 text-sm text-[#00e5ff] hover:underline"
                  >
                    <Trophy className="w-4 h-4" />
                    <span>Ver ranking de {meta.name}</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Controles virtuais para dispositivos móveis / toque */}
          {showTouchPad && phase === 'playing' && (
            <TouchControls layout={meta.touch} input={inputRef.current} accentColor={meta.color} />
          )}
        </div>
      )}
    </div>
  );
};
