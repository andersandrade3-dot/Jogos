import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import type { Action } from '../engine/types';
import type { Input } from '../engine/input';
import type { TouchLayout } from '../games/registry';

interface TouchControlsProps {
  layout: TouchLayout;
  input: Input;
  accentColor: string;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ layout, input, accentColor }) => {
  const bindBtn = (action: Action) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      input.virtualPress(action);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      input.virtualRelease(action);
    },
    onPointerCancel: () => input.virtualRelease(action),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const dirBtnClass =
    'w-12 h-12 sm:w-14 sm:h-14 rounded-lg border-2 border-[#3a3370] bg-[#14112c]/90 active:bg-[#2a2359] active:border-[#00e5ff] flex items-center justify-center text-white touch-none select-none shadow-[0_3px_0_#040309]';

  return (
    <div className="mt-3 px-2 py-2.5 rounded-lg border border-[#292354] bg-[#0c0a1a]/90 select-none touch-none">
      {layout.hint && (
        <div className="text-center text-xs text-[#9e98cc] mb-2">{layout.hint}</div>
      )}
      <div className="flex items-center justify-between gap-4 max-w-md mx-auto">
        {/* D-Pad */}
        <div className="flex items-center justify-center">
          {layout.dpad === 'full' && (
            <div className="grid grid-cols-3 gap-1.5 w-[156px]">
              <div />
              <button type="button" aria-label="Cima" className={dirBtnClass} {...bindBtn('up')}>
                <ArrowUp className="w-6 h-6" />
              </button>
              <div />
              <button type="button" aria-label="Esquerda" className={dirBtnClass} {...bindBtn('left')}>
                <ArrowLeft className="w-6 h-6" />
              </button>
              <button type="button" aria-label="Baixo" className={dirBtnClass} {...bindBtn('down')}>
                <ArrowDown className="w-6 h-6" />
              </button>
              <button type="button" aria-label="Direita" className={dirBtnClass} {...bindBtn('right')}>
                <ArrowRight className="w-6 h-6" />
              </button>
            </div>
          )}

          {layout.dpad === 'horizontal' && (
            <div className="flex items-center gap-3">
              <button type="button" aria-label="Esquerda" className={dirBtnClass} {...bindBtn('left')}>
                <ArrowLeft className="w-6 h-6" />
              </button>
              <button type="button" aria-label="Direita" className={dirBtnClass} {...bindBtn('right')}>
                <ArrowRight className="w-6 h-6" />
              </button>
            </div>
          )}

          {layout.dpad === 'vertical' && (
            <div className="flex flex-col gap-2">
              <button type="button" aria-label="Cima" className={dirBtnClass} {...bindBtn('up')}>
                <ArrowUp className="w-6 h-6" />
              </button>
              <button type="button" aria-label="Baixo" className={dirBtnClass} {...bindBtn('down')}>
                <ArrowDown className="w-6 h-6" />
              </button>
            </div>
          )}
        </div>

        {/* Botões de ação */}
        {layout.buttons.length > 0 && (
          <div className="flex items-center gap-3">
            {layout.buttons.map((btn) => (
              <button
                key={btn.action}
                type="button"
                aria-label={btn.label}
                style={{ borderColor: accentColor, color: accentColor }}
                className="min-w-[74px] h-14 px-3 rounded-xl border-2 bg-[#161233] active:scale-95 active:bg-white/15 font-pixel text-[10px] touch-none select-none shadow-[0_4px_0_#040309]"
                {...bindBtn(btn.action)}
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
