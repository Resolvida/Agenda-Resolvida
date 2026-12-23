import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  Mail,
  Menu,
  MessageCircle,
  Palette,
  Plus,
  Scissors,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { BILLING_PLANS, formatBRL, TRIAL_DAYS } from '@/features/billing/api/billing';
import { siteContact, whatsappUrl } from '@/shared/config/contact';
import { brand } from '@/shared/config/brand';
import {
  demoNote,
  faqs,
  features,
  guarantees,
  navLinks,
  personalizationExamples,
  planExtras,
  segments,
  steps,
} from '@/features/landing/config/landing';
import { BrandMark } from '@/features/landing/components/BrandMark';
import { ProductPreview } from '@/features/landing/components/ProductPreview';
import { MotionReveal, MotionStagger, MotionItem } from '@/features/landing/components/MotionReveal';
import { AnimatedCount } from '@/features/landing/components/AnimatedCount';
import { TestimonialsCarousel } from '@/features/landing/components/TestimonialsCarousel';

const ctaPrimary =
  'group inline-flex items-center justify-center gap-2.5 rounded-[10px] bg-lp-champagne px-6 py-3.5 text-sm font-semibold text-lp-charcoal shadow-[0_10px_30px_-12px_rgba(208,177,124,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#ddc397] hover:shadow-[0_16px_36px_-14px_rgba(208,177,124,0.65)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-lp-charcoal motion-reduce:transform-none motion-reduce:transition-none';

const ctaOnDark =
  'inline-flex items-center justify-center gap-2.5 rounded-[10px] border border-lp-offwhite/20 bg-transparent px-6 py-3.5 text-sm font-semibold text-lp-offwhite transition-all duration-200 hover:-translate-y-0.5 hover:border-lp-champagne/60 hover:bg-lp-offwhite/[0.04] hover:text-lp-champagne active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-lp-charcoal motion-reduce:transform-none motion-reduce:transition-none';

const ctaDark =
  'group inline-flex items-center justify-center gap-2.5 rounded-[10px] bg-lp-charcoal px-6 py-3.5 text-sm font-semibold text-lp-offwhite transition-all duration-200 hover:-translate-y-0.5 hover:bg-lp-graphite hover:shadow-lg active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-charcoal focus-visible:ring-offset-2 focus-visible:ring-offset-lp-offwhite motion-reduce:transform-none motion-reduce:transition-none';

const ctaOutline =
  'inline-flex items-center justify-center gap-2.5 rounded-[10px] border border-lp-charcoal/15 px-6 py-3.5 text-sm font-semibold text-lp-charcoal transition-all duration-200 hover:-translate-y-0.5 hover:border-lp-charcoal/40 hover:bg-lp-charcoal/[0.03] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-charcoal focus-visible:ring-offset-2 focus-visible:ring-offset-lp-offwhite motion-reduce:transform-none motion-reduce:transition-none';

const featureIcons = {
  calendar: CalendarDays,
  clock: Clock3,
  services: Scissors,
  team: Users,
  palette: Palette,
  chart: BarChart3,
} as const;

const SectionLabel = ({
  children,
  tone = 'onLight',
}: {
  children: ReactNode;
  tone?: 'onLight' | 'onDark';
}) => (
  <p
    className={cn(
      'text-[10px] font-semibold uppercase tracking-[0.22em]',
      tone === 'onDark' ? 'text-lp-champagne' : 'text-lp-champagne-ink',
    )}
  >
    {children}
  </p>
);

const metrics = [
  {
    value: 500,
    suffix: '+',
    label: 'Agendamentos realizados',
    description: 'horários organizados pela plataforma',
    icon: CalendarCheck2,
  },
  {
    value: 50,
    suffix: '+',
    label: 'Profissionais ativos',
    description: 'usando a agenda no dia a dia',
    icon: Users,
  },
  {
    value: 98,
    suffix: '%',
    label: 'Taxa de comparecimento',
    description: 'mais compromisso com cada horário',
    icon: TrendingUp,
  },
  {
    value: 24,
    suffix: 'h',
    label: 'Agendamento disponível',
    description: 'seus clientes reservam a qualquer hora',
    icon: Clock3,
  },
] as const;

const testimonials = [
  {
    name: 'Mariana Lopes',
    role: 'Dona de estúdio de beleza',
    quote:
      'Antes eu confirmava horário no WhatsApp o dia inteiro. Agora o cliente agenda sozinho e minha agenda ficou muito mais previsível.',
    rating: 5,
  },
  {
    name: 'Carlos Mendes',
    role: 'Barbeiro e gestor',
    quote:
      'A página de agendamento passa confiança. Os clientes escolhem o serviço, o profissional e o horário sem ficar me perguntando o que tem livre.',
    rating: 5,
  },
  {
    name: 'Renata Alves',
    role: 'Gestora de academia',
    quote:
      'Conseguimos organizar as turmas por vagas e parar de perder controle com planilhas. Ficou simples para a equipe e para os alunos.',
    rating: 5,
  },
  {
    name: 'Aline Prado',
    role: 'Nail designer',
    quote:
      'O visual da página combina com o meu trabalho e o agendamento ficou muito fácil. Minhas clientes adoraram a praticidade.',
    rating: 5,
  },
] as const;

const heroBackgrounds = [
  {
    src: '/images/barber.jpg',
    alt: 'Barbeiro atendendo cliente em barbearia',
    position: 'object-[center_35%]',
  },
  {
    src: '/images/salon.jpg',
    alt: 'Profissional cuidando do cabelo em salão de beleza',
    position: 'object-center',
  },
  {
    src: '/images/petshop.jpg',
    alt: 'Cachorro sendo cuidado em pet shop',
    position: 'object-[center_45%]',
  },
  {
    src: '/images/nails.jpg',
    alt: 'Profissional realizando atendimento de beleza',
    position: 'object-center',
  },
  {
    src: '/images/gym.jpg',
    alt: 'Treino em academia com acompanhamento profissional',
    position: 'object-[center_40%]',
  },
] as const;


export const LandingPage = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeExampleId, setActiveExampleId] = useState(personalizationExamples[0].id);
  const [heroBgIndex, setHeroBgIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  const activeExample =
    personalizationExamples.find((example) => example.id === activeExampleId) ??
    personalizationExamples[0];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  // Subtle hero background crossfade (respects reduced motion)
  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => {
      setHeroBgIndex((i) => (i + 1) % heroBackgrounds.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [reduceMotion]);



  return (
    <div className="landing min-h-screen overflow-x-clip">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-lp-champagne focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-lp-charcoal"
      >
        Pular para o conteúdo
      </a>

      <header
        className={cn(
          'sticky top-0 z-50 border-b transition-colors duration-300',
          scrolled || mobileOpen
            ? 'border-lp-offwhite/10 bg-lp-charcoal/95 backdrop-blur-xl'
            : 'border-transparent bg-lp-charcoal',
        )}
      >
        <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-3 px-5 sm:px-8">
          <Link
            to="/"
            className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-4 focus-visible:ring-offset-lp-charcoal"
          >
            <BrandMark />
          </Link>

          <nav className="hidden items-center gap-8 lg:flex" aria-label="Navegação principal">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13px] font-medium text-lp-offwhite/65 transition-colors duration-200 hover:text-lp-champagne focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-4 focus-visible:ring-offset-lp-charcoal"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/login?force=1"
              className="hidden rounded-[10px] px-3 py-2 text-[13px] font-medium text-lp-offwhite/65 transition-colors duration-200 hover:text-lp-offwhite focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne md:inline-flex"
            >
              Entrar na minha conta
            </Link>
            <Link
              to="/onboarding"
              className="hidden shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-lp-champagne px-3.5 py-3 text-[13px] font-semibold text-lp-charcoal transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#ddc397] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-lp-charcoal motion-reduce:transform-none sm:inline-flex sm:px-5"
            >
              <span className="sm:hidden">Criar agenda</span>
              <span className="hidden sm:inline">Criar minha agenda</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-controls="menu-mobile"
              aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-lp-offwhite/15 text-lp-offwhite transition-colors duration-200 hover:border-lp-champagne/50 hover:text-lp-champagne focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            id="menu-mobile"
            className="max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-lp-offwhite/10 bg-lp-charcoal lg:hidden"
          >
            <div className="mx-auto max-w-[1240px] px-5 py-6 sm:px-8">
              <nav aria-label="Navegação mobile">
                {navLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between border-b border-lp-offwhite/10 py-4 font-serif text-2xl text-lp-offwhite transition-colors hover:text-lp-champagne"
                  >
                    {link.label}
                    <ArrowUpRight className="h-4 w-4 text-lp-champagne" aria-hidden="true" />
                  </a>
                ))}
              </nav>

              <div className="mt-6 grid gap-2.5">
                <Link
                  to="/onboarding"
                  onClick={() => setMobileOpen(false)}
                  className={cn(ctaPrimary, 'w-full ring-offset-lp-charcoal')}
                >
                  Criar minha agenda
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/login?force=1"
                  onClick={() => setMobileOpen(false)}
                  className={cn(ctaOnDark, 'w-full ring-offset-lp-charcoal')}
                >
                  Entrar na minha conta
                </Link>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center gap-2 text-xs text-lp-offwhite/60 transition-colors hover:text-lp-champagne"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Falar com a {brand.name} no WhatsApp
              </a>
            </div>
          </div>
        )}
      </header>

      <main id="conteudo">
        {/* Hero - primeira dobra limpa e focada em conversão */}
        <section
          id="inicio"
          className="relative isolate flex min-h-[calc(100svh-72px)] items-center overflow-hidden bg-lp-charcoal"
        >
          {/* Background crossfade sutil */}
          <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
            {heroBackgrounds.map((bg, index) => (
              <img
                key={bg.src}
                src={bg.src}
                alt=""
                width={1600}
                height={900}
                loading={index === 0 ? 'eager' : 'lazy'}
                decoding="async"
                className={cn(
                  'absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-in-out motion-reduce:transition-none',
                  bg.position,
                  index === heroBgIndex ? 'opacity-100' : 'opacity-0',
                )}
              />
            ))}
            {/* Overlay limpo para legibilidade total */}
            <div className="absolute inset-0 bg-lp-charcoal/72" />
            <div className="absolute inset-0 bg-gradient-to-b from-lp-charcoal/55 via-lp-charcoal/35 to-lp-charcoal/90" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_45%,rgba(208,177,124,0.10),transparent_70%)]" />
          </div>

          <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-center px-5 py-16 text-center sm:px-8 sm:py-20 lg:py-24">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full max-w-3xl flex-col items-center"
            >
              <h1 className="font-serif text-[clamp(2.6rem,7.5vw,4.9rem)] leading-[0.96] tracking-[-0.025em] text-lp-offwhite [text-wrap:balance]">
                Seu negócio no ritmo certo.
                <span className="mt-2 block italic text-lp-champagne">
                  Seus clientes no horário deles.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-lp-offwhite/75 sm:text-lg sm:leading-relaxed">
                Agendamento online simples para seus clientes e mais organização para o seu dia.
              </p>

              {/* Dois botões principais centralizados */}
              <div className="mt-10 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
                <Link
                  to="/onboarding"
                  className={cn(ctaPrimary, 'w-full min-w-[240px] sm:w-auto')}
                >
                  Agendar agora
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/login?force=1"
                  className={cn(ctaOnDark, 'w-full min-w-[240px] sm:w-auto')}
                >
                  Área do profissional / Entrar
                </Link>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Métricas / Prova de valor */}
        <section id="metricas" className="border-b border-lp-line/60 bg-lp-offwhite py-14 sm:py-16">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <MotionReveal>
              <div className="mx-auto max-w-2xl text-center">
                <SectionLabel>Resultados que importam</SectionLabel>
                <h2 className="mt-4 font-serif text-[clamp(1.9rem,4.5vw,3rem)] leading-[1.05] tracking-[-0.02em] text-lp-charcoal [text-wrap:balance]">
                  Uma agenda mais organizada,
                  <span className="italic text-lp-champagne-ink"> todos os dias.</span>
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-lp-charcoal/65">
                  Mais praticidade para quem agenda e mais controle para quem atende.
                </p>
              </div>
            </MotionReveal>

            <MotionStagger className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" stagger={0.1}>
              {metrics.map((metric) => {
                const Icon = metric.icon;
                return (
                  <MotionItem key={metric.label} className="h-full">
                    <div className="group flex h-full flex-col rounded-2xl border border-lp-line/70 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-lp-champagne/40 hover:shadow-lg motion-reduce:transform-none motion-reduce:transition-none">
                      <span className="grid h-10 w-10 place-items-center rounded-[10px] border border-lp-champagne/25 bg-lp-champagne/[0.08] text-lp-champagne-ink">
                        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <p className="mt-5 font-serif text-[2.4rem] leading-none tracking-[-0.02em] text-lp-charcoal">
                        <AnimatedCount value={metric.value} suffix={metric.suffix} duration={1.5} />
                      </p>
                      <p className="mt-2 text-[13px] font-semibold text-lp-charcoal">{metric.label}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-lp-charcoal/60">{metric.description}</p>
                    </div>
                  </MotionItem>
                );
              })}
            </MotionStagger>
          </div>
        </section>

        {/* Garantias */}
        <section className="border-b border-lp-line/60 bg-lp-paper">
          <div className="mx-auto grid max-w-[1240px] grid-cols-2 gap-x-5 gap-y-5 px-5 py-7 sm:px-8 lg:grid-cols-4">
            {guarantees.map((item) => (
              <div key={item.title} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-lp-champagne-ink/25 bg-lp-champagne/15 text-lp-champagne-ink">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[12px] font-semibold text-lp-charcoal">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-lp-charcoal/65">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Demonstrações */}
        <section id="demonstracoes" className="bg-lp-offwhite py-20 sm:py-24 lg:py-28">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <MotionReveal>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <SectionLabel>Demonstrações reais</SectionLabel>
                  <h2 className="mt-5 font-serif text-[clamp(2.2rem,6vw,4.1rem)] leading-[0.98] tracking-[-0.02em] text-lp-charcoal">
                    Uma plataforma.
                    <span className="mt-1 block italic text-lp-champagne-ink">
                      Três ritmos de atendimento.
                    </span>
                  </h2>
                </div>
                <p className="max-w-sm text-sm leading-relaxed text-lp-charcoal/65 lg:pb-1">
                  Abra a página pública de cada negócio e percorra o mesmo caminho que o cliente
                  percorre para agendar.
                </p>
              </div>
            </MotionReveal>

            <div className="mt-10 grid gap-4 lg:grid-cols-12">
              {segments.map((segment, index) => {
                const isFeatured = Boolean(segment.featured);
                const isTail = !isFeatured && index >= 3;
                return (
                <MotionReveal
                  key={segment.id}
                  delay={index * 0.08}
                  className={cn(
                    'group relative',
                    isFeatured ? 'lg:col-span-7 lg:row-span-2' : isTail ? 'lg:col-span-6' : 'lg:col-span-5',
                  )}
                >
                  <a
                    href={segment.href ?? `/${segment.slug}`}
                    target={segment.external === false ? undefined : '_blank'}
                    rel={segment.external === false ? undefined : 'noopener noreferrer'}
                    className={cn(
                      'relative flex h-full flex-col justify-end overflow-hidden rounded-2xl bg-lp-charcoal p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:p-7',
                      segment.featured ? 'min-h-[420px] lg:min-h-[552px]' : 'min-h-[248px]',
                    )}
                  >
                    <img
                      src={segment.image}
                      alt={segment.imageAlt}
                      width={900}
                      height={600}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover opacity-75 transition-transform duration-700 ease-out group-hover:scale-[1.035] motion-reduce:transform-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-lp-charcoal via-lp-charcoal/45 to-lp-charcoal/5"
                    />

                    <div className="relative">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-lp-offwhite/20 bg-lp-charcoal/30 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-lp-offwhite/75 backdrop-blur-sm">
                        {segment.category}
                      </span>
                      <h3
                        className={cn(
                          'mt-3 font-serif leading-[1.02] text-lp-offwhite',
                          segment.featured
                            ? 'text-[clamp(2.2rem,5vw,3.4rem)]'
                            : 'text-[clamp(1.75rem,3vw,2.2rem)]',
                        )}
                      >
                        {segment.name}
                      </h3>
                      <p
                        className={cn(
                          'mt-2 max-w-md text-[13px] leading-relaxed text-lp-offwhite/60',
                          !segment.featured && 'line-clamp-2',
                        )}
                      >
                        {segment.description}
                      </p>

                      <div className="mt-5 flex items-center justify-between gap-4 border-t border-lp-offwhite/15 pt-4">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-lp-champagne">
                            {segment.highlight}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-lp-offwhite/60">
                            {segment.meta}
                          </p>
                        </div>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-lp-offwhite/25 text-lp-offwhite transition-all duration-300 group-hover:border-lp-champagne group-hover:bg-lp-champagne group-hover:text-lp-charcoal">
                          <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </a>
                </MotionReveal>
                );
              })}
            </div>

            <MotionReveal delay={0.1}>
              <p className="mt-5 text-[11px] text-lp-charcoal/65">{demoNote}</p>
            </MotionReveal>
          </div>
        </section>

        {/* Sobre */}
        <section id="sobre" className="border-y border-lp-line/60 bg-lp-paper py-16 sm:py-20">
          <div className="mx-auto grid max-w-[1240px] gap-8 px-5 sm:px-8 lg:grid-cols-[0.3fr_1fr] lg:gap-16">
            <MotionReveal>
              <SectionLabel>Sobre a {brand.name}</SectionLabel>
            </MotionReveal>
            <MotionReveal delay={0.08}>
              <blockquote className="font-serif text-[clamp(1.9rem,4vw,3rem)] leading-[1.08] tracking-[-0.015em] text-lp-charcoal [text-wrap:balance]">
                “Agendamento não deveria ser uma conversa infinita. Deveria ser o caminho mais
                curto entre o cliente e o melhor horário.”
              </blockquote>
              <p className="mt-6 max-w-2xl text-sm leading-relaxed text-lp-charcoal/65">
                A {brand.name} reúne a página pública, a agenda, a equipe e os indicadores do
                negócio em uma experiência sóbria, feita para quem vive de atendimento. Sem ruído,
                sem planilha paralela.
              </p>
            </MotionReveal>
          </div>
        </section>

        {/* Recursos */}
        <section id="recursos" className="bg-lp-charcoal py-20 text-lp-offwhite sm:py-24 lg:py-28">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <MotionReveal>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <SectionLabel tone="onDark">Recursos</SectionLabel>
                  <h2 className="mt-5 font-serif text-[clamp(2.2rem,6vw,4.1rem)] leading-[0.98] tracking-[-0.02em] text-lp-offwhite">
                    O que sustenta
                    <span className="mt-1 block italic text-lp-champagne">a sua agenda.</span>
                  </h2>
                </div>
                <p className="max-w-sm text-sm leading-relaxed text-lp-offwhite/60 lg:pb-1">
                  Recursos reais do produto para manter o dia organizado — do cadastro do serviço ao
                  acompanhamento do faturamento.
                </p>
              </div>
            </MotionReveal>

            <div className="mt-12 grid gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:items-start lg:gap-12">
              <MotionStagger className="order-2 grid min-w-0 gap-x-7 gap-y-8 sm:grid-cols-2 lg:order-1" stagger={0.08}>
                {features.map((feature) => {
                  const Icon = featureIcons[feature.icon];
                  return (
                    <MotionItem key={feature.title} className="h-full">
                      <div className="group h-full rounded-xl border border-transparent px-1 py-5 transition-all duration-300 hover:-translate-y-1 hover:border-lp-offwhite/10 hover:bg-lp-offwhite/[0.03] hover:shadow-lg motion-reduce:transform-none motion-reduce:transition-none">
                        <span className="grid h-9 w-9 place-items-center rounded-[9px] border border-lp-champagne/25 bg-lp-champagne/[0.07] text-lp-champagne transition-all duration-300 group-hover:bg-lp-champagne/[0.14]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h3 className="mt-4 font-display text-[15px] font-semibold tracking-tight text-lp-offwhite">
                          {feature.title}
                        </h3>
                        <p className="mt-2 text-[12px] leading-relaxed text-lp-offwhite/60">
                          {feature.description}
                        </p>
                      </div>
                    </MotionItem>
                  );
                })}
              </MotionStagger>

              <MotionReveal delay={0.12} className="order-1 min-w-0 lg:order-2 lg:sticky lg:top-24">
                <ProductPreview />
              </MotionReveal>
            </div>
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="bg-lp-offwhite py-20 sm:py-24 lg:py-28">
          <div className="mx-auto grid max-w-[1240px] gap-12 px-5 sm:px-8 lg:grid-cols-[0.82fr_1.18fr] lg:gap-20">
            <MotionReveal>
              <SectionLabel>Como funciona</SectionLabel>
              <h2 className="mt-5 font-serif text-[clamp(2.2rem,5.6vw,3.8rem)] leading-[0.98] tracking-[-0.02em] text-lp-charcoal">
                Do cadastro ao
                <span className="block italic text-lp-champagne-ink">primeiro agendamento.</span>
              </h2>
              <p className="mt-5 max-w-md text-sm leading-relaxed text-lp-charcoal/65">
                Sem instalação, sem treinamento longo e sem conhecimento técnico. Você configura uma
                vez e compartilha o link.
              </p>
              <Link to="/onboarding" className={cn(ctaDark, 'mt-7')}>
                Criar minha agenda
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </MotionReveal>

            <MotionStagger stagger={0.1}>
              {steps.map((step) => (
                <MotionItem key={step.number}>
                  <div className="grid grid-cols-[auto_1fr] gap-5 border-t border-lp-line/70 py-7 last:border-b last:border-lp-line/70 sm:gap-8">
                    <span className="font-serif text-[2.6rem] leading-none text-lp-champagne-ink/70 sm:text-[3.2rem]">
                      {step.number}
                    </span>
                    <div>
                      <h3 className="font-display text-lg font-semibold tracking-tight text-lp-charcoal">
                        {step.title}
                      </h3>
                      <p className="mt-2 max-w-lg text-sm leading-relaxed text-lp-charcoal/65">
                        {step.description}
                      </p>
                    </div>
                  </div>
                </MotionItem>
              ))}
            </MotionStagger>
          </div>
        </section>

        {/* Personalização */}
        <section id="personalizacao" className="bg-lp-graphite py-20 text-lp-offwhite sm:py-24 lg:py-28">
          <div className="mx-auto grid max-w-[1240px] gap-12 px-5 sm:px-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-16">
            <MotionReveal className="min-w-0">
              <SectionLabel tone="onDark">Personalização</SectionLabel>
              <h2 className="mt-5 font-serif text-[clamp(2.1rem,5.4vw,3.7rem)] leading-[1] tracking-[-0.02em] text-lp-offwhite">
                A mesma agenda.
                <span className="block italic text-lp-champagne">A identidade do seu negócio.</span>
              </h2>
              <p className="mt-5 max-w-md text-sm leading-relaxed text-lp-offwhite/55">
                O cliente reconhece o seu estabelecimento antes de escolher o horário. Nome, logotipo
                e cor de destaque fazem parte da página pública.
              </p>

              <ul className="mt-7 space-y-3">
                {[
                  'Logotipo e nome do estabelecimento',
                  'Cor de destaque na página pública',
                  'Serviços, duração e preços',
                  'Endereço e informações de contato',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-lp-offwhite/65">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-lp-champagne/40 text-lp-champagne">
                      <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>

              <a
                href="#demonstracoes"
                className="mt-7 inline-flex items-center gap-1.5 text-sm font-semibold text-lp-champagne transition-colors duration-200 hover:text-lp-offwhite"
              >
                Ver todas as demonstrações
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </MotionReveal>

            <MotionReveal delay={0.1} className="min-w-0">
              <div
                className="flex gap-2 overflow-x-auto pb-1 lp-scrollbar-none"
                role="group"
                aria-label="Escolher exemplo de personalização"
              >
                {personalizationExamples.map((example) => {
                  const isActive = example.id === activeExampleId;
                  return (
                    <button
                      key={example.id}
                      type="button"
                      onClick={() => setActiveExampleId(example.id)}
                      aria-pressed={isActive}
                      className={cn(
                        'min-h-[40px] shrink-0 rounded-full border px-4 py-2.5 text-xs font-semibold transition-all duration-200 active:scale-95',
                        isActive
                          ? 'border-lp-champagne bg-lp-champagne text-lp-charcoal'
                          : 'border-lp-offwhite/15 text-lp-offwhite/60 hover:border-lp-offwhite/35 hover:text-lp-offwhite',
                      )}
                    >
                      {example.segment}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-lp-offwhite/10 bg-lp-offwhite p-5 text-lp-charcoal shadow-[0_30px_70px_-40px_rgba(0,0,0,0.9)] sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-full border font-serif text-lg"
                      style={{
                        color: '#171714',
                        borderColor: `${activeExample.accent}40`,
                        backgroundColor: `${activeExample.accent}14`,
                      }}
                    >
                      {activeExample.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-serif text-xl leading-tight">
                        {activeExample.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-lp-charcoal/65">
                        {activeExample.bio}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-lp-charcoal/10 px-2 py-1 text-[8px] font-semibold uppercase tracking-[0.14em] text-lp-charcoal/65">
                    Exemplo
                  </span>
                </div>

                <div className="mt-4 divide-y divide-lp-charcoal/10 border-y border-lp-charcoal/10">
                  {activeExample.services.map((service) => (
                    <div
                      key={service.name}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold">{service.name}</p>
                        <p className="mt-0.5 text-[10px] text-lp-charcoal/65">
                          {service.duration} min
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] font-semibold">
                        {formatBRL(service.price * 100)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[10px] text-lp-charcoal/65">
                    <span
                      className="h-3 w-3 rounded-full border border-lp-charcoal/10"
                      style={{ backgroundColor: activeExample.accent }}
                      aria-hidden="true"
                    />
                    Cor de destaque
                  </span>
                  <a
                    href={`/${activeExample.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-lp-charcoal transition-colors duration-200 hover:text-lp-champagne-ink"
                  >
                    Abrir página real
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <p className="mt-3 text-[10px] leading-relaxed text-lp-offwhite/55">
                Exemplo de identidade com dados das páginas de demonstração. Cada estabelecimento
                mantém suas próprias informações.
              </p>
            </MotionReveal>
          </div>
        </section>


        {/* Planos */}
        <section id="planos" className="bg-lp-offwhite py-20 sm:py-24 lg:py-28">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <MotionReveal>
              <div className="max-w-2xl">
                <SectionLabel>Planos</SectionLabel>
                <h2 className="mt-5 font-serif text-[clamp(2.2rem,6vw,4.1rem)] leading-[0.98] tracking-[-0.02em] text-lp-charcoal">
                  Um plano para
                  <span className="block italic text-lp-champagne-ink">cada momento.</span>
                </h2>
                <p className="mt-5 text-sm leading-relaxed text-lp-charcoal/65">
                  Comece sozinho e cresça sem trocar de sistema. Todos os planos incluem{' '}
                  {TRIAL_DAYS} dias grátis para testar.
                </p>
              </div>
            </MotionReveal>

            <div className="mt-10 grid gap-4 lg:grid-cols-3">
              {BILLING_PLANS.map((plan, index) => {
                const isHighlighted = plan.id === 'pro';
                const extras = planExtras[plan.id] ?? plan.highlights;

                return (
                  <MotionReveal key={plan.id} delay={index * 0.08} className="h-full">
                    <div
                      className={cn(
                        'group flex h-full flex-col rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl motion-reduce:transform-none motion-reduce:transition-none sm:p-7',
                        isHighlighted
                          ? 'border-lp-charcoal bg-lp-charcoal text-lp-offwhite hover:shadow-[0_24px_60px_-24px_rgba(23,23,20,0.6)]'
                          : 'border-lp-line/60 bg-transparent text-lp-charcoal hover:border-lp-charcoal/20',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3
                            className={cn(
                              'font-display text-[15px] font-semibold tracking-tight',
                              isHighlighted ? 'text-lp-offwhite' : 'text-lp-charcoal',
                            )}
                          >
                            {plan.name}
                          </h3>
                          <p
                            className={cn(
                              'mt-1 min-h-[36px] text-[12px] leading-relaxed',
                              isHighlighted ? 'text-lp-offwhite/60' : 'text-lp-charcoal/65',
                            )}
                          >
                            {plan.description}
                          </p>
                        </div>
                        {isHighlighted && (
                          <span className="shrink-0 rounded-full border border-lp-champagne/35 bg-lp-champagne/10 px-2.5 py-1 text-[8px] font-semibold uppercase tracking-[0.12em] text-lp-champagne">
                            Mais escolhido
                          </span>
                        )}
                      </div>

                      <p className="mt-5 flex items-baseline gap-1">
                        <span
                          className={cn(
                            'font-serif text-[2.8rem] leading-none tracking-[-0.02em]',
                            isHighlighted ? 'text-lp-champagne' : 'text-lp-charcoal',
                          )}
                        >
                          {formatBRL(plan.priceCents)}
                        </span>
                        <span
                          className={cn(
                            'text-[11px]',
                            isHighlighted ? 'text-lp-offwhite/60' : 'text-lp-charcoal/65',
                          )}
                        >
                          /mês
                        </span>
                      </p>

                      <ul
                        className={cn(
                          'mt-6 flex-1 space-y-2.5 text-[12px]',
                          isHighlighted ? 'text-lp-offwhite/65' : 'text-lp-charcoal/65',
                        )}
                      >
                        {extras.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <Check
                              className={cn(
                                'mt-0.5 h-3.5 w-3.5 shrink-0',
                                isHighlighted ? 'text-lp-champagne' : 'text-lp-champagne-ink',
                              )}
                              aria-hidden="true"
                            />
                            {item}
                          </li>
                        ))}
                      </ul>

                      <Link
                        to="/onboarding"
                        className={cn(
                          'mt-6 inline-flex w-full items-center justify-center gap-2 rounded-[10px] px-4 py-3 text-[12px] font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-2 motion-reduce:transform-none',
                          isHighlighted
                            ? 'bg-lp-champagne text-lp-charcoal hover:bg-[#ddc397] focus-visible:ring-offset-lp-charcoal'
                            : 'border border-lp-charcoal/15 text-lp-charcoal hover:border-lp-charcoal/40 hover:bg-lp-charcoal/[0.03] focus-visible:ring-offset-lp-offwhite',
                        )}
                      >
                        Começar {TRIAL_DAYS} dias grátis
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </MotionReveal>
                );
              })}
            </div>

            <MotionReveal delay={0.1}>
              <div className="mt-6 flex flex-col gap-3 border-t border-lp-line/70 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-3xl text-[11px] leading-relaxed text-lp-charcoal/65">
                  O teste gratuito dura {TRIAL_DAYS} dias. A assinatura é mensal e o valor do plano
                  escolhido aparece no checkout antes da confirmação.
                </p>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-lp-charcoal/65">
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  Pix ou cartão
                </span>
              </div>
            </MotionReveal>
          </div>
        </section>

        {/* Depoimentos */}
        <section id="depoimentos" className="border-y border-lp-line/60 bg-lp-paper py-20 sm:py-24 lg:py-28">
          <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
            <MotionReveal>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <SectionLabel>Depoimentos</SectionLabel>
                  <h2 className="mt-5 font-serif text-[clamp(2.2rem,6vw,4.1rem)] leading-[0.98] tracking-[-0.02em] text-lp-charcoal">
                    Quem atende
                    <span className="block italic text-lp-champagne-ink">sente a diferença.</span>
                  </h2>
                </div>
                <p className="max-w-sm text-sm leading-relaxed text-lp-charcoal/65 lg:pb-1">
                  Uma experiência mais profissional para o cliente e mais tranquila para a rotina do negócio.
                </p>
              </div>
            </MotionReveal>

            <MotionReveal delay={0.08} className="mt-10">
              <TestimonialsCarousel items={testimonials} />
            </MotionReveal>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="bg-lp-offwhite py-20 sm:py-24 lg:py-28">
          <div className="mx-auto grid max-w-[1240px] gap-10 px-5 sm:px-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-16">
            <MotionReveal>
              <SectionLabel>Perguntas frequentes</SectionLabel>
              <h2 className="mt-5 font-serif text-[clamp(2.1rem,5.4vw,3.7rem)] leading-[1] tracking-[-0.02em] text-lp-charcoal">
                Antes de
                <span className="block italic text-lp-champagne-ink">começar.</span>
              </h2>
              <p className="mt-5 max-w-sm text-sm leading-relaxed text-lp-charcoal/65">
                Se a sua dúvida não estiver aqui, fale diretamente com a {brand.name}.
              </p>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(ctaOutline, 'mt-6')}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Falar no WhatsApp
              </a>
            </MotionReveal>

            <MotionReveal delay={0.08}>
              <AccordionPrimitive.Root
                type="single"
                collapsible
                defaultValue="faq-0"
                className="border-t border-lp-line/70"
              >
                {faqs.map((faq, index) => (
                  <AccordionPrimitive.Item
                    key={faq.question}
                    value={`faq-${index}`}
                    className="border-b border-lp-line/70"
                  >
                    <AccordionPrimitive.Header>
                      <AccordionPrimitive.Trigger className="group flex w-full items-center justify-between gap-5 py-5 text-left transition-colors hover:text-lp-champagne-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne-ink focus-visible:ring-offset-4 focus-visible:ring-offset-lp-offwhite">
                        <span className="text-[14px] font-semibold tracking-tight text-lp-charcoal transition-colors group-hover:text-lp-champagne-ink sm:text-[15px]">
                          {faq.question}
                        </span>
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-lp-charcoal/15 text-lp-charcoal/65 transition-transform duration-200 group-data-[state=open]:rotate-45 group-data-[state=open]:border-lp-champagne-ink/40 group-data-[state=open]:text-lp-champagne-ink">
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </AccordionPrimitive.Trigger>
                    </AccordionPrimitive.Header>
                    <AccordionPrimitive.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                      <p className="max-w-2xl pb-5 pr-9 text-[13px] leading-relaxed text-lp-charcoal/65">
                        {faq.answer}
                      </p>
                    </AccordionPrimitive.Content>
                  </AccordionPrimitive.Item>
                ))}
              </AccordionPrimitive.Root>
            </MotionReveal>
          </div>
        </section>

        {/* CTA final */}
        <section className="relative overflow-hidden bg-lp-charcoal py-16 text-lp-offwhite sm:py-20">
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_20%_30%,rgba(208,177,124,0.10),transparent_65%)]" />
          </div>
          <div className="relative z-10 mx-auto flex max-w-[1240px] flex-col gap-8 px-5 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
            <MotionReveal>
              <div className="max-w-2xl">
                <SectionLabel tone="onDark">Comece hoje</SectionLabel>
                <h2 className="mt-5 font-serif text-[clamp(2.3rem,6.4vw,4.4rem)] leading-[0.96] tracking-[-0.02em] text-lp-offwhite">
                  Sua agenda pode
                  <span className="block italic text-lp-champagne">estar no ar hoje.</span>
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-lp-offwhite/60">
                  Crie sua conta, cadastre seus serviços e compartilhe o link. Os {TRIAL_DAYS}{' '}
                  primeiros dias são grátis.
                </p>
              </div>
            </MotionReveal>

            <MotionReveal delay={0.08}>
              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <Link to="/onboarding" className={ctaPrimary}>
                  Criar minha agenda
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={ctaOnDark}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Falar no WhatsApp
                </a>
              </div>
              <p className="mt-4 flex items-center gap-1.5 text-[10px] text-lp-offwhite/55">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Comece com {TRIAL_DAYS} dias grátis — sem instalação
              </p>
            </MotionReveal>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-lp-offwhite/10 bg-lp-charcoal pb-8 pt-16 text-lp-offwhite">
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.8fr_0.9fr_0.8fr]">
            <div>
              <Link
                to="/"
                className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-champagne focus-visible:ring-offset-4 focus-visible:ring-offset-lp-charcoal"
              >
                <BrandMark />
              </Link>
              <p className="mt-4 max-w-xs text-[12px] leading-relaxed text-lp-offwhite/60">
                {brand.description}
              </p>
              <a
                href={brand.siteUrl}
                className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-lp-offwhite/60 transition-colors hover:text-lp-champagne"
              >
                {brand.domain}
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-lp-champagne">
                Plataforma
              </p>
              <ul className="mt-4 space-y-2.5 text-[12px] text-lp-offwhite/55">
                <li><a href="#demonstracoes" className="transition-colors hover:text-lp-offwhite">Demonstrações</a></li>
                <li><a href="#recursos" className="transition-colors hover:text-lp-offwhite">Recursos</a></li>
                <li><a href="#como-funciona" className="transition-colors hover:text-lp-offwhite">Como funciona</a></li>
                <li><a href="#planos" className="transition-colors hover:text-lp-offwhite">Planos</a></li>
              </ul>
            </div>

            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-lp-champagne">
                Atendimento
              </p>
              <ul className="mt-4 space-y-2.5 text-[12px] text-lp-offwhite/55">
                <li>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 transition-colors hover:text-lp-offwhite"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-lp-champagne" aria-hidden="true" />
                    {siteContact.whatsapp.display}
                  </a>
                </li>
                <li>
                  <a
                    href={`mailto:${siteContact.email}`}
                    className="inline-flex items-center gap-2 transition-colors hover:text-lp-offwhite"
                  >
                    <Mail className="h-3.5 w-3.5 text-lp-champagne" aria-hidden="true" />
                    {siteContact.email}
                  </a>
                </li>
                <li>
                  <Link to="/login?force=1" className="transition-colors hover:text-lp-offwhite">
                    Entrar na minha conta
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-lp-champagne">
                Institucional
              </p>
              <ul className="mt-4 space-y-2.5 text-[12px] text-lp-offwhite/55">
                <li><a href="#sobre" className="transition-colors hover:text-lp-offwhite">Sobre a {brand.name}</a></li>
                <li><a href={`mailto:${siteContact.email}`} className="transition-colors hover:text-lp-offwhite">Contato institucional</a></li>
                <li><a href="#faq" className="transition-colors hover:text-lp-offwhite">Dúvidas frequentes</a></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-lp-offwhite/10 pt-6 text-[10px] text-lp-offwhite/55 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} {brand.name}. Todos os direitos reservados.</p>
            <p className="max-w-xl sm:text-right">
              As páginas de agendamento pertencem a cada estabelecimento. Contatos e informações de
              atendimento são definidos por cada negócio cadastrado.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

