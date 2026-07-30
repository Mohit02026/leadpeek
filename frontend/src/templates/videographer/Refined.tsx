import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Camera, Aperture, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'
import { Film, Clapperboard, Video } from 'lucide-react'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INDIGO = '#16141F'
const INDIGO_DEEP = '#0A0912'
const VIOLET = '#8B5CF6'
const AMBER = '#E8A857'
const TEXT = '#F1EEF7'
const TEXT_MUTED = 'rgba(241,238,247,0.7)'

const palette: SectionPalette = {
  accent: VIOLET,
  accent2: AMBER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: INDIGO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Same-Day Highlight Turnaround', target: 24, suffix: 'hr' },
  { label: 'Weddings & Events Filmed', target: 240, suffix: '+' },
  { label: 'Package Tiers Available', target: 3, suffix: '' },
  { label: '5-Star Reviews', target: 310, suffix: '+' },
]

const serviceIcons = [Film, Camera, Clapperboard, Aperture, Video]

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

// ─── "The Take" (resolved) — the filmstrip panels already fully aligned
// into one calm ribbon, recording light already settled into a slow, even
// glow. No scatter, no jitter, no lock-in animation — just the calm,
// already-achieved state, plus one gentle ambient breathing glow behind the
// record light. Same underlying ribbon + panel + sprocket-hole concept as
// Cinematic/Dynamic, told with zero motion beyond that one halo — the "top
// design quality, few transitions" tier. Positions are derived from the
// same real curve formula (computed once), not hand-guessed pixel
// coordinates. ──────────────────────────────────────────────────────────────

const VIEW_W = 640
const VIEW_H = 300
const CX = VIEW_W / 2
const CY = VIEW_H / 2
const PANEL_COUNT = 11
const SPACING = 46
const CURVE_AMP = 22
const CURVE_FREQ = 0.032

interface ResolvedPanelCfg {
  id: number
  width: number
  height: number
  x: number
  y: number
  rotateDeg: number
}

function buildResolvedPanels(count: number): ResolvedPanelCfg[] {
  const totalWidth = (count - 1) * SPACING
  const panels: ResolvedPanelCfg[] = []
  for (let i = 0; i < count; i++) {
    const localX = i * SPACING - totalWidth / 2
    const x = CX + localX
    const y = CY + Math.sin(localX * CURVE_FREQ) * CURVE_AMP
    const slope = CURVE_AMP * CURVE_FREQ * Math.cos(localX * CURVE_FREQ)
    const rotateDeg = Math.atan2(slope, 1) * (180 / Math.PI)
    // Fixed, but individually seeded, size variance persists even at rest —
    // a resolved ribbon of real frames, not N identical stamped copies.
    const seed = Math.sin(i * 12.9898) * 43758.5453
    const frac = seed - Math.floor(seed)
    panels.push({ id: i, width: 34 + frac * 14, height: 22 + (1 - frac) * 9, x, y, rotateDeg })
  }
  return panels
}

const RESOLVED_PANELS = buildResolvedPanels(PANEL_COUNT)

function ResolvedFilmstripGlyph() {
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full max-w-2xl h-auto mx-auto" aria-hidden="true">
      <defs>
        <filter id="videographerGlowRefined" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {RESOLVED_PANELS.map((p) => {
        const sprocketRadius = Math.min(p.width, p.height) * 0.11
        const insetX = p.width * 0.32
        const insetY = p.height * 0.5 - sprocketRadius * 1.6
        return (
          <g key={p.id} transform={`translate(${p.x} ${p.y}) rotate(${p.rotateDeg})`}>
            <rect
              x={-p.width / 2}
              y={-p.height / 2}
              width={p.width}
              height={p.height}
              rx={Math.min(p.width, p.height) * 0.14}
              fill="#221E2E"
              stroke={AMBER}
              strokeOpacity={0.55}
              strokeWidth={1}
              filter="url(#videographerGlowRefined)"
            />
            {[-1, 1].map((sx) =>
              [-1, 1].map((sy) => (
                <circle key={`${sx}-${sy}`} cx={sx * insetX} cy={sy * insetY} r={sprocketRadius} fill={INDIGO_DEEP} />
              ))
            )}
          </g>
        )
      })}

      {/* recording light — resting, steady, glowing */}
      <g transform={`translate(${VIEW_W - 60} 44)`}>
        <circle r={11} fill="none" stroke={AMBER} strokeOpacity={0.3} strokeWidth={2} />
        <circle r={5.5} fill={AMBER} filter="url(#videographerGlowRefined)" />
      </g>
    </svg>
  )
}

function RefinedVisual() {
  return (
    <div className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${INDIGO_DEEP} 0%, ${INDIGO} 55%, ${INDIGO} 100%)` }} />
      {/* single subtle breathing glow behind the recording light — the
          "steady, already achieved" ambient highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 340,
          height: 260,
          right: '10%',
          top: '18%',
          background: `radial-gradient(ellipse, ${AMBER}22, transparent 70%)`,
          filter: 'blur(50px)',
          animation: 'videographer-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes videographer-refined-breathe {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.9; transform: scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="videographer-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10 w-full">
        <ResolvedFilmstripGlyph />
      </div>
    </div>
  )
}

// ─── Hero copy — left/center-neutral for SplitScreen ───────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${AMBER}40`, background: 'rgba(232,168,87,0.1)', color: AMBER }}
      >
        <Sparkles size={13} />
        Same-Day Highlights &middot; Drone Footage Available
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
          style={{ background: VIOLET }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ color: 'rgba(241,238,247,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Camera size={13} color={AMBER} /> Multiple Package Tiers</span>
        <span className="inline-flex items-center gap-1.5"><Aperture size={13} color={AMBER} /> Aerial &amp; Drone Coverage</span>
      </div>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: INDIGO, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INDIGO}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: VIOLET, color: '#fff' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The filmstrip ribbon already fully aligned,
          recording light already resting at a slow steady glow — no
          scatter, no jitter, no lock-in animation, just one calm ambient
          breathing halo. */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<RefinedVisual />} />

      <FadeUp>
        <CounterStrip stats={trustStats} palette={palette} />
      </FadeUp>

      <FadeUp>
        <BentoGrid
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="What We Shoot"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      <FadeUp>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Books ${data.business_name}`} />
      </FadeUp>

      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="From Booking to Final Cut" />
      </FadeUp>

      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />
      </FadeUp>

      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <BoldTypography
        headline="Let's Capture Your Story"
        subline={`Same-day highlights, drone coverage, and flexible packages for ${data.city}, ${data.state}.`}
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
