import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Phone, GraduationCap, Users, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — pure SVG + Framer Motion, a genuinely different rendering
// technique from Cinematic's WebGL tubes, executing the same "many
// out-of-sync strings lock into one shared rhythm" concept rather than a
// dialed-down copy of the canvas scene.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const WALNUT = '#1D1712'
const WALNUT_DEEP = '#120D09'
const GOLD = '#D9A94E'
const TEAL = '#5CA8A0'
const TENSION = '#7C5A45'
const TEXT = '#F3EBDD'
const TEXT_MUTED = 'rgba(243,235,221,0.72)'

const palette: SectionPalette = {
  accent: GOLD,
  accent2: TEAL,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: WALNUT,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified & Degreed Instructors', icon: GraduationCap },
  { label: 'All Instruments, All Ages', icon: Users },
  { label: 'Recital Opportunities Year-Round', icon: CalendarClock },
]

// ─── "The Harmony" (SVG technique) — same concept as Cinematic: seven
// strings, each stretched between its own fixed pair of anchor points (so
// each has its own length, amplitude, frequency and phase — never
// identical), start out oscillating out of step with one another and settle
// into one shared, synchronized rhythm. Told with a genuinely different
// technique: each string is a flat SVG `<path>` whose `d` attribute is
// morphed by Framer Motion between a "dissonant" snapshot (every string's
// phase sampled using its OWN mismatched frequency, so they land far apart)
// and a "synchronized" snapshot (every string sampled at the SAME shared
// frequency + phase, so they land in lockstep), looping gently and
// continuously with a slight per-string stagger — matching this project's
// established Dynamic-tier convention of a self-contained ambient loop
// rather than a scroll scrub (see Veterinarian/Yoga Studio Dynamic tiers).
//
// All position math below is authored fresh for this file's own Y-DOWN SVG
// space rather than assumed from the Cinematic file's Y-UP Vector3 numbers
// (per the project rule on re-deriving index-to-direction mapping whenever a
// formula crosses between a 3D file and an SVG file): the perpendicular
// displacement is computed entirely in a "world" convention (x right, y UP,
// matching the Cinematic file's convention) and only converted to SVG pixel
// coordinates at the single `worldToSvg` call, which is where the Y-axis
// flip actually happens (SUBTRACTING the scaled world-y, since moving up in
// world space must produce a SMALLER svg-y). ────────────────────────────────

const STRING_COUNT = 7
const STRING_SEGMENTS = 40

const VIEW_W = 640
const VIEW_H = 480
const CENTER_X = 320
const CENTER_Y = 240
const SCALE = 92

// Same relative layout as the Cinematic tier's anchors (dropping the small z
// depth jitter, which has no SVG analog) — a tight convergence cluster near
// the top-right corner fanning out to a spread of points along the left
// edge, so each string's own anchor-point spacing (length) differs.
const ANCHOR_A: Array<[number, number]> = [
  [2.75, 1.62],
  [2.7, 1.32],
  [2.8, 1.02],
  [2.65, 0.74],
  [2.78, 0.46],
  [2.62, 0.2],
  [2.72, -0.06],
]
const ANCHOR_B: Array<[number, number]> = [
  [-2.9, -2.05],
  [-2.75, -1.35],
  [-2.95, -0.68],
  [-2.7, 0.02],
  [-2.9, 0.72],
  [-2.7, 1.4],
  [-2.85, 2.1],
]

const AMP_BASE = [0.24, 0.35, 0.17, 0.41, 0.26, 0.31, 0.2]
const FREQ1_BASE = [4.9, 1.7, 6.2, 2.8, 5.6, 1.2, 3.8]
const FREQ2_BASE = [7.8, 3.3, 2.0, 8.5, 1.9, 6.1, 4.3]
const PHASE1_BASE = [0.3, 2.9, 4.8, 1.1, 5.7, 0.6, 3.4]
const PHASE2_BASE = [4.2, 0.8, 3.5, 5.9, 1.3, 2.3, 6.0]

const SYNC_FREQ = 2.35
const SYNC_PHASE = 0

// Reference "elapsed time" the two snapshots are sampled at. A single still
// frame can't show a frequency difference directly (frequency only means
// something over an interval) — but evaluating each string's own mismatched
// frequency at this same fixed instant bakes that mismatch in as a genuine
// phase difference, which is exactly what a frozen "dissonant" moment looks
// like. The synced snapshot uses the identical instant with every string's
// frequency/phase already equal, so they land in the same place together.
const SNAPSHOT_T = 1.4

function worldToSvg(x: number, y: number) {
  // World: x right, y UP (matches the Cinematic file's convention). SVG: y
  // grows DOWNWARD — the inversion happens once, right here, rather than
  // being assumed anywhere else in this file.
  return { sx: CENTER_X + x * SCALE, sy: CENTER_Y - y * SCALE }
}

function buildStringPath(
  anchorA: [number, number],
  anchorB: [number, number],
  ampBase: number,
  freq1: number,
  freq2: number,
  phase1: number,
  phase2: number,
  t: number
) {
  const [ax, ay] = anchorA
  const [bx, by] = anchorB
  const dirX = bx - ax
  const dirY = by - ay
  const len = Math.hypot(dirX, dirY) || 1
  const ndx = dirX / len
  const ndy = dirY / len
  // Perpendicular, in the same world (x right, y up) convention as the
  // Cinematic tube math — rotate the (world-space) direction vector 90°.
  const px = -ndy
  const py = ndx

  let d = ''
  for (let i = 0; i < STRING_SEGMENTS; i++) {
    const u = i / (STRING_SEGMENTS - 1)
    const envelope = Math.sin(Math.PI * u) // zero at both fixed anchor points
    const w1 = Math.sin(t * freq1 + phase1)
    const w2 = Math.sin(t * freq2 + phase2)
    const disp = ampBase * envelope * (w1 + 0.5 * w2)
    const wx = ax + dirX * u + px * disp
    const wy = ay + dirY * u + py * disp
    const { sx, sy } = worldToSvg(wx, wy)
    d += `${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)},${sy.toFixed(2)} `
  }
  return d.trim()
}

function buildAllStringPaths() {
  return Array.from({ length: STRING_COUNT }, (_, i) => {
    const dissonant = buildStringPath(
      ANCHOR_A[i],
      ANCHOR_B[i],
      AMP_BASE[i],
      FREQ1_BASE[i],
      FREQ2_BASE[i],
      PHASE1_BASE[i],
      PHASE2_BASE[i],
      SNAPSHOT_T
    )
    const synced = buildStringPath(ANCHOR_A[i], ANCHOR_B[i], AMP_BASE[i], SYNC_FREQ, SYNC_FREQ, SYNC_PHASE, SYNC_PHASE, SNAPSHOT_T)
    return { dissonant, synced }
  })
}

const anchorPoints2D = [...ANCHOR_A, ...ANCHOR_B].map(([x, y]) => worldToSvg(x, y))

const LOOP_DURATION = 11
const STRING_TIMES = [0, 0.28, 0.5, 0.76, 1]
const GLOW_TIMES = [0, 0.28, 0.4, 0.5, 0.62, 0.76, 1]
const GLOW_OPACITY = [0, 0, 0.4, 0.18, 0.4, 0, 0]
const STAGGER_STEP = 0.045

function HarmonyStringsIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const paths = useMemo(() => buildAllStringPaths(), [])

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 w-full h-full">
      <defs>
        <filter id="mtHarmonyGlow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="mtHarmonyAura" cx="68%" cy="42%" r="55%">
          <stop offset="0%" stopColor={TEAL} stopOpacity={0.22} />
          <stop offset="100%" stopColor={TEAL} stopOpacity={0} />
        </radialGradient>
      </defs>

      {/* soft ambient halo — brightens/pulses only while the strings hold their synced moment */}
      {reducedMotion ? (
        <circle cx={CENTER_X * 1.06} cy={CENTER_Y * 0.83} r={190} fill="url(#mtHarmonyAura)" opacity={0.35} />
      ) : (
        <motion.circle
          cx={CENTER_X * 1.06}
          cy={CENTER_Y * 0.83}
          r={190}
          fill="url(#mtHarmonyAura)"
          initial={{ opacity: 0 }}
          animate={{ opacity: GLOW_OPACITY }}
          transition={{ duration: LOOP_DURATION, times: GLOW_TIMES, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      {/* fixed anchor "pegs" — plain dots, purely abstract */}
      {anchorPoints2D.map((p, i) => (
        <circle key={i} cx={p.sx} cy={p.sy} r={3.2} fill={GOLD} opacity={0.5} />
      ))}

      {paths.map(({ dissonant, synced }, i) =>
        reducedMotion ? (
          <path
            key={i}
            d={synced}
            fill="none"
            stroke={GOLD}
            strokeWidth={3.4}
            strokeLinecap="round"
            filter="url(#mtHarmonyGlow)"
          />
        ) : (
          <motion.path
            key={i}
            d={dissonant}
            fill="none"
            strokeWidth={3.4}
            strokeLinecap="round"
            initial={{ d: dissonant, stroke: TENSION }}
            animate={{ d: [dissonant, dissonant, synced, synced, dissonant], stroke: [TENSION, TENSION, GOLD, GOLD, TENSION] }}
            transition={{
              duration: LOOP_DURATION,
              times: STRING_TIMES,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: i * STAGGER_STEP,
            }}
            filter="url(#mtHarmonyGlow)"
          />
        )
      )}
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = usePrefersReducedMotion()
  return (
    <div
      className="relative overflow-hidden w-full h-full min-h-[70vh]"
      style={{
        background: `radial-gradient(ellipse 65% 55% at 68% 40%, ${GOLD}1a 0%, transparent 60%), linear-gradient(180deg, ${WALNUT_DEEP} 0%, ${WALNUT} 60%, ${WALNUT_DEEP} 100%)`,
      }}
    >
      <HarmonyStringsIllustration reducedMotion={reducedMotion} />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${GOLD}55`, background: 'rgba(18,13,9,0.55)', color: GOLD }}
      >
        <GraduationCap size={13} />
        Certified, Degreed Instructors
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GOLD }}
          className="inline-flex items-center justify-center gap-2 text-[#1D1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Programs
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(243,235,221,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Users size={13} color={TEAL} /> All Instruments, All Ages</span>
        <span className="inline-flex items-center gap-1.5"><CalendarClock size={13} color={TEAL} /> Recital Opportunities</span>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: WALNUT, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${WALNUT}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GOLD, color: WALNUT }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored. Seven flat SVG string paths, each its
          own length/amplitude/frequency/phase, morph continuously between a
          dissonant snapshot and a synchronized snapshot with a slight
          per-string stagger — a genuinely different technique from
          Cinematic's scroll-scrubbed WebGL scene, executing the same
          concept as a self-contained ambient loop. */}
      <div id="music-teacher-dynamic-hero">
        <AsymmetricAnchored palette={palette} anchor="bottom-left" copy={<HeroCopy data={data} />} visual={<DynamicHeroVisual />} />
      </div>

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="Lessons & Programs"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Families Choose ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Getting Started" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Students & Parents Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Find Your Sound."
        subline={`Certified, degreed instructors teaching all instruments and all ages — with recital opportunities in ${data.city}, ${data.state}.`}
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
