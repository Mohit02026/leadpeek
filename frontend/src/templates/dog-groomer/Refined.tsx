import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Phone, Scissors, Droplets, PawPrint, Sparkles, HeartHandshake } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Sora Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#1D1712'
const TEAL = '#4FB0A5'
const CREAM = '#F2E8D8'
const PAD_COLOR = '#2A1F16'
const FUR_FLUFFED = '#E7D8B8'

const palette: SectionPalette = {
  accent: TEAL,
  accent2: CREAM,
  text: CREAM,
  textMuted: `${CREAM}b3`,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const serviceIcons = [Scissors, Droplets, PawPrint, Sparkles, HeartHandshake]

const trustStats: TrustStatDef[] = [
  { label: 'Certified Groomers', target: 7, suffix: '+' },
  { label: 'Dogs Groomed', target: 9200, suffix: '+' },
  { label: 'Breeds Styled', target: 140, suffix: '+' },
  { label: '5-Star Reviews', target: 640, suffix: '+' },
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

// ─── Hero — the resolved end-state of the concept: a calm, already-groomed
// paw print, fur fully fluffed, a couple of soap bubbles still resting
// (never popping) on the surface. Per tier convention this shows the payoff
// rather than re-telling the pop-and-fluff transformation from the other two
// tiers — only one slow ambient breathing glow animates; the paw print,
// fluffed fur, and resting bubbles are otherwise entirely static. Same
// Y-DOWN canvas/SVG coordinate space and re-derived layout as the Dynamic
// tier (not ported from Cinematic's Y-up Three.js space). ───────────────────

interface PadDef2D { cx: number; cy: number; rx: number; ry: number }

const PADS: PadDef2D[] = [
  { cx: 230, cy: 300, rx: 112, ry: 86 },
  { cx: 96, cy: 158, rx: 44, ry: 50 },
  { cx: 186, cy: 96, rx: 54, ry: 60 },
  { cx: 278, cy: 100, rx: 52, ry: 58 },
  { cx: 366, cy: 162, rx: 42, ry: 48 },
]

interface FuzzDef2D { x1: number; y1: number; x2: number; y2: number; width: number }

const FUR_COUNT_MAIN = 46
const FUR_COUNT_TOE = 18

/** Fully-fluffed fur strands only — each strand leans outward from its pad's
 * center with its own randomized length/angle/thickness (never a repeating
 * formula), same as the fluffed extreme in the other two tiers, but static —
 * no reveal transition here since the fur is already fully groomed. */
function buildFluffedFuzz(): FuzzDef2D[] {
  const defs: FuzzDef2D[] = []
  PADS.forEach((p, padIndex) => {
    const count = padIndex === 0 ? FUR_COUNT_MAIN : FUR_COUNT_TOE
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const radial = Math.sqrt(Math.random()) * 0.88
      const x = p.cx + Math.cos(angle) * radial * p.rx
      const y = p.cy + Math.sin(angle) * radial * p.ry
      const radialAngle = Math.atan2(y - p.cy, x - p.cx)
      const jitter = (Math.random() - 0.5) * (Math.PI / 4.5)
      const dir = radialAngle + jitter
      const length = 13 + Math.random() * 14
      defs.push({
        x1: x,
        y1: y,
        x2: x + Math.cos(dir) * length,
        y2: y + Math.sin(dir) * length,
        width: 0.8 + Math.random() * 1,
      })
    }
  })
  return defs
}

interface RestingBubble { cx: number; cy: number; r: number; phase: number }

const RESTING_BUBBLES: RestingBubble[] = [
  { cx: 210, cy: 270, r: 17, phase: 0 },
  { cx: 130, cy: 150, r: 12, phase: 1.4 },
  { cx: 310, cy: 260, r: 14, phase: 2.7 },
  { cx: 260, cy: 110, r: 10, phase: 4.1 },
]

function PawIllustration() {
  const fuzz = useMemo(buildFluffedFuzz, [])
  return (
    <svg viewBox="0 0 460 460" className="w-full h-full" role="img" aria-label="A freshly groomed, fluffy paw print with a few resting soap bubbles">
      <defs>
        <radialGradient id="groomer-refined-glow" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor={TEAL} stopOpacity="0.16" />
          <stop offset="100%" stopColor={TEAL} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={460} height={460} fill="url(#groomer-refined-glow)" />

      {PADS.map((p, i) => (
        <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={PAD_COLOR} />
      ))}

      <g stroke={FUR_FLUFFED} strokeLinecap="round" opacity={0.85}>
        {fuzz.map((f, i) => (
          <line key={i} x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} strokeWidth={f.width} />
        ))}
      </g>

      {RESTING_BUBBLES.map((b, i) => (
        <g key={i} style={{ transformOrigin: `${b.cx}px ${b.cy}px`, animation: `groomer-refined-bob 5s ease-in-out ${b.phase}s infinite` }}>
          <circle cx={b.cx} cy={b.cy} r={b.r} fill={TEAL} fillOpacity={0.22} stroke={CREAM} strokeOpacity={0.45} strokeWidth={1} />
          <circle cx={b.cx - b.r * 0.32} cy={b.cy - b.r * 0.32} r={b.r * 0.28} fill={CREAM} fillOpacity={0.55} />
        </g>
      ))}

      <style>{`
        @keyframes groomer-refined-bob {
          0%, 100% { transform: translateY(0); opacity: 0.85; }
          50% { transform: translateY(-4px); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="groomer-refined-bob"] { animation: none !important; }
        }
      `}</style>
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(135deg, ${BASE} 0%, ${BASE} 30%, #241b13 55%, #241b13 75%, ${BASE} 100%)` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${TEAL}22, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${CREAM}14, transparent 60%)` }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-md opacity-90">
          <PawIllustration />
        </div>
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <p style={{ fontFamily: SANS, color: CREAM }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-80">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${CREAM}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: TEAL }}
        className="inline-flex items-center justify-center gap-2 text-[#1D1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      palette={palette}
      visual={<RefinedHeroVisual />}
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: BASE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TEAL, color: '#1D1712' }}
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
        <CounterStrip stats={trustStats} palette={palette} />
      </FadeUp>

      {/* Services — S5 HorizontalScroll */}
      <FadeUp>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Grooming Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      {/* Process — P2 HorizontalTimeline */}
      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="Your Dog's Groom, Step by Step" />
      </FadeUp>

      {/* Testimonials — T1 GridCards */}
      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Pet Parents Say" />
      </FadeUp>

      {/* FAQ — F2 Accordion */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Grooming Questions" />
      </FadeUp>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready for a Fresh, Fluffy Coat?"
        subline={`Certified groomers serving ${data.city}, ${data.state} — gentle handling, breed-specific styling`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CREAM}66`, borderTop: `1px solid ${CREAM}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
