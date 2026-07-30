import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Phone, Salad, Users, Wine } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const ESPRESSO = '#1E1712'
const ESPRESSO_DEEP = '#120D09'
const SAFFRON = '#E0A030'
const SAGE = '#8FAE7D'
const TEXT = '#F6EFE4'
const TEXT_MUTED = 'rgba(246,239,228,0.72)'

const palette: SectionPalette = {
  accent: SAFFRON,
  accent2: SAGE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: ESPRESSO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Custom Menus & Dietary Accommodations', icon: Salad },
  { label: 'Full-Service Event Staffing', icon: Users },
  { label: 'Complimentary Tastings Available', icon: Wine },
]

// ─── Fade-up-on-scroll wrapper (respects prefers-reduced-motion) ────────────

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

// ─── "The Spread" (resolved) — every lid already lifted, slid, and tilted to
// rest beside its dish; glow, steam, and garnish already fully in place. No
// lift, no cascade, no lock-in — just the calm, already-plated state, plus
// one gentle ambient breathing glow behind the row. Same underlying cloche
// concept as Cinematic/Dynamic, told with zero motion beyond that single
// halo — the "top design quality, few transitions" tier. Canvas/SVG logical
// space here is Y-DOWN, matching the Dynamic tier's own re-derived
// coordinate space (both independently authored in canvas/SVG units, never
// ported from the Cinematic Y-up Three.js file). ────────────────────────────

const VIEW_W = 560
const VIEW_H = 340
const TABLE_Y = 258

interface DomeLayout2D {
  cx: number
  rx: number
  ry: number
}

const DOME_LAYOUT_2D: DomeLayout2D[] = [
  { cx: 52, rx: 34, ry: 42 },
  { cx: 146, rx: 46, ry: 58 },
  { cx: 234, rx: 38, ry: 46 },
  { cx: 332, rx: 50, ry: 64 },
  { cx: 430, rx: 36, ry: 44 },
  { cx: 512, rx: 42, ry: 52 },
]

interface ResolvedDome {
  cx: number
  rx: number
  ry: number
  knobR: number
  liftedX: number
  liftedY: number
  tiltDeg: number
  archD: string
  glowId: string
  sphereOffset: [number, number]
  ringOffset: [number, number]
  coneAngle: number
  sphereR: number
  ringR: number
  coneSize: number
  sphereColor: string
  ringColor: string
  coneColor: string
  steamX: number
  steamHeight: number
}

/** Traces the same upper-half-ellipse arch as the Dynamic tier's Canvas2D
 * drawing, sampled as explicit line segments (never an SVG arc-flag guess) so
 * the shape is provably identical regardless of coordinate convention. */
function buildDomeArchPath(rx: number, ry: number): string {
  const segments = 16
  let d = `M ${(-rx).toFixed(2)},0 `
  for (let i = 1; i <= segments; i++) {
    const t = i / segments
    const angle = Math.PI + t * Math.PI
    const x = rx * Math.cos(angle)
    const y = ry * Math.sin(angle)
    d += `L ${x.toFixed(2)},${y.toFixed(2)} `
  }
  d += `L ${rx.toFixed(2)},0 Z`
  return d
}

function buildResolvedDomes(): ResolvedDome[] {
  return DOME_LAYOUT_2D.map((layout, i) => {
    const rx = layout.rx * (0.94 + Math.random() * 0.12)
    const ry = layout.ry * (0.94 + Math.random() * 0.12)
    const knobR = layout.rx * (0.18 + Math.random() * 0.06)
    const dir = layout.cx < VIEW_W / 2 ? -1 : 1
    const liftPx = ry * (1.5 + Math.random() * 0.6)
    const slidePx = dir * (22 + Math.random() * 16)
    const tiltDeg = dir * (48 + Math.random() * 22)
    const useSaffronFirst = Math.random() < 0.5
    const gOffR = rx * 0.42
    const a0 = Math.random() * Math.PI * 2
    const a1 = a0 + Math.PI * (0.6 + Math.random() * 0.5)
    return {
      cx: layout.cx,
      rx,
      ry,
      knobR,
      liftedX: layout.cx + slidePx,
      liftedY: TABLE_Y - liftPx,
      tiltDeg,
      archD: buildDomeArchPath(rx, ry),
      glowId: `spread-refined-glow-${i}`,
      sphereOffset: [Math.cos(a0) * gOffR, Math.sin(a0) * gOffR * 0.5],
      ringOffset: [Math.cos(a1) * gOffR * 0.9, Math.sin(a1) * gOffR * 0.45],
      coneAngle: a0 - Math.PI * (0.7 + Math.random() * 0.4),
      sphereR: rx * (0.14 + Math.random() * 0.05),
      ringR: rx * (0.22 + Math.random() * 0.05),
      coneSize: rx * (0.16 + Math.random() * 0.06),
      sphereColor: useSaffronFirst ? SAFFRON : SAGE,
      ringColor: useSaffronFirst ? SAGE : SAFFRON,
      coneColor: useSaffronFirst ? SAFFRON : SAGE,
      steamX: layout.cx + (Math.random() - 0.5) * 10,
      steamHeight: 50 + Math.random() * 26,
    }
  })
}

function SpreadIllustration() {
  const domes = useMemo(buildResolvedDomes, [])
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="A row of lifted cloche lids revealing warm glowing dishes with garnish, on a serving table">
      <defs>
        <radialGradient id="spread-refined-ambient" cx="50%" cy="65%" r="65%">
          <stop offset="0%" stopColor={SAFFRON} stopOpacity="0.16" />
          <stop offset="100%" stopColor={SAFFRON} stopOpacity="0" />
        </radialGradient>
        {domes.map((d) => (
          <radialGradient key={d.glowId} id={d.glowId} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor={SAFFRON} stopOpacity="0.55" />
            <stop offset="100%" stopColor={SAFFRON} stopOpacity="0" />
          </radialGradient>
        ))}
        <linearGradient id="spread-refined-steam" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={TEXT} stopOpacity="0" />
          <stop offset="55%" stopColor={TEXT} stopOpacity="0.22" />
          <stop offset="100%" stopColor={TEXT} stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="url(#spread-refined-ambient)" />
      <rect x={0} y={TABLE_Y} width={VIEW_W} height={10} fill="#2A2019" />

      {domes.map((d, i) => (
        <g key={i}>
          {/* warm glow, fully revealed */}
          <ellipse cx={d.cx} cy={TABLE_Y} rx={d.rx * 1.15} ry={d.rx * 0.42} fill={`url(#${d.glowId})`} />

          {/* soft static steam wisp — no motion, just a fixed vertical gradient hint */}
          <rect x={d.steamX - 3} y={TABLE_Y - d.steamHeight} width={6} height={d.steamHeight} fill="url(#spread-refined-steam)" />

          {/* garnish accents, already in place */}
          <circle cx={d.cx + d.sphereOffset[0]} cy={TABLE_Y + d.sphereOffset[1] - 6} r={d.sphereR} fill={d.sphereColor} opacity={0.95} />
          <ellipse
            cx={d.cx + d.ringOffset[0]}
            cy={TABLE_Y + d.ringOffset[1] - 4}
            rx={d.ringR}
            ry={d.ringR * 0.4}
            fill="none"
            stroke={d.ringColor}
            strokeWidth={2}
            opacity={0.9}
          />
          <polygon
            points={`${d.cx + Math.cos(d.coneAngle) * d.rx * 0.4},${TABLE_Y + Math.sin(d.coneAngle) * d.rx * 0.2 - d.coneSize - 7} ${
              d.cx + Math.cos(d.coneAngle) * d.rx * 0.4 - d.coneSize * 0.55
            },${TABLE_Y + Math.sin(d.coneAngle) * d.rx * 0.2 + d.coneSize * 0.4 - 7} ${
              d.cx + Math.cos(d.coneAngle) * d.rx * 0.4 + d.coneSize * 0.55
            },${TABLE_Y + Math.sin(d.coneAngle) * d.rx * 0.2 + d.coneSize * 0.4 - 7}`}
            fill={d.coneColor}
            opacity={0.95}
          />

          {/* the lid, already lifted, slid, and tilted to rest beside the plate */}
          <g transform={`translate(${d.liftedX} ${d.liftedY}) rotate(${d.tiltDeg})`}>
            <path d={d.archD} fill="#4A3520" stroke={`${SAFFRON}55`} strokeWidth={1} />
            <circle cx={0} cy={-d.ry - d.knobR * 0.6} r={d.knobR} fill="#4A3520" />
          </g>
        </g>
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${ESPRESSO_DEEP} 0%, ${ESPRESSO} 55%, ${ESPRESSO} 100%)` }} />
      {/* single subtle breathing glow behind the row — the "steady,
          already plated" ambient highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 480,
          height: 320,
          left: '50%',
          top: '58%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse, ${SAFFRON}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'spread-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes spread-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="spread-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10 w-full max-w-xl">
        <SpreadIllustration />
      </div>
    </div>
  )
}

// ─── Hero copy — left/center-neutral for SplitScreen ────────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${SAFFRON}40`, background: 'rgba(224,160,48,0.1)', color: SAFFRON }}
      >
        <Wine size={13} />
        Custom Menus · Tastings Available
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: SAFFRON }}
        className="inline-flex items-center justify-center gap-2 text-[#1E1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: ESPRESSO, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${ESPRESSO}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SAFFRON, color: ESPRESSO }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. Every lid already lifted, slid, and tilted to
          rest beside its dish, glow/steam/garnish already fully in place —
          no lift, no cascade, one calm ambient glow. */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<RefinedHeroVisual />} />

      <FadeUp>
        <BadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      <FadeUp>
        <NumberedEditorial
          id="services"
          items={data.services}
          palette={palette}
          title="What We Cater"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </FadeUp>

      <FadeUp>
        <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </FadeUp>

      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={palette} title="Booking Your Event" />
      </FadeUp>

      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Hosts Are Saying" />
      </FadeUp>

      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <CenteredBand
        headline="Let's Plan Your Menu"
        subline={`Custom menus and full-service staffing for ${data.city}, ${data.state} — tastings available.`}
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
