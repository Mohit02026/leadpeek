import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, BadgeCheck, Activity, HeartPulse, Bone, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0C1A2E'
const NAVY_DEEP = '#080F1C'
const CALM = '#06B6D4'
const SILVER = '#E8EAED'

const palette: SectionPalette = {
  accent: CALM,
  accent2: '#F97316',
  text: SILVER,
  textMuted: 'rgba(232,236,239,0.75)',
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Bone, Activity, HeartPulse, ShieldCheck, Sparkles, BadgeCheck]

const TRUST_STATS = [
  { label: 'Years in Practice', target: 16, suffix: '+' },
  { label: 'Patients Treated', target: 8400, suffix: '+' },
  { label: '5-Star Reviews', target: 720, suffix: '+' },
  { label: 'Insurance Plans Accepted', target: 30, suffix: '+' },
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

// ─── Hero — calm, already-aligned spine silhouette with one breathing glow ──

const VERTEBRA_COUNT = 9

function AlignedSpineGlyph() {
  const centerX = 60
  const top = 20
  const bottom = 220
  return (
    <svg viewBox="0 0 120 240" className="w-24 md:w-28 h-auto" aria-hidden="true">
      <line x1={centerX} y1={top} x2={centerX} y2={bottom} stroke={SILVER} strokeOpacity={0.14} strokeWidth={1.5} strokeDasharray="2 7" />
      {Array.from({ length: VERTEBRA_COUNT }).map((_, i) => {
        // t=0 is the top of the glyph (cervical — smallest in real anatomy),
        // t=1 is the bottom (lumbar — largest) — tapering size is what reads
        // as an actual spine rather than a column of identical pills.
        const t = i / (VERTEBRA_COUNT - 1)
        const y = top + t * (bottom - top)
        const rx = 11 + t * 8
        const ry = rx * 0.5
        return (
          <g key={i}>
            <ellipse cx={centerX} cy={y} rx={rx} ry={ry} fill={SILVER} opacity={0.9} />
            <circle cx={centerX} cy={y} r={ry * 0.4} fill={CALM} opacity={0.75} style={{ filter: `drop-shadow(0 0 4px ${CALM})` }} />
          </g>
        )
      })}
    </svg>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${CALM}40`, background: 'rgba(6,182,212,0.08)', color: CALM }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Board-Certified Chiropractic Care
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: SILVER }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: 'rgba(232,236,239,0.7)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: CALM, color: NAVY }}
        className="inline-flex items-center justify-center gap-2 font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <AsymmetricAnchored
      palette={palette}
      anchor="bottom-left"
      minHeight="90vh"
      visual={
        <div className="relative w-full h-full flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(160deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY} 100%)` }}
          />
          {/* single subtle breathing glow — calm, resolved tension */}
          <div
            className="absolute rounded-full"
            style={{
              width: 620,
              height: 620,
              left: '50%',
              top: '36%',
              transform: 'translate(-50%, -50%)',
              background: `radial-gradient(circle, ${CALM}22, transparent 70%)`,
              filter: 'blur(60px)',
              animation: 'refined-breathe 6s ease-in-out infinite',
            }}
          />
          <style>{`
            @keyframes refined-breathe {
              0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
              50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.08); }
            }
            @media (prefers-reduced-motion: reduce) {
              [style*="refined-breathe"] { animation: none !important; }
            }
          `}</style>
          <div className="relative z-10">
            <AlignedSpineGlyph />
          </div>
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(12,26,46,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CALM, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Trust strip — TR1 CounterStrip */}
      <FadeUp>
        <CounterStrip stats={TRUST_STATS} palette={palette} />
      </FadeUp>

      {/* Services — S1 GridCards */}
      <FadeUp>
        <GridCards
          id="services"
          items={data.services}
          palette={palette}
          icons={SERVICE_ICONS}
          title="Our Treatments"
          subtitle={`Chiropractic care for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B1 Checklist */}
      <FadeUp>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      {/* Process — P1 VerticalNumbered */}
      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={palette} title="How It Works" />
      </FadeUp>

      {/* Testimonials — T4 SplitFeatured */}
      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Patients Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA — C3 BoldTypography */}
      <BoldTypography
        headline="Ready to Feel Aligned Again?"
        subline={`Serving ${data.city}, ${data.state} — most insurance plans accepted`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(232,236,239,0.4)', borderTop: '1px solid rgba(232,236,239,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
