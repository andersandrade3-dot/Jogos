import React from 'react';
import { AlertCircle, Database, RefreshCw } from 'lucide-react';
import { useArcade } from '../store/arcade';

export const SupabaseNotice: React.FC = () => {
  const { dbStatus, dbError, pendingCount, syncPending, refreshData } = useArcade();

  if (dbStatus === 'connected' && pendingCount === 0) return null;

  return (
    <div
      className={`rounded-lg border p-3.5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        dbStatus === 'unconfigured'
          ? 'border-[#ffe600]/50 bg-[#ffe600]/10 text-[#fff3b0]'
          : dbStatus === 'error'
            ? 'border-[#ff2e63]/50 bg-[#ff2e63]/10 text-[#ffb3c6]'
            : 'border-[#00e5ff]/50 bg-[#00e5ff]/10 text-[#c8f7ff]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {dbStatus === 'unconfigured' ? (
          <Database className="w-5 h-5 shrink-0 mt-0.5 text-[#ffe600]" />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
        )}
        <div className="text-base leading-snug">
          {dbStatus === 'unconfigured' ? (
            <>
              <strong>Supabase ainda não configurado:</strong> copie <code>.env.example</code> para{' '}
              <code>.env.local</code> com a URL e chave <code>anon</code> do seu projeto e execute{' '}
              <code>supabase/schema.sql</code> no SQL Editor do Supabase para habilitar cadastro e rankings globais persistentes.
            </>
          ) : dbStatus === 'error' ? (
            <>
              <strong>Conexão instável com o banco:</strong> {dbError ?? 'Não foi possível alcançar o Supabase.'}{' '}
              {pendingCount > 0 && `(${pendingCount} partida(s) protegida(s) na fila para reenvio automático.)`}
            </>
          ) : (
            <>
              Você tem <strong>{pendingCount} partida(s)</strong> aguardando sincronização com o Supabase.
            </>
          )}
        </div>
      </div>

      {dbStatus !== 'unconfigured' && (
        <button
          type="button"
          onClick={() => void (pendingCount > 0 ? syncPending() : refreshData())}
          className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded border border-current/50 hover:bg-white/10 text-sm cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{pendingCount > 0 ? 'Sincronizar agora' : 'Tentar novamente'}</span>
        </button>
      )}
    </div>
  );
};
