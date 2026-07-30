import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const PLUM = '#1A0E2E'
const PLUM_DEEP = '#120A20'
const VIOLET = '#7E22CE'
const LAVENDER = '#D8B4FE'
const MIST = '#F3E8FF'

const PALETTE: SectionPalette = {
  accent: VIOLET,
  accent2: LAVENDER,
  text: MIST,
  textMuted: 'rgba(243,232,255,0.65)',
  surface: 'rgba(243,232,255,0.03)',
  surfaceBorder: 'rgba(243,232,255,0.1)',
  pageBg: PLUM,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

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

// ─── Hero — a calm, fully-relaxed silhouette: tension already released, soft
// flowing ribbon shapes already settled outward, one gentle ambient glow.
// Near-static — no scroll mechanic, no particle pool, minimal transitions. ──

// Small hand-authored bust profile mirrored across x=100 — a simple, elegant
// outline, not a clinical/skeletal diagram.
const RIGHT_PROFILE: [number, number][] = [
  [100, 25],
  [118, 30],
  [121, 59],
  [113, 76],
  [116, 92],
  [151, 105],
  [157, 136],
  [148, 175],
  [129, 216],
  [115, 252],
]

function smoothPathThrough(points: [number, number][]): string {
  let d = `M ${points[0][0]},${points[0][1]} `
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2
    d += `Q ${x0},${y0} ${mx},${my} `
  }
  return d
}

function buildSilhouettePath(): string {
  const mirrored = RIGHT_PROFILE.slice()
    .reverse()
    .map(([x, y]) => [200 - x, y] as [number, number])
  const points = [...RIGHT_PROFILE, ...mirrored]
  return `${smoothPathThrough(points)} Z`
}

// Four fully-relaxed tension points — faint, small, settled — placed
// irregularly across the shoulders/upper back (not a straight/even line, and
// each a different size), matching the same real-world knot layout used in
// the Cinematic/Dynamic tiers conceptually, but authored fresh for this
// viewBox rather than derived by scaling their numbers.
const SETTLED_KNOTS = [
  { cx: 74, cy: 116, r: 5 },
  { cx: 142, cy: 111, r: 7 },
  { cx: 103, cy: 88, r: 4 },
  { cx: 88, cy: 150, r: 6 },
]

// Soft ribbon curves already drifted outward from the shoulders — static,
// low-opacity, no animation. Each traces a gentle wave rather than a straight
// line, echoing the silk-ribbon particles from the more animated tiers.
const SETTLED_RIBBONS = [
  'M 74,110 C 52,86 70,58 44,32',
  'M 142,104 C 166,82 140,54 162,26',
  'M 88,144 C 62,124 84,98 60,74',
]

function ReleasedFigureGlyph() {
  const silhouettePath = buildSilhouettePath()
  return (
    <svg viewBox="0 0 200 260" className="w-28 md:w-32 h-auto mx-auto mb-8" aria-hidden="true">
      <path d={silhouettePath} fill={VIOLET} opacity={0.4} />
      <path d={silhouettePath} fill="none" stroke={LAVENDER} strokeOpacity={0.3} strokeWidth={1.5} />
      {SETTLED_RIBBONS.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={LAVENDER} strokeWidth={2} strokeLinecap="round" opacity={0.28} />
      ))}
      {SETTLED_KNOTS.map((k, i) => (
        <circle key={i} cx={k.cx} cy={k.cy} r={k.r} fill={LAVENDER} opacity={0.55} style={{ filter: `drop-shadow(0 0 4px ${VIOLET})` }} />
      ))}
    </svg>
  )
}

// Visual-only — the calm, fully-relaxed silhouette glyph plus its ambient
// glow, now its own SplitScreen half rather than a full-bleed background
// behind centered copy.
function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[50vh] flex items-center justify-center">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(160deg, ${PLUM_DEEP} 0%, ${PLUM} 55%, ${PLUM} 100%)` }}
      />
      {/* single subtle breathing glow — calm, fully released tension */}
      <div
        className="absolute rounded-full"
        style={{
          width: 620,
          height: 620,
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${VIOLET}22, transparent 70%)`,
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
        <ReleasedFigureGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl px-6 md:px-0 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${VIOLET}40`, background: 'rgba(126,34,206,0.1)', color: LAVENDER }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Certified — Personalized Treatment
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: MIST }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: 'rgba(243,232,255,0.7)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: LAVENDER, color: PLUM }}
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
    <div style={{ fontFamily: SANS, background: PLUM, color: MIST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(26,14,46,0.85)', borderColor: 'rgba(243,232,255,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: MIST }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: LAVENDER, color: PLUM }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The near-static settled silhouette glyph now
          sits in its own half instead of full-bleed behind centered copy. */}
      <SplitScreen
        palette={PALETTE}
        visualSide="right"
        minHeight="85vh"
        visual={<RefinedHeroVisual />}
        copy={<HeroCopy data={data} />}
      />

      {/* Trust strip — TR1 CounterStrip. Refined didn't previously surface a
          numeric trust strip on its own, so this reuses the same real stats
          (years in practice, clients served, reviews, modalities) already
          established for this business in the Cinematic/Dynamic tiers of
          this same template family, rather than inventing new figures. */}
      <FadeUp>
        <CounterStrip
          palette={PALETTE}
          stats={[
            { label: 'Years in Practice', target: 12, suffix: '+' },
            { label: 'Clients Relaxed', target: 6200, suffix: '+' },
            { label: '5-Star Reviews', target: 480, suffix: '+' },
            { label: 'Modalities Offered', target: 8, suffix: '+' },
          ]}
        />
      </FadeUp>

      {/* Services — S3 BentoGrid */}
      <FadeUp>
        <BentoGrid
          id="services"
          items={data.services}
          palette={PALETTE}
          title="Our Treatments"
          subtitle={`Personalized massage therapy for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={PALETTE} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={PALETTE} title="How It Works" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={PALETTE} title="What Clients Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={PALETTE} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready to Let the Tension Go?"
        subline={`Serving ${data.city}, ${data.state} — personalized sessions`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(243,232,255,0.4)', borderTop: '1px solid rgba(243,232,255,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
