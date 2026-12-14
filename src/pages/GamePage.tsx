import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { GAMES_BY_SLUG } from '../games/registry';
import type { GameFactory } from '../engine/types';
import { GameShell } from '../components/GameShell';

export const GamePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const meta = slug ? GAMES_BY_SLUG[slug] : undefined;

  const [factory, setFactory] = useState<GameFactory | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setFactory(null);
    setError(null);

    if (!meta) return;
    meta
      .load()
      .then((mod) => {
        if (active) setFactory(() => mod.default);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar o jogo.');
      });

    return () => {
      active = false;
    };
  }, [meta]);

  if (!meta) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center space-y-4">
        <div className="pixel-card rounded-xl p-8 space-y-4">
          <AlertTriangle className="w-10 h-10 text-[#ff2e63] mx-auto" />
          <h1 className="font-pixel text-base text-[#ff2e63]">JOGO NÃO ENCONTRADO</h1>
          <p className="text-lg text-[#d2cef2]">O cartucho solicitado não existe no catálogo.</p>
          <Link
            to="/"
            className="pixel-btn inline-block px-5 py-2.5 rounded border-2 border-[#39ff14] bg-[#39ff14] text-[#07060f] font-pixel text-xs"
          >
            VOLTAR AO CATÁLOGO
          </Link>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center">
        <div className="pixel-card rounded-xl p-8 space-y-4">
          <AlertTriangle className="w-10 h-10 text-[#ff2e63] mx-auto" />
          <h1 className="font-pixel text-sm text-[#ff2e63]">ERRO AO CARREGAR {meta.name}</h1>
          <p className="text-base text-[#d2cef2]">{error}</p>
          <Link
            to="/"
            className="pixel-btn inline-block px-5 py-2.5 rounded border-2 border-[#00e5ff] bg-[#00e5ff] text-[#07060f] font-pixel text-xs"
          >
            VOLTAR
          </Link>
        </div>
      </div>
    );
  }

  if (!factory) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="pixel-card rounded-xl p-8 space-y-4">
          <Loader2 className="w-10 h-10 animate-spin mx-auto" style={{ color: meta.color }} />
          <div className="font-pixel text-sm" style={{ color: meta.color }}>
            CARREGANDO {meta.name}...
          </div>
          <p className="text-base text-[#9e98cc]">Preparando controles e gráficos pixel art</p>
        </div>
      </div>
    );
  }

  return <GameShell key={meta.slug} meta={meta} factory={factory} />;
};
