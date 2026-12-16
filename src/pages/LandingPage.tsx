import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ExternalLink, Layers, Lock, Radio, ShieldCheck, Tv } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { ARENA_ASSETS, QA_DEMO_SLUG } from '../data/sportPresets';
import {
  ArenaWordmark,
  EditorialImage,
  GoogleMonochromeMark,
  SoundToggleButton,
} from '../components/ArenaPrimitives';
import { soundEngine } from '../lib/soundEngine';

export function LandingPage() {
  const { user, authReady, authLoading, authError, loginWithGoogle, muted, toggleMute } =
    useFirebase();
  const navigate = useNavigate();

  const handlePrimaryAuth = async () => {
    if (user) {
      soundEngine.playClick();
      navigate('/admin');
      return;
    }
    const ok = await loginWithGoogle();
    if (ok) {
      navigate('/admin');
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0D0F] text-[#F4EFE6] arena-grain relative overflow-x-hidden">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-[30] bg-[#0D0D0F]/90 backdrop-blur-md border-b border-[#2A282D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="shrink-0">
            <ArenaWordmark />
          </Link>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#8E8985]"
          >
            <a
              href="#arquitetura"
              className="hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              Dois Links
            </a>
            <a
              href="#modalidades"
              className="hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              Modalidades
            </a>
            <Link
              to={`/live/${QA_DEMO_SLUG}`}
              className="hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              Telão Demo
            </Link>
            <Link
              to={`/admin/${QA_DEMO_SLUG}`}
              className="hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              Estresse QA
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAuth}
              disabled={!authReady || authLoading}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:brightness-110 transition disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {user ? (
                <>
                  <span>Abrir Hub</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              ) : (
                <>
                  <GoogleMonochromeMark />
                  <span>{authLoading ? 'Conectando...' : 'Entrar com Google'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Editorial Hero */}
      <main className="relative z-10">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Left Copy & Login Action */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 flex flex-col justify-between gap-8 py-2 min-w-0"
            >
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#D9A773]">
                  <span>Tênis de Mesa · Sinuca · EA FC</span>
                  <span aria-hidden="true" className="text-[#5A5552]">
                    ·
                  </span>
                  <span>Tempo Real Firestore</span>
                  <span aria-hidden="true" className="text-[#5A5552]">
                    ·
                  </span>
                  <span>Web & Mobile</span>
                </div>

                <h1
                  className="font-editorial font-extrabold text-[#F4EFE6] tracking-tight leading-[1.03]"
                  style={{ fontSize: 'clamp(2.35rem, 4.6vw, 4.25rem)' }}
                >
                  Direção editorial para campeonatos ao vivo.
                </h1>

                <p className="text-base sm:text-lg text-[#8E8985] leading-relaxed max-w-xl">
                  Crie torneios na sua conta Google, opere a mesa com uma mão no celular e transmita
                  placares, chaves e conquistas em tempo real para qualquer telão.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={handlePrimaryAuth}
                    disabled={!authReady || authLoading}
                    className="min-h-[52px] px-6 py-3 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-semibold text-sm inline-flex items-center justify-center gap-3 hover:brightness-110 transition disabled:opacity-60 whitespace-nowrap"
                  >
                    {user ? (
                      <>
                        <span>Acessar Painel do Organizador</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </>
                    ) : (
                      <>
                        <GoogleMonochromeMark />
                        <span>{authLoading ? 'Autenticando...' : 'Entrar com Google'}</span>
                      </>
                    )}
                  </button>

                  <Link
                    to={`/live/${QA_DEMO_SLUG}`}
                    onClick={() => soundEngine.playClick()}
                    className="min-h-[52px] px-5 py-3 rounded-xl border border-[#2A282D] bg-[#171619] text-[#F4EFE6] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:border-[#5A5552] transition whitespace-nowrap"
                  >
                    <Tv className="w-4 h-4 text-[#D9A773] shrink-0" />
                    <span>Ver Telão Demo</span>
                  </Link>
                </div>

                {authError && (
                  <p className="text-xs text-[#E11D48] font-medium" role="alert">
                    {authError}
                  </p>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#8E8985]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#D9A773] shrink-0" />
                    <span>Escrita bloqueada ao organizador</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-[#FF4D2A] shrink-0" />
                    <span>Torcida sem necessidade de login</span>
                  </span>
                  <div className="sm:ml-auto">
                    <SoundToggleButton muted={muted} onToggle={toggleMute} />
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Right Visual Anchor: Championship Table Stage */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#2A282D] bg-[#171619] min-h-[340px] lg:min-h-[480px] flex flex-col justify-end"
            >
              <EditorialImage
                src={ARENA_ASSETS.heroTable}
                alt="Mesa preta fosca de tênis de mesa iluminada na arena ARENA OS"
                fallbackTitle="Arena Table Tennis Stage"
                className="absolute inset-0 w-full h-full object-cover"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/45 to-transparent" />

              {/* Live Broadcast Preview Bar */}
              <div className="relative z-10 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-4 text-xs">
                  <span className="font-semibold text-[#E11D48] inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                    <span>Mesa 01 · Final MD5</span>
                  </span>
                  <span className="score-tabular text-[#D9A773] whitespace-nowrap">
                    Sets 2 — 2 · Vai a 2
                  </span>
                </div>

                <div className="bg-[#0D0D0F]/90 backdrop-blur-md border border-[#2A282D] rounded-xl p-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 min-w-0">
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#8E8985] truncate">Seed #01</p>
                    <p className="font-editorial text-sm sm:text-base font-bold text-[#F4EFE6] truncate">
                      M. Albuquerque-Neto
                    </p>
                  </div>
                  <div className="score-tabular text-2xl sm:text-3xl font-bold text-[#F4EFE6] flex items-center gap-2 shrink-0 px-2">
                    <span className="text-[#FF4D2A]">24</span>
                    <span className="text-[#5A5552] text-lg">×</span>
                    <span>22</span>
                  </div>
                  <div className="min-w-0 text-right">
                    <p className="text-[11px] text-[#8E8985] truncate">Seed #02</p>
                    <p className="font-editorial text-sm sm:text-base font-bold text-[#F4EFE6] truncate">
                      V. Vasconcelos
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Architecture Section: Two Independent Links */}
        <section id="arquitetura" className="border-t border-[#2A282D]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
            <div className="max-w-2xl space-y-3 mb-12">
              <p className="text-xs font-medium text-[#D9A773]">Arquitetura de Dois Links</p>
              <h2 className="font-editorial text-2xl sm:text-4xl font-bold text-[#F4EFE6]">
                Operação privada na mesa. Transmissão pública no telão.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <article className="bg-[#171619] border border-[#2A282D] rounded-2xl p-6 space-y-4 min-w-0">
                <div className="flex items-center justify-between text-xs text-[#8E8985]">
                  <span className="score-tabular text-[#D9A773]">01</span>
                  <Lock className="w-4 h-4 text-[#D9A773] shrink-0" />
                </div>
                <h3 className="font-editorial text-lg font-bold text-[#F4EFE6]">
                  Link 1 · Gestão & Mesário
                </h3>
                <p className="text-sm text-[#8E8985] leading-relaxed">
                  Rota <span className="score-tabular text-[#F4EFE6]">/admin/:slug</span> autenticada
                  na sua conta Google. Console ergonômico para operar com uma mão no celular à beira
                  da mesa.
                </p>
              </article>

              <article className="bg-[#171619] border border-[#2A282D] rounded-2xl p-6 space-y-4 min-w-0">
                <div className="flex items-center justify-between text-xs text-[#8E8985]">
                  <span className="score-tabular text-[#FF4D2A]">02</span>
                  <Radio className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                </div>
                <h3 className="font-editorial text-lg font-bold text-[#F4EFE6]">
                  Link 2 · Espectadores & Telão
                </h3>
                <p className="text-sm text-[#8E8985] leading-relaxed">
                  Rota <span className="score-tabular text-[#F4EFE6]">/live/:slug</span> 100% pública
                  e somente leitura com sincronização instantânea para TVs, projetores e celulares da
                  torcida.
                </p>
              </article>

              <article className="bg-[#171619] border border-[#2A282D] rounded-2xl p-6 space-y-4 min-w-0">
                <div className="flex items-center justify-between text-xs text-[#8E8985]">
                  <span className="score-tabular text-[#F4EFE6]">03</span>
                  <Layers className="w-4 h-4 text-[#F4EFE6] shrink-0" />
                </div>
                <h3 className="font-editorial text-lg font-bold text-[#F4EFE6]">
                  Motor Multi-Modalidades
                </h3>
                <p className="text-sm text-[#8E8985] leading-relaxed">
                  Regras completas ativas para Tênis de Mesa ITTF, Sinuca por Frames e EA FC/FIFA
                  em Gols, desacopladas em{' '}
                  <span className="score-tabular text-[#F4EFE6]">sportPresets</span>.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Visual Muse Showcase */}
        <section id="modalidades" className="border-t border-[#2A282D]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 space-y-5 min-w-0">
                <p className="text-xs font-medium text-[#FF4D2A]">Identidade Muse & Editorial</p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#F4EFE6]">
                  Cada competidor vira um card editorial colecionável.
                </h2>
                <p className="text-sm sm:text-base text-[#8E8985] leading-relaxed">
                  Retratos com tratamento de estúdio, reflexo metálico em Champagne Bronze, selos de
                  conquistas como Muralha e Fênix, e entrada VS Clash no telão ao iniciar cada duelo.
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <Link
                    to={`/admin/${QA_DEMO_SLUG}`}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#171619] border border-[#2A282D] text-sm font-semibold text-[#F4EFE6] hover:border-[#FF4D2A] inline-flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <span>Testar Painel QA (16 atletas)</span>
                    <ExternalLink className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-2 gap-4 sm:gap-6">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#2A282D] bg-[#171619]">
                  <EditorialImage
                    src={ARENA_ASSETS.athlete01}
                    alt="Retrato editorial de atleta de tênis de mesa"
                    fallbackTitle="Seed #01"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/25 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-4 min-w-0">
                    <p className="score-tabular text-[11px] text-[#FF4D2A]">SEED #01 · 92% WIN</p>
                    <p className="font-editorial text-base sm:text-lg font-bold text-[#F4EFE6] truncate">
                      Maximiliano C.
                    </p>
                  </div>
                </div>

                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#2A282D] bg-[#171619] sm:translate-y-6">
                  <EditorialImage
                    src={ARENA_ASSETS.athlete02}
                    alt="Retrato editorial de atleta campeã de tênis de mesa"
                    fallbackTitle="Seed #02"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/25 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-4 min-w-0">
                    <p className="score-tabular text-[11px] text-[#D9A773]">SEED #02 · MURALHA</p>
                    <p className="font-editorial text-base sm:text-lg font-bold text-[#F4EFE6] truncate">
                      Valentina B.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 border-t border-[#2A282D] mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8E8985]">
          <div className="flex items-center gap-3">
            <ArenaWordmark compact />
            <span>ARENA OS · Plataforma Multi-Campeonatos em Tempo Real</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/admin" className="hover:text-[#F4EFE6] transition-colors">
              Hub do Organizador
            </Link>
            <Link to={`/live/${QA_DEMO_SLUG}`} className="hover:text-[#F4EFE6] transition-colors">
              Telão QA
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
