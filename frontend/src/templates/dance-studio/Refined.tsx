import { useEffect, useRef, useState, useMemo, type ReactNode } from 'react'
import { Phone, GraduationCap, Music, Users, Trophy, Heart, Sparkles, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const PLUM = '#1A0F1C'
const PLUM_DEEP = '#120B14'
const CORAL = '#E88BA3'
const LAVENDER = '#B8A8D9'
const TEXT = '#F5ECEF'
const TEXT_MUTED = 'rgba(245,236,239,0.7)'

const palette: SectionPalette = {
  accent: CORAL,
  accent2: LAVENDER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: PLUM,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years Teaching Dance', target: 14, suffix: '+' },
  { label: 'Students Enrolled', target: 850, suffix: '+' },
  { label: '5-Star Reviews', target: 320, suffix: '+' },
  { label: 'Recitals Performed', target: 45, suffix: '+' },
]

const serviceIcons = [Music, Users, Trophy, Heart, Sparkles, CalendarClock]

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

// ─── Hero — the routine already resolved: 5 ribbons already settled into
// their final woven braid around a shared central vertical axis, rendered as
// a single calm static glyph plus one gentle ambient breathing glow. No
// shape-morph, no scroll mechanic, minimal transitions — matching this
// project's Refined-tier convention of "already-settled" hero art. Fresh
// coordinates authored for this smaller viewBox's own Y-down space (not
// scaled from the Dynamic tier's 440-viewBox numbers) — per the project rule
// on re-deriving formulas whenever they cross between coordinate systems.
// Phase/turns/weaveFreq are scale-invariant angular scalars and are safely
// reused as numbers; radii, cluster geometry, and the vertical climb mapping
// are freshly authored below for this viewBox. ─────────────────────────────

const VIEW = 240
const CENTER_X = 120
const TOP_Y = 46
const BOTTOM_Y = 194
const POINTS_PER_TRAIL = 9
const TURNS = 2.6

interface SettledTrailCfg {
  id: number
  color: string
  phase: number
  radiusBase: number
  weaveAmp: number
  weaveFreq: number
}

const TRAIL_CONFIGS: SettledTrailCfg[] = [
  { id: 0, color: CORAL, phase: 0, radiusBase: 24, weaveAmp: 4, weaveFreq: 2.6 },
  { id: 1, color: LAVENDER, phase: (2 * Math.PI) / 5 + 0.18, radiusBase: 21, weaveAmp: 5, weaveFreq: 3.0 },
  { id: 2, color: '#CB9AC4', phase: (4 * Math.PI) / 5 - 0.12, radiusBase: 28, weaveAmp: 4, weaveFreq: 3.4 },
  { id: 3, color: '#C97690', phase: (6 * Math.PI) / 5 + 0.25, radiusBase: 19, weaveAmp: 6, weaveFreq: 2.8 },
  { id: 4, color: '#A6AEE0', phase: (8 * Math.PI) / 5 - 0.2, radiusBase: 26, weaveAmp: 5, weaveFreq: 3.2 },
]

function braidedPoint(cfg: SettledTrailCfg, u: number): [number, number] {
  const angle = u * TURNS * Math.PI * 2 + cfg.phase
  const r = cfg.radiusBase + cfg.weaveAmp * Math.sin(cfg.weaveFreq * angle)
  const x = CENTER_X + r * Math.cos(angle)
  // Y-down mapping: u=0 -> BOTTOM_Y, u=1 -> TOP_Y, so the strand still reads
  // as climbing upward exactly like the WebGL tier's Y-up sense.
  const y = BOTTOM_Y + (TOP_Y - BOTTOM_Y) * u
  return [x, y]
}

function smoothOpenPath(points: [number, number][]): string {
  if (points.length < 2) return ''
  let d = `M ${points[0][0].toFixed(2)},${points[0][1].toFixed(2)} `
  for (let i = 1; i < points.length - 1; i++) {
    const midx = (points[i][0] + points[i + 1][0]) / 2
    const midy = (points[i][1] + points[i + 1][1]) / 2
    d += `Q ${points[i][0].toFixed(2)},${points[i][1].toFixed(2)} ${midx.toFixed(2)},${midy.toFixed(2)} `
  }
  const last = points[points.length - 1]
  d += `L ${last[0].toFixed(2)},${last[1].toFixed(2)}`
  return d
}

function SettledBraidGlyph() {
  const paths = useMemo(
    () =>
      TRAIL_CONFIGS.map((cfg) => {
        const points = Array.from({ length: POINTS_PER_TRAIL }, (_, j) => braidedPoint(cfg, j / (POINTS_PER_TRAIL - 1)))
        return { color: cfg.color, d: smoothOpenPath(points) }
      }),
    []
  )
  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="w-56 md:w-64 h-auto mx-auto mb-8" aria-hidden="true">
      <line x1={CENTER_X} y1={TOP_Y - 14} x2={CENTER_X} y2={BOTTOM_Y + 14} stroke={LAVENDER} strokeWidth={1} strokeOpacity={0.16} />
      {paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill="none"
          stroke={p.color}
          strokeWidth={3.5}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 6px ${p.color}88)` }}
        />
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[50vh] flex items-center justify-center">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(160deg, ${PLUM_DEEP} 0%, ${PLUM} 55%, ${PLUM} 100%)` }}
      />
      {/* single subtle breathing glow — the routine's tension is already resolved */}
      <div
        className="absolute rounded-full"
        style={{
          width: 520,
          height: 520,
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${CORAL}1e, transparent 70%)`,
          filter: 'blur(60px)',
          animation: 'dance-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes dance-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="dance-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10">
        <SettledBraidGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${CORAL}40`, background: 'rgba(232,139,163,0.1)', color: CORAL }}
      >
        <GraduationCap size={13} />
        Certified Instructors — All Ages &amp; Skill Levels
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: CORAL, color: PLUM }}
        className="inline-flex items-center justify-center gap-2 font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: PLUM, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${PLUM}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CORAL, color: PLUM }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. A calm, already-settled woven braid glyph sits
          in its own half, copy in the other. */}
      <SplitScreen
        palette={palette}
        minHeight="85vh"
        copy={<HeroCopy data={data} />}
        visual={<RefinedHeroVisual />}
      />

      {/* Trust strip — TR1 CounterStrip */}
      <FadeUp>
        <CounterStrip stats={trustStats} palette={palette} />
      </FadeUp>

      {/* Services — S2 AlternatingRows */}
      <FadeUp>
        <AlternatingRows
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Our Dance Programs"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Families Choose ${data.business_name}`} />
      </FadeUp>

      {/* Process — P1 VerticalNumbered */}
      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={palette} title="Getting Your Dancer Started" />
      </FadeUp>

      {/* Testimonials — T1 GridCards */}
      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Dance Families Say" />
      </FadeUp>

      {/* FAQ — F2 Accordion */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Join The Routine."
        subline={`Certified instructors, all ages and skill levels, recital and performance opportunities — serving ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${TEXT}66`, borderTop: `1px solid ${TEXT}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
