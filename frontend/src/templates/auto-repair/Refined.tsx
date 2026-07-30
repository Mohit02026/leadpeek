import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Wrench, Gauge, Battery, Car, Settings } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#0F1115'
const CHARCOAL_DEEP = '#08090B'
const METAL = '#2A2E35'
const METAL_LIGHT = '#3D424C'
const RED = '#DC2626'
const STEEL = '#94A3B8'
const TEXT = '#F1F5F9'
const TEXT_MUTED = 'rgba(241,245,249,0.7)'

const palette: SectionPalette = {
  accent: RED,
  accent2: STEEL,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(241,245,249,0.04)',
  surfaceBorder: 'rgba(241,245,249,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years in Business', target: 19, suffix: '+' },
  { label: 'Vehicles Serviced', target: 32000, suffix: '+' },
  { label: 'ASE-Certified Techs', target: 9 },
  { label: '5-Star Reviews', target: 780, suffix: '+' },
]

const serviceIcons = [Wrench, Gauge, Battery, Car, Settings]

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

// ─── Hero — the engine already fully assembled: block, cylinder head, oil
// pan, pulley, piston and 4 bolts all resting in their final slots. No flying
// -parts mechanic at all, no looping story beats — just one gentle ambient
// red-glow pulse behind a calm, static illustration. Same shapes/positions as
// the other two tiers, just rendered already locked together. ─────────────

function EngineGlyph() {
  return (
    <svg viewBox="0 0 500 460" className="w-64 md:w-80 h-auto mx-auto" aria-hidden="true">
      {/* work-bench shadow */}
      <ellipse cx={250} cy={400} rx={175} ry={22} fill={CHARCOAL_DEEP} opacity={0.7} />

      {/* oil pan */}
      <rect x={195} y={352} width={110} height={14} rx={2} fill={METAL} />
      <rect x={210} y={366} width={80} height={34} rx={3} fill={METAL} opacity={0.85} />

      {/* engine block */}
      <rect x={185} y={245} width={130} height={110} rx={6} fill={METAL_LIGHT} />
      <rect x={185} y={245} width={130} height={110} rx={6} fill="none" stroke={STEEL} strokeOpacity={0.35} strokeWidth={1.5} />

      {/* cylinder head + valve-cover bolts */}
      <rect x={197} y={198} width={106} height={50} rx={5} fill={METAL} />
      {[[210, 198], [235, 198], [265, 198], [290, 198]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={4.5} fill={STEEL} />
      ))}

      {/* pulley */}
      <circle cx={196} cy={300} r={26} fill="none" stroke={STEEL} strokeWidth={7} />
      <circle cx={196} cy={300} r={7} fill={METAL} />

      {/* piston */}
      <rect x={236} y={148} width={28} height={50} rx={4} fill={STEEL} />
      <ellipse cx={250} cy={148} rx={16} ry={9} fill={STEEL} />

      {/* 4 head bolts */}
      {[[297, 200], [203, 200], [297, 245], [203, 245]].map(([x, y], i) => (
        <polygon
          key={i}
          points={`${x},${y - 6} ${x + 5.2},${y - 3} ${x + 5.2},${y + 3} ${x},${y + 6} ${x - 5.2},${y + 3} ${x - 5.2},${y - 3}`}
          fill={STEEL}
        />
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[55vh] flex items-center justify-center">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 55%, ${CHARCOAL} 100%)` }} />
      {/* single subtle breathing glow — the settled-assembly red highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 560,
          left: '50%',
          top: '48%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${RED}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'ar-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes ar-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="ar-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10">
        <EngineGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${RED}40`, background: 'rgba(220,38,38,0.1)', color: STEEL }}
      >
        <Wrench size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: RED }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
      <p style={{ color: TEXT_MUTED, fontFamily: SANS }} className="mt-6 text-xs uppercase tracking-wider">
        ASE-Certified Technicians · Honest, Upfront Pricing · Free Diagnostic Check
      </p>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(15,17,21,0.85)', borderColor: 'rgba(241,245,249,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The engine sits already assembled — calm and
          near-static, no flying-parts mechanic, no scroll tie-in. */}
      <SplitScreen palette={palette} visualSide="right" minHeight="85vh" visual={<RefinedHeroVisual />} copy={<HeroCopy data={data} />} />

      <FadeUp>
        <CounterStrip stats={trustStats} palette={palette} />
      </FadeUp>

      <FadeUp>
        <BentoGrid
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Our Services"
          subtitle={`ASE-certified auto repair for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      <FadeUp>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="How We Get You Back on the Road" />
      </FadeUp>

      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Drivers Say" />
      </FadeUp>

      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <SplitDecorative
        palette={palette}
        headline="Ready for Honest, Reliable Repairs?"
        subline={`Serving ${data.city}, ${data.state} — free diagnostic, same-day service available`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(241,245,249,0.4)', borderTop: '1px solid rgba(241,245,249,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
