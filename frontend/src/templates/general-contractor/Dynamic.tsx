import { useMemo, useRef } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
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

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — this tier is pure SVG + Framer Motion, a genuinely different
// rendering technique from Cinematic's WebGL scene (a looping keyframed SVG
// illustration instead of a scroll-scrubbed 3D scene), not a dialed-down copy
// of the Cinematic canvas.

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

// ─── "The Build" — same concept as Cinematic (a structural steel frame that
// grows FOUR FLOORS taller, floor by floor, as columns extrude upward from
// the floor below and beams settle in once their columns are done, ending
// with a raw-to-finished material shift), told with a genuinely different,
// zero-WebGL technique: a flat front-elevation SVG diagram whose column
// `height`/`y` and beam `opacity` are driven by Framer Motion keyframe
// arrays sharing one TIMES timeline, looping continuously (not scroll-linked
// — matches the established Dynamic-tier convention of a timed loop rather
// than a scroll-scrubbed re-implementation).
//
// IMPORTANT re-derivation note (per project rule on porting 3D<->SVG math):
// the Cinematic file grows a column upward by INCREASING its Y-up position
// while increasing height (bottom anchored, Three.js Y-up convention). SVG's
// y-axis increases DOWNWARD, so "growing taller on screen" from a fixed
// bottom edge means the RECT'S y ATTRIBUTE MUST DECREASE as height
// increases — y = floorBottomY - height — the exact opposite direction of
// the 3D file's math, re-derived fresh here rather than assumed. Verified by
// checking that floorBottomY - height stays constant (the anchor point)
// across every keyframe stop below. ─────────────────────────────────────────

const FLOOR_H = 40
const GROUND_Y = 290
const LEFT_X = 170
const RIGHT_X = 296
const COLUMN_W = 14
const BEAM_H = 10
// Real structural floors ARE a uniform, repeating grid — reusing identical
// column/beam dimensions across all four floors is the same legitimate
// uniform-by-design exception documented in Cinematic.tsx (and previously
// Tire Shop / Photographer). What's staggered is the GROWTH TIMING below.
const BEAM_X = LEFT_X + COLUMN_W
const BEAM_W = RIGHT_X - BEAM_X

const RAW_STEEL = '#5b5f66'
const WARM_FINISH = '#8a7358'
const SPARK_COLOR = '#FFC978'

const LOOP_DURATION = 9
const REPEAT_DELAY = 1
// Ten shared timeline stops (fractions of LOOP_DURATION): floor1 grows
// [0→0.20] then beams settle [0.20→0.26]; floor2 grows [0.20→0.40] — starting
// while floor1's beams are still settling, the deliberate overlap — then
// beams [0.40→0.46]; floor3 grows [0.40→0.60] then beams [0.60→0.66];
// floor4 grows [0.60→0.80] then beams [0.80→0.90]; the raw→warm material
// sweep runs [0.90→1.0], strictly after every floor has topped out.
const TIMES = [0, 0.2, 0.26, 0.4, 0.46, 0.6, 0.66, 0.8, 0.9, 1.0]
const SHARED_TRANSITION = { duration: LOOP_DURATION, repeat: Infinity, repeatDelay: REPEAT_DELAY, times: TIMES, ease: 'easeInOut' as const }

interface FloorDef {
  growStartIdx: number
  growEndIdx: number
  beamEndIdx: number
}

// Column height (and derived y) stay 0 until growStartIdx, ramp linearly to
// FLOOR_H by growEndIdx, then hold. Beam opacity/scale stay 0 until
// growEndIdx, ramp to 1 by beamEndIdx, then hold.
const FLOORS: FloorDef[] = [
  { growStartIdx: 0, growEndIdx: 1, beamEndIdx: 2 },
  { growStartIdx: 1, growEndIdx: 3, beamEndIdx: 4 },
  { growStartIdx: 3, growEndIdx: 5, beamEndIdx: 6 },
  { growStartIdx: 5, growEndIdx: 7, beamEndIdx: 8 },
]

function buildHeightKeyframes(floor: FloorDef): number[] {
  return TIMES.map((_, idx) => {
    if (idx <= floor.growStartIdx) return 0
    if (idx >= floor.growEndIdx) return FLOOR_H
    return FLOOR_H * ((idx - floor.growStartIdx) / (floor.growEndIdx - floor.growStartIdx))
  })
}

function buildFillKeyframes(): string[] {
  // Raw grey for every stop except the very last, which sweeps to the warm
  // finished tone during the final [0.90→1.0] segment.
  return TIMES.map((_, idx) => (idx === TIMES.length - 1 ? WARM_FINISH : RAW_STEEL))
}

function buildBeamOpacityKeyframes(floor: FloorDef): number[] {
  return TIMES.map((_, idx) => {
    if (idx <= floor.growEndIdx) return 0
    if (idx >= floor.beamEndIdx) return 1
    return (idx - floor.growEndIdx) / (floor.beamEndIdx - floor.growEndIdx)
  })
}

function BuildIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const fillKeyframes = useMemo(() => buildFillKeyframes(), [])

  return (
    <svg viewBox="0 0 480 340" className="w-full h-full" role="img" aria-label="A multi-story steel structural frame grows taller floor by floor, then finishes from raw grey to a warm architectural tone">
      <defs>
        <linearGradient id="gc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CHARCOAL_DEEP} />
          <stop offset="100%" stopColor="#1d1e21" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={480} height={340} fill="url(#gc-sky)" />

      {/* site pad / footing — static, grounds the frame, not part of the growth narrative */}
      <rect x={LEFT_X - 45} y={GROUND_Y} width={RIGHT_X + 45 - (LEFT_X - 45)} height={10} fill="#232427" />
      <line x1={LEFT_X - 45} y1={GROUND_Y} x2={RIGHT_X + 45} y2={GROUND_Y} stroke={STEEL_BLUE} strokeOpacity={0.2} strokeDasharray="3 4" />

      {FLOORS.map((floor, i) => {
        const bottomY = GROUND_Y - i * FLOOR_H
        const heightKeyframes = buildHeightKeyframes(floor)
        const yKeyframes = heightKeyframes.map((h) => bottomY - h)
        const beamOpacityKeyframes = buildBeamOpacityKeyframes(floor)
        const finalHeight = heightKeyframes[heightKeyframes.length - 1]
        const finalY = yKeyframes[yKeyframes.length - 1]
        const finalFill = fillKeyframes[fillKeyframes.length - 1]
        const beamTopY = bottomY - FLOOR_H

        const colAnimate = shouldAnimate
          ? { height: heightKeyframes, y: yKeyframes, fill: fillKeyframes }
          : { height: reducedMotion ? finalHeight : 0, y: reducedMotion ? finalY : bottomY, fill: reducedMotion ? finalFill : RAW_STEEL }
        const colTransition = shouldAnimate ? SHARED_TRANSITION : undefined

        const beamAnimate = shouldAnimate
          ? { opacity: beamOpacityKeyframes, scaleY: beamOpacityKeyframes.map((o) => 0.85 + 0.15 * o), fill: fillKeyframes }
          : { opacity: reducedMotion ? 1 : 0, scaleY: reducedMotion ? 1 : 0.85, fill: reducedMotion ? finalFill : RAW_STEEL }
        const beamTransition = shouldAnimate ? SHARED_TRANSITION : undefined

        // Weld-spark flash timed to this floor's own beamEndIdx fraction —
        // an independent transition (not tied to the shared 10-stop array)
        // so its brief rise-then-fall doesn't need extra stops threaded
        // through every other element's keyframe list.
        const beamEndFrac = TIMES[floor.beamEndIdx]
        const preFrac = Math.max(0, beamEndFrac - 0.02)
        const postFrac = Math.min(1, beamEndFrac + 0.06)
        const sparkTimes = [0, preFrac, beamEndFrac, postFrac, 1]
        const sparkTransition = { duration: LOOP_DURATION, repeat: Infinity, repeatDelay: REPEAT_DELAY, times: sparkTimes, ease: 'easeOut' as const }

        return (
          <g key={i}>
            <motion.rect
              x={LEFT_X}
              width={COLUMN_W}
              initial={false}
              animate={colAnimate}
              transition={colTransition}
            />
            <motion.rect
              x={RIGHT_X}
              width={COLUMN_W}
              initial={false}
              animate={colAnimate}
              transition={colTransition}
            />
            <motion.rect
              x={BEAM_X}
              y={beamTopY - BEAM_H / 2}
              width={BEAM_W}
              height={BEAM_H}
              initial={false}
              animate={beamAnimate}
              transition={beamTransition}
              style={{ transformOrigin: `${BEAM_X + BEAM_W / 2}px ${beamTopY}px` }}
            />

            {/* welding-spark bursts at the two visible corner joints (this
                front-elevation view shows 2 of the structure's 4 corners) */}
            {[LEFT_X + COLUMN_W / 2, RIGHT_X + COLUMN_W / 2].map((cx, ci) => (
              <motion.g
                key={ci}
                initial={{ scale: 0, opacity: 0 }}
                animate={shouldAnimate ? { scale: [0, 0, 1.3, 0.4, 0], opacity: [0, 0, 1, 0.3, 0] } : { scale: 0, opacity: 0 }}
                transition={shouldAnimate ? sparkTransition : undefined}
                style={{ transformOrigin: `${cx}px ${beamTopY}px` }}
              >
                <circle cx={cx} cy={beamTopY} r={3} fill={SPARK_COLOR} />
                {[0, 60, 120, 180, 240, 300].map((deg) => {
                  const rad = (deg * Math.PI) / 180
                  return (
                    <line
                      key={deg}
                      x1={cx}
                      y1={beamTopY}
                      x2={cx + Math.cos(rad) * 9}
                      y2={beamTopY + Math.sin(rad) * 9}
                      stroke={SPARK_COLOR}
                      strokeWidth={1.5}
                      strokeLinecap="round"
                    />
                  )
                })}
              </motion.g>
            ))}
          </g>
        )
      })}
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
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${ORANGE}1a 0%, transparent 60%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)` }}
    >
      <div className="w-full max-w-lg">
        <BuildIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the visual by FullBleedCentered ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${ORANGE}55`, background: 'rgba(15,16,17,0.55)', color: ORANGE, backdropFilter: 'blur(4px)' }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Insured General Contractor
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: TEXT, textShadow: '0 2px 24px rgba(15,16,17,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(15,16,17,0.9)' }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: ORANGE }}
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
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(238,240,241,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={STEEL_BLUE} /> Workmanship Warranty</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={13} color={STEEL_BLUE} /> On-Time Project Delivery</span>
      </div>
    </div>
  )
}

/** Section-level scroll reveal — kept as a thin wrapper around the shared
 * section components so this tier still gets its own scroll choreography
 * without touching the shared library's internals. */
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
  const reducedMotion = Boolean(useReducedMotion())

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

      {/* Hero — H1 FullBleedCentered, same justified exception as Cinematic:
          a structure that grows four floors taller needs the full canvas
          height to read clearly. */}
      <FullBleedCentered
        copy={<HeroCopy data={data} />}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
      />

      {/* Trust strip — TR1 CounterStrip */}
      <Reveal>
        <CounterStrip stats={trustStats} palette={palette} />
      </Reveal>

      {/* Services — S5 HorizontalScroll */}
      <Reveal>
        <HorizontalScroll
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Built to Last"
          subtitle={`General contracting services for ${data.city}, ${data.state}`}
        />
      </Reveal>

      {/* Benefits — B3 ComparisonTable */}
      <Reveal>
        <ComparisonTable
          items={data.benefits}
          palette={palette}
          businessName={data.business_name}
          title={`Why ${data.city} Builds With ${data.business_name}`}
        />
      </Reveal>

      {/* Process — P4 ConnectedCards */}
      <Reveal>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Build Your Project" />
      </Reveal>

      {/* Testimonials — T3 MarqueeTicker */}
      <Reveal>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Homeowners Say" />
      </Reveal>

      {/* FAQ — F2 Accordion */}
      <Reveal>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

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
