import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Sparkles, Droplet, Sun, ShieldCheck, ClipboardCheck, FlaskConical } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const TAUPE = '#1E1A17'
const CORAL = '#E8927C'
const CHAMPAGNE = '#F2E4D8'
const EMBER = '#FFB088'

const palette: SectionPalette = {
  accent: CORAL,
  accent2: CHAMPAGNE,
  text: CHAMPAGNE,
  textMuted: `${CHAMPAGNE}b3`,
  surface: `${CORAL}0d`,
  surfaceBorder: `${CHAMPAGNE}14`,
  pageBg: TAUPE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sparkles, Droplet, Sun, ShieldCheck]

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Estheticians', icon: ShieldCheck },
  { label: 'Customized Treatment Plans', icon: ClipboardCheck },
  { label: 'Medical-Grade Product Lines', icon: FlaskConical },
]

// ─── Fade-up-on-scroll wrapper (respects prefers-reduced-motion) ─────────────

function FadeUp({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [skip, setSkip] = useState(false)

  useEffect(() => {
    setSkip(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])

  useEffect(() => {
    if (!ref.current || skip) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect() } },
      { threshold: 0.15 }
    )
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [skip])

  return (
    <div
      ref={ref}
      className={className}
      style={
        skip
          ? undefined
          : {
              opacity: visible ? 1 : 0,
              transform: visible ? 'translateY(0)' : 'translateY(20px)',
              transition: 'opacity 0.7s ease-out, transform 0.7s ease-out',
            }
      }
    >
      {children}
    </div>
  )
}

// ─── Calm, already-luminous orb portrait — top design quality, minimal ──────
// motion (just a slow breathing halo). Same abstract-orb identity as the
// Cinematic/Dynamic tiers (see those files for the full bumpy→smooth,
// dull→glow narrative) but shown already at its finished, radiant state —
// no turbulence/displacement animation here, just a calm static composition.
// Fully abstract: no face, head, or figure — a lit sphere only.

function RadianceOrbPortrait() {
  return (
    <div className="relative w-64 h-64 md:w-80 md:h-80 mx-auto">
      {/* breathing ambient halo — the one motion this tier allows itself */}
      <div
        className="absolute rounded-full"
        style={{
          width: '130%',
          height: '130%',
          left: '-15%',
          top: '-15%',
          background: `radial-gradient(circle, ${EMBER}30, transparent 68%)`,
          filter: 'blur(28px)',
          animation: 'esth-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <svg viewBox="0 0 200 200" className="relative w-full h-full drop-shadow-2xl">
        <defs>
          <radialGradient id="esth-refined-orb" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stopColor={EMBER} />
            <stop offset="45%" stopColor={CORAL} />
            <stop offset="100%" stopColor="#8C4B3B" />
          </radialGradient>
          <radialGradient id="esth-refined-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={EMBER} stopOpacity="0.9" />
            <stop offset="100%" stopColor={EMBER} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="esth-refined-highlight" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="82" fill="url(#esth-refined-core)" />
        <circle cx="100" cy="100" r="68" fill="url(#esth-refined-orb)" />
        {/* a few faint static texture flecks — hints at the surface without any motion */}
        <g opacity="0.16" fill={TAUPE}>
          <circle cx="76" cy="118" r="3.2" />
          <circle cx="128" cy="96" r="2.2" />
          <circle cx="108" cy="140" r="1.8" />
          <circle cx="64" cy="88" r="1.6" />
        </g>
        <ellipse cx="76" cy="70" rx="20" ry="26" fill="url(#esth-refined-highlight)" opacity="0.7" />
      </svg>
      {/* pedestal glow */}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-[50%]"
        style={{ bottom: '-4%', width: '58%', height: '10%', background: `radial-gradient(ellipse, ${CORAL}30, transparent 72%)`, filter: 'blur(6px)' }}
      />
      <style>{`
        @keyframes esth-refined-breathe {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="esth-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// ─── Hero copy (rendered as the copy half of SplitScreen) ───────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CHAMPAGNE }}>
      <p style={{ fontFamily: SANS, color: CHAMPAGNE }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${CHAMPAGNE}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: CORAL }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <SplitScreen
      palette={palette}
      visual={
        <div className="relative w-full h-full flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(135deg, ${TAUPE} 0%, ${TAUPE} 30%, #241a15 55%, #201810 75%, ${TAUPE} 100%)` }}
          />
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${CORAL}22, transparent 60%), radial-gradient(ellipse 60% 50% at 75% 75%, ${CHAMPAGNE}18, transparent 60%)` }}
          />
          <div className="relative z-10">
            <RadianceOrbPortrait />
          </div>
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: TAUPE, color: CHAMPAGNE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${TAUPE}cc`, borderColor: `${CHAMPAGNE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CHAMPAGNE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CORAL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Trust strip — TR2 BadgeRow */}
      <FadeUp>
        <TrustBadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      {/* Services — S3 BentoGrid */}
      <FadeUp>
        <BentoGrid
          id="services"
          items={data.services}
          icons={SERVICE_ICONS}
          palette={palette}
          title="Our Treatments"
          subtitle={`Personalized skincare for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </FadeUp>

      {/* Process — P3 StepWheel */}
      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="Your Treatment Journey" />
      </FadeUp>

      {/* Testimonials — T4 SplitFeatured */}
      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Skincare Questions" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Reveal Your Radiance."
        subline={`Licensed estheticians, customized treatment plans, and medical-grade product lines — serving ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CHAMPAGNE}66`, borderTop: `1px solid ${CHAMPAGNE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
