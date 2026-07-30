import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, Star, BadgeCheck, Leaf, Clock, Bug } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import type { SectionPalette } from '../shared/sections/types'
import FramedObject from '../shared/hero/FramedObject'
import BentoGrid from '../shared/sections/services/BentoGrid'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import TestimonialGridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const OFFWHITE = '#F7F7F5'
const SHIELD = '#2FBF8F'
const INK = '#1A1A1A'
const ACCENT_TEXT = '#1a8f6b'

const palette: SectionPalette = {
  accent: ACCENT_TEXT,
  accent2: SHIELD,
  text: INK,
  textMuted: `${INK}99`,
  surface: `${INK}05`,
  surfaceBorder: `${INK}12`,
  pageBg: OFFWHITE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [ShieldCheck, Leaf, Bug, BadgeCheck, Clock]

const TRUST_BADGES: TrustBadgeDef[] = [
  { label: 'Licensed & Insured', icon: BadgeCheck },
  { label: '5,200+ Homes Protected', icon: ShieldCheck },
  { label: '640+ 5-Star Reviews', icon: Star },
  { label: '24-Hour Response', icon: Clock },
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

// ─── Hero visual — static breathing glow only (no house/pests/shield-dome
// geometry at all — Refined is deliberately zero pest imagery, even abstract) ─

function ShieldGlowVisual() {
  return (
    <div className="relative w-full h-full overflow-hidden" style={{ background: OFFWHITE }}>
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${SHIELD}33 0%, ${SHIELD}14 32%, transparent 62%)`,
        }}
      />
      {/* single subtle breathing glow — the protective ring */}
      <div
        className="absolute rounded-full"
        style={{
          width: '68%',
          aspectRatio: '1 / 1',
          left: '50%',
          top: '48%',
          transform: 'translate(-50%, -50%)',
          border: `1px solid ${SHIELD}40`,
          boxShadow: `0 0 60px 10px ${SHIELD}22`,
          animation: 'pest-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes pest-refined-breathe {
          0%, 100% { opacity: 0.55; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 1; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="pest-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// ─── Hero copy — left-aligned to sit beside the FramedObject visual ─────────

function RefinedHeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left" style={{ color: INK }}>
      <p style={{ fontFamily: SANS, color: ACCENT_TEXT }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${INK}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: SHIELD }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <FramedObject
      visual={<ShieldGlowVisual />}
      copy={<RefinedHeroCopy data={data} />}
      palette={palette}
      minHeight="90vh"
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: OFFWHITE, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${OFFWHITE}cc`, borderColor: `${INK}12` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SHIELD }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-105"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      <TrustBadgeRow badges={TRUST_BADGES} palette={palette} />

      <FadeUp>
        <BentoGrid
          items={data.services}
          palette={palette}
          icons={SERVICE_ICONS}
          title="Our Services"
          subtitle={`Pest control care for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      <FadeUp>
        <ComparisonTable
          items={data.benefits}
          palette={palette}
          businessName={data.business_name}
          title={`Why ${data.city} Trusts Us`}
        />
      </FadeUp>

      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="How It Works" />
      </FadeUp>

      <FadeUp>
        <TestimonialGridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />
      </FadeUp>

      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <CenteredBand
        headline="Ready for a Protected Home?"
        subline={`Serving ${data.city}, ${data.state} — free inspection, fast scheduling`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${INK}66`, borderTop: `1px solid ${INK}12` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
