import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, Clock, HeartPulse, Activity, ClipboardCheck, Sparkles, BadgeCheck, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import BentoGrid from '../shared/sections/services/BentoGrid'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#131B24'
const NAVY_DEEP = '#0B1017'
const AMBER = '#E8A94A'
const MINT = '#C9E8D8'
const TEXT = '#EDEFF1'
const TEXT_MUTED = 'rgba(237,239,241,0.72)'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: MINT,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Veterinarians', icon: ShieldCheck },
  { label: 'Emergency & Urgent Care Available', icon: Clock },
  { label: 'Wellness & Preventive Care Plans', icon: CalendarClock },
]

const serviceIcons = [HeartPulse, ShieldCheck, Activity, ClipboardCheck, Sparkles, BadgeCheck]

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

// ─── Calm-only heartbeat trace, already settled — no jagged/erratic state,
// no morph, just the resolved rhythm and the already-stamped paw print. A
// few evenly-spaced beats (small P bump, sharp R spike, quick S dip, gentle
// T bump), deterministic and static — the "top design quality, few
// transitions" tier. Same re-derivation caveat as Dynamic: SVG y grows
// DOWNWARD, so "offset above baseline" is subtracted from baselineY, and the
// paw print's toe lobes sit at NEGATIVE dy ("above" the pad). ─────────────

const N = 90
const X_MIN = 20
const X_MAX = 620
const BASELINE_Y = 165
const EDGE_FADE = 0.08
const AMP_CALM = 74

const BEAT_COUNT = 3
const BEAT_SPAN: [number, number] = [0.14, 0.86]

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1)
  return t * t * (3 - 2 * t)
}

function bump(u: number, halfWidth: number, power = 2) {
  const x = Math.min(Math.max(1 - Math.pow(u / halfWidth, 2), 0), 1)
  return Math.pow(x, power)
}

function buildCalmPath() {
  const beatWidth = (BEAT_SPAN[1] - BEAT_SPAN[0]) / BEAT_COUNT
  const beatCenters = Array.from({ length: BEAT_COUNT }, (_, i) => BEAT_SPAN[0] + (BEAT_SPAN[1] - BEAT_SPAN[0]) * ((i + 0.5) / BEAT_COUNT))
  let d = ''
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1)
    const env = smoothstep(0, EDGE_FADE, t) * smoothstep(0, EDGE_FADE, 1 - t)
    let offset = 0
    for (const bc of beatCenters) {
      const u = (t - bc) / beatWidth
      offset += bump(u + 0.28, 0.09, 2) * 0.16 // P wave
      offset += bump(u, 0.045, 1) * 0.95 // R spike
      offset -= bump(u - 0.07, 0.05, 2) * 0.4 // S dip
      offset += bump(u - 0.24, 0.13, 2) * 0.26 // T wave
    }
    const x = X_MIN + (X_MAX - X_MIN) * t
    // Subtract: a positive "above baseline" offset must decrease y in SVG's down-positive space.
    const y = BASELINE_Y - offset * AMP_CALM * env
    d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)},${y.toFixed(2)} `
  }
  return d.trim()
}

// Base pad + four distinct, asymmetrically placed toe lobes — never
// rotationally symmetric, no LatheGeometry/revolve analog. Already stamped
// and settled, resting below the trace.
const STAMP_CX = 320
const STAMP_CY = 258
const TOE_OFFSETS_2D = [
  { dx: -24, dy: -30, rx: 12, ry: 15 },
  { dx: -8, dy: -36, rx: 13, ry: 16 },
  { dx: 10, dy: -34, rx: 12.5, ry: 15.5 },
  { dx: 27, dy: -26, rx: 11, ry: 14 },
]

function ResolvedPulseGlyph() {
  const calmD = useMemo(() => buildCalmPath(), [])
  return (
    <svg viewBox="0 0 640 320" className="w-full max-w-2xl h-auto mx-auto" aria-hidden="true">
      <defs>
        <filter id="vetPulseGlowRefined" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <line x1={X_MIN} y1={BASELINE_Y} x2={X_MAX} y2={BASELINE_Y} stroke={TEXT} strokeOpacity={0.08} strokeWidth={1} />

      <path d={calmD} stroke={MINT} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" filter="url(#vetPulseGlowRefined)" />

      {/* already-stamped paw print, settled below the trace */}
      <g opacity={0.92}>
        <ellipse cx={STAMP_CX} cy={STAMP_CY} rx={30} ry={22} fill={MINT} />
        {TOE_OFFSETS_2D.map((o, i) => (
          <ellipse key={i} cx={STAMP_CX + o.dx} cy={STAMP_CY + o.dy} rx={o.rx} ry={o.ry} fill={MINT} />
        ))}
      </g>
      <circle cx={STAMP_CX} cy={STAMP_CY} r={40} fill="none" stroke={MINT} strokeOpacity={0.3} strokeWidth={2} />
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[60vh] flex items-center justify-center">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY} 100%)` }} />
      {/* single subtle breathing glow — the "steady, already calm" ambient highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 620,
          height: 460,
          left: '50%',
          top: '48%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse, ${MINT}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'vet-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes vet-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="vet-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10 px-6">
        <ResolvedPulseGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${AMBER}40`, background: 'rgba(232,169,74,0.12)', color: AMBER }}
      >
        <ShieldCheck size={13} />
        Licensed Veterinary Care Team
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#131B24] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ color: 'rgba(237,239,241,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={MINT} /> Licensed Veterinarians</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={13} color={MINT} /> Emergency &amp; Urgent Care</span>
      </div>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H1 FullBleedCentered. A horizontal pulse waveform needs the
          full canvas width to read as one continuous line rather than being
          cropped awkwardly in a half-screen split composition, so the
          full-bleed H1 is a deliberate, justified exception here (same
          justification pattern as HVAC, Landscaper, Physical Therapist). The
          trace is already calm and the paw print already stamped — no
          morph, no impact animation, just one gentle ambient glow. */}
      <FullBleedCentered minHeight="85vh" copy={<HeroCopy data={data} />} visual={<RefinedHeroVisual />} />

      <FadeUp>
        <BadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      <FadeUp>
        <BentoGrid
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Complete Veterinary Care"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </FadeUp>

      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="Your Visit, Step by Step" />
      </FadeUp>

      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="What Pet Owners Say" />
      </FadeUp>

      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <SplitDecorative
        headline="Same-Day Appointments Available."
        subline={`Compassionate, licensed veterinary care for ${data.city}, ${data.state} — emergency and wellness visits welcome.`}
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
