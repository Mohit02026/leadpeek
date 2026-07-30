import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Phone, GraduationCap, Music, Users, Trophy, Heart, Sparkles, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — pure SVG path geometry animated with Framer Motion, a
// genuinely different rendering technique from Cinematic's WebGL tubes,
// executing the same "several scattered jittery fragments braid into one
// formation around a shared axis" concept rather than a dialed-down copy of
// the canvas scene.

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const PLUM = '#1A0F1C'
const PLUM_DEEP = '#120B14'
const CORAL = '#E88BA3'
const LAVENDER = '#B8A8D9'
const TEXT = '#F5ECEF'
const TEXT_MUTED = 'rgba(245,236,239,0.7)'
const DIM = '#4A3D4E'

const palette: SectionPalette = {
  accent: CORAL,
  accent2: LAVENDER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: PLUM,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years Teaching Dance', target: 14, suffix: '+' },
  { label: 'Students Enrolled', target: 850, suffix: '+' },
  { label: '5-Star Reviews', target: 320, suffix: '+' },
  { label: 'Recitals Performed', target: 45, suffix: '+' },
]

const serviceIcons = [Music, Users, Trophy, Heart, Sparkles, CalendarClock]

// ─── "The Routine" (SVG technique) — same concept as Cinematic: 5
// individually-timed ribbon trails, each starting as a short, jittery,
// disconnected fragment scattered around its own cluster, extend and braid
// into a shared helix around a central vertical axis. Told with a genuinely
// different technique — 5 closed... no, OPEN SVG `<path>`s, each built from
// its own fixed ring of 9 control points, animated by morphing the `d`
// attribute between a scattered-fragment point set and a braided-helix point
// set, while Framer Motion's `pathLength`/`pathOffset` draw the visible
// stroke growing outward from a short seed span to the ribbon's full length
// in lockstep with the same morph cycle. Ambient, continuously looping (not
// scroll-linked), each trail on its own staggered delay — matching this
// project's established Dynamic-tier convention of a self-contained loop
// rather than a scroll scrub.
//
// These coordinates are authored fresh for this file's own Y-down SVG space
// rather than derived from the Cinematic file's Y-up Vector3 numbers (per
// the project rule on re-deriving index-to-direction mapping whenever a
// formula crosses between a 3D and an SVG file): cluster centers and the
// vertical climb mapping are freshly authored in pixel space below. The
// per-strand `phase`/`weaveFreq` values are pure angular scalars (radians),
// unaffected by axis orientation, so those alone are safely reused as
// numbers — everything spatial (positions, the vertical axis direction) is
// re-derived for this coordinate system. ────────────────────────────────────

const VIEW = 440
const CENTER_X = 220
const TOP_Y = 90
const BOTTOM_Y = 350
const POINTS_PER_TRAIL = 9
const TURNS = 2.6

interface TrailCfg2D {
  id: number
  color: string
  phase: number
  radiusBase: number
  weaveAmp: number
  weaveFreq: number
  delayFrac: number
  clusterOffset: [number, number]
  seed: number
}

const TRAIL_CONFIGS: TrailCfg2D[] = [
  { id: 0, color: CORAL, phase: 0, radiusBase: 46, weaveAmp: 8, weaveFreq: 2.6, delayFrac: 0.0, clusterOffset: [-150, 40], seed: 0 },
  { id: 1, color: LAVENDER, phase: (2 * Math.PI) / 5 + 0.18, radiusBase: 40, weaveAmp: 10, weaveFreq: 3.0, delayFrac: 0.12, clusterOffset: [140, -55], seed: 1.7 },
  { id: 2, color: '#CB9AC4', phase: (4 * Math.PI) / 5 - 0.12, radiusBase: 54, weaveAmp: 7, weaveFreq: 3.4, delayFrac: 0.24, clusterOffset: [-95, 95], seed: 3.4 },
  { id: 3, color: '#C97690', phase: (6 * Math.PI) / 5 + 0.25, radiusBase: 36, weaveAmp: 11, weaveFreq: 2.8, delayFrac: 0.06, clusterOffset: [110, 105], seed: 5.1 },
  { id: 4, color: '#A6AEE0', phase: (8 * Math.PI) / 5 - 0.2, radiusBase: 50, weaveAmp: 9, weaveFreq: 3.2, delayFrac: 0.32, clusterOffset: [10, -110], seed: 6.8 },
]

const MORPH_DURATION = 9

function braidedPoint2D(cfg: TrailCfg2D, u: number): [number, number] {
  const angle = u * TURNS * Math.PI * 2 + cfg.phase
  const r = cfg.radiusBase + cfg.weaveAmp * Math.sin(cfg.weaveFreq * angle)
  const x = CENTER_X + r * Math.cos(angle)
  // Y-down re-derivation: u=0 -> BOTTOM_Y (larger y, lower on screen), u=1 ->
  // TOP_Y (smaller y, higher on screen), so the strand still reads as
  // "climbing upward" exactly like the Cinematic tier's Y-up mapping, even
  // though the underlying numbers move in the opposite direction.
  const y = BOTTOM_Y + (TOP_Y - BOTTOM_Y) * u
  return [x, y]
}

function scatteredPoint2D(cfg: TrailCfg2D, j: number): [number, number] {
  const cx = CENTER_X + cfg.clusterOffset[0]
  const cy = (TOP_Y + BOTTOM_Y) / 2 + cfg.clusterOffset[1]
  const dx = 20 * Math.cos(j * 2.4 + cfg.seed)
  const dy = 20 * Math.sin(j * 1.9 + cfg.seed * 1.3)
  return [cx + dx, cy + dy]
}

// Smooth OPEN path through a sequence of control points: quadratic-curve to
// each successive midpoint using the point itself as control, finishing with
// a straight segment to the true final point. Distinct from the closed-loop
// smoothing technique used elsewhere in this project (no wraparound term) —
// this is a ribbon segment with two loose ends, not a closed loop.
function smoothOpenPath(points: [number, number][]): string {
  if (points.length < 2) return ''
  let d = `M ${points[0][0].toFixed(2)},${points[0][1].toFixed(2)} `
  for (let i = 1; i < points.length - 1; i++) {
    const midx = (points[i][0] + points[i + 1][0]) / 2
    const midy = (points[i][1] + points[i + 1][1]) / 2
    d += `Q ${points[i][0].toFixed(2)},${points[i][1].toFixed(2)} ${midx.toFixed(2)},${midy.toFixed(2)} `
  }
  const last = points[points.length - 1]
  d += `L ${last[0].toFixed(2)},${last[1].toFixed(2)}`
  return d
}

function RibbonPath({ cfg, reducedMotion }: { cfg: TrailCfg2D; reducedMotion: boolean }) {
  const { scatteredPath, braidedPath } = useMemo(() => {
    const scattered = Array.from({ length: POINTS_PER_TRAIL }, (_, j) => scatteredPoint2D(cfg, j))
    const braided = Array.from({ length: POINTS_PER_TRAIL }, (_, j) => braidedPoint2D(cfg, j / (POINTS_PER_TRAIL - 1)))
    return { scatteredPath: smoothOpenPath(scattered), braidedPath: smoothOpenPath(braided) }
  }, [cfg])

  if (reducedMotion) {
    return (
      <path
        d={braidedPath}
        fill="none"
        stroke={cfg.color}
        strokeWidth={5}
        strokeLinecap="round"
        style={{ filter: `drop-shadow(0 0 8px ${cfg.color}99)` }}
      />
    )
  }

  const delay = cfg.delayFrac * MORPH_DURATION
  return (
    <motion.path
      fill="none"
      strokeWidth={5}
      strokeLinecap="round"
      initial={{ d: scatteredPath, stroke: DIM, pathLength: 0.22, pathOffset: 0.39 }}
      animate={{
        d: [scatteredPath, braidedPath, scatteredPath],
        stroke: [DIM, cfg.color, DIM],
        pathLength: [0.22, 1, 0.22],
        pathOffset: [0.39, 0, 0.39],
      }}
      transition={{ duration: MORPH_DURATION, repeat: Infinity, ease: 'easeInOut', times: [0, 0.5, 1], delay }}
      style={{ filter: `drop-shadow(0 0 8px ${cfg.color}88)` }}
    />
  )
}

function RoutineIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 w-full h-full">
      <defs>
        <radialGradient id="routineAura" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor={LAVENDER} stopOpacity={0.14} />
          <stop offset="100%" stopColor={LAVENDER} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={CENTER_X} cy={(TOP_Y + BOTTOM_Y) / 2} r={150} fill="url(#routineAura)" />
      {/* shared central vertical axis the ribbons braid around */}
      <line x1={CENTER_X} y1={TOP_Y - 20} x2={CENTER_X} y2={BOTTOM_Y + 20} stroke={LAVENDER} strokeWidth={1.5} strokeOpacity={0.18} />
      {TRAIL_CONFIGS.map((cfg) => (
        <RibbonPath key={cfg.id} cfg={cfg} reducedMotion={reducedMotion} />
      ))}
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = usePrefersReducedMotion()
  return (
    <div
      className="relative overflow-hidden w-full h-full min-h-[50vh]"
      style={{ background: `linear-gradient(180deg, ${PLUM_DEEP} 0%, ${PLUM} 55%, ${PLUM_DEEP} 100%)` }}
    >
      <RoutineIllustration reducedMotion={reducedMotion} />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${CORAL}55`, background: 'rgba(18,11,20,0.55)', color: CORAL }}
      >
        <GraduationCap size={13} />
        Certified Instructors — All Ages &amp; Skill Levels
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
          style={{ fontFamily: SANS, background: CORAL }}
          className="inline-flex items-center justify-center gap-2 text-[#1A0F1C] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(245,236,239,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Users size={13} color={LAVENDER} /> All Ages Welcome</span>
        <span className="inline-flex items-center gap-1.5"><Trophy size={13} color={LAVENDER} /> Recital Opportunities</span>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: PLUM, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${PLUM}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CORAL, color: PLUM }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. Flat SVG ribbon trails (morph gently between
          scattered fragments and a braided helix, looping continuously) sit
          in one half, copy in the other. */}
      <SplitScreen
        palette={palette}
        minHeight="85vh"
        copy={<HeroCopy data={data} />}
        visual={<DynamicHeroVisual />}
      />

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={trustStats} palette={palette} />

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Our Dance Programs"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B4 BadgeRow */}
      <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Families Choose ${data.business_name}`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="Getting Your Dancer Started" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Dance Families Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Join The Routine."
        subline={`Certified instructors, all ages and skill levels, recital and performance opportunities — serving ${data.city}, ${data.state}.`}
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
