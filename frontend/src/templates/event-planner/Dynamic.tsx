import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, PartyPopper, Utensils, Music4, Camera as CameraIcon, Flower2, CalendarCheck, Handshake } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import Checklist from '../shared/sections/benefits/Checklist'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const AUBERGINE = '#211320'
const AUBERGINE_DEEP = '#170f18'
const GOLD = '#D4AF6A'
const BLUSH = '#E8B4C0'
const CREAM = '#F6EEE9'
const CREAM_MUTED = `${CREAM}b3`

const palette: SectionPalette = {
  accent: GOLD,
  accent2: BLUSH,
  text: CREAM,
  textMuted: CREAM_MUTED,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}14`,
  pageBg: AUBERGINE,
  displayFont: SERIF,
  bodyFont: SANS,
}

const TRUST_STATS: TrustStatDef[] = [
  { label: 'Events Planned', target: 450, suffix: '+' },
  { label: 'Vendor Partners', target: 60, suffix: '+' },
  { label: 'Years Coordinating', target: 12, suffix: '+' },
  { label: '5-Star Reviews', target: 300, suffix: '+' },
]

const serviceIcons = [PartyPopper, Utensils, Music4, CameraIcon, Flower2]

// ─── "The Reveal" — flat SVG/Framer Motion re-execution, zero WebGL ────────
// Same empty-venue-fills-in story as Cinematic, told with a genuinely
// different technique: a looping SVG + Framer Motion keyframe cycle (not
// scroll-linked) instead of a scroll-scrubbed three.js scene. Three
// heterogeneous prop types still build in during their own staggered
// windows of the loop, each with its own distinct animated property —
// festoon bulbs crossfade color/opacity, drape panels scale vertically from
// a fixed top anchor, centerpieces translate+scale up from the floor line
// with a separately-spinning orbit accent. SVG's y-axis increases DOWNWARD,
// the opposite of the Cinematic tier's Y-up three.js scene — every
// direction below (sag, unfurl, rise) has been re-derived for that, not
// copied from the 3D file. ──────────────────────────────────────────────────

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1)
  return t * t * (3 - 2 * t)
}

/** Bakes a continuous smoothstep ramp into keyframe values sampled at each of
 * the shared TIMES points, for use directly as a Framer Motion `animate`
 * array (paired with `transition={{ times: TIMES, ... }}`). */
function keyframesFor(range: [number, number], times: number[]): number[] {
  return times.map((tt) => smoothstep(range[0], range[1], tt))
}

/** Given a phase's overall window and an item's index among its siblings,
 * returns that item's own local sub-window — the same staggering logic used
 * in the Cinematic tier's per-instance `range` props. */
function localWindow(range: [number, number], index: number, count: number): [number, number] {
  const span = range[1] - range[0]
  const start = range[0] + (index / Math.max(count, 1)) * span * 0.5
  const end = Math.min(start + span * 0.65, range[1])
  return [start, end]
}

const LIGHTS_RANGE: [number, number] = [0, 0.4]
const DRAPES_RANGE: [number, number] = [0.3, 0.7]
const CENTERPIECES_RANGE: [number, number] = [0.6, 1.0]

const TIMES = [0, 0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1]
const LOOP_TRANSITION = { duration: 9, repeat: Infinity, repeatDelay: 1.5, times: TIMES, ease: 'easeInOut' as const }

// ─── Venue shell — bare floor band + faint dashed perimeter + corner ticks,
// deliberately sparse, static throughout. ──────────────────────────────────

const VENUE_LEFT = 55
const VENUE_RIGHT = 425
const VENUE_TOP = 55
const FLOOR_TOP = 250
const FLOOR_BOTTOM = 278

function VenueShell() {
  return (
    <g>
      <rect x={VENUE_LEFT} y={FLOOR_TOP} width={VENUE_RIGHT - VENUE_LEFT} height={FLOOR_BOTTOM - FLOOR_TOP} fill={AUBERGINE_DEEP} />
      <rect
        x={VENUE_LEFT} y={VENUE_TOP} width={VENUE_RIGHT - VENUE_LEFT} height={FLOOR_TOP - VENUE_TOP}
        fill="none" stroke={GOLD} strokeOpacity={0.16} strokeDasharray="5 6"
      />
      {[VENUE_LEFT, VENUE_RIGHT].map((x) => (
        <g key={x}>
          <line x1={x} y1={VENUE_TOP} x2={x} y2={FLOOR_TOP} stroke={GOLD} strokeOpacity={0.14} strokeDasharray="3 5" />
        </g>
      ))}
    </g>
  )
}

// ─── Prop 1: festoon string-lights — bulbs sampled along a quadratic-bezier
// sag curve, each crossfading from a dim base circle to a bright ignited
// glow at its own threshold (position-along-string + per-string offset). In
// SVG, y increases downward, so "sagging toward the floor" means the curve's
// midpoint control y must be LARGER than its anchors — the opposite sign
// from the Cinematic tier's Y-up three.js scene, where sag SUBTRACTS from y. ─

interface StringDef {
  x1: number; y1: number; x2: number; y2: number; sagY: number; bulbCount: number; phaseOffset: number
}

const STRING_DEFS: StringDef[] = [
  { x1: 70, y1: 78, x2: 410, y2: 70, sagY: 60, bulbCount: 9, phaseOffset: 0 },
  { x1: 70, y1: 100, x2: 410, y2: 92, sagY: 46, bulbCount: 8, phaseOffset: 0.08 },
  { x1: 110, y1: 118, x2: 370, y2: 118, sagY: 30, bulbCount: 7, phaseOffset: 0.16 },
]

function quadPoint(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, t: number) {
  const mt = 1 - t
  return {
    x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
    y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2,
  }
}

function FestoonString({ def, reducedMotion, play }: { def: StringDef; reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  // Control point sags DOWN (larger y) from the anchor midline — correct
  // for SVG's downward-increasing y axis.
  const cx = (def.x1 + def.x2) / 2
  const cy = (def.y1 + def.y2) / 2 + def.sagY
  const cablePath = `M ${def.x1} ${def.y1} Q ${cx} ${cy} ${def.x2} ${def.y2}`

  const bulbs = Array.from({ length: def.bulbCount }, (_, i) => {
    const t = def.bulbCount === 1 ? 0.5 : i / (def.bulbCount - 1)
    return { t, ...quadPoint(def.x1, def.y1, cx, cy, def.x2, def.y2, t) }
  })

  return (
    <g>
      <path d={cablePath} fill="none" stroke="#3a2a35" strokeWidth={1} />
      {bulbs.map((b, i) => {
        const [r0, r1] = LIGHTS_RANGE
        const span = r1 - r0
        const threshold = r0 + def.phaseOffset + b.t * (span - def.phaseOffset) * 0.94
        const window: [number, number] = [Math.max(threshold - 0.02, 0), Math.min(threshold + 0.02, 1)]
        const ignite = shouldAnimate ? keyframesFor(window, TIMES) : reducedMotion ? [1] : [0]
        return (
          <g key={i}>
            <circle cx={b.x} cy={b.y} r={3.4} fill="#4a3f42" />
            <motion.circle
              cx={b.x} cy={b.y} r={5.5} fill={GOLD}
              initial={{ opacity: reducedMotion ? 0.9 : 0 }}
              animate={{ opacity: shouldAnimate ? ignite.map((v) => v * 0.9) : reducedMotion ? [0.9] : [0] }}
              transition={shouldAnimate ? LOOP_TRANSITION : undefined}
              style={{ mixBlendMode: 'screen' }}
            />
          </g>
        )
      })}
    </g>
  )
}

// ─── Prop 2: fabric drape panels — vertical strips anchored at a fixed top
// edge, unfurling DOWNWARD via scaleY from 0 with transformOrigin pinned to
// the top anchor point (pixel values, matching the precedent for animating
// scale on SVG elements in this codebase). A rippled bottom edge stands in
// for the fold/wave displacement a shader would give a 3D cloth mesh. ───────

interface DrapeDef { x: number; width: number; height: number; index: number }

const DRAPE_DEFS: DrapeDef[] = [
  { x: 110, width: 46, height: 195, index: 0 },
  { x: 210, width: 50, height: 208, index: 1 },
  { x: 300, width: 44, height: 190, index: 2 },
  { x: 390, width: 46, height: 200, index: 3 },
]

const DRAPE_TOP_Y = 62

function DrapePanel({ def, reducedMotion, play }: { def: DrapeDef; reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const window = localWindow(DRAPES_RANGE, def.index, DRAPE_DEFS.length)
  const scaleKeys = shouldAnimate ? keyframesFor(window, TIMES) : reducedMotion ? [1] : [0.02]
  const half = def.width / 2

  // Rippled bottom hem (fold suggestion) — a static shape, not a
  // scroll-driven displacement, since this tier has no per-vertex geometry.
  const path = `M ${-half} 0 L ${half} 0 L ${half} ${def.height} Q ${half * 0.5} ${def.height - 10} ${half * 0.1} ${def.height} Q ${-half * 0.4} ${def.height + 8} ${-half} ${def.height} Z`

  return (
    <motion.g
      style={{ transformOrigin: `${def.x}px ${DRAPE_TOP_Y}px` }}
      initial={{ scaleY: reducedMotion ? 1 : 0.02 }}
      animate={{ scaleY: shouldAnimate ? scaleKeys.map((v) => Math.max(0.02, v)) : reducedMotion ? [1] : [0.02] }}
      transition={shouldAnimate ? LOOP_TRANSITION : undefined}
    >
      <path d={path} fill={BLUSH} fillOpacity={0.88} transform={`translate(${def.x}, ${DRAPE_TOP_Y})`} />
    </motion.g>
  )
}

// ─── Prop 3: centerpiece shapes — a vase silhouette (bezier profile, the SVG
// analog of the Cinematic tier's lathed vase) plus two orbiting accent dots,
// rising AND scaling up from the floor line. "Rising" in SVG means the
// group's y-translation DECREASES (toward smaller y = up the screen) — the
// opposite sign from the Cinematic tier's Y-up scene, where rising means y
// INCREASES. The orbit spin runs continuously and independently of the
// phase timeline, matching the Cinematic tier's clock-driven orbit. ────────

interface CenterpieceDef { x: number; scale: number; index: number; orbitRadius: number; orbitDuration: number }

const CENTERPIECE_DEFS: CenterpieceDef[] = [
  { x: 150, scale: 1.0, index: 0, orbitRadius: 16, orbitDuration: 7 },
  { x: 270, scale: 0.85, index: 1, orbitRadius: 13, orbitDuration: 9 },
  { x: 360, scale: 1.1, index: 2, orbitRadius: 18, orbitDuration: 6 },
]

const CENTERPIECE_FLOOR_Y = FLOOR_TOP
const CENTERPIECE_RISE_PX = 42

function VaseGlyph() {
  // A tapered vase silhouette drawn upward (decreasing local y) from its
  // base at local (0,0) — the SVG analog of the Cinematic tier's lathed
  // profile, mirrored so "up" is negative y in this local coordinate space.
  return (
    <path
      d="M -14,0 L 14,0 C 12,-6 8,-9 7,-14 C 15,-24 19,-34 14,-44 C 10,-48 -10,-48 -14,-44 C -19,-34 -15,-24 -7,-14 C -8,-9 -12,-6 -14,0 Z"
      fill={GOLD}
    />
  )
}

function Centerpiece({ def, reducedMotion, play }: { def: CenterpieceDef; reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const window = localWindow(CENTERPIECES_RANGE, def.index, CENTERPIECE_DEFS.length)
  const eased = shouldAnimate ? keyframesFor(window, TIMES) : reducedMotion ? [1] : [0.01]
  // Rising = smaller world y. Start pushed DOWN into the floor line
  // (+CENTERPIECE_RISE_PX) and ease to 0 (resting position) as the phase
  // completes.
  const yKeys = eased.map((v) => (1 - v) * CENTERPIECE_RISE_PX)
  const scaleKeys = eased.map((v) => Math.max(0.02, v) * def.scale)

  return (
    <motion.g
      style={{ transformOrigin: `${def.x}px ${CENTERPIECE_FLOOR_Y}px` }}
      initial={{ y: reducedMotion ? 0 : CENTERPIECE_RISE_PX, scale: reducedMotion ? def.scale : 0.02 }}
      animate={{
        y: shouldAnimate ? yKeys : reducedMotion ? [0] : [CENTERPIECE_RISE_PX],
        scale: shouldAnimate ? scaleKeys : reducedMotion ? [def.scale] : [0.02],
      }}
      transition={shouldAnimate ? LOOP_TRANSITION : undefined}
    >
      <g transform={`translate(${def.x}, ${CENTERPIECE_FLOOR_Y})`}>
        <VaseGlyph />
        <motion.g
          animate={{ rotate: 360 }}
          transition={{ duration: def.orbitDuration, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '0px -24px' }}
        >
          <circle cx={def.orbitRadius} cy={-24} r={3.2} fill={BLUSH} />
          <circle cx={-def.orbitRadius * 0.75} cy={-24} r={2.4} fill={BLUSH} opacity={0.85} />
        </motion.g>
      </g>
    </motion.g>
  )
}

function VenueRevealIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  return (
    <svg viewBox="0 0 480 340" className="w-full h-full" role="img" aria-label="An empty event venue fills in with string lights, drapery, and centerpieces">
      <defs>
        <linearGradient id="ep-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={AUBERGINE} />
          <stop offset="100%" stopColor="#2a1a29" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={480} height={340} fill="url(#ep-sky)" />

      <VenueShell />
      {STRING_DEFS.map((def, i) => (
        <FestoonString key={i} def={def} reducedMotion={reducedMotion} play={play} />
      ))}
      {DRAPE_DEFS.map((def, i) => (
        <DrapePanel key={i} def={def} reducedMotion={reducedMotion} play={play} />
      ))}
      {CENTERPIECE_DEFS.map((def, i) => (
        <Centerpiece key={i} def={def} reducedMotion={reducedMotion} play={play} />
      ))}
    </svg>
  )
}

function DynamicHeroVisual({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { once: true, amount: 0.3 })
  return (
    <div
      ref={containerRef}
      className="absolute inset-0 flex items-center justify-center px-6"
      style={{ background: `radial-gradient(ellipse at 30% 75%, ${GOLD}14, transparent 55%), radial-gradient(ellipse at 70% 25%, ${BLUSH}12, transparent 60%), ${AUBERGINE}` }}
    >
      <div className="w-full max-w-lg">
        <VenueRevealIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${GOLD}55`, background: `${GOLD}1a`, color: GOLD }}
      >
        <PartyPopper size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CREAM_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GOLD }}
          className="inline-flex items-center justify-center gap-2 text-[#211320] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CREAM}40`, color: CREAM }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: `${CREAM}a6` }}>
        <span className="inline-flex items-center gap-1.5"><CalendarCheck size={13} color={GOLD} /> Full-Service Coordination</span>
        <span className="inline-flex items-center gap-1.5"><Handshake size={13} color={GOLD} /> Established Vendor Network</span>
      </div>
    </div>
  )
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

function Reveal({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.2 })
  const reducedMotion = useReducedMotion() ?? false
  return (
    <motion.div
      ref={ref}
      initial={reducedMotion ? undefined : 'hidden'}
      animate={reducedMotion ? undefined : inView ? 'visible' : 'hidden'}
      variants={fadeUp}
    >
      {children}
    </motion.div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = useReducedMotion() ?? false

  return (
    <div style={{ fontFamily: SANS, background: AUBERGINE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${AUBERGINE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GOLD, color: AUBERGINE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — looping SVG venue-reveal illustration, asymmetric-anchored composition */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S5 HorizontalScroll */}
      <Reveal>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Services We Coordinate"
          subtitle={`Full-service event planning for ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B1 Checklist */}
      <Reveal>
        <Checklist items={data.benefits} palette={palette} title={`Why Host With ${data.business_name}`} />
      </Reveal>

      {/* Process — P3 StepWheel */}
      <Reveal>
        <StepWheel items={data.process_steps} palette={palette} title="Planning Your Event" />
      </Reveal>

      {/* Testimonials — T4 SplitFeatured */}
      <Reveal>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </Reveal>

      {/* FAQ — F1 StaticList */}
      <Reveal>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* Trust strip — TR1 CounterStrip */}
      <Reveal>
        <CounterStrip stats={TRUST_STATS} palette={palette} />
      </Reveal>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Let's Plan Something Unforgettable"
        subline={`Full-service coordination for ${data.city}, ${data.state} — day-of support available.`}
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
