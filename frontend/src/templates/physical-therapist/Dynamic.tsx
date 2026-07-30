import { useEffect, useMemo, useState } from 'react'
import {
  motion,
  useReducedMotion,
  useMotionValue,
  useTransform,
  useMotionValueEvent,
  animate,
} from 'framer-motion'
import { Phone, ShieldCheck, BadgeCheck, Activity, Dumbbell, HeartPulse, ClipboardCheck, Sparkles, CalendarClock, Users, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import type { SectionPalette } from '../shared/sections/types'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BadgeRowBenefits from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import TrustBadgeRow from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0C1A2E'
const NAVY_DEEP = '#080F1C'
const THERA_BLUE = '#0369A1'
const SKY = '#7DD3FC'
const SILVER = '#E8EAED'
const CLOUD = 'rgba(232,236,239,0.75)'

// ─── Flat SVG hero — a jointed shoulder/arm icon whose arm loops through a ──
// shoulder-abduction lift (resting at the side -> raised overhead) while a
// glowing protractor wedge widens beside it and a percentage climbs. Pure
// SVG/CSS + Framer Motion, zero WebGL/three — a genuinely different rendering
// technique from Cinematic's 3D rig, not a dialed-down copy of it.
//
// SVG's y-axis increases DOWNWARD, unlike Cinematic's Y-up three.js scene, so
// the arm-direction and arc-angle math is re-derived here rather than reused:
// the rest pose is drawn hanging straight down from the pivot (toward
// cy + length), so SVG's native rotate(deg, cx, cy) — which is CLOCKWISE for
// positive degrees under a y-down axis — takes theta=0 (down) to theta=180
// (up) directly. For the arc, using plain cos/sin with y = cy + r*sin(angle)
// already sweeps clockwise as angle increases under y-down, so the arc's
// "down" reference sits at angle=90 (not -90 as it would under three.js's
// y-up convention in Cinematic.tsx) and grows toward angle=270 ("up").

const PIVOT_X = 200
const PIVOT_Y = 140
const UPPER_ARM_LEN = 92
const FOREARM_LEN = 82
const ARC_INNER_R = 128
const ARC_OUTER_R = 148
const REST_DEG = 0
const RAISED_DEG = 180
const PERCENT_FROM = 62
const PERCENT_TO = 94

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function describeWedge(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number) {
  const so = polarToCartesian(cx, cy, rOuter, startDeg)
  const eo = polarToCartesian(cx, cy, rOuter, endDeg)
  const ei = polarToCartesian(cx, cy, rInner, endDeg)
  const si = polarToCartesian(cx, cy, rInner, startDeg)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${so.x} ${so.y} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${eo.x} ${eo.y} L ${ei.x} ${ei.y} A ${rInner} ${rInner} 0 ${largeArc} 0 ${si.x} ${si.y} Z`
}

function ArmGlyph({ reducedMotion }: { reducedMotion: boolean }) {
  const sweep = useMotionValue(reducedMotion ? 1 : 0)

  useEffect(() => {
    if (reducedMotion) return
    const controls = animate(sweep, [0, 0, 1, 1], {
      duration: 5.5,
      times: [0, 0.16, 0.78, 1],
      repeat: Infinity,
      repeatDelay: 0.9,
      ease: 'easeInOut',
    })
    return () => controls.stop()
  }, [sweep, reducedMotion])

  const armTransform = useTransform(sweep, (v) => {
    const deg = REST_DEG + v * (RAISED_DEG - REST_DEG)
    return `rotate(${deg} ${PIVOT_X} ${PIVOT_Y})`
  })
  const wedgePath = useTransform(sweep, (v) => {
    const endDeg = 90 + v * 180
    return describeWedge(PIVOT_X, PIVOT_Y, ARC_INNER_R, ARC_OUTER_R, 90, Math.max(endDeg, 90.01))
  })
  const tipPosition = useTransform(sweep, (v) => {
    const endDeg = 90 + v * 180
    const rMid = (ARC_INNER_R + ARC_OUTER_R) / 2
    return polarToCartesian(PIVOT_X, PIVOT_Y, rMid, endDeg)
  })
  const tipX = useTransform(tipPosition, (p) => p.x)
  const tipY = useTransform(tipPosition, (p) => p.y)

  const elbowBend = useTransform(sweep, [0, 1], [14, 5])

  return (
    <svg viewBox="0 0 400 320" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 w-full h-full">
      <defs>
        <radialGradient id="rehabGlow" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor={SKY} stopOpacity={0.14} />
          <stop offset="100%" stopColor={SKY} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={400} height={320} fill="url(#rehabGlow)" />

      {/* dim full-range reference track */}
      <path
        d={describeWedge(PIVOT_X, PIVOT_Y, ARC_INNER_R, ARC_OUTER_R, 90, 270)}
        fill={THERA_BLUE}
        opacity={0.12}
      />
      {/* protractor tick marks */}
      {[90, 135, 180, 225, 270].map((deg) => {
        const inner = polarToCartesian(PIVOT_X, PIVOT_Y, ARC_INNER_R - 4, deg)
        const outer = polarToCartesian(PIVOT_X, PIVOT_Y, ARC_OUTER_R + 4, deg)
        return (
          <line key={deg} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} stroke={SILVER} strokeOpacity={0.25} strokeWidth={2} />
        )
      })}
      {/* glowing fill wedge */}
      <motion.path d={wedgePath} fill={SKY} opacity={0.85} style={{ filter: `drop-shadow(0 0 8px ${SKY})` }} />
      {/* traveling tip marker */}
      <motion.circle cx={tipX} cy={tipY} r={6} fill={SKY} style={{ filter: `drop-shadow(0 0 6px ${SKY})` }} />

      {/* torso stub — abstract body the shoulder hinges from */}
      <ellipse cx={PIVOT_X - 34} cy={PIVOT_Y + 60} rx={46} ry={68} fill="#16263d" />

      {/* shoulder joint — fixed */}
      <circle cx={PIVOT_X} cy={PIVOT_Y} r={17} fill={SILVER} opacity={0.95} />

      {/* rotating limb assembly */}
      <motion.g style={{ transform: armTransform }}>
        <rect x={PIVOT_X - 10} y={PIVOT_Y} width={20} height={UPPER_ARM_LEN} rx={10} fill={SILVER} opacity={0.95} />
        <g transform={`translate(0 ${PIVOT_Y + UPPER_ARM_LEN})`}>
          <circle cx={PIVOT_X} cy={0} r={10} fill={SILVER} opacity={0.95} />
          <motion.g style={{ transformOrigin: `${PIVOT_X}px 0px`, rotate: elbowBend }}>
            <rect x={PIVOT_X - 8} y={0} width={16} height={FOREARM_LEN} rx={8} fill={SILVER} opacity={0.95} />
            <circle cx={PIVOT_X} cy={FOREARM_LEN + 6} r={9} fill={SILVER} opacity={0.95} />
          </motion.g>
        </g>
      </motion.g>
    </svg>
  )
}

function RangeCounter({ reducedMotion }: { reducedMotion: boolean }) {
  const sweep = useMotionValue(reducedMotion ? 1 : 0)
  const [percent, setPercent] = useState(reducedMotion ? PERCENT_TO : PERCENT_FROM)

  useEffect(() => {
    if (reducedMotion) return
    const controls = animate(sweep, [0, 0, 1, 1], {
      duration: 5.5,
      times: [0, 0.16, 0.78, 1],
      repeat: Infinity,
      repeatDelay: 0.9,
      ease: 'easeInOut',
    })
    return () => controls.stop()
  }, [sweep, reducedMotion])

  useMotionValueEvent(sweep, 'change', (v) => {
    setPercent(Math.round(PERCENT_FROM + v * (PERCENT_TO - PERCENT_FROM)))
  })

  return (
    <div className="absolute top-6 right-6 md:top-10 md:right-10 z-10 pointer-events-none text-right">
      <div style={{ fontFamily: DISPLAY, color: SKY, textShadow: `0 0 24px ${SKY}66` }} className="text-4xl md:text-6xl font-bold tabular-nums leading-none">
        {percent}%
      </div>
      <div style={{ fontFamily: SANS, color: CLOUD }} className="text-xs uppercase tracking-wider mt-2">
        Range of Motion Restored
      </div>
    </div>
  )
}

function DynamicHero({ data }: { data: PageData }) {
  const prefersReducedMotion = useReducedMotion()
  const [reducedMotionQuery, setReducedMotionQuery] = useState(false)

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotionQuery(mql.matches)
    const handler = (e: MediaQueryListEvent) => setReducedMotionQuery(e.matches)
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [])

  const reducedMotion = Boolean(prefersReducedMotion) || reducedMotionQuery

  return (
    <div
      className="relative overflow-hidden min-h-[85vh] flex items-center"
      style={{ background: `linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY_DEEP} 100%)` }}
    >
      <ArmGlyph reducedMotion={reducedMotion} />
      <RangeCounter reducedMotion={reducedMotion} />
      <div className="relative z-10 w-full">
        <HeroCopy data={data} />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SKY}55`, background: 'rgba(8,15,28,0.55)', color: SKY }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Certified Physical Therapists
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: SILVER }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CLOUD }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: SKY }}
          className="inline-flex items-center justify-center gap-2 text-[#0C1A2E] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SILVER}30`, color: SILVER }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Programs
        </a>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(232,236,239,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={SKY} /> Personalized Recovery Plans</span>
        <span className="inline-flex items-center gap-1.5"><ClipboardCheck size={13} color={SKY} /> Most Insurance Accepted</span>
      </div>
    </div>
  )
}

// ─── Shared section palette — reused across every below-the-fold component ──

const SECTION_PALETTE: SectionPalette = {
  accent: SKY,
  accent2: THERA_BLUE,
  text: SILVER,
  textMuted: CLOUD,
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

export default function Dynamic({ data }: { data: PageData }) {
  const icons = useMemo(() => [Activity, Dumbbell, HeartPulse, ClipboardCheck, ShieldCheck, Sparkles], [])

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(12,26,46,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SKY, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — flat SVG illustration: shoulder-abduction lift looping resting -> overhead, glowing protractor arc widening, percent climbing */}
      <DynamicHero data={data} />

      {/* Trust badges — same real figures as before, now as icon+label badges */}
      <TrustBadgeRow
        palette={SECTION_PALETTE}
        badges={[
          { label: '14+ Years in Practice', icon: CalendarClock },
          { label: '6,200+ Patients Treated', icon: Users },
          { label: '540+ 5-Star Reviews', icon: BadgeCheck },
          { label: '25+ Insurance Plans Accepted', icon: Award },
        ]}
      />

      {/* Services */}
      <HorizontalScroll
        id="services"
        items={data.services}
        icons={icons}
        palette={SECTION_PALETTE}
        title="Recovery Plans Built Around You"
        subtitle={`Physical therapy services for ${data.city}, ${data.state}`}
      />

      {/* Benefits */}
      <BadgeRowBenefits items={data.benefits} palette={SECTION_PALETTE} title={`Why ${data.city} Trusts Our Care`} />

      {/* Process */}
      <HorizontalTimeline items={data.process_steps} palette={SECTION_PALETTE} title="Your Path to Recovery" />

      {/* Testimonials */}
      <GridCards items={data.testimonials} palette={SECTION_PALETTE} title="What Patients Say" />

      {/* FAQ */}
      <StaticList items={data.faq} palette={SECTION_PALETTE} title="Common Questions" />

      {/* CTA banner */}
      <CenteredBand
        headline="Ready to Move Without Limits?"
        subline={`Serving ${data.city}, ${data.state} — personalized recovery plans, most insurance accepted`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={SECTION_PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(232,236,239,0.4)', borderTop: '1px solid rgba(232,236,239,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
