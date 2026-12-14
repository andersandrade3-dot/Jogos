import React from 'react';
import { Monitor, Music, Sliders, Volume2, X } from 'lucide-react';
import { DIFFICULTIES } from '../engine/difficulty';
import type { Difficulty } from '../engine/types';
import { useArcade } from '../store/arcade';

export const SettingsModal: React.FC = () => {
  const { settings, updateSettings, settingsOpen, setSettingsOpen } = useArcade();

  if (!settingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="pixel-card w-full max-w-md rounded-lg p-5 sm:p-6 relative animate-page-enter">
        <button
          type="button"
          onClick={() => setSettingsOpen(false)}
          aria-label="Fechar configurações"
          className="absolute top-3 right-3 p-1.5 rounded border border-[#322b63] text-[#c8c4e8] hover:text-white hover:border-[#ff2e63] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <Sliders className="w-5 h-5 text-[#b14cff]" />
          <h2 id="settings-modal-title" className="font-pixel text-sm text-[#b14cff] neon-text-purple">
            CONFIGURAÇÕES
          </h2>
        </div>

        <div className="space-y-5">
          {/* Dificuldade */}
          <div>
            <div className="text-sm text-[#c8c4e8] mb-2">Nível de Dificuldade Global</div>
            <div className="grid grid-cols-3 gap-2">
              {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => {
                const prof = DIFFICULTIES[d];
                const active = settings.difficulty === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => updateSettings({ difficulty: d })}
                    className={`p-2 rounded border-2 text-center cursor-pointer transition-colors ${
                      active
                        ? 'border-[#ffe600] bg-[#ffe600]/15 text-[#ffe600]'
                        : 'border-[#2d2759] bg-[#100e24] text-[#c8c4e8] hover:border-[#514796]'
                    }`}
                  >
                    <div className="font-pixel text-[10px]">{prof.label}</div>
                    <div className="text-xs opacity-80 mt-0.5">{prof.multiplier}x pts</div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#9e98cc] mt-1.5">
              Regra transparente: Fácil = 0.75x, Normal = 1.0x, Difícil = 1.3x aplicados pelo servidor na pontuação do ranking.
            </p>
          </div>

          {/* Áudio */}
          <div className="space-y-3 pt-2 border-t border-[#26214d]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-base">
                <Volume2 className="w-4 h-4 text-[#39ff14]" />
                <span>Volume dos Efeitos (SFX)</span>
              </span>
              <span className="text-sm text-[#39ff14]">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) / 100 })}
              aria-label="Volume dos efeitos sonoros"
              className="w-full accent-[#39ff14]"
            />

            <div className="flex items-center justify-between pt-1">
              <label htmlFor="music-toggle" className="flex items-center gap-2 text-base cursor-pointer">
                <Music className="w-4 h-4 text-[#00e5ff]" />
                <span>Música de Fundo Chiptune</span>
              </label>
              <input
                id="music-toggle"
                type="checkbox"
                checked={settings.musicEnabled}
                onChange={(e) => updateSettings({ musicEnabled: e.target.checked })}
                className="w-5 h-5 accent-[#00e5ff] cursor-pointer"
              />
            </div>

            {settings.musicEnabled && (
              <div>
                <div className="flex items-center justify-between text-sm text-[#c8c4e8] mb-1">
                  <span>Volume da Música</span>
                  <span>{Math.round(settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.musicVolume * 100)}
                  onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) / 100 })}
                  aria-label="Volume da música de fundo"
                  className="w-full accent-[#00e5ff]"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <label htmlFor="mute-toggle" className="text-base cursor-pointer">
                Silenciar tudo (Mudo)
              </label>
              <input
                id="mute-toggle"
                type="checkbox"
                checked={settings.muted}
                onChange={(e) => updateSettings({ muted: e.target.checked })}
                className="w-5 h-5 accent-[#ff2e63] cursor-pointer"
              />
            </div>
          </div>

          {/* CRT */}
          <div className="flex items-center justify-between pt-2 border-t border-[#26214d]">
            <label htmlFor="crt-toggle" className="flex items-center gap-2 text-base cursor-pointer">
              <Monitor className="w-4 h-4 text-[#ffe600]" />
              <span>Efeito de Monitor CRT (scanlines)</span>
            </label>
            <input
              id="crt-toggle"
              type="checkbox"
              checked={settings.crtEnabled}
              onChange={(e) => updateSettings({ crtEnabled: e.target.checked })}
              className="w-5 h-5 accent-[#ffe600] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="pixel-btn w-full py-2.5 rounded border-2 border-[#b14cff] bg-[#b14cff] text-white font-pixel text-xs cursor-pointer"
          >
            SALVAR E FECHAR
          </button>
        </div>
      </div>
    </div>
  );
};
