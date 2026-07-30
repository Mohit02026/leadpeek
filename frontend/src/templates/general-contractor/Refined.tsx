import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Hammer, Ruler, Building2, Blocks, ClipboardCheck, ShieldCheck, BadgeCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#17181A'
const CHARCOAL_DEEP = '#0F1011'
const ORANGE = '#E8752E'
const STEEL_BLUE = '#6E8CA0'
const TEXT = '#EEF0F1'
const TEXT_MUTED = 'rgba(238,240,241,0.72)'

const palette: SectionPalette = {
  accent: ORANGE,
  accent2: STEEL_BLUE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const serviceIcons = [Hammer, Ruler, Building2, Blocks, ClipboardCheck, ShieldCheck]

const trustStats: TrustStatDef[] = [
  { label: 'Projects Completed', target: 540, suffix: '+' },
  { label: 'On-Time Completion', target: 97, suffix: '%' },
  { label: 'Years Licensed & Insured', target: 18, suffix: '+' },
  { label: 'Workmanship Warranty', target: 10, suffix: ' Yr' },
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

// ─── Hero — the already-topped-out frame, no growth transition ────────────
// Per tier convention: Refined shows the RESOLVED end-state of the concept
// (a fully-risen four-floor steel frame, already in its warm finished
// material) rather than re-telling the floor-by-floor extrusion growth of
// the other two tiers. Only one slow ambient glow breathes behind it;
// everything else — columns, beams, joint rivets — is static. Same
// front-elevation SVG technique and uniform-floor-dimension exception as
// Dynamic.tsx (documented there and in Cinematic.tsx), just frozen at 100%.

const FLOOR_COUNT = 4
const FLOOR_H = 40
const GROUND_Y = 290
const LEFT_X = 170
const RIGHT_X = 296
const COLUMN_W = 14
const BEAM_H = 10
const BEAM_X = LEFT_X + COLUMN_W
const BEAM_W = RIGHT_X - BEAM_X
const WARM_FINISH = '#8a7358'

function ResolvedFrameIllustration() {
  return (
    <svg viewBox="0 0 480 340" className="w-full max-w-lg h-auto mx-auto" role="img" aria-label="A completed four-story steel structural frame in a warm, finished architectural tone">
      <defs>
        <linearGradient id="gc-refined-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CHARCOAL_DEEP} />
          <stop offset="100%" stopColor="#1d1e21" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={480} height={340} fill="url(#gc-refined-sky)" />

      {/* site pad / footing */}
      <rect x={LEFT_X - 45} y={GROUND_Y} width={RIGHT_X + 45 - (LEFT_X - 45)} height={10} fill="#232427" />
      <line x1={LEFT_X - 45} y1={GROUND_Y} x2={RIGHT_X + 45} y2={GROUND_Y} stroke={STEEL_BLUE} strokeOpacity={0.2} strokeDasharray="3 4" />

      {Array.from({ length: FLOOR_COUNT }, (_, i) => {
        const bottomY = GROUND_Y - i * FLOOR_H
        const topY = bottomY - FLOOR_H
        return (
          <g key={i}>
            <rect x={LEFT_X} y={topY} width={COLUMN_W} height={FLOOR_H} fill={WARM_FINISH} />
            <rect x={RIGHT_X} y={topY} width={COLUMN_W} height={FLOOR_H} fill={WARM_FINISH} />
            <rect x={BEAM_X} y={topY - BEAM_H / 2} width={BEAM_W} height={BEAM_H} fill={WARM_FINISH} />
            {/* settled joint rivets at the two visible corners — static, no burst */}
            {[LEFT_X + COLUMN_W / 2, RIGHT_X + COLUMN_W / 2].map((cx, ci) => (
              <circle key={ci} cx={cx} cy={topY} r={2.6} fill={ORANGE} opacity={0.75} />
            ))}
          </g>
        )
      })}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[60vh] flex items-center justify-center">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 55%, ${CHARCOAL} 100%)` }} />
      {/* single subtle breathing glow — the "steady, already finished" ambient highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 460,
          left: '50%',
          top: '46%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse, ${ORANGE}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'gc-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes gc-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="gc-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10 px-6">
        <ResolvedFrameIllustration />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${ORANGE}40`, background: 'rgba(232,117,46,0.12)', color: ORANGE }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Insured General Contractor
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
          style={{ background: ORANGE }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ color: 'rgba(238,240,241,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={STEEL_BLUE} /> Workmanship Warranty</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={13} color={STEEL_BLUE} /> On-Time Project Delivery</span>
      </div>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return <FullBleedCentered copy={<HeroCopy data={data} />} visual={<RefinedHeroVisual />} />
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ORANGE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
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
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Built to Last"
          subtitle={`General contracting services for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B3 ComparisonTable */}
      <FadeUp>
        <ComparisonTable
          items={data.benefits}
          palette={palette}
          businessName={data.business_name}
          title={`Why ${data.city} Builds With ${data.business_name}`}
        />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Build Your Project" />
      </FadeUp>

      {/* Testimonials — T3 MarqueeTicker */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Homeowners Say" />
      </FadeUp>

      {/* FAQ — F2 Accordion */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Break Ground?"
        subline={`Free, no-obligation project estimate for ${data.city}, ${data.state}.`}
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
