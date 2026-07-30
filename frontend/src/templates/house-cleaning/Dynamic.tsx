import { useMemo, useRef } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { Phone, Sparkles, Droplets, Wind, Home, Leaf, ShieldCheck, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell/StudioEnvironment imports here —
// this tier is pure SVG + Framer Motion, a genuinely different rendering
// technique from Cinematic's WebGL scene, not a dialed-down copy of it.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#12181A'
const MINT = '#4FD9C4'
const ICE = '#E4F5F0'
const DUST_A = '#4B5250'
const DUST_B = '#5E6461'
const FLOOR_DULL = '#3D4240'

const palette: SectionPalette = {
  accent: MINT,
  accent2: ICE,
  text: ICE,
  textMuted: `${ICE}b3`,
  surface: `${ICE}0d`,
  surfaceBorder: `${ICE}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Bonded & Insured', icon: ShieldCheck },
  { label: 'Eco-Friendly Products Available', icon: Leaf },
  { label: 'Satisfaction Guaranteed', icon: BadgeCheck },
]

const serviceIcons = [Sparkles, Droplets, Wind, Home, Leaf]

// ─── "The Fresh Start" — flat SVG re-execution, zero WebGL ─────────────────
// Same concept as Cinematic (debris motes converge toward a single off-frame
// point while a floor lerps from dull to glossy, then a mist rises) told
// with a genuinely different technique: looping SVG circles/rects animate
// their own cx/cy/scale/opacity via Framer Motion keyframes, converging
// toward one fixed point positioned just outside the viewBox, each with its
// own stagger, plus a short trailing streak line per mote. The floor is a
// single flat polygon whose fill crossfades through several color stops
// (never a single discrete two-state swap) while a soft diagonal sheen band
// sweeps across it once, selling the glossy finish. No 3D, no clip-path
// reveal, no lathe/revolve — every shape is a static flat SVG primitive;
// only position/scale/opacity/fill attributes animate.
//
// These coordinates and the off-canvas convergence point are authored
// directly in this 2D system (SVG's y-axis increases DOWNWARD) — not ported
// from Cinematic's Y-up Three.js scene — so no cross-coordinate re-derivation
// is needed here.

const VIEW_W = 460
const VIEW_H = 340

// Floor + baseboard-hint polygon, drawn as a simple flat trapezoid with a
// thin raised strip along its back edge.
const FLOOR_POLY = `40,300 90,150 370,150 420,300`
const BASEBOARD_POLY = `90,150 370,150 366,140 94,140`

// The convergence point sits just outside the right edge of the viewBox —
// the "vacuum nozzle" is implied, never drawn.
const VACUUM = { x: 512, y: 96 }

interface MoteDef {
  shape: 'circle' | 'rect'
  x: number
  y: number
  size: number
  rot: number
  delay: number
  color: string
}

// Scattered across the floor trapezoid — count kept modest for a crisp SVG
// loop; every mote gets its own position/size/rotation/delay, never a grid.
function buildMotes(count: number): MoteDef[] {
  const motes: MoteDef[] = []
  for (let i = 0; i < count; i++) {
    const t = Math.random()
    const y = 160 + t * 130
    const spread = 110 + t * 190
    const x = 230 + (Math.random() - 0.5) * spread
    motes.push({
      shape: Math.random() < 0.5 ? 'circle' : 'rect',
      x,
      y,
      size: 3.5 + Math.random() * 4.5,
      rot: Math.random() * 90,
      delay: Math.random() * 0.55,
      color: Math.random() < 0.5 ? DUST_A : DUST_B,
    })
  }
  return motes
}

const LOOP = { duration: 8, repeat: Infinity, repeatDelay: 1, ease: 'easeInOut' as const }

function moteKeyframes(delay: number) {
  // Converge window occupies the first ~60% of the loop; each mote's own
  // travel starts at `delay` within that window and always finishes by 0.6,
  // so motes never appear frozen mid-flight when the loop restarts.
  const start = 0.03 + delay * 0.32
  const end = 0.6
  return { start, end }
}

// Circle motes keyframe cx/cy directly. Rect motes (below) can't cleanly
// keyframe cx/cy since SVG rects use x/y top-left, so they're driven via a
// wrapping <motion.g> translate instead — kept as a separate component
// rather than branching prop shapes inside one shared element.
function MoteAndTrail({ def, reducedMotion, play }: { def: MoteDef; reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const { start, end } = moteKeyframes(def.delay)
  const dx = VACUUM.x - def.x
  const dy = VACUUM.y - def.y
  const dist = Math.hypot(dx, dy) || 1
  const ux = dx / dist
  const uy = dy / dist
  const trailLen = def.size * 3.4
  // Trail sits behind the mote (opposite the travel direction) and only
  // shows up mid-flight, fading in and out around its own small window.
  const trailMid = (start + end) / 2
  const trailStartT = start + (end - start) * 0.15
  const trailEndT = start + (end - start) * 0.85

  const cxKf = { times: [0, start, end, 1], values: [def.x, def.x, VACUUM.x, VACUUM.x] }
  const cyKf = { times: [0, start, end, 1], values: [def.y, def.y, VACUUM.y, VACUUM.y] }
  const scaleKf = { times: [0, start, end - 0.06, end, 1], values: [1, 1, 0.15, 0.02, 0.02] }
  const opacityKf = { times: [0, start, end - 0.08, end, 1], values: [1, 1, 0.3, 0, 0] }
  const trailOpacityKf = { times: [0, trailStartT, trailMid, trailEndT, 1], values: [0, 0.5, 0.65, 0, 0] }

  return (
    <g>
      {/* trailing streak — a thin additive-feeling line behind the mote's path */}
      <motion.line
        x1={def.x - ux * trailLen}
        y1={def.y - uy * trailLen}
        x2={def.x}
        y2={def.y}
        stroke={ICE}
        strokeWidth={1.4}
        strokeLinecap="round"
        initial={{ opacity: 0 }}
        animate={shouldAnimate ? { opacity: trailOpacityKf.values } : { opacity: 0 }}
        transition={shouldAnimate ? { ...LOOP, times: trailOpacityKf.times } : undefined}
        style={{ mixBlendMode: 'screen' }}
      />
      <motion.circle
        r={def.size}
        fill={def.color}
        initial={{ cx: def.x, cy: def.y, opacity: 1 }}
        animate={
          shouldAnimate
            ? { cx: cxKf.values, cy: cyKf.values, scale: scaleKf.values, opacity: opacityKf.values }
            : { cx: def.x, cy: def.y, opacity: reducedMotion ? 0 : 1 }
        }
        transition={shouldAnimate ? { ...LOOP, times: cxKf.times } : undefined}
        style={{ transformOrigin: `${def.x}px ${def.y}px` }}
      />
    </g>
  )
}

// Rect motes can't cleanly keyframe cx/cy (SVG rects use x/y top-left), so
// they're driven with a wrapping <motion.g> translate instead — kept as a
// separate component to avoid branching prop shapes inside one element.
function RectMote({ def, reducedMotion, play }: { def: MoteDef; reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const { start, end } = moteKeyframes(def.delay)
  const dx = VACUUM.x - def.x
  const dy = VACUUM.y - def.y
  const dist = Math.hypot(dx, dy) || 1
  const ux = dx / dist
  const uy = dy / dist
  const trailLen = def.size * 3.4
  const trailMid = (start + end) / 2
  const trailStartT = start + (end - start) * 0.15
  const trailEndT = start + (end - start) * 0.85

  const xKf = { times: [0, start, end, 1], values: [0, 0, dx, dx] }
  const yKf = { times: [0, start, end, 1], values: [0, 0, dy, dy] }
  const scaleKf = { times: [0, start, end - 0.06, end, 1], values: [1, 1, 0.15, 0.02, 0.02] }
  const opacityKf = { times: [0, start, end - 0.08, end, 1], values: [1, 1, 0.3, 0, 0] }
  const trailOpacityKf = { times: [0, trailStartT, trailMid, trailEndT, 1], values: [0, 0.5, 0.65, 0, 0] }

  return (
    <g>
      <motion.line
        x1={def.x - ux * trailLen}
        y1={def.y - uy * trailLen}
        x2={def.x}
        y2={def.y}
        stroke={ICE}
        strokeWidth={1.4}
        strokeLinecap="round"
        initial={{ opacity: 0 }}
        animate={shouldAnimate ? { opacity: trailOpacityKf.values } : { opacity: 0 }}
        transition={shouldAnimate ? { ...LOOP, times: trailOpacityKf.times } : undefined}
        style={{ mixBlendMode: 'screen' }}
      />
      <motion.g
        initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
        animate={
          shouldAnimate
            ? { x: xKf.values, y: yKf.values, scale: scaleKf.values, opacity: opacityKf.values }
            : { opacity: reducedMotion ? 0 : 1 }
        }
        transition={shouldAnimate ? { ...LOOP, times: xKf.times } : undefined}
        style={{ transformOrigin: `${def.x}px ${def.y}px` }}
      >
        <rect
          x={def.x - def.size * 0.8}
          y={def.y - def.size * 0.8}
          width={def.size * 1.6}
          height={def.size * 1.6}
          rx={def.size * 0.3}
          fill={def.color}
          transform={`rotate(${def.rot} ${def.x} ${def.y})`}
        />
      </motion.g>
    </g>
  )
}

const FLOOR_FILL_KF = { times: [0, 0.42, 0.62, 0.78, 1], values: [FLOOR_DULL, FLOOR_DULL, '#8a9a95', '#d8ece7', ICE] }
const BASEBOARD_FILL_KF = { times: [0, 0.42, 0.7, 1], values: [FLOOR_DULL, FLOOR_DULL, '#b9c9c4', ICE] }
const SHEEN_TIMES = [0, 0.66, 0.78, 0.9, 1]
const SHEEN_X = [-140, -140, 260, 660, 660]
const SHEEN_OPACITY = [0, 0, 0.5, 0, 0]
const MIST_OPACITY = { times: [0, 0.72, 0.85, 1], values: [0, 0, 0.5, 0.5] }

function CleaningIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const motes = useMemo(() => buildMotes(16), [])

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="Scattered debris motes drift off toward one point while the floor brightens from dull to glossy">
      <defs>
        <clipPath id="housecleaning-floor-clip">
          <polygon points={FLOOR_POLY} />
        </clipPath>
      </defs>

      {/* floor — fill crossfades through several stops rather than a single
          discrete swap, echoing a continuous material lerp */}
      <motion.polygon
        points={FLOOR_POLY}
        stroke="#0a0d0c"
        strokeWidth={1.5}
        strokeLinejoin="round"
        initial={{ fill: FLOOR_DULL }}
        animate={shouldAnimate ? { fill: FLOOR_FILL_KF.values } : { fill: reducedMotion ? ICE : FLOOR_DULL }}
        transition={shouldAnimate ? { ...LOOP, times: FLOOR_FILL_KF.times } : undefined}
      />

      {/* baseboard hint */}
      <motion.polygon
        points={BASEBOARD_POLY}
        stroke="#0a0d0c"
        strokeWidth={1}
        strokeLinejoin="round"
        initial={{ fill: FLOOR_DULL }}
        animate={shouldAnimate ? { fill: BASEBOARD_FILL_KF.values } : { fill: reducedMotion ? ICE : FLOOR_DULL }}
        transition={shouldAnimate ? { ...LOOP, times: BASEBOARD_FILL_KF.times } : undefined}
      />

      {/* diagonal sheen sweep, clipped to the floor — a cosmetic gloss cue,
          not a gate; the floor's own fill keyframes above are what carry the
          material-state change */}
      <g clipPath="url(#housecleaning-floor-clip)">
        <motion.rect
          y={130} width={70} height={190}
          fill={ICE}
          initial={{ x: SHEEN_X[0], opacity: 0 }}
          animate={shouldAnimate ? { x: SHEEN_X, opacity: SHEEN_OPACITY } : { x: SHEEN_X[3], opacity: 0 }}
          transition={shouldAnimate ? { ...LOOP, times: SHEEN_TIMES } : undefined}
          transform="skewX(-18)"
          style={{ mixBlendMode: 'screen' }}
        />
      </g>

      {/* debris motes converging toward the off-canvas vacuum point */}
      {motes.map((m, i) =>
        m.shape === 'circle'
          ? <MoteAndTrail key={i} def={m} reducedMotion={reducedMotion} play={play} />
          : <RectMote key={i} def={m} reducedMotion={reducedMotion} play={play} />
      )}

      {/* mint mist wisp — rises gently once the floor reads as clean */}
      <motion.circle
        cx={230} cy={210} r={30}
        fill={MINT}
        initial={{ opacity: 0, cy: 210 }}
        animate={shouldAnimate ? { opacity: MIST_OPACITY.values, cy: [210, 210, 150, 120] } : { opacity: reducedMotion ? 0.4 : 0 }}
        transition={shouldAnimate ? { ...LOOP, times: MIST_OPACITY.times } : undefined}
        style={{ filter: 'blur(14px)', mixBlendMode: 'screen' }}
      />
    </svg>
  )
}

function DynamicHeroVisual({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { once: true, amount: 0.3 })
  return (
    <div ref={containerRef} className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 50% 42%, ${MINT}14, transparent 60%), ${BASE}` }}
      />
      <GlowShapes />
      <div className="absolute inset-0 flex items-center justify-center px-6">
        <div className="w-full max-w-lg opacity-95">
          <CleaningIllustration reducedMotion={reducedMotion} play={inView} />
        </div>
      </div>
    </div>
  )
}

function GlowShapes() {
  return (
    <>
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 560, height: 560, left: '4%', top: '52%', background: `radial-gradient(circle, ${MINT}26, transparent 70%)`, filter: 'blur(70px)' }}
      />
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 460, height: 460, right: '2%', top: '18%', background: `radial-gradient(circle, ${ICE}1f, transparent 70%)`, filter: 'blur(60px)' }}
      />
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 640, height: 640, left: '32%', bottom: '-260px', background: `radial-gradient(circle, ${MINT}22, transparent 70%)`, filter: 'blur(80px)' }}
      />
    </>
  )
}

function BeamCta({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="housecleaning-cta-beam inline-flex">
      <span
        className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 text-base font-semibold housecleaning-cta-beam-inner"
        style={{ fontFamily: SANS, background: MINT, color: BASE }}
      >
        {children}
      </span>
    </a>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative flex flex-col items-center text-center max-w-2xl px-6" style={{ color: ICE }}>
      <div
        className="absolute -inset-x-10 -inset-y-8 -z-10 pointer-events-none"
        style={{ background: `radial-gradient(ellipse 70% 65% at 50% 50%, ${BASE}b3, transparent 72%)` }}
      />
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${MINT}66`, background: `${MINT}1a`, color: ICE }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY, textShadow: `0 2px 24px ${BASE}` }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${ICE}c9`, textShadow: `0 1px 16px ${BASE}` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 items-center">
        <BeamCta href={`tel:${data.phone}`}>
          <Phone size={18} />
          {data.hero.cta}
        </BeamCta>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${ICE}40`, color: ICE }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

/** Section-level scroll reveal — a thin wrapper so this tier still gets its
 * own scroll choreography without touching the shared library's internals. */
function Reveal({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.2 })
  const reducedMotion = useReducedMotion() ?? false
  return (
    <motion.div
      ref={ref}
      initial={reducedMotion ? undefined : { opacity: 0, y: 24 }}
      animate={reducedMotion ? undefined : inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = useReducedMotion() ?? false

  return (
    <div style={{ fontFamily: SANS, background: BASE, color: ICE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${ICE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: ICE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: MINT, color: BASE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — bespoke centered, full-bleed looping SVG scene; no shared hero
          wrapper. The visual fills the section, hero copy is a DOM sibling
          placed AFTER it within this same relative section. */}
      <section className="relative" style={{ minHeight: '100vh' }}>
        <DynamicHeroVisual reducedMotion={reducedMotion} />
        <div className="relative z-10 min-h-screen flex items-center justify-center">
          <HeroCopy data={data} />
        </div>
      </section>

      {/* Trust — TR2 BadgeRow */}
      <Reveal>
        <BadgeRow badges={trustBadges} palette={palette} />
      </Reveal>

      {/* Services — S5 HorizontalScroll */}
      <Reveal>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Cleaning Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B3 ComparisonTable */}
      <Reveal>
        <ComparisonTable
          items={data.benefits}
          palette={palette}
          businessName={data.business_name}
          title={`Why ${data.city} Chooses ${data.business_name}`}
        />
      </Reveal>

      {/* Process — P2 HorizontalTimeline */}
      <Reveal>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="Our Cleaning Process" />
      </Reveal>

      {/* Testimonials — T3 MarqueeTicker */}
      <Reveal>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </Reveal>

      {/* FAQ — F1 StaticList */}
      <Reveal>
        <StaticList items={data.faq} palette={palette} title="Cleaning Questions" />
      </Reveal>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Come Home To Clean."
        subline={`Bonded & insured cleaning for ${data.city}, ${data.state} — eco-friendly products available, satisfaction guaranteed.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${ICE}66`, borderTop: `1px solid ${ICE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>

      <style>{`
        .housecleaning-cta-beam {
          position: relative;
          border-radius: 9999px;
          padding: 2px;
          overflow: hidden;
        }
        .housecleaning-cta-beam::before {
          content: '';
          position: absolute;
          inset: -45%;
          background: conic-gradient(from 0deg, ${MINT}, ${ICE} 30%, transparent 55%, ${MINT} 100%);
          animation: housecleaning-cta-spin 5s linear infinite;
          z-index: 0;
        }
        .housecleaning-cta-beam-inner {
          position: relative;
          z-index: 1;
        }
        @keyframes housecleaning-cta-spin {
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .housecleaning-cta-beam::before { animation: none; }
        }
      `}</style>
    </div>
  )
}
