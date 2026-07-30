import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Gauge, CircleDot, RotateCw, ShieldCheck, Wrench, Sun, CloudRain, Snowflake } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#141619'
const CHARCOAL_DEEP = '#0A0B0D'
const RACING_RED = '#C81D30'
const WARNING_YELLOW = '#F2B705'
const STEEL = '#9AA1AC'
const TEXT = '#EDEFF2'
const TEXT_MUTED = 'rgba(237,239,242,0.7)'

const palette: SectionPalette = {
  accent: RACING_RED,
  accent2: WARNING_YELLOW,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(237,239,242,0.04)',
  surfaceBorder: 'rgba(237,239,242,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years in Business', target: 16, suffix: '+' },
  { label: 'Tires Installed', target: 52000, suffix: '+' },
  { label: 'Major Brands Stocked', target: 14, suffix: '+' },
  { label: '5-Star Reviews', target: 640, suffix: '+' },
]

const serviceIcons = [CircleDot, Gauge, RotateCw, ShieldCheck, Wrench]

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

// ─── Hero — calm, already-gripping tire on dry pavement, no rotation, no
// condition cycling. Per tier convention: Refined shows the resolved
// end-state of the concept (confident grip, already dialed in) rather than
// re-telling the dry→wet→snow transition like the other two tiers. Only one
// slow ambient glow breathes under the contact patch; everything else,
// including the tread and rim, is static. Tread ticks and rim spokes are
// still placed at evenly-spaced angles, since that's the mechanically
// correct layout for a manufactured pattern — nothing here needed the kind
// of per-instance variation the transient droplets/flakes in the other two
// tiers require.

const CX = 230
const CY = 160
const R_TIRE = 92
const R_TREAD = R_TIRE * 0.86
const R_RIM = R_TIRE * 0.5
const TREAD_COUNT = 22
const SPOKE_COUNT = 6
const ROAD_Y = CY + R_TIRE + 6

function buildTreadTicks() {
  return Array.from({ length: TREAD_COUNT }, (_, i) => {
    const theta = (i / TREAD_COUNT) * Math.PI * 2
    return { x: CX + Math.cos(theta) * R_TREAD, y: CY + Math.sin(theta) * R_TREAD, rot: (theta * 180) / Math.PI + 90 }
  })
}
const TREAD_TICKS = buildTreadTicks()

function buildSpokes() {
  return Array.from({ length: SPOKE_COUNT }, (_, i) => (i / SPOKE_COUNT) * 360)
}
const SPOKE_ANGLES = buildSpokes()

function GripIllustration() {
  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A tire resting confidently on dry pavement with its contact patch glowing steadily">
      <defs>
        <radialGradient id="tire-rubber-refined" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#1c1e22" />
          <stop offset="100%" stopColor={CHARCOAL_DEEP} />
        </radialGradient>
      </defs>

      <rect x={20} y={ROAD_Y} width={420} height={40} fill="#2b2b2e" />
      <ellipse cx={CX} cy={ROAD_Y} rx={30} ry={7} fill={WARNING_YELLOW} opacity={0.6} />

      <circle cx={CX} cy={CY} r={R_TIRE} fill="url(#tire-rubber-refined)" stroke="#050506" strokeWidth={3} />
      {TREAD_TICKS.map((t, i) => (
        <rect
          key={i}
          x={t.x - 6} y={t.y - 3.2} width={12} height={6.4} rx={1.4}
          fill="#101113"
          transform={`rotate(${t.rot} ${t.x} ${t.y})`}
        />
      ))}
      <circle cx={CX} cy={CY} r={R_RIM} fill={RACING_RED} stroke="#5c1414" strokeWidth={1.5} />
      <circle cx={CX} cy={CY} r={R_RIM * 0.24} fill={STEEL} />
      {SPOKE_ANGLES.map((deg, i) => (
        <rect
          key={i}
          x={CX - R_RIM * 0.82} y={CY - 4} width={R_RIM * 1.64} height={8} rx={3}
          fill={STEEL}
          transform={`rotate(${deg} ${CX} ${CY})`}
        />
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(135deg, ${CHARCOAL} 0%, ${CHARCOAL} 30%, #1d1315 55%, #241618 75%, ${CHARCOAL} 100%)` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${RACING_RED}1a, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 78%, ${WARNING_YELLOW}14, transparent 60%)` }}
      />
      {/* single subtle breathing glow, gated under the contact patch */}
      <div
        className="absolute rounded-full"
        style={{
          width: 460,
          height: 460,
          left: '52%',
          top: '66%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${WARNING_YELLOW}1c, transparent 70%)`,
          filter: 'blur(50px)',
          animation: 'tireshop-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-95">
          <GripIllustration />
        </div>
      </div>
      <style>{`
        @keyframes tireshop-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.07); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="tireshop-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// Calm, static "all-condition" badge row — signals the dry/wet/snow story
// without animating the transition itself.
function ConditionChips() {
  const chips = [
    { icon: Sun, label: 'Dry' },
    { icon: CloudRain, label: 'Wet' },
    { icon: Snowflake, label: 'Snow' },
  ]
  return (
    <div className="flex gap-3 mb-8">
      {chips.map(({ icon: Icon, label }) => (
        <div
          key={label}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border"
          style={{ borderColor: 'rgba(237,239,242,0.14)', background: 'rgba(237,239,242,0.04)', color: TEXT_MUTED, fontFamily: SANS }}
        >
          <Icon size={12} color={WARNING_YELLOW} />
          {label}
        </div>
      ))}
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <p style={{ fontFamily: SANS, color: TEXT }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-80">
        {data.tagline}
      </p>
      <ConditionChips />
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: RACING_RED }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
      <p style={{ color: TEXT_MUTED, fontFamily: SANS }} className="mt-6 text-xs uppercase tracking-wider">
        Major Tire Brands · Free Alignment Check · Road-Hazard Warranty
      </p>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <SplitScreen
      palette={palette}
      visualSide="right"
      visual={<RefinedHeroVisual />}
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(20,22,25,0.85)', borderColor: 'rgba(237,239,242,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RACING_RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Trust — TR1 CounterStrip */}
      <FadeUp>
        <CounterStrip stats={trustStats} palette={palette} />
      </FadeUp>

      {/* Services — S3 BentoGrid */}
      <FadeUp>
        <BentoGrid
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Tires, Alignment & Wheel Care"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Get You Rolling" />
      </FadeUp>

      {/* Testimonials — T4 SplitFeatured */}
      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Drivers Say" />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Tire & Alignment Questions" />
      </FadeUp>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Grip You Can Trust, Year-Round."
        subline={`Major tire brands, free alignment checks, and road-hazard warranty coverage for ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(237,239,242,0.4)', borderTop: '1px solid rgba(237,239,242,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
