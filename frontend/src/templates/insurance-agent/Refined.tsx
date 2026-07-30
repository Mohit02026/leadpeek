import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Umbrella, ShieldCheck, Home, Car, HeartPulse, Landmark, Users, FileText, Award, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const TRUST_BLUE = '#1E3A5F'
const BLUE = '#2563EB'
const SKY = '#60A5FA'
const SILVER = '#D9DCE2'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: SKY,
  accent2: BLUE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [ShieldCheck, Home, Car, HeartPulse, Landmark, Users, FileText, Award]

const TRUST_BADGES: TrustBadgeDef[] = [
  { label: 'Licensed & Bonded', icon: ShieldCheck },
  { label: 'Free, No-Obligation Quote', icon: FileText },
  { label: 'Claims Support 24/7', icon: Clock },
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

// ─── Hero — the umbrella already fully open, calmly sheltering the house.
// No opening mechanic, no storm — just a handful of already-deflected
// raindrops frozen at the canopy edge to imply the story without motion.
// Near-static: one gentle ambient sky-glow pulse at the hub, nothing else
// moves. Wedge widths/lengths still carry the same hand-authored jitter as
// Dynamic so the "calm" illustration isn't a uniform stamped fan. ──────────

const HUB = { x: 100, y: 58 }
const WEDGE_COUNT = 7
const BASE_LEN = 66
const BASE_WIDTH = 19
const HOUSE_X = 132
const HOUSE_Y = 120

const WEDGE_JITTER = [0.97, 0.9, 1.04, 0.95, 1.01, 0.92, 1.0]
const WIDTH_JITTER = [0.9, 1.1, 0.85, 1.05, 0.95, 1.12, 0.88]
const NOTCH_JITTER = [5, 7, 4.5, 6.5, 5.5, 7.5, 4.8]

function ResolvedUmbrellaGlyph() {
  const wedges = Array.from({ length: WEDGE_COUNT }, (_, i) => {
    const spread = -70 + (i / (WEDGE_COUNT - 1)) * 140
    return {
      id: i,
      spreadDeg: spread,
      len: BASE_LEN * WEDGE_JITTER[i],
      width: BASE_WIDTH * WIDTH_JITTER[i],
      notch: NOTCH_JITTER[i],
    }
  })

  // A few already-deflected raindrops, resting motionless just past the
  // canopy's outer edge — implies the "storm deflected" story statically.
  const settledDrops = [
    { dx: -78, dy: 14, size: 0.9 },
    { dx: -34, dy: 22, size: 0.7 },
    { dx: 30, dy: 20, size: 0.8 },
    { dx: 82, dy: 12, size: 0.65 },
  ]

  return (
    <svg viewBox="0 0 240 200" className="w-56 md:w-64 h-auto mx-auto" aria-hidden="true">
      {/* ground */}
      <ellipse cx={116} cy={182} rx={92} ry={9} fill="#0c1526" />

      {/* house, already sheltered */}
      <g>
        <rect x={HOUSE_X - 24} y={HOUSE_Y} width={48} height={42} fill="#D9C9A3" />
        <polygon points={`${HOUSE_X - 28},${HOUSE_Y} ${HOUSE_X},${HOUSE_Y - 22} ${HOUSE_X + 28},${HOUSE_Y}`} fill={TRUST_BLUE} />
        <rect x={HOUSE_X + 9} y={HOUSE_Y - 30} width={6} height={13} fill="#8B5E4A" />
        <rect x={HOUSE_X - 6} y={HOUSE_Y + 23} width={10} height={19} fill="#3B2A22" />
        <rect x={HOUSE_X - 18} y={HOUSE_Y + 11} width={9} height={9} fill={SKY} opacity={0.85} />
        <rect x={HOUSE_X + 9} y={HOUSE_Y + 11} width={9} height={9} fill={SKY} opacity={0.85} />
      </g>

      {/* crook handle + shaft */}
      <path d={`M ${HUB.x - 3},${HUB.y + 2} L ${HUB.x - 4},168 Q ${HUB.x - 4},178 ${HUB.x + 6},177`} stroke={TRUST_BLUE} strokeWidth={4} fill="none" strokeLinecap="round" />

      {/* hub */}
      <circle cx={HUB.x} cy={HUB.y} r={3.2} fill={SKY} opacity={0.85} />
      <rect x={HUB.x - 1.1} y={HUB.y - 7} width={2.2} height={7} rx={1} fill={SILVER} />

      {/* canopy — already fully open, fixed rotation, no animation */}
      <g transform={`translate(${HUB.x}, ${HUB.y})`}>
        {wedges.map((w) => {
          const halfW = w.width / 2
          const d = `M 0,0 L ${-halfW},${w.len} Q 0,${w.len - w.notch} ${halfW},${w.len} Z`
          return (
            <g key={w.id} transform={`rotate(${w.spreadDeg})`}>
              <path d={d} fill={TRUST_BLUE} stroke={SKY} strokeOpacity={0.3} strokeWidth={0.6} opacity={0.94} />
            </g>
          )
        })}
      </g>

      {/* a few settled, already-deflected raindrops near the canopy edge */}
      {settledDrops.map((d, i) => (
        <ellipse key={i} cx={HUB.x + d.dx} cy={HUB.y + d.dy} rx={1.6 * d.size} ry={4 * d.size} fill={SKY} opacity={0.35} />
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[60vh] flex items-center justify-center">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY} 100%)` }} />
      {/* single subtle breathing glow — the "already protected" ambient highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 560,
          left: '50%',
          top: '46%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${SKY}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'insurance-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes insurance-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="insurance-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10">
        <ResolvedUmbrellaGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BLUE}40`, background: 'rgba(37,99,235,0.12)', color: SKY }}
      >
        <Umbrella size={13} />
        {data.tagline}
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
          style={{ background: BLUE }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
      <Integrated palette={palette} badges={TRUST_BADGES} />
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,15,30,0.85)', borderColor: 'rgba(236,238,243,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BLUE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H1 FullBleedCentered. The calm, already-open umbrella glyph
          sheltering the house sits full-bleed behind centered copy — no
          opening mechanic, no falling storm, just one gentle ambient glow. */}
      <FullBleedCentered minHeight="85vh" copy={<HeroCopy data={data} />} visual={<RefinedHeroVisual />} />

      <FadeUp>
        <GridCards
          id="services"
          items={data.services}
          icons={SERVICE_ICONS}
          palette={palette}
          title="Coverage We Offer"
          subtitle={`Insurance services for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      <FadeUp>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="Getting Covered Is Simple" />
      </FadeUp>

      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </FadeUp>

      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <SplitDecorative
        palette={palette}
        headline="Protected, Whatever the Forecast"
        subline={`Serving ${data.city}, ${data.state} — free, no-obligation quote in minutes`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
