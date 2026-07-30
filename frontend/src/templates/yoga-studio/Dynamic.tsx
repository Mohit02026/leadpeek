import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Phone, GraduationCap, Users, CalendarClock, Leaf, Wind, Sunrise, Heart, Sparkles, Infinity as InfinityIcon } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — pure SVG geometry, a genuinely different rendering technique
// from Cinematic's WebGL tube, executing the same "closed ribbon loop settles
// from jagged into smooth flow" concept rather than a dialed-down copy of the
// canvas scene.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const TEAL = '#16211E'
const TEAL_DEEP = '#0D1512'
const TERRACOTTA = '#C97B5A'
const CREAM = '#F0E6D8'
const TEXT = CREAM
const TEXT_MUTED = 'rgba(240,230,216,0.7)'
const TENSE = '#54655D'

const palette: SectionPalette = {
  accent: TERRACOTTA,
  accent2: CREAM,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: TEAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Instructors', icon: GraduationCap },
  { label: 'All-Levels Classes Welcome', icon: Users },
  { label: 'Drop-In & Membership Options', icon: CalendarClock },
]

const serviceIcons = [Leaf, Wind, Sunrise, Heart, Sparkles, InfinityIcon]

// ─── "The Flow" (SVG technique) — same concept as Cinematic: a single closed
// ribbon loop settles from a jagged, kinked arrangement into a smooth,
// continuous flowing loop. Told with a genuinely different technique — a
// closed SVG `<path>` built from a fixed ring of control points, animated by
// morphing its own `d` attribute between a jagged point set and a smooth
// point set, looping gently and continuously (not scroll-linked, matching
// this project's established Dynamic-tier convention of a self-contained
// ambient loop rather than a scroll scrub). The loop never opens or breaks
// apart — only its own control points move — and there is no particle
// system anywhere.
//
// These coordinates are authored fresh for this file's own Y-down SVG space
// rather than derived from the Cinematic file's Y-up Vector3 numbers (per
// the project rule on re-deriving index-to-direction mapping whenever a
// formula crosses between a 3D and an SVG file). ───────────────────────────

const VIEW = 400
const CENTER: [number, number] = [200, 196]
const LOOP_POINTS = 10

// Hand-authored, irregular radii (tension/rigidity) — sharp swings in and
// out, not a single repeating formula, so the closed spline through them
// reads as genuinely kinked.
const JAGGED_RADII = [128, 74, 150, 68, 142, 82, 158, 70, 134, 92]

// Gentle, continuous two-lobe radius modulation (a soft figure-eight lean
// rather than a perfect circle) — deterministic and smooth, so the spline
// through these points reads as calm and unbroken.
const SMOOTH_BASE = 112
const SMOOTH_AMP = 15

function loopPointsFromRadii(radii: number[]): [number, number][] {
  return radii.map((r, i) => {
    const angle = (i / radii.length) * Math.PI * 2 - Math.PI / 2
    return [CENTER[0] + r * Math.cos(angle), CENTER[1] + r * Math.sin(angle)]
  })
}

function buildSmoothRadii(n: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const angle = (i / n) * Math.PI * 2
    return SMOOTH_BASE + SMOOTH_AMP * Math.sin(angle * 2)
  })
}

// Smooth CLOSED spline through a ring of points: for each point, draw a
// quadratic curve from the midpoint before it to the midpoint after it,
// using the point itself as the control — a standard closed-polygon
// smoothing technique. Kinked point sets still read as sharply kinked
// (the control points are the sharp points themselves); gentle point sets
// read as a soft continuous loop.
function closedSmoothPath(points: [number, number][]): string {
  const n = points.length
  const mids: [number, number][] = points.map((p, i) => {
    const next = points[(i + 1) % n]
    return [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2]
  })
  let d = `M ${mids[n - 1][0].toFixed(2)},${mids[n - 1][1].toFixed(2)} `
  for (let i = 0; i < n; i++) {
    d += `Q ${points[i][0].toFixed(2)},${points[i][1].toFixed(2)} ${mids[i][0].toFixed(2)},${mids[i][1].toFixed(2)} `
  }
  return `${d}Z`
}

const MORPH_DURATION = 11
const BREATH_DURATION = 4.4

function FlowLoopIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const { jaggedPath, smoothPath } = useMemo(() => {
    const jaggedPoints = loopPointsFromRadii(JAGGED_RADII)
    const smoothPoints = loopPointsFromRadii(buildSmoothRadii(LOOP_POINTS))
    return { jaggedPath: closedSmoothPath(jaggedPoints), smoothPath: closedSmoothPath(smoothPoints) }
  }, [])

  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 w-full h-full">
      <defs>
        <radialGradient id="flowAura" cx="50%" cy="49%" r="55%">
          <stop offset="0%" stopColor={CREAM} stopOpacity={0.16} />
          <stop offset="100%" stopColor={CREAM} stopOpacity={0} />
        </radialGradient>
      </defs>
      {/* Ambient backdrop glow — breathes on its own independent rhythm,
          separate from the ribbon's jagged/smooth morph cycle. */}
      {reducedMotion ? (
        <circle cx={CENTER[0]} cy={CENTER[1]} r={150} fill="url(#flowAura)" />
      ) : (
        <motion.circle
          cx={CENTER[0]}
          cy={CENTER[1]}
          fill="url(#flowAura)"
          initial={{ r: 140 }}
          animate={{ r: [140, 168, 140] }}
          transition={{ duration: BREATH_DURATION, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      {reducedMotion ? (
        <path
          d={smoothPath}
          fill="none"
          stroke={TERRACOTTA}
          strokeWidth={7}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 14px ${TERRACOTTA})` }}
        />
      ) : (
        <motion.path
          d={jaggedPath}
          fill="none"
          strokeWidth={7}
          strokeLinecap="round"
          initial={{ d: jaggedPath, stroke: TENSE }}
          animate={{ d: [jaggedPath, smoothPath, jaggedPath], stroke: [TENSE, TERRACOTTA, TENSE] }}
          transition={{ duration: MORPH_DURATION, repeat: Infinity, ease: 'easeInOut', times: [0, 0.5, 1] }}
          style={{ filter: `drop-shadow(0 0 14px ${TERRACOTTA}aa)` }}
        />
      )}
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = usePrefersReducedMotion()
  return (
    <div
      className="relative overflow-hidden w-full h-full min-h-[50vh]"
      style={{ background: `linear-gradient(180deg, ${TEAL_DEEP} 0%, ${TEAL} 55%, ${TEAL_DEEP} 100%)` }}
    >
      <FlowLoopIllustration reducedMotion={reducedMotion} />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${TERRACOTTA}55`, background: 'rgba(13,21,18,0.55)', color: TERRACOTTA }}
      >
        <GraduationCap size={13} />
        Certified Instructors — All Levels Welcome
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
          style={{ fontFamily: SANS, background: TERRACOTTA }}
          className="inline-flex items-center justify-center gap-2 text-[#16211E] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          View Classes
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(240,230,216,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Users size={13} color={CREAM} /> All Levels</span>
        <span className="inline-flex items-center gap-1.5"><CalendarClock size={13} color={CREAM} /> Drop-In &amp; Memberships</span>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: TEAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${TEAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TERRACOTTA, color: TEAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. Flat SVG closed-loop ribbon (morphs gently
          between jagged and smooth, looping continuously) sits in its own
          half, copy in the other. */}
      <SplitScreen
        palette={palette}
        minHeight="85vh"
        copy={<HeroCopy data={data} />}
        visual={<DynamicHeroVisual />}
      />

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Find Your Practice"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Practices With ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Your First Class" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Students Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Find Your Flow."
        subline={`Certified instructors, all-levels classes, drop-in and membership options — serving ${data.city}, ${data.state}.`}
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
