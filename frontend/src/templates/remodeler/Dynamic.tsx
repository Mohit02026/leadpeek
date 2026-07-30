import { useRef } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { Phone, Hammer, Ruler, Home, Building2, ShieldCheck, PencilRuler, Wallet } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell/StudioEnvironment imports here —
// this tier is pure SVG + Framer Motion, a genuinely different rendering
// technique from Cinematic's WebGL scene, not a dialed-down copy of it.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SLATE = '#16191C'
const TEAL = '#4FA893'
const CREAM = '#EDE3D3'
const WORN = '#57544C'
const CRACK = '#0c0d0a'

const palette: SectionPalette = {
  accent: TEAL,
  accent2: CREAM,
  text: CREAM,
  textMuted: `${CREAM}b3`,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}1a`,
  pageBg: SLATE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed & Insured', icon: ShieldCheck },
  { label: 'Design-Build Service', icon: PencilRuler },
  { label: 'Financing Available', icon: Wallet },
]

const serviceIcons = [Hammer, Ruler, Home, Building2, ShieldCheck]

// ─── "The Remodel" — flat SVG re-execution, zero WebGL ──────────────────────
// Same concept as Cinematic (a worn room corner is renovated by a traveling
// wipe as it passes each surface) told with a genuinely different technique:
// a looping SVG isometric-style room-corner cutaway (floor + two walls meeting
// at a shared vertical edge, drawn as three flat polygons — no 3D, no clip-path
// gradient reveal) whose fill color and crack strokes swap in one instant step
// per surface, exactly when a traveling diagonal light-sweep's keyframed
// position crosses that surface's fixed reveal time — a discrete per-surface
// swap, never a continuous whole-scene fade. Fixture accents (a floating
// shelf, a recessed light) fade in shortly after their wall's swap. No
// geometry displacement anywhere — every shape is a static flat polygon;
// only fill/stroke opacity attributes animate.

// SVG's y-axis increases DOWNWARD — these isometric corner coordinates are
// authored directly in this 2D system, not ported from Cinematic's Y-up
// Three.js scene, so no cross-coordinate re-derivation is needed here.
const T = { x: 230, y: 70 } // top of the shared vertical corner edge
const B = { x: 230, y: 195 } // floor-level corner point (deepest point of the room)
const LT = { x: 78, y: 112 } // side wall — far top corner
const LB = { x: 78, y: 238 } // side wall — far bottom corner
const RT = { x: 382, y: 112 } // back wall — far top corner
const RB = { x: 382, y: 238 } // back wall — far bottom corner
const F = { x: 230, y: 302 } // floor's front (nearest-viewer) corner

const pt = (p: { x: number; y: number }) => `${p.x},${p.y}`

const WALL_SIDE_POLY = `${pt(T)} ${pt(LT)} ${pt(LB)} ${pt(B)}`
const WALL_BACK_POLY = `${pt(T)} ${pt(RT)} ${pt(RB)} ${pt(B)}`
const FLOOR_POLY = `${pt(B)} ${pt(LB)} ${pt(F)} ${pt(RB)}`

const WALL_SIDE_CRACKS = ['M 118 138 L 138 158 L 128 188', 'M 96 198 L 118 210']
const WALL_BACK_CRACKS = ['M 300 128 L 322 152 L 310 180', 'M 340 190 L 356 206']
const FLOOR_CRACKS = ['M 198 228 L 230 244 L 208 270', 'M 262 250 L 292 266']

const LOOP = { duration: 7, repeat: Infinity, repeatDelay: 1, ease: 'easeInOut' as const }

// The three surfaces swap in sequence — floor first (the sweep reaches it
// early), then both walls shortly after (the sweep reaches the deep corner)
// — matching Cinematic's floor-then-walls sequencing.
const FLOOR_SWAP = 0.32
const WALL_BACK_SWAP = 0.52
const WALL_SIDE_SWAP = 0.58
const SWAP_EPS = 0.01
const FIXTURE_LAG = 0.06

function surfaceFillKeyframes(swapAt: number) {
  return {
    times: [0, swapAt - SWAP_EPS, swapAt, 1],
    fill: [WORN, WORN, TEAL, TEAL],
  }
}

function crackOpacityKeyframes(swapAt: number) {
  return {
    times: [0, swapAt - SWAP_EPS, swapAt, 1],
    opacity: [1, 1, 0, 0],
  }
}

function fixtureKeyframes(swapAt: number) {
  const appear = Math.min(0.96, swapAt + FIXTURE_LAG)
  return {
    times: [0, swapAt, appear, 1],
    opacity: [0, 0, 1, 1],
    scale: [0.6, 0.6, 1, 1],
  }
}

// Diagonal sweep travel — from near the floor's front-right area up toward
// the shared corner edge, crossing floor then both walls along the way.
const SWEEP_START = { x: 360, y: 280 }
const SWEEP_END = { x: 170, y: 90 }
const SWEEP_TIMES = [0, 0.05, 0.75, 0.82, 1]
const SWEEP_X = [SWEEP_START.x, SWEEP_START.x, SWEEP_END.x, SWEEP_END.x, SWEEP_END.x]
const SWEEP_Y = [SWEEP_START.y, SWEEP_START.y, SWEEP_END.y, SWEEP_END.y, SWEEP_END.y]
const SWEEP_OPACITY = [0, 0.9, 0.9, 0, 0]

function RoomIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const floorFill = surfaceFillKeyframes(FLOOR_SWAP)
  const wallBackFill = surfaceFillKeyframes(WALL_BACK_SWAP)
  const wallSideFill = surfaceFillKeyframes(WALL_SIDE_SWAP)
  const floorCrack = crackOpacityKeyframes(FLOOR_SWAP)
  const wallBackCrack = crackOpacityKeyframes(WALL_BACK_SWAP)
  const wallSideCrack = crackOpacityKeyframes(WALL_SIDE_SWAP)
  const shelfKf = fixtureKeyframes(WALL_BACK_SWAP)
  const backLightKf = fixtureKeyframes(WALL_BACK_SWAP)
  const sideLightKf = fixtureKeyframes(WALL_SIDE_SWAP)

  return (
    <svg viewBox="0 0 460 340" className="w-full h-full" role="img" aria-label="A worn room corner is renovated as a light sweep passes over the floor and walls">
      {/* floor — swaps first as the sweep reaches it */}
      <motion.polygon
        points={FLOOR_POLY}
        stroke="#0b0c0e"
        strokeWidth={1.5}
        strokeLinejoin="round"
        initial={{ fill: WORN }}
        animate={shouldAnimate ? { fill: [WORN, WORN, CREAM, CREAM] } : { fill: reducedMotion ? CREAM : WORN }}
        transition={shouldAnimate ? { ...LOOP, times: floorFill.times } : undefined}
      />
      {FLOOR_CRACKS.map((d, i) => (
        <motion.path
          key={`floor-crack-${i}`}
          d={d}
          fill="none"
          stroke={CRACK}
          strokeWidth={1.4}
          strokeLinecap="round"
          initial={{ opacity: 1 }}
          animate={shouldAnimate ? { opacity: floorCrack.opacity } : { opacity: reducedMotion ? 0 : 1 }}
          transition={shouldAnimate ? { ...LOOP, times: floorCrack.times } : undefined}
        />
      ))}

      {/* back wall */}
      <motion.polygon
        points={WALL_BACK_POLY}
        stroke="#0b0c0e"
        strokeWidth={1.5}
        strokeLinejoin="round"
        initial={{ fill: WORN }}
        animate={shouldAnimate ? { fill: wallBackFill.fill } : { fill: reducedMotion ? TEAL : WORN }}
        transition={shouldAnimate ? { ...LOOP, times: wallBackFill.times } : undefined}
      />
      {WALL_BACK_CRACKS.map((d, i) => (
        <motion.path
          key={`wallback-crack-${i}`}
          d={d}
          fill="none"
          stroke={CRACK}
          strokeWidth={1.4}
          strokeLinecap="round"
          initial={{ opacity: 1 }}
          animate={shouldAnimate ? { opacity: wallBackCrack.opacity } : { opacity: reducedMotion ? 0 : 1 }}
          transition={shouldAnimate ? { ...LOOP, times: wallBackCrack.times } : undefined}
        />
      ))}
      {/* floating shelf accent — fades/scales in shortly after the back wall swaps */}
      <motion.rect
        x={296} y={148} width={46} height={9} rx={2}
        fill={SLATE}
        stroke={CREAM}
        strokeWidth={1}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={shouldAnimate ? { opacity: shelfKf.opacity, scale: shelfKf.scale } : { opacity: reducedMotion ? 1 : 0, scale: reducedMotion ? 1 : 0.6 }}
        transition={shouldAnimate ? { ...LOOP, times: shelfKf.times } : undefined}
        style={{ originX: '0.5', originY: '0.5' }}
      />
      {/* recessed light disc on the back wall */}
      <motion.circle
        cx={320} cy={110} r={6}
        fill={CREAM}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={shouldAnimate ? { opacity: backLightKf.opacity, scale: backLightKf.scale } : { opacity: reducedMotion ? 1 : 0, scale: reducedMotion ? 1 : 0.6 }}
        transition={shouldAnimate ? { ...LOOP, times: backLightKf.times } : undefined}
        style={{ originX: '0.5', originY: '0.5' }}
      />

      {/* side wall — swaps last, together with the back wall */}
      <motion.polygon
        points={WALL_SIDE_POLY}
        stroke="#0b0c0e"
        strokeWidth={1.5}
        strokeLinejoin="round"
        initial={{ fill: WORN }}
        animate={shouldAnimate ? { fill: wallSideFill.fill } : { fill: reducedMotion ? TEAL : WORN }}
        transition={shouldAnimate ? { ...LOOP, times: wallSideFill.times } : undefined}
      />
      {WALL_SIDE_CRACKS.map((d, i) => (
        <motion.path
          key={`wallside-crack-${i}`}
          d={d}
          fill="none"
          stroke={CRACK}
          strokeWidth={1.4}
          strokeLinecap="round"
          initial={{ opacity: 1 }}
          animate={shouldAnimate ? { opacity: wallSideCrack.opacity } : { opacity: reducedMotion ? 0 : 1 }}
          transition={shouldAnimate ? { ...LOOP, times: wallSideCrack.times } : undefined}
        />
      ))}
      {/* recessed light disc on the side wall */}
      <motion.circle
        cx={110} cy={150} r={7}
        fill={CREAM}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={shouldAnimate ? { opacity: sideLightKf.opacity, scale: sideLightKf.scale } : { opacity: reducedMotion ? 1 : 0, scale: reducedMotion ? 1 : 0.6 }}
        transition={shouldAnimate ? { ...LOOP, times: sideLightKf.times } : undefined}
        style={{ originX: '0.5', originY: '0.5' }}
      />

      {/* the traveling wipe — a thin bright diagonal cross-section, its
          position along this same path is what triggers each surface's swap */}
      <motion.rect
        x={-2} y={-30} width={4} height={60}
        fill={CREAM}
        initial={{ x: SWEEP_START.x, y: SWEEP_START.y, opacity: 0 }}
        animate={shouldAnimate ? { x: SWEEP_X, y: SWEEP_Y, opacity: SWEEP_OPACITY } : { x: SWEEP_END.x, y: SWEEP_END.y, opacity: 0 }}
        transition={shouldAnimate ? { ...LOOP, times: SWEEP_TIMES } : undefined}
        transform="rotate(-35)"
      />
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${TEAL}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CREAM}14, transparent 60%), ${SLATE}` }}
    >
      <div className="w-full max-w-lg">
        <RoomIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${TEAL}66`, background: `${TEAL}1a`, color: CREAM }}
      >
        <Hammer size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CREAM}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: TEAL }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
    <div style={{ fontFamily: SANS, background: SLATE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${SLATE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TEAL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — looping SVG worn-room-corner-renovated-by-sweep illustration, asymmetric-anchored composition */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Trust — TR2 BadgeRow */}
      <Reveal>
        <BadgeRow badges={trustBadges} palette={palette} />
      </Reveal>

      {/* Services — S3 BentoGrid */}
      <Reveal>
        <BentoGrid
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Remodeling Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B1 Checklist */}
      <Reveal>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </Reveal>

      {/* Process — P1 VerticalNumbered */}
      <Reveal>
        <VerticalNumbered items={data.process_steps} palette={palette} title="Our Remodeling Process" />
      </Reveal>

      {/* Testimonials — T1 GridCards */}
      <Reveal>
        <GridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />
      </Reveal>

      {/* FAQ — F1 StaticList */}
      <Reveal>
        <StaticList items={data.faq} palette={palette} title="Remodeling Questions" />
      </Reveal>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Let's Reimagine Your Space."
        subline={`Design-build remodeling for ${data.city}, ${data.state} — licensed, insured, and financing available.`}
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
