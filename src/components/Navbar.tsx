import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CloudOff,
  Database,
  Gamepad2,
  Home,
  RefreshCw,
  Settings,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useArcade } from '../store/arcade';
import { formatPlayerCode } from '../lib/api';

export const Navbar: React.FC = () => {
  const { pathname } = useLocation();
  const {
    player,
    openPlayerModal,
    settings,
    updateSettings,
    setSettingsOpen,
    dbStatus,
    pendingCount,
    syncPending,
    playerGlobalRank,
  } = useArcade();

  const navLink = (to: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
    const active = to === '/' ? pathname === '/' : pathname.startsWith(to);
    return (
      <Link
        to={to}
        className={`flex items-center gap-2 px-3 py-2 rounded border text-base sm:text-lg transition-colors ${
          active
            ? 'border-[#00e5ff] bg-[#00e5ff]/15 text-[#00e5ff] shadow-[0_0_12px_rgba(0,229,255,0.25)]'
            : 'border-transparent text-[#c8c4e8] hover:border-[#3c3570] hover:text-white'
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span>{label}</span>
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#2a2452] bg-[#090814]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2.5 group" aria-label="Início ARCADE RETRO">
          <div className="w-9 h-9 rounded border-2 border-[#39ff14] bg-[#39ff14]/15 flex items-center justify-center shadow-[0_0_14px_rgba(57,255,20,0.3)] group-hover:scale-105 transition-transform">
            <Gamepad2 className="w-5 h-5 text-[#39ff14]" />
          </div>
          <div>
            <div className="font-pixel text-xs sm:text-sm text-[#39ff14] neon-text-green leading-tight">
              ARCADE RETRO
            </div>
            <div className="text-xs text-[#9e98cc] leading-none hidden sm:block">
              CENTRAL DE MINIGAMES
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Navegação principal">
          {navLink('/', 'Início', Home)}
          {navLink('/rankings', 'Rankings', Trophy)}
          {navLink('/perfil', 'Perfil', User)}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void syncPending()}
              title="Sincronizar partidas pendentes com o Supabase"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600] text-sm hover:bg-[#ffe600]/25 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{pendingCount} pendente{pendingCount > 1 ? 's' : ''}</span>
            </button>
          )}

          <span
            className={`hidden md:inline-flex items-center gap-1.5 px-2 py-1 rounded border text-xs ${
              dbStatus === 'connected'
                ? 'border-[#39ff14]/40 bg-[#39ff14]/10 text-[#39ff14]'
                : dbStatus === 'unconfigured'
                  ? 'border-[#ffe600]/40 bg-[#ffe600]/10 text-[#ffe600]'
                  : 'border-[#ff2e63]/40 bg-[#ff2e63]/10 text-[#ff2e63]'
            }`}
            title={
              dbStatus === 'connected'
                ? 'Conectado ao Supabase'
                : dbStatus === 'unconfigured'
                  ? 'Supabase não configurado (.env.local)'
                  : 'Falha de conexão com Supabase'
            }
          >
            {dbStatus === 'connected' ? <Database className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
            <span>{dbStatus === 'connected' ? 'ONLINE' : dbStatus === 'unconfigured' ? 'CONFIG' : 'OFFLINE'}</span>
          </span>

          <button
            type="button"
            onClick={() => updateSettings({ muted: !settings.muted })}
            aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
            title={settings.muted ? 'Ativar som' : 'Silenciar som'}
            className="p-2 rounded border border-[#2d2759] bg-[#14112a] text-[#c8c4e8] hover:text-white hover:border-[#00e5ff] cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4 text-[#ff2e63]" /> : <Volume2 className="w-4 h-4 text-[#39ff14]" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Abrir configurações"
            title="Configurações (Dificuldade, Som, CRT)"
            className="p-2 rounded border border-[#2d2759] bg-[#14112a] text-[#c8c4e8] hover:text-white hover:border-[#b14cff] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => openPlayerModal()}
            className="flex items-center gap-2 px-3 py-1.5 rounded border-2 border-[#b14cff] bg-[#b14cff]/15 hover:bg-[#b14cff]/25 text-white cursor-pointer"
          >
            <User className="w-4 h-4 text-[#b14cff]" />
            <div className="text-left leading-tight">
              <div className="text-sm sm:text-base font-bold max-w-[110px] truncate">
                {player ? player.nickname : 'ENTRAR'}
              </div>
              {player && (
                <div className="text-[11px] text-[#c8c4e8] leading-none">
                  {playerGlobalRank ? `#${playerGlobalRank.position} • ` : ''}
                  {formatPlayerCode(player.id)}
                </div>
              )}
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
