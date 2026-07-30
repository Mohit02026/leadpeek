import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, Wrench, Gauge, Battery, Car, Settings } from 'lucide-react'
import type { ReactNode } from 'react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#0F1115'
const CHARCOAL_DEEP = '#08090B'
const METAL = '#2A2E35'
const METAL_LIGHT = '#3D424C'
const RED = '#DC2626'
const RED_GLOW = '#F87171'
const STEEL = '#94A3B8'
const TEXT = '#F1F5F9'
const TEXT_MUTED = 'rgba(241,245,249,0.7)'

const palette: SectionPalette = {
  accent: RED,
  accent2: STEEL,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(241,245,249,0.04)',
  surfaceBorder: 'rgba(241,245,249,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years in Business', target: 19, suffix: '+' },
  { label: 'Vehicles Serviced', target: 32000, suffix: '+' },
  { label: 'ASE-Certified Techs', target: 9 },
  { label: '5-Star Reviews', target: 780, suffix: '+' },
]

const serviceIcons = [Wrench, Gauge, Battery, Car, Settings]

// ─── Flat SVG "Rebuild" hero — the same scattered-engine-parts-assembling
// story as Cinematic (block, head, oil pan, pulley, piston, 4 bolts each fly
// from a scattered rest position into their assembled slot with a spark-glow
// flash on lock) told with a genuinely different, zero-WebGL technique:
// flat 2D shapes translated/rotated via `x`/`y`/`rotate` motion values,
// looping continuously (scatter → assemble → hold → re-scatter) rather than
// scroll-linked. Every part keeps its own distinct shape/size/stagger — no
// identical repeated copies. ────────────────────────────────────────────────

const LOOP_DURATION = 10
const REPEAT_DELAY = 0.6
const EASE = 'easeInOut' as const

interface PartMotionDef {
  scatter: { x: number; y: number; rotate: number }
  arrive: number // fraction of loop when this part reaches its assembled slot
  hold: number // fraction of loop when the reverse (re-scatter) begins
}

function partTransition(def: PartMotionDef, reducedMotion: boolean) {
  if (reducedMotion) return undefined
  return {
    duration: LOOP_DURATION,
    times: [0, def.arrive, def.hold, 1],
    repeat: Infinity,
    repeatDelay: REPEAT_DELAY,
    ease: EASE,
  }
}

function partAnimate(def: PartMotionDef, reducedMotion: boolean) {
  if (reducedMotion) return { x: 0, y: 0, rotate: 0 }
  return { x: [def.scatter.x, 0, 0, def.scatter.x], y: [def.scatter.y, 0, 0, def.scatter.y], rotate: [def.scatter.rotate, 0, 0, def.scatter.rotate] }
}

function partInitial(def: PartMotionDef, reducedMotion: boolean) {
  return reducedMotion ? { x: 0, y: 0, rotate: 0 } : { x: def.scatter.x, y: def.scatter.y, rotate: def.scatter.rotate }
}

// Spark burst at a part's lock point — a small ring that pops and fades right
// as `arrive` is reached, sharing the same loop timeline.
function SparkBurst({ cx, cy, def, reducedMotion, color = RED_GLOW }: { cx: number; cy: number; def: PartMotionDef; reducedMotion: boolean; color?: string }) {
  const a = def.arrive
  const times = [0, Math.max(0, a - 0.035), a, Math.min(1, a + 0.09), 1]
  return (
    <motion.circle
      cx={cx}
      cy={cy}
      r={9}
      fill="none"
      stroke={color}
      strokeWidth={2.5}
      filter="url(#arSparkGlow)"
      initial={{ opacity: 0, scale: 0.3 }}
      animate={reducedMotion ? undefined : { opacity: [0, 0, 0.95, 0, 0], scale: [0.3, 0.3, 1.8, 2.6, 0.3] }}
      transition={reducedMotion ? undefined : { duration: LOOP_DURATION, times, repeat: Infinity, repeatDelay: REPEAT_DELAY, ease: EASE }}
      style={{ transformOrigin: `${cx}px ${cy}px` }}
    />
  )
}

const BLOCK_DEF: PartMotionDef = { scatter: { x: -150, y: 40, rotate: 22 }, arrive: 0.22, hold: 0.8 }
const HEAD_DEF: PartMotionDef = { scatter: { x: 140, y: -110, rotate: -28 }, arrive: 0.34, hold: 0.8 }
const PAN_DEF: PartMotionDef = { scatter: { x: -120, y: 150, rotate: -18 }, arrive: 0.28, hold: 0.8 }
const PULLEY_DEF: PartMotionDef = { scatter: { x: 160, y: 90, rotate: 60 }, arrive: 0.46, hold: 0.8 }
const PISTON_DEF: PartMotionDef = { scatter: { x: -90, y: -150, rotate: -40 }, arrive: 0.56, hold: 0.8 }
const BOLT_DEFS: PartMotionDef[] = [
  { scatter: { x: 170, y: -30, rotate: 90 }, arrive: 0.62, hold: 0.8 },
  { scatter: { x: -175, y: -10, rotate: -70 }, arrive: 0.66, hold: 0.8 },
  { scatter: { x: 80, y: 165, rotate: 50 }, arrive: 0.7, hold: 0.8 },
  { scatter: { x: -70, y: -175, rotate: -50 }, arrive: 0.74, hold: 0.8 },
]
const BOLT_POS: Array<[number, number]> = [
  [297, 200],
  [203, 200],
  [297, 245],
  [203, 245],
]

function RebuildHeroIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg viewBox="0 0 500 460" className="w-full h-full">
      <defs>
        <filter id="arSparkGlow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* work-bench shadow */}
      <ellipse cx={250} cy={400} rx={175} ry={22} fill={CHARCOAL_DEEP} opacity={0.7} />

      {/* oil pan — flange + sump, sits below the block */}
      <motion.g initial={partInitial(PAN_DEF, reducedMotion)} animate={partAnimate(PAN_DEF, reducedMotion)} transition={partTransition(PAN_DEF, reducedMotion)}>
        <rect x={195} y={352} width={110} height={14} rx={2} fill={METAL} />
        <rect x={210} y={366} width={80} height={34} rx={3} fill={METAL} opacity={0.85} />
      </motion.g>

      {/* engine block — the large central mass */}
      <motion.g initial={partInitial(BLOCK_DEF, reducedMotion)} animate={partAnimate(BLOCK_DEF, reducedMotion)} transition={partTransition(BLOCK_DEF, reducedMotion)}>
        <rect x={185} y={245} width={130} height={110} rx={6} fill={METAL_LIGHT} />
        <rect x={185} y={245} width={130} height={110} rx={6} fill="none" stroke={STEEL} strokeOpacity={0.35} strokeWidth={1.5} />
      </motion.g>

      {/* cylinder head — sits on top of the block, with 4 valve-cover bumps */}
      <motion.g initial={partInitial(HEAD_DEF, reducedMotion)} animate={partAnimate(HEAD_DEF, reducedMotion)} transition={partTransition(HEAD_DEF, reducedMotion)}>
        <rect x={197} y={198} width={106} height={50} rx={5} fill={METAL} />
        {[[210, 198], [235, 198], [265, 198], [290, 198]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={4.5} fill={STEEL} />
        ))}
      </motion.g>

      {/* pulley — mounted on the block's front-left face */}
      <motion.g initial={partInitial(PULLEY_DEF, reducedMotion)} animate={partAnimate(PULLEY_DEF, reducedMotion)} transition={partTransition(PULLEY_DEF, reducedMotion)}>
        <circle cx={196} cy={300} r={26} fill="none" stroke={STEEL} strokeWidth={7} />
        <circle cx={196} cy={300} r={7} fill={METAL} />
      </motion.g>

      {/* piston — skirt + domed crown, sitting proud above the head */}
      <motion.g initial={partInitial(PISTON_DEF, reducedMotion)} animate={partAnimate(PISTON_DEF, reducedMotion)} transition={partTransition(PISTON_DEF, reducedMotion)}>
        <rect x={236} y={148} width={28} height={50} rx={4} fill={STEEL} />
        <ellipse cx={250} cy={148} rx={16} ry={9} fill={STEEL} />
      </motion.g>

      {/* 4 bolts — hex heads securing the head to the block */}
      {BOLT_DEFS.map((def, i) => {
        const [x, y] = BOLT_POS[i]
        return (
          <motion.g key={i} initial={partInitial(def, reducedMotion)} animate={partAnimate(def, reducedMotion)} transition={partTransition(def, reducedMotion)}>
            <polygon
              points={`${x},${y - 6} ${x + 5.2},${y - 3} ${x + 5.2},${y + 3} ${x},${y + 6} ${x - 5.2},${y + 3} ${x - 5.2},${y - 3}`}
              fill={STEEL}
            />
          </motion.g>
        )
      })}

      {/* spark-glow bursts, one per part, timed to each arrival */}
      <SparkBurst cx={250} cy={300} def={BLOCK_DEF} reducedMotion={reducedMotion} />
      <SparkBurst cx={250} cy={223} def={HEAD_DEF} reducedMotion={reducedMotion} />
      <SparkBurst cx={250} cy={373} def={PAN_DEF} reducedMotion={reducedMotion} />
      <SparkBurst cx={196} cy={300} def={PULLEY_DEF} reducedMotion={reducedMotion} color={STEEL} />
      <SparkBurst cx={250} cy={155} def={PISTON_DEF} reducedMotion={reducedMotion} />
      {BOLT_POS.map(([x, y], i) => (
        <SparkBurst key={i} cx={x} cy={y} def={BOLT_DEFS[i]} reducedMotion={reducedMotion} />
      ))}
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = Boolean(useReducedMotion())
  return (
    <div
      className="relative overflow-hidden w-full h-full min-h-[55vh] flex items-center justify-center"
      style={{ background: `radial-gradient(ellipse at 50% 55%, rgba(220,38,38,0.12), transparent 62%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)` }}
    >
      <div className="w-full h-full max-w-lg">
        <RebuildHeroIllustration reducedMotion={reducedMotion} />
      </div>
    </div>
  )
}

// H2 SplitScreen — copy left-aligned to sit beside the visual half.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${RED}55`, background: 'rgba(8,9,11,0.55)', color: RED_GLOW }}
      >
        <Wrench size={13} />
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
          style={{ fontFamily: SANS, background: RED }}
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
        ASE-Certified Technicians · Honest, Upfront Pricing · Free Diagnostic Check
      </p>
    </div>
  )
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

function Reveal({ children }: { children: ReactNode }) {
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
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(15,17,21,0.85)', borderColor: 'rgba(241,245,249,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. Flat SVG "Rebuild" scene, continuously looping
          (block, head, oil pan, pulley, piston and 4 bolts each fly in from a
          scattered rest position with a spark-glow flash on lock, hold
          assembled, then re-scatter) — a genuinely different technique from
          Cinematic's scroll-scrubbed WebGL scene, not a dialed-down copy. */}
      <SplitScreen palette={palette} visualSide="right" minHeight="85vh" visual={<DynamicHeroVisual />} copy={<HeroCopy data={data} />} />

      {/* Trust — TR1 CounterStrip */}
      <Reveal>
        <CounterStrip stats={trustStats} palette={palette} />
      </Reveal>

      {/* Services — S3 BentoGrid */}
      <Reveal>
        <BentoGrid
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Precision Repairs, Built to Last"
          subtitle={`ASE-certified auto repair for ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B1 Checklist */}
      <Reveal>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </Reveal>

      {/* Process — P2 HorizontalTimeline */}
      <Reveal>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="How We Get You Back on the Road" />
      </Reveal>

      {/* Testimonials — T1 GridCards */}
      <Reveal>
        <GridCards items={data.testimonials} palette={palette} title="What Drivers Say" />
      </Reveal>

      {/* FAQ — F1 StaticList */}
      <Reveal>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        palette={palette}
        headline="Ready for Honest, Reliable Repairs?"
        subline={`Serving ${data.city}, ${data.state} — free diagnostic, same-day service available`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(241,245,249,0.4)', borderTop: '1px solid rgba(241,245,249,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
