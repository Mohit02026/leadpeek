import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const EMERALD = '#1E6B4F'
const EMERALD_DEEP = '#153F30'
const NAVY_BOOK = '#1B2A44'
const BRASS = '#D4AF37'
const SILVER = '#D9DCE2'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: EMERALD,
  accent2: BRASS,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const TRUST_STATS = [
  { label: 'Years in Practice', target: 18, suffix: '+' },
  { label: 'Clients Served', target: 3400, suffix: '+' },
  { label: 'Returns Filed', target: 12000, suffix: '+' },
  { label: '5-Star Reviews', target: 540, suffix: '+' },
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

// ─── Hero — a calm, already-balanced scale: beam level, matching neat ledger
// stacks on both pans, no chaos at all (no crumpled papers, even abstract).
// Near-static — one gentle ambient brass-glow pulse, no scroll mechanic, no
// looping story beats. ───────────────────────────────────────────────────────

const FULCRUM = { x: 100, y: 62 }
const HALF_LENGTH = 64

// Small hand-authored jitter per ledger block so the "neat" stack still shows
// real variation rather than perfectly identical copies.
function ledgerBlocks(side: 'left' | 'right') {
  const jitters = [-0.6, 0.4, -0.2, 0.6]
  return jitters.map((jx, i) => ({
    x: jx,
    y: -3 - i * 4.4,
    w: 18.5 - i * 0.6,
    h: 3.6,
    fill: side === 'left' ? EMERALD_DEEP : NAVY_BOOK,
  }))
}

const LEFT_LEDGERS = ledgerBlocks('left')
const RIGHT_LEDGERS = ledgerBlocks('right')

function BalanceGlyph() {
  const leftX = FULCRUM.x - HALF_LENGTH
  const rightX = FULCRUM.x + HALF_LENGTH
  const panY = FULCRUM.y + 44

  return (
    <svg viewBox="0 0 200 170" className="w-40 md:w-48 h-auto mx-auto" aria-hidden="true">
      {/* base */}
      <ellipse cx={FULCRUM.x} cy={150} rx={38} ry={6.5} fill="#12203a" stroke={NAVY_BOOK} strokeWidth={1} />
      <ellipse cx={FULCRUM.x} cy={150} rx={32} ry={4.5} fill="none" stroke={BRASS} strokeWidth={1} opacity={0.5} />
      {/* stand */}
      <path d={`M ${FULCRUM.x - 4},${FULCRUM.y + 2} L ${FULCRUM.x - 6.5},146 L ${FULCRUM.x + 6.5},146 L ${FULCRUM.x + 4},${FULCRUM.y + 2} Z`} fill={EMERALD} />
      {/* beam, perfectly level */}
      <rect x={leftX} y={FULCRUM.y - 2} width={HALF_LENGTH * 2} height={4} rx={1.5} fill="#232c3f" />
      <rect x={leftX + 3} y={FULCRUM.y - 2.7} width={HALF_LENGTH * 2 - 6} height={1.2} fill={BRASS} opacity={0.8} />
      <line x1={leftX} y1={FULCRUM.y} x2={leftX} y2={panY} stroke={SILVER} strokeWidth={1} />
      <line x1={rightX} y1={FULCRUM.y} x2={rightX} y2={panY} stroke={SILVER} strokeWidth={1} />
      {/* fulcrum */}
      <circle cx={FULCRUM.x} cy={FULCRUM.y} r={4} fill={BRASS} />

      {/* left pan + ledger stack */}
      <g transform={`translate(${leftX}, ${panY})`}>
        <ellipse cx={0} cy={0} rx={22} ry={5} fill={SILVER} stroke="#aeb4bf" strokeWidth={0.75} />
        {LEFT_LEDGERS.map((b, i) => (
          <g key={i}>
            <rect x={b.x - b.w / 2} y={b.y - b.h / 2} width={b.w} height={b.h} rx={0.6} fill={b.fill} />
            <rect x={b.x + b.w / 2 - 1.1} y={b.y - b.h / 2} width={0.9} height={b.h} fill={BRASS} />
          </g>
        ))}
      </g>

      {/* right pan + ledger stack */}
      <g transform={`translate(${rightX}, ${panY})`}>
        <ellipse cx={0} cy={0} rx={22} ry={5} fill={SILVER} stroke="#aeb4bf" strokeWidth={0.75} />
        {RIGHT_LEDGERS.map((b, i) => (
          <g key={i}>
            <rect x={b.x - b.w / 2} y={b.y - b.h / 2} width={b.w} height={b.h} rx={0.6} fill={b.fill} />
            <rect x={b.x + b.w / 2 - 1.1} y={b.y - b.h / 2} width={0.9} height={b.h} fill={BRASS} />
          </g>
        ))}
      </g>
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[50vh] flex items-center justify-center">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY} 100%)` }} />
      {/* single subtle breathing glow — the balanced-state brass highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 560,
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${BRASS}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'accountant-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes accountant-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="accountant-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10">
        <BalanceGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${EMERALD}40`, background: 'rgba(30,107,79,0.12)', color: BRASS }}
      >
        <BadgeCheck size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: EMERALD }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
      <p style={{ color: TEXT_MUTED, fontFamily: SANS }} className="mt-6 text-xs uppercase tracking-wider">
        Certified &amp; Licensed · Free Consultation · Clear, Transparent Pricing
      </p>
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
            style={{ background: EMERALD }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The calm, already-balanced scale glyph sits in
          its own half instead of full-bleed behind centered copy. */}
      <SplitScreen palette={palette} visualSide="right" minHeight="85vh" visual={<RefinedHeroVisual />} copy={<HeroCopy data={data} />} />

      <FadeUp>
        <CounterStrip stats={TRUST_STATS} palette={palette} />
      </FadeUp>

      <FadeUp>
        <NumberedEditorial
          id="services"
          items={data.services}
          palette={palette}
          title="Our Services"
          subtitle={`Accounting services for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="How It Works" />
      </FadeUp>

      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Clients Say" />
      </FadeUp>

      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <CenteredBand
        palette={palette}
        headline="Ready for Clarity in Your Finances?"
        subline={`Serving ${data.city}, ${data.state} — free consultation, transparent pricing`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
