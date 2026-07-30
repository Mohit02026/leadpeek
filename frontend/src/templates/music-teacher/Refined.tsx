import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Phone, GraduationCap, Users, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const WALNUT = '#1D1712'
const WALNUT_DEEP = '#120D09'
const GOLD = '#D9A94E'
const TEAL = '#5CA8A0'
const TEXT = '#F3EBDD'
const TEXT_MUTED = 'rgba(243,235,221,0.72)'

const palette: SectionPalette = {
  accent: GOLD,
  accent2: TEAL,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: WALNUT,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified & Degreed Instructors', icon: GraduationCap },
  { label: 'All Instruments, All Ages', icon: Users },
  { label: 'Recital Opportunities Year-Round', icon: CalendarClock },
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
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true)
          obs.disconnect()
        }
      },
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

// ─── "The Harmony" (Refined, calm-static tier) — seven strings, each its own
// length/amplitude, already resting in ONE shared, synchronized frequency and
// phase (the "tuned" payoff state, permanently) — no morph, no per-frame
// motion on the strings themselves; only a single slow ambient glow breathes
// behind them, gated purely by CSS so there is zero always-on JS animation
// loop. "Top design quality, few transitions" — the calmest of the three
// tiers. Same anchor layout as the other two tiers (dropping the Cinematic
// file's z depth jitter, which has no SVG analog), with the perpendicular
// math re-derived fresh for this Y-DOWN SVG space (world x-right/y-up,
// flipped to screen space only once, inside `worldToSvg`, by SUBTRACTING the
// scaled world-y). ───────────────────────────────────────────────────────

const STRING_COUNT = 7
const STRING_SEGMENTS = 40

const VIEW_W = 640
const VIEW_H = 480
const CENTER_X = 320
const CENTER_Y = 240
const SCALE = 92

const ANCHOR_A: Array<[number, number]> = [
  [2.75, 1.62],
  [2.7, 1.32],
  [2.8, 1.02],
  [2.65, 0.74],
  [2.78, 0.46],
  [2.62, 0.2],
  [2.72, -0.06],
]
const ANCHOR_B: Array<[number, number]> = [
  [-2.9, -2.05],
  [-2.75, -1.35],
  [-2.95, -0.68],
  [-2.7, 0.02],
  [-2.9, 0.72],
  [-2.7, 1.4],
  [-2.85, 2.1],
]

// Own natural amplitude per string — never identical, even once synchronized.
const AMP_BASE = [0.24, 0.35, 0.17, 0.41, 0.26, 0.31, 0.2]

// Shared, synchronized frequency + phase — identical for every string, which
// is exactly what reads as "already in tune."
const SYNC_FREQ = 2.35
const SYNC_PHASE = 0
const SNAPSHOT_T = 1.4

function worldToSvg(x: number, y: number) {
  // World: x right, y UP. SVG: y grows DOWNWARD — inverted once, here.
  return { sx: CENTER_X + x * SCALE, sy: CENTER_Y - y * SCALE }
}

function buildSyncedStringPath(anchorA: [number, number], anchorB: [number, number], ampBase: number) {
  const [ax, ay] = anchorA
  const [bx, by] = anchorB
  const dirX = bx - ax
  const dirY = by - ay
  const len = Math.hypot(dirX, dirY) || 1
  const ndx = dirX / len
  const ndy = dirY / len
  const px = -ndy
  const py = ndx

  let d = ''
  for (let i = 0; i < STRING_SEGMENTS; i++) {
    const u = i / (STRING_SEGMENTS - 1)
    const envelope = Math.sin(Math.PI * u)
    const w = Math.sin(SNAPSHOT_T * SYNC_FREQ + SYNC_PHASE)
    const disp = ampBase * envelope * 1.5 * w
    const wx = ax + dirX * u + px * disp
    const wy = ay + dirY * u + py * disp
    const { sx, sy } = worldToSvg(wx, wy)
    d += `${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)},${sy.toFixed(2)} `
  }
  return d.trim()
}

const anchorPoints2D = [...ANCHOR_A, ...ANCHOR_B].map(([x, y]) => worldToSvg(x, y))

function ResolvedHarmonyGlyph() {
  const paths = useMemo(
    () => Array.from({ length: STRING_COUNT }, (_, i) => buildSyncedStringPath(ANCHOR_A[i], ANCHOR_B[i], AMP_BASE[i])),
    []
  )

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="absolute inset-0 w-full h-full" aria-hidden="true">
      <defs>
        <filter id="mtHarmonyGlowRefined" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {anchorPoints2D.map((p, i) => (
        <circle key={i} cx={p.sx} cy={p.sy} r={3} fill={GOLD} opacity={0.45} />
      ))}

      {paths.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={GOLD} strokeWidth={3.2} strokeLinecap="round" filter="url(#mtHarmonyGlowRefined)" />
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[70vh]">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(160deg, ${WALNUT_DEEP} 0%, ${WALNUT} 55%, ${WALNUT} 100%)` }}
      />
      {/* single subtle breathing glow — the strings are already in tune */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 460,
          left: '68%',
          top: '40%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse, ${TEAL}22, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'mt-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes mt-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="mt-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <ResolvedHarmonyGlyph />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${GOLD}40`, background: 'rgba(217,169,78,0.12)', color: GOLD }}
      >
        <GraduationCap size={13} />
        Certified, Degreed Instructors
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ background: GOLD }}
          className="inline-flex items-center justify-center gap-2 text-[#1D1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ color: 'rgba(243,235,221,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Users size={13} color={TEAL} /> All Instruments, All Ages</span>
        <span className="inline-flex items-center gap-1.5"><CalendarClock size={13} color={TEAL} /> Recital Opportunities</span>
      </div>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: WALNUT, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${WALNUT}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GOLD, color: WALNUT }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored. Seven strings already resting in one
          shared, synchronized frequency and phase — no morph, no scroll
          mechanic, just one gentle ambient glow breathing behind them. */}
      <div id="music-teacher-refined-hero">
        <AsymmetricAnchored palette={palette} anchor="bottom-left" copy={<HeroCopy data={data} />} visual={<RefinedHeroVisual />} />
      </div>

      <FadeUp>
        <BadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      <FadeUp>
        <NumberedEditorial
          id="services"
          items={data.services}
          palette={palette}
          title="Lessons & Programs"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </FadeUp>

      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Families Choose ${data.business_name}`} />
      </FadeUp>

      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="Getting Started" />
      </FadeUp>

      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Students & Parents Say" />
      </FadeUp>

      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <CenteredBand
        headline="Find Your Sound."
        subline={`Certified, degreed instructors teaching all instruments and all ages — with recital opportunities in ${data.city}, ${data.state}.`}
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
