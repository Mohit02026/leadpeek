import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, BadgeCheck, Gift, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SLATE = '#1B211D'
const SLATE_DEEP = '#0E120C'
const AMBER = '#C9A66B'
const MIST = '#EAEFE9'

const PALETTE: SectionPalette = {
  accent: AMBER,
  accent2: MIST,
  text: MIST,
  textMuted: 'rgba(234,239,233,0.65)',
  surface: 'rgba(234,239,233,0.03)',
  surfaceBorder: 'rgba(234,239,233,0.1)',
  pageBg: SLATE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const STONE_A = '#565F55'
const STONE_B = '#767F70'

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Massage & Esthetic Therapists', icon: BadgeCheck },
  { label: 'Spa Packages & Gift Cards', icon: Gift },
  { label: 'By Appointment Only', icon: CalendarClock },
]

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t)
  const g = Math.round(a[1] + (b[1] - a[1]) * t)
  const bl = Math.round(a[2] + (b[2] - a[2]) * t)
  return `rgb(${r},${g},${bl})`
}

const STONE_A_RGB = hexToRgb(STONE_A)
const STONE_B_RGB = hexToRgb(STONE_B)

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

// ─── Hero — the cairn already fully balanced: 5 individually-shaped stones at
// rest, no wobble, no settle sequence. Per tier convention (see Massage
// Therapist's Refined / Auto Body Shop's Refined), Refined shows the resolved
// end-state of the concept rather than re-telling the settle animation — only
// one slow ripple pulse breathes at the base; everything else is static.
// Stone outlines are hand-authored blob-through-jittered-points shapes (never
// a perfect circle/ellipse, never two stones sharing an outline), matching
// hard rule 2/3 even in this static tier. ───────────────────────────────────

interface StoneStatic {
  cx: number
  cy: number
  rx: number
  ry: number
  rot: number
  multipliers: number[]
  colorMix: number
}

// Hand-authored, deterministic — 5 stones, decreasing size bottom-to-top,
// each with its own radius pair, tilt and irregular outline. Y-DOWN viewBox:
// "up the stack" is a SMALLER cy, authored directly for this static SVG
// rather than derived from either animated tier's numbers.
const STONES: StoneStatic[] = [
  { cx: 132, cy: 280, rx: 66, ry: 36, rot: -4, multipliers: [1, 0.9, 1.08, 0.95, 1.12, 0.92, 1.04, 0.97, 1.06, 0.93], colorMix: 0.18 },
  { cx: 118, cy: 230, rx: 54, ry: 30, rot: 5, multipliers: [1.05, 0.92, 1, 1.1, 0.9, 1.06, 0.95, 1.02, 0.94, 1.08], colorMix: 0.4 },
  { cx: 142, cy: 188, rx: 43, ry: 25, rot: -6, multipliers: [0.95, 1.08, 0.9, 1.05, 0.96, 1.1, 0.92, 1, 1.06, 0.94], colorMix: 0.58 },
  { cx: 124, cy: 150, rx: 32, ry: 19, rot: 7, multipliers: [1.08, 0.93, 1.03, 0.9, 1.1, 0.95, 1, 1.06, 0.92, 1.04], colorMix: 0.74 },
  { cx: 134, cy: 120, rx: 20, ry: 13, rot: -5, multipliers: [1, 1.1, 0.9, 1.06, 0.94, 1.02, 0.96, 1.08, 0.9, 1.04], colorMix: 0.92 },
]

function buildBlobPath(cx: number, cy: number, rx: number, ry: number, rotDeg: number, multipliers: number[]): string {
  const rot = (rotDeg * Math.PI) / 180
  const n = multipliers.length
  const pts = multipliers.map((m, i) => {
    const angle = (i / n) * Math.PI * 2
    const lx = Math.cos(angle) * rx * m
    const ly = Math.sin(angle) * ry * m
    const x = cx + lx * Math.cos(rot) - ly * Math.sin(rot)
    const y = cy + lx * Math.sin(rot) + ly * Math.cos(rot)
    return [x, y] as const
  })
  const firstMid = [(pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2]
  let d = `M ${firstMid[0].toFixed(1)} ${firstMid[1].toFixed(1)} `
  for (let i = 0; i < n; i++) {
    const p0 = pts[i]
    const p1 = pts[(i + 1) % n]
    const midX = (p0[0] + p1[0]) / 2
    const midY = (p0[1] + p1[1]) / 2
    d += `Q ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)} `
  }
  return `${d}Z`
}

const STONE_PATHS = STONES.map((s) => buildBlobPath(s.cx, s.cy, s.rx, s.ry, s.rot, s.multipliers))

function RestedCairnIllustration() {
  return (
    <svg viewBox="0 0 260 320" className="w-full h-full" role="img" aria-label="Five balancing stones stacked at rest, a calm ripple at the base">
      <defs>
        <radialGradient id="spa-refined-glow" cx="46%" cy="42%" r="60%">
          <stop offset="0%" stopColor={AMBER} stopOpacity={0.16} />
          <stop offset="100%" stopColor={AMBER} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={260} height={320} fill="url(#spa-refined-glow)" />

      {/* ground */}
      <ellipse cx={128} cy={304} rx={92} ry={13} fill={SLATE_DEEP} opacity={0.6} />

      {/* one slow ripple pulse — the only motion in this tier */}
      <ellipse cx={128} cy={300} rx={60} ry={9} fill="none" stroke={MIST} strokeWidth={1.4} opacity={0.3} className="spa-refined-ripple" />

      {STONES.map((s, i) => (
        <path key={i} d={STONE_PATHS[i]} fill={lerpColor(STONE_A_RGB, STONE_B_RGB, s.colorMix)} stroke="rgba(8,10,7,0.35)" strokeWidth={1.3} />
      ))}

      <style>{`
        @keyframes spa-refined-ripple-pulse {
          0%, 100% { transform: scale(1); opacity: 0.3; }
          50% { transform: scale(1.3); opacity: 0.08; }
        }
        .spa-refined-ripple { animation: spa-refined-ripple-pulse 5.5s ease-in-out infinite; transform-origin: 128px 300px; transform-box: fill-box; }
        @media (prefers-reduced-motion: reduce) {
          .spa-refined-ripple { animation: none !important; }
        }
      `}</style>
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${SLATE_DEEP} 0%, ${SLATE} 55%, ${SLATE} 100%)` }} />
      {/* two soft, fully static mist blobs — deliberately no motion here */}
      <div
        className="absolute rounded-full"
        style={{ width: 340, height: 220, left: '8%', top: '18%', background: `radial-gradient(circle, ${MIST}14, transparent 70%)`, filter: 'blur(50px)' }}
      />
      <div
        className="absolute rounded-full"
        style={{ width: 260, height: 180, right: '4%', bottom: '10%', background: `radial-gradient(circle, ${MIST}0f, transparent 70%)`, filter: 'blur(46px)' }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-xs">
          <RestedCairnIllustration />
        </div>
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — alignment comes
// from the hero wrapper, not from this component.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: MIST }}>
      <p style={{ fontFamily: SANS, color: AMBER }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-90">
        {data.tagline || 'Find Your Balance'}
      </p>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={PALETTE} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: MIST }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: 'rgba(234,239,233,0.7)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: AMBER, color: SLATE }}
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
      anchor="bottom-left"
      palette={PALETTE}
      visual={<RefinedHeroVisual />}
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: SLATE, color: MIST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${SLATE}cc`, borderColor: `${MIST}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: MIST }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: SLATE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services — S2 AlternatingRows */}
      <FadeUp>
        <AlternatingRows
          id="services"
          items={data.services}
          palette={PALETTE}
          title="Spa Services"
          subtitle={`Personalized care for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B1 Checklist */}
      <FadeUp>
        <Checklist items={data.benefits} palette={PALETTE} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      {/* Process — P2 HorizontalTimeline */}
      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={PALETTE} title="Your Visit, Step by Step" />
      </FadeUp>

      {/* Testimonials — T1 GridCards */}
      <FadeUp>
        <GridCards items={data.testimonials} palette={PALETTE} title="What Our Guests Say" />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={PALETTE} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Find Your Balance?"
        subline={`Serving ${data.city}, ${data.state} — by appointment, gift cards available`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(234,239,233,0.4)', borderTop: '1px solid rgba(234,239,233,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
