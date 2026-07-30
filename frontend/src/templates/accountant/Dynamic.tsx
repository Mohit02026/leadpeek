import { motion, useReducedMotion } from 'framer-motion'
import { Phone, Scale } from 'lucide-react'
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
const PAPER = '#EDE6D6'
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

// ─── Flat SVG balance scale — the same "Balance" story as Cinematic (a tipped
// scale piled with crumpled receipts levels out as neat ledger blocks replace
// the mess) told with a genuinely different, zero-WebGL technique: a single
// continuously-looping ambient animation (tip → level → hold → tip again),
// not a scroll-linked scrub. Beam rotation and pan translation are both
// hand-authored keyframes sharing one timeline rather than derived from a
// live trigonometry sync, and papers/ledgers live as local children of each
// pan group so they automatically track its translation. ───────────────────

const FULCRUM = { x: 250, y: 180 }
const HALF_LENGTH = 160
const PAN_DROP = 110
const TIP_DEG = -18

// Precomputed beam-end positions at the tipped and level states (world
// space), used to drive each pan group's own translate keyframes so both
// stay in lockstep with the beam's rotation without re-deriving trig at
// render time.
const RAD = (TIP_DEG * Math.PI) / 180
const LEFT_TIPPED = { x: FULCRUM.x + -HALF_LENGTH * Math.cos(RAD), y: FULCRUM.y + -HALF_LENGTH * Math.sin(RAD) }
const RIGHT_TIPPED = { x: FULCRUM.x + HALF_LENGTH * Math.cos(RAD), y: FULCRUM.y + HALF_LENGTH * Math.sin(RAD) }
const LEFT_LEVEL = { x: FULCRUM.x - HALF_LENGTH, y: FULCRUM.y }
const RIGHT_LEVEL = { x: FULCRUM.x + HALF_LENGTH, y: FULCRUM.y }

const LOOP_DURATION = 7
const LOOP_TIMES = [0, 0.42, 0.72, 1]

// Hand-authored crumpled-paper shapes (irregular polygons, varied size /
// rotation / position) piled on the left pan — never uniform identical
// copies. Coordinates are local to the left pan group's origin.
const PAPERS: { d: string; rot: number }[] = [
  { d: 'M -22,-4 L -8,-14 L 6,-8 L 4,6 L -14,10 Z', rot: -8 },
  { d: 'M -4,-18 L 12,-16 L 18,-2 L 8,10 L -8,6 Z', rot: 14 },
  { d: 'M -30,6 L -18,-6 L -6,-2 L -8,12 L -24,16 Z', rot: -22 },
  { d: 'M 10,-4 L 24,-10 L 30,4 L 22,14 L 8,10 Z', rot: 10 },
  { d: 'M -12,10 L 2,2 L 14,10 L 10,22 L -6,22 Z', rot: 26 },
  { d: 'M -26,-16 L -14,-22 L -4,-14 L -10,-4 L -24,-4 Z', rot: -6 },
  { d: 'M 4,-20 L 16,-24 L 22,-14 L 14,-6 L 2,-10 Z', rot: 32 },
  { d: 'M -6,-8 L 8,-12 L 12,0 L 2,8 L -10,4 Z', rot: -30 },
  { d: 'M -18,18 L -4,12 L 6,20 L 0,30 L -16,28 Z', rot: 4 },
  { d: 'M 16,6 L 28,2 L 32,16 L 22,24 L 12,18 Z', rot: -14 },
]

// Ledger blocks — 4 per pan, small stacked rects with slight jitter so the
// "neat" state still shows real variation, just far less than the pile.
function ledgerBlocks(side: 'left' | 'right') {
  const jitters = [-1.5, 1, -0.5, 1.5]
  return jitters.map((jx, i) => ({
    x: jx,
    y: -8 - i * 11,
    w: 46 - i * 1.5,
    h: 9,
    fill: side === 'left' ? EMERALD_DEEP : NAVY_BOOK,
  }))
}

const LEFT_LEDGERS = ledgerBlocks('left')
const RIGHT_LEDGERS = ledgerBlocks('right')

function BalanceHeroIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const beamAnimate = reducedMotion ? undefined : { rotate: [TIP_DEG, 0, 0, TIP_DEG] }
  const beamTransition = reducedMotion
    ? undefined
    : { duration: LOOP_DURATION, times: LOOP_TIMES, repeat: Infinity, repeatDelay: 0.5, ease: 'easeInOut' as const }

  const leftPanAnimate = reducedMotion
    ? undefined
    : { x: [LEFT_TIPPED.x, LEFT_LEVEL.x, LEFT_LEVEL.x, LEFT_TIPPED.x], y: [LEFT_TIPPED.y + PAN_DROP, LEFT_LEVEL.y + PAN_DROP, LEFT_LEVEL.y + PAN_DROP, LEFT_TIPPED.y + PAN_DROP] }
  const rightPanAnimate = reducedMotion
    ? undefined
    : { x: [RIGHT_TIPPED.x, RIGHT_LEVEL.x, RIGHT_LEVEL.x, RIGHT_TIPPED.x], y: [RIGHT_TIPPED.y + PAN_DROP, RIGHT_LEVEL.y + PAN_DROP, RIGHT_LEVEL.y + PAN_DROP, RIGHT_TIPPED.y + PAN_DROP] }
  const panTransition = reducedMotion
    ? undefined
    : { duration: LOOP_DURATION, times: LOOP_TIMES, repeat: Infinity, repeatDelay: 0.5, ease: 'easeInOut' as const }

  const paperInitial = reducedMotion ? { opacity: 0 } : { opacity: 1, scale: 1 }
  const paperAnimate = reducedMotion ? { opacity: 0 } : { opacity: [1, 0, 0, 1], scale: [1, 0.2, 0.2, 1] }
  const ledgerInitial = reducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.3 }
  const ledgerAnimate = reducedMotion ? { opacity: 1, scale: 1 } : { opacity: [0, 1, 1, 0], scale: [0.3, 1, 1, 0.3] }
  const contentTransition = reducedMotion
    ? undefined
    : { duration: LOOP_DURATION, times: LOOP_TIMES, repeat: Infinity, repeatDelay: 0.5, ease: 'easeInOut' as const }

  const ringGlowInitial = reducedMotion ? { opacity: 0.7 } : { opacity: 0.35 }
  const ringGlowAnimate = reducedMotion ? { opacity: 0.7 } : { opacity: [0.35, 0.9, 0.9, 0.35] }

  // Reduced motion: render the settled, balanced state as a static initial
  // pose with no `animate` prop at all, rather than animating to it.
  const leftPanInitial = reducedMotion
    ? { x: LEFT_LEVEL.x, y: LEFT_LEVEL.y + PAN_DROP }
    : { x: LEFT_TIPPED.x, y: LEFT_TIPPED.y + PAN_DROP }
  const rightPanInitial = reducedMotion
    ? { x: RIGHT_LEVEL.x, y: RIGHT_LEVEL.y + PAN_DROP }
    : { x: RIGHT_TIPPED.x, y: RIGHT_TIPPED.y + PAN_DROP }
  const beamInitial = reducedMotion ? { rotate: 0 } : { rotate: TIP_DEG }

  return (
    <svg viewBox="0 0 500 500" className="w-full h-full">
      <defs>
        <filter id="acctGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* base */}
      <ellipse cx={FULCRUM.x} cy={430} rx={95} ry={16} fill="#12203a" stroke={NAVY_BOOK} strokeWidth={1.5} />
      <motion.ellipse cx={FULCRUM.x} cy={430} rx={80} ry={11} fill="none" stroke={BRASS} strokeWidth={2} filter="url(#acctGlow)" initial={ringGlowInitial} animate={ringGlowAnimate} transition={contentTransition} />

      {/* stand */}
      <path d={`M ${FULCRUM.x - 10},${FULCRUM.y + 4} L ${FULCRUM.x - 16},420 L ${FULCRUM.x + 16},420 L ${FULCRUM.x + 10},${FULCRUM.y + 4} Z`} fill={EMERALD} />

      {/* beam, rotating about the fulcrum */}
      <motion.g style={{ transformOrigin: `${FULCRUM.x}px ${FULCRUM.y}px` }} initial={beamInitial} animate={beamAnimate} transition={beamTransition}>
        <rect x={FULCRUM.x - HALF_LENGTH} y={FULCRUM.y - 4} width={HALF_LENGTH * 2} height={8} rx={3} fill="#232c3f" />
        <rect x={FULCRUM.x - HALF_LENGTH + 6} y={FULCRUM.y - 5.5} width={HALF_LENGTH * 2 - 12} height={2.5} fill={BRASS} opacity={0.8} />
        <line x1={FULCRUM.x - HALF_LENGTH} y1={FULCRUM.y} x2={FULCRUM.x - HALF_LENGTH} y2={FULCRUM.y + PAN_DROP} stroke={SILVER} strokeWidth={2} />
        <line x1={FULCRUM.x + HALF_LENGTH} y1={FULCRUM.y} x2={FULCRUM.x + HALF_LENGTH} y2={FULCRUM.y + PAN_DROP} stroke={SILVER} strokeWidth={2} />
      </motion.g>

      {/* fulcrum joint */}
      <circle cx={FULCRUM.x} cy={FULCRUM.y} r={9} fill={BRASS} filter="url(#acctGlow)" />

      {/* left pan */}
      <motion.g initial={leftPanInitial} animate={leftPanAnimate} transition={panTransition}>
        <ellipse cx={0} cy={0} rx={55} ry={13} fill={SILVER} stroke="#aeb4bf" strokeWidth={1.5} />
        <motion.g initial={paperInitial} animate={paperAnimate} transition={contentTransition}>
          {PAPERS.map((p, i) => (
            <path key={i} d={p.d} fill={PAPER} stroke="#c9beaa" strokeWidth={0.75} transform={`rotate(${p.rot})`} />
          ))}
        </motion.g>
        <motion.g initial={ledgerInitial} animate={ledgerAnimate} transition={contentTransition}>
          {LEFT_LEDGERS.map((b, i) => (
            <g key={i}>
              <rect x={b.x - b.w / 2} y={b.y - b.h / 2} width={b.w} height={b.h} rx={1.5} fill={b.fill} />
              <rect x={b.x + b.w / 2 - 3} y={b.y - b.h / 2} width={2.2} height={b.h} fill={BRASS} />
            </g>
          ))}
        </motion.g>
      </motion.g>

      {/* right pan */}
      <motion.g initial={rightPanInitial} animate={rightPanAnimate} transition={panTransition}>
        <ellipse cx={0} cy={0} rx={55} ry={13} fill={SILVER} stroke="#aeb4bf" strokeWidth={1.5} />
        <motion.g initial={ledgerInitial} animate={ledgerAnimate} transition={contentTransition}>
          {RIGHT_LEDGERS.map((b, i) => (
            <g key={i}>
              <rect x={b.x - b.w / 2} y={b.y - b.h / 2} width={b.w} height={b.h} rx={1.5} fill={b.fill} />
              <rect x={b.x + b.w / 2 - 3} y={b.y - b.h / 2} width={2.2} height={b.h} fill={BRASS} />
            </g>
          ))}
        </motion.g>
      </motion.g>
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = Boolean(useReducedMotion())
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[50vh] flex items-center justify-center" style={{ background: `radial-gradient(ellipse at 50% 55%, rgba(212,175,55,0.1), transparent 62%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}>
      <div className="w-full h-full max-w-lg">
        <BalanceHeroIllustration reducedMotion={reducedMotion} />
      </div>
    </div>
  )
}

// ─── Hero copy — left-aligned to sit beside the SplitScreen visual ──────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${BRASS}55`, background: 'rgba(5,8,16,0.55)', color: BRASS }}
      >
        <Scale size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: EMERALD }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
      <p style={{ color: TEXT_MUTED, fontFamily: SANS }} className="mt-6 text-xs uppercase tracking-wider">
        Certified &amp; Licensed · Free Consultation · Clear, Transparent Pricing
      </p>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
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

      {/* Hero — H2 SplitScreen. Flat SVG balance scale, continuously looping
          (tip → level → hold → tip again) — a genuinely different technique
          from Cinematic's scroll-scrubbed WebGL scene, not a dialed-down copy
          of it. */}
      <SplitScreen palette={palette} visualSide="right" minHeight="85vh" visual={<DynamicHeroVisual />} copy={<HeroCopy data={data} />} />

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={TRUST_STATS} palette={palette} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="Services, Itemized"
        subtitle={`Accounting services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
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
