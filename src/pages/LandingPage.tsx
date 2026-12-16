import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  Radio,
  Search,
  ShieldCheck,
  Tv,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  ARENA_ASSETS,
  getFormatLabel,
  getRulesSummaryLabel,
  getSportPreset,
  QA_DEMO_SLUG,
} from '../data/sportPresets';
import {
  checkPublicChampionshipBySlug,
  fetchRecentPublicLiveChampionships,
  normalizeSlugInput,
} from '../lib/championshipService';
import type { Championship } from '../types/arena';
import {
  ArenaWordmark,
  EditorialImage,
  GoogleMonochromeMark,
  SoundToggleButton,
} from '../components/ArenaPrimitives';
import { InstallPwaBanner } from '../components/InstallPwaBanner';
import { toFriendlyErrorMessage } from '../lib/friendlyError';
import { soundEngine } from '../lib/soundEngine';

export function LandingPage() {
  const { user, authReady, authLoading, authError, loginWithGoogle, muted, toggleMute } =
    useFirebase();
  const navigate = useNavigate();

  // S5-T01: Spectator Portal & Live Public Radar
  const [slugInput, setSlugInput] = useState('');
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [slugFeedback, setSlugFeedback] = useState<string | null>(null);
  const [liveRadar, setLiveRadar] = useState<Championship[]>([]);
  const [loadingRadar, setLoadingRadar] = useState(true);

  const normalizedPreview = normalizeSlugInput(slugInput);

  useEffect(() => {
    document.title = 'ARENA OS | Plataforma Multi-Campeonatos';
  }, []);

  useEffect(() => {
    let active = true;
    fetchRecentPublicLiveChampionships(4)
      .then((items) => {
        if (active) setLiveRadar(items);
      })
      .finally(() => {
        if (active) setLoadingRadar(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleEnterLiveSlug = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeSlugInput(slugInput);
    if (clean.length < 3) {
      setSlugFeedback('Digite o código do campeonato (mínimo de 3 caracteres).');
      return;
    }

    setSlugFeedback(null);
    soundEngine.playClick();

    if (clean === QA_DEMO_SLUG) {
      navigate(`/live/${QA_DEMO_SLUG}`);
      return;
    }

    setCheckingSlug(true);
    try {
      const found = await checkPublicChampionshipBySlug(clean);
      if (found) {
        soundEngine.playPointPing();
        navigate(`/live/${found.slug}`);
      } else {
        setSlugFeedback(
          `Nenhum torneio público encontrado com o código "${clean}". Confira o código com o organizador ou abra o Torneio de Exemplo.`
        );
      }
    } catch (err) {
      setSlugFeedback(
        toFriendlyErrorMessage(
          err,
          'Não foi possível verificar o código agora. Verifique sua conexão e tente novamente.'
        )
      );
    } finally {
      setCheckingSlug(false);
    }
  };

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
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6 lg:gap-8">
          <Link to="/" className="shrink-0">
            <ArenaWordmark />
          </Link>

          <nav
            aria-label="Navegação principal"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#8E8985]"
          >
            <a
              href="#assistir"
              className="hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              Assistir Ao Vivo
            </a>
            <a
              href="#arquitetura"
              className="hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              Como Funciona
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
              Ver Torneio de Exemplo
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAuth}
              disabled={!authReady || authLoading}
              className="min-h-[42px] px-3 sm:px-4 py-2 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:brightness-110 transition disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {user ? (
                <>
                  <span>Abrir Hub</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              ) : (
                <>
                  <GoogleMonochromeMark />
                  {authLoading ? (
                    <span>Conectando...</span>
                  ) : (
                    <>
                      <span className="min-[380px]:hidden">Entrar</span>
                      <span className="hidden min-[380px]:inline">Entrar com Google</span>
                    </>
                  )}
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Editorial Hero */}
      <main className="relative z-10">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <InstallPwaBanner compact className="rounded-2xl mb-6" />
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
                  <span aria-hidden="true" className="text-[#8E8985]/70">
                    ·
                  </span>
                  <span>Placar em Tempo Real</span>
                  <span aria-hidden="true" className="text-[#8E8985]/70">
                    ·
                  </span>
                  <span>Celular, PC e TV</span>
                </div>

                <h1
                  className="font-editorial font-extrabold text-[#F4EFE6] tracking-tight leading-[1.06] break-normal text-balance"
                  style={{ fontSize: 'clamp(1.4rem, 3.4vw, 3.35rem)' }}
                >
                  Direção editorial para campeonatos ao vivo.
                </h1>

                <p className="text-base sm:text-lg text-[#8E8985] leading-relaxed max-w-xl">
                  Seus campeonatos ficam salvos automaticamente na sua conta Google. Opere a mesa
                  com uma mão no celular e transmita placares, chaves e conquistas em tempo real
                  para qualquer telão.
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
                        <span>{authLoading ? 'Conectando...' : 'Entrar com Google'}</span>
                      </>
                    )}
                  </button>

                  <Link
                    to={`/live/${QA_DEMO_SLUG}`}
                    onClick={() => soundEngine.playClick()}
                    className="min-h-[52px] px-5 py-3 rounded-xl border border-[#2A282D] bg-[#171619] text-[#F4EFE6] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:border-[#8E8985]/60 transition whitespace-nowrap"
                  >
                    <Tv className="w-4 h-4 text-[#D9A773] shrink-0" />
                    <span>Ver Torneio de Exemplo</span>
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
              className="lg:col-span-6 min-w-0 relative rounded-2xl overflow-hidden border border-[#2A282D] bg-[#171619] min-h-[340px] lg:min-h-[480px] flex flex-col justify-end"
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
                    <p className="text-[11px] text-[#8E8985] truncate">Cabeça #01</p>
                    <p className="font-editorial text-sm sm:text-base font-bold text-[#F4EFE6] truncate">
                      M. Albuquerque-Neto
                    </p>
                  </div>
                  <div className="score-tabular text-2xl sm:text-3xl font-bold text-[#F4EFE6] flex items-center gap-2 shrink-0 px-2">
                    <span className="text-[#FF4D2A]">24</span>
                    <span className="text-[#8E8985]/70 text-lg">×</span>
                    <span>22</span>
                  </div>
                  <div className="min-w-0 text-right">
                    <p className="text-[11px] text-[#8E8985] truncate">Cabeça #02</p>
                    <p className="font-editorial text-sm sm:text-base font-bold text-[#F4EFE6] truncate">
                      V. Vasconcelos
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* S5-T01: Portal do Espectador & Radar de Torneios Públicos Ao Vivo */}
        <section id="assistir" className="border-t border-[#2A282D] bg-[#171619]/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Direct Slug Entry Card */}
              <div className="lg:col-span-5 bg-[#171619] border border-[#2A282D] rounded-2xl p-4 sm:p-6 space-y-5 min-w-0">
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF4D2A] inline-flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                    <span>Portal do Espectador · Sem Login</span>
                  </p>
                  <h2 className="font-editorial text-xl sm:text-2xl font-extrabold text-[#F4EFE6]">
                    Assistir Transmissão Ao Vivo
                  </h2>
                  <p className="text-xs sm:text-sm text-[#8E8985] leading-relaxed">
                    Digite ou cole o código do campeonato informado pelo organizador para entrar
                    direto no telão público em tempo real.
                  </p>
                </div>

                <form onSubmit={handleEnterLiveSlug} className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="spectator-slug-input" className="sr-only">
                      Código do torneio
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#8E8985] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="spectator-slug-input"
                        type="text"
                        value={slugInput}
                        onChange={(e) => {
                          setSlugInput(e.target.value);
                          if (slugFeedback) setSlugFeedback(null);
                        }}
                        placeholder="Ex: copa-verao-2026"
                        className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] text-sm text-[#F4EFE6] placeholder:text-[#8E8985]/60 focus:border-[#FF4D2A] focus:outline-none transition-colors"
                      />
                    </div>
                    {slugInput.trim() && (
                      <p className="text-[11px] text-[#8E8985] truncate">
                        Código do torneio:{' '}
                        <span className="score-tabular text-[#D9A773]">
                          {normalizedPreview || '...'}
                        </span>
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={checkingSlug}
                    className="w-full min-h-[48px] px-3 sm:px-5 rounded-xl bg-[#FF4D2A] text-[#0D0D0F] font-editorial text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 transition min-w-0 max-w-full"
                  >
                    {checkingSlug ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Tv className="w-4 h-4 shrink-0" />
                    )}
                    <span className="truncate">
                      {checkingSlug ? 'Buscando Transmissão...' : 'Acompanhar Ao Vivo'}
                    </span>
                  </button>
                </form>

                {slugFeedback && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#0D0D0F] border border-[#E11D48]/50 p-3.5 flex items-start gap-2.5 text-xs text-[#F4EFE6]"
                  >
                    <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                    <div className="space-y-2 min-w-0">
                      <p className="leading-relaxed text-[#F4EFE6]">{slugFeedback}</p>
                      <Link
                        to={`/live/${QA_DEMO_SLUG}`}
                        className="inline-flex items-center gap-1 font-bold text-[#D9A773] hover:text-[#FF4D2A]"
                      >
                        <span>Ver Torneio de Exemplo</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Recent Public Live Championships Radar */}
              <div className="lg:col-span-7 space-y-4 min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#D9A773]">
                      Radar de Arenas Públicas
                    </p>
                    <h3 className="font-editorial text-lg sm:text-xl font-extrabold text-[#F4EFE6] truncate">
                      Transmissões Ao Vivo Agora
                    </h3>
                  </div>
                  <span className="score-tabular text-xs font-bold text-[#E11D48] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                    <span className="w-2 h-2 rounded-full bg-[#E11D48] animate-pulse" />
                    <span>{liveRadar.length} online</span>
                  </span>
                </div>

                {loadingRadar ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-32 rounded-2xl bg-[#171619] border border-[#2A282D] animate-pulse"
                      />
                    ))}
                  </div>
                ) : liveRadar.length === 0 ? (
                  <div className="rounded-2xl bg-[#171619] border border-[#2A282D] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-semibold text-[#D9A773]">
                        Arena em Modo de Espera
                      </p>
                      <p className="font-editorial text-base font-bold text-[#F4EFE6]">
                        Nenhum torneio público marcado como Ao Vivo no momento.
                      </p>
                      <p className="text-xs text-[#8E8985]">
                        Explore o Torneio de Exemplo com 16 atletas e placar em tempo real ou inicie
                        o seu campeonato.
                      </p>
                    </div>
                    <Link
                      to={`/live/${QA_DEMO_SLUG}`}
                      onClick={() => soundEngine.playClick()}
                      className="min-h-[44px] px-4 rounded-xl bg-[#0D0D0F] border border-[#2A282D] hover:border-[#FF4D2A] text-xs font-bold text-[#F4EFE6] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Tv className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                      <span>Ver Torneio de Exemplo</span>
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {liveRadar.map((champ) => {
                      const sport = getSportPreset(champ.sportId);
                      return (
                        <Link
                          key={champ.id}
                          to={`/live/${champ.slug}`}
                          onClick={() => soundEngine.playClick()}
                          className="group rounded-2xl bg-[#171619] border border-[#2A282D] hover:border-[#FF4D2A] p-4 flex flex-col justify-between gap-3.5 transition-colors min-w-0"
                        >
                          <div className="space-y-2 min-w-0">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-extrabold text-[#E11D48] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                                <span className="w-2 h-2 rounded-full bg-[#E11D48] animate-pulse" />
                                <span>AO VIVO</span>
                              </span>
                              <span className="font-semibold text-[#D9A773] truncate">
                                {sport.name}
                              </span>
                            </div>
                            <h4 className="font-editorial text-sm sm:text-base font-bold text-[#F4EFE6] safe-text-clamp group-hover:text-[#FF4D2A] transition-colors">
                              {champ.name}
                            </h4>
                          </div>

                          <div className="pt-2.5 border-t border-[#2A282D] flex items-center justify-between gap-2 text-[11px] text-[#8E8985]">
                            <span className="score-tabular truncate">
                              {getFormatLabel(champ.format)} ·{' '}
                              {getRulesSummaryLabel(champ.sportId, champ.rulesConfig)}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#FF4D2A] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Two Independent Access Modes */}
        <section id="arquitetura" className="border-t border-[#2A282D]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
            <div className="max-w-2xl space-y-3 mb-12">
              <p className="text-xs font-medium text-[#D9A773]">Dois Acessos Independentes</p>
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
                  Acesso da Organização & Mesário
                </h3>
                <p className="text-sm text-[#8E8985] leading-relaxed">
                  Painel privado conectado à sua conta Google para gerenciar atletas, chaves e
                  marcar pontos com uma mão no celular à beira da mesa.
                </p>
              </article>

              <article className="bg-[#171619] border border-[#2A282D] rounded-2xl p-6 space-y-4 min-w-0">
                <div className="flex items-center justify-between text-xs text-[#8E8985]">
                  <span className="score-tabular text-[#FF4D2A]">02</span>
                  <Radio className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                </div>
                <h3 className="font-editorial text-lg font-bold text-[#F4EFE6]">
                  Link Público da Torcida & Telão
                </h3>
                <p className="text-sm text-[#8E8985] leading-relaxed">
                  Compartilhe com os jogadores e espectadores ou abra na TV e projetores, com
                  atualização instantânea e sem precisar fazer login.
                </p>
              </article>

              <article className="bg-[#171619] border border-[#2A282D] rounded-2xl p-6 space-y-4 min-w-0">
                <div className="flex items-center justify-between text-xs text-[#8E8985]">
                  <span className="score-tabular text-[#F4EFE6]">03</span>
                  <Layers className="w-4 h-4 text-[#F4EFE6] shrink-0" />
                </div>
                <h3 className="font-editorial text-lg font-bold text-[#F4EFE6]">
                  Múltiplas Modalidades
                </h3>
                <p className="text-sm text-[#8E8985] leading-relaxed">
                  Modelos de regras prontos para Tênis de Mesa, Sinuca por Frames e EA FC/FIFA em
                  Gols, com opções oficiais e personalizáveis.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Visual Showcase */}
        <section id="modalidades" className="border-t border-[#2A282D]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-5 space-y-5 min-w-0">
                <p className="text-xs font-medium text-[#FF4D2A]">Cards de Atletas & Conquistas</p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#F4EFE6]">
                  Cada competidor vira um card colecionável.
                </h2>
                <p className="text-sm sm:text-base text-[#8E8985] leading-relaxed">
                  Retratos de estúdio, acabamento metálico em bronze, selos de conquistas como
                  Muralha e Fênix, e abertura de duelo no telão ao iniciar cada partida.
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <Link
                    to={`/live/${QA_DEMO_SLUG}`}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#171619] border border-[#2A282D] text-sm font-semibold text-[#F4EFE6] hover:border-[#FF4D2A] inline-flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <span>Ver Torneio de Exemplo</span>
                    <ExternalLink className="w-4 h-4 text-[#FF4D2A] shrink-0" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-2 gap-4 sm:gap-6">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#2A282D] bg-[#171619]">
                  <EditorialImage
                    src={ARENA_ASSETS.athlete01}
                    alt="Retrato editorial de atleta de tênis de mesa"
                    fallbackTitle="#01"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/25 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-4 min-w-0">
                    <p className="score-tabular text-[11px] text-[#FF4D2A]">#01 · 92% VITÓRIAS</p>
                    <p className="font-editorial text-base sm:text-lg font-bold text-[#F4EFE6] truncate">
                      Maximiliano C.
                    </p>
                  </div>
                </div>

                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[#2A282D] bg-[#171619] sm:translate-y-6">
                  <EditorialImage
                    src={ARENA_ASSETS.athlete02}
                    alt="Retrato editorial de atleta campeã de tênis de mesa"
                    fallbackTitle="#02"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0F] via-[#0D0D0F]/25 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-4 min-w-0">
                    <p className="score-tabular text-[11px] text-[#D9A773]">#02 · MURALHA</p>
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
              Painel do Organizador
            </Link>
            <Link to={`/live/${QA_DEMO_SLUG}`} className="hover:text-[#F4EFE6] transition-colors">
              Torneio de Exemplo
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
