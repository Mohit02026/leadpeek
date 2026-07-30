import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Camera, Aperture as ApertureIcon, Image, Printer, Sparkles, ShieldCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import type { SectionPalette } from '../shared/sections/types'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#17151A'
const CHARCOAL_DEEP = '#0B0A0D'
const BRASS = '#C08552'
const SILVER = '#E8E6E0'
const BLADE_METAL = '#241F1C'

const palette: SectionPalette = {
  accent: BRASS,
  accent2: SILVER,
  text: SILVER,
  textMuted: `${SILVER}b3`,
  surface: `${SILVER}0a`,
  surfaceBorder: `${SILVER}18`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Fast Turnaround Delivery', icon: Clock },
  { label: 'Licensed for Commercial & Event Use', icon: ShieldCheck },
  { label: 'Print & Digital Delivery', icon: Printer },
]

const serviceIcons = [Camera, ApertureIcon, Image, Printer, Sparkles]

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

// ─── Static aperture illustration — already resting at a calm, elegant
// partial close with the print already in view; only the ambient light glow
// breathes. Independently authored for SVG's Y-down coordinate space (no
// formula reuse from Cinematic.tsx's 3D Y-up scene). Unlike Dynamic's
// continuous open/close/flash loop, this tier stays fully settled — a single
// resting pose, few transitions, calm by design. Same uniform-blade
// exception applies (see Cinematic.tsx): a real iris's 7 blades are
// mechanically identical and evenly spaced, so that is deliberately not
// varied here either. ────────────────────────────────────────────────────────

const VIEW = 300
const CENTER = VIEW / 2
const BLADE_COUNT = 7
const PIVOT_RING = 92
const BLADE_LENGTH = 118
const BLADE_WIDTH = 46
const ROTATION_OPEN_DEG = 90
const REST_SWEEP_DEG = 70 // resting a bit short of fully closed — an elegant partial iris, not a snapshot mid-motion

function buildBladePath(): string {
  const L = BLADE_LENGTH
  const W = BLADE_WIDTH
  const p = (n: number) => n.toFixed(1)
  return [
    `M 0 ${p(-W * 0.2)}`,
    `L ${p(L * 0.88)} ${p(-W * 0.08)}`,
    `Q ${p(L * 1.02)} 0 ${p(L * 0.86)} ${p(W * 0.4)}`,
    `Q ${p(L * 0.42)} ${p(W * 0.68)} ${p(L * 0.04)} ${p(W * 0.3)}`,
    `Q ${p(-W * 0.08)} ${p(W * 0.06)} 0 ${p(-W * 0.2)}`,
    'Z',
  ].join(' ')
}
const BLADE_PATH_D = buildBladePath()

const PIVOTS = Array.from({ length: BLADE_COUNT }, (_, i) => {
  const angle = (i / BLADE_COUNT) * Math.PI * 2
  return {
    x: CENTER + Math.cos(angle) * PIVOT_RING,
    y: CENTER + Math.sin(angle) * PIVOT_RING,
    baseDeg: (angle * 180) / Math.PI,
  }
})

const RAY_COUNT = 10

function ApertureIllustration() {
  return (
    <div className="relative w-full h-full">
      <div
        className="absolute rounded-full"
        style={{
          width: '90%',
          height: '90%',
          left: '5%',
          top: '5%',
          background: `radial-gradient(circle, ${BRASS}26, transparent 68%)`,
          filter: 'blur(26px)',
          animation: 'photog-refined-breathe 8s ease-in-out infinite',
        }}
      />
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="relative w-full h-full drop-shadow-2xl" role="img" aria-label="A camera iris resting partially closed around a soft point of light, with a captured print resting below">
        <defs>
          <radialGradient id="photog-ref-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={SILVER} stopOpacity="0.75" />
            <stop offset="100%" stopColor={SILVER} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="photog-ref-ray" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SILVER} stopOpacity="0.7" />
            <stop offset="100%" stopColor={SILVER} stopOpacity="0" />
          </linearGradient>
        </defs>

        <g transform={`translate(${CENTER} ${CENTER})`}>
          {Array.from({ length: RAY_COUNT }).map((_, i) => {
            const deg = (i / RAY_COUNT) * 360
            return <rect key={i} x={-2} y={0} width={4} height={78} fill="url(#photog-ref-ray)" opacity={0.32} transform={`rotate(${deg})`} />
          })}
        </g>

        <circle cx={CENTER} cy={CENTER} r={40} fill="url(#photog-ref-glow)" />
        <circle cx={CENTER} cy={CENTER} r={PIVOT_RING + 14} fill="none" stroke={BRASS} strokeWidth={3} opacity={0.6} />

        {PIVOTS.map((pivot, i) => (
          <g key={i} transform={`translate(${pivot.x} ${pivot.y}) rotate(${pivot.baseDeg + ROTATION_OPEN_DEG + REST_SWEEP_DEG})`}>
            <path d={BLADE_PATH_D} fill={BLADE_METAL} stroke={BRASS} strokeWidth={0.75} strokeOpacity={0.45} />
          </g>
        ))}

        {/* the captured print, already resting in view — calm, no reveal animation */}
        <g>
          <rect x={CENTER - 62} y={VIEW - 92} width={124} height={80} fill={SILVER} />
          <rect x={CENTER - 58} y={VIEW - 88} width={116} height={57} fill="#3c5064" />
          <rect x={CENTER - 58} y={VIEW - 60} width={116} height={14} fill="#161219" />
          <rect x={CENTER - 58} y={VIEW - 46} width={116} height={15} fill="#0d0b10" />
          <circle cx={CENTER + 18} cy={VIEW - 78} r={9} fill={SILVER} opacity={0.85} />
        </g>
      </svg>
      <style>{`
        @keyframes photog-refined-breathe {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.04); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="photog-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

function HeroVisual() {
  return (
    <div
      className="relative w-full h-full flex items-center justify-center p-6"
      style={{ background: `radial-gradient(ellipse at 65% 40%, ${BRASS}1e, transparent 55%), radial-gradient(ellipse at 25% 75%, ${SILVER}10, transparent 60%), ${CHARCOAL_DEEP}` }}
    >
      <div className="w-full max-w-md aspect-square">
        <ApertureIllustration />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: SILVER }}>
      <p style={{ fontFamily: SANS, color: BRASS }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6 tracking-tight">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${SILVER}b3` }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ fontFamily: SANS, background: BRASS }}
        className="inline-flex items-center justify-center gap-2 text-[#17151A] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return <AsymmetricAnchored anchor="bottom-left" palette={palette} visual={<HeroVisual />} copy={<HeroCopy data={data} />} />
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${SILVER}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BRASS, color: '#17151A' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services — S1 GridCards */}
      <FadeUp>
        <GridCards
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Photography Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="From Booking to Delivery" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="What Clients Say" />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Let's Capture It Right"
        subline={`Serving ${data.city}, ${data.state} — fast turnaround, licensed for commercial and event work, print and digital delivery.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${SILVER}66`, borderTop: `1px solid ${SILVER}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
