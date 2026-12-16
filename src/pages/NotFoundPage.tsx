import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard, Radio } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  useEffect(() => {
    document.title = 'ARENA OS | Página Não Encontrada';
  }, []);

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] flex flex-col justify-between px-4 py-8 sm:px-8 pb-safe">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[#2A282D] pb-5">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-3 text-[#F4EFE6] transition hover:text-[#FF4D2A] shrink-0"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#2A282D] bg-[#171619] font-display text-sm font-extrabold text-[#FF4D2A]">
            A
          </span>
          <span className="font-display text-base font-extrabold tracking-tight whitespace-nowrap">
            ARENA OS
          </span>
        </Link>
        <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.1em] sm:tracking-[0.22em] text-[#8E8985] text-right">
          PÁGINA NÃO ENCONTRADA • 404
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start justify-center py-16">
        <div className="w-full border border-[#2A282D] bg-[#171619] p-6 sm:p-12">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.24em] text-[#D9A773]">
            <Radio className="h-3.5 w-3.5 shrink-0 text-[#FF4D2A]" />
            <span>QUADRA NÃO LOCALIZADA</span>
          </div>

          <h1 className="mt-4 font-display text-[88px] font-extrabold leading-[0.88] tracking-[-0.04em] text-[#F4EFE6] tabular-nums sm:text-[148px]">
            404
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-[#8E8985] sm:text-lg">
            O campeonato, mesa ou endereço acessado não existe ou foi removido. Volte para a página inicial ou abra o painel do organizador para iniciar uma nova transmissão.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-[48px] items-center gap-2.5 bg-[#FF4D2A] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#0D0D0F] transition hover:brightness-110"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              Ir para a Home
            </Link>

            <Link
              to="/admin"
              className="inline-flex min-h-[48px] items-center gap-2.5 border border-[#2A282D] bg-[#0D0D0F] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#F4EFE6] transition hover:border-[#D9A773] hover:text-[#D9A773]"
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              Abrir Painel do Organizador
            </Link>
          </div>
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 border-t border-[#2A282D] pt-5 pb-safe font-mono text-[11px] uppercase tracking-[0.18em] text-[#8E8985]">
        <span>ARENA OS • CAMPEONATOS AO VIVO</span>
        <span>TRANSMISSÃO EM TEMPO REAL</span>
      </footer>
    </div>
  );
};
