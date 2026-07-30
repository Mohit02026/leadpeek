import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Phone, ShieldCheck, BadgeCheck, Heart, Sparkles, Flower2, Waves } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const PLUM = '#1A0E2E'
const PLUM_DEEP = '#120A20'
const VIOLET = '#7E22CE'
const LAVENDER = '#D8B4FE'
const MIST = '#F3E8FF'
const CLOUD = 'rgba(243,232,255,0.75)'

const PALETTE: SectionPalette = {
  accent: VIOLET,
  accent2: LAVENDER,
  text: MIST,
  textMuted: 'rgba(243,232,255,0.65)',
  surface: 'rgba(243,232,255,0.03)',
  surfaceBorder: 'rgba(243,232,255,0.1)',
  pageBg: PLUM,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Heart, Sparkles, ShieldCheck, BadgeCheck, Flower2, Waves]

// ─── Flat SVG hero — the same "Release" story as Cinematic (glowing tension
// knots dissolving into drifting silk ribbons) told with a genuinely
// different rendering technique: a static silhouette outline plus looping
// Framer Motion circles/paths, zero WebGL. Not a "dialed down" copy of the
// 3D scene — there is no scroll-pin or particle pool here, just a gentle,
// continuously looping ambient animation. ─────────────────────────────────

const VIEW_W = 400
const VIEW_H = 560

// Hand-authored half-profile for a smooth, symmetric bust silhouette — a
// simple elegant outline, not a clinical/skeletal diagram. Mirrored across
// x=200 to build the full closed outline.
const RIGHT_PROFILE: [number, number][] = [
  [200, 50],
  [236, 60],
  [242, 118],
  [226, 152],
  [233, 184],
  [302, 210],
  [314, 272],
  [296, 350],
  [258, 432],
  [230, 505],
]

function smoothPathThrough(points: [number, number][]): string {
  let d = `M ${points[0][0]},${points[0][1]} `
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2
    d += `Q ${x0},${y0} ${mx},${my} `
  }
  return d
}

function buildSilhouettePath(): string {
  const mirrored = RIGHT_PROFILE.slice()
    .reverse()
    .map(([x, y]) => [VIEW_W - x, y] as [number, number])
  const points = [...RIGHT_PROFILE, ...mirrored]
  return `${smoothPathThrough(points)} Z`
}

interface Knot {
  label: string
  cx: number
  cy: number
  r: number
  delay: number
  ribbon: string
}

// Four tension knots placed irregularly across the shoulders/upper back —
// radii and positions are hand-authored, not a repeating index-driven
// formula, so none sit on a straight/regular line and none share a size.
// This is an SVG (Y-down) scene: "higher on the shoulders" means a SMALLER
// cy value here — the opposite convention from the Cinematic (Y-up, Three.js)
// tier. These coordinates were authored independently for this file rather
// than derived by flipping the 3D version's numbers.
const KNOTS: Knot[] = [
  { label: 'left-shoulder', cx: 148, cy: 232, r: 20, delay: 0, ribbon: 'M 148,220 C 168,196 140,166 158,138' },
  { label: 'right-shoulder', cx: 284, cy: 222, r: 28, delay: 0.9, ribbon: 'M 284,206 C 306,182 276,152 296,124' },
  { label: 'neck-base', cx: 206, cy: 176, r: 14, delay: 1.7, ribbon: 'M 206,164 C 222,144 198,122 214,98' },
  { label: 'upper-back', cx: 176, cy: 300, r: 23, delay: 0.5, ribbon: 'M 176,284 C 152,260 182,232 162,206' },
]

const LOOP_DURATION = 7

function TensionKnot({ knot, reducedMotion }: { knot: Knot; reducedMotion: boolean }) {
  if (reducedMotion) {
    return <circle cx={knot.cx} cy={knot.cy} r={knot.r} fill={LAVENDER} opacity={0.55} style={{ filter: `drop-shadow(0 0 8px ${VIOLET})` }} />
  }
  return (
    <>
      <motion.path
        d={knot.ribbon}
        stroke={LAVENDER}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
        initial={{ opacity: 0, pathLength: 0.3 }}
        animate={{ opacity: [0, 0, 0.6, 0.6, 0], y: [0, 0, -18, -46, -80] }}
        transition={{ duration: LOOP_DURATION, times: [0, 0.15, 0.4, 0.75, 1], delay: knot.delay, repeat: Infinity, repeatDelay: 0.6, ease: 'easeInOut' }}
      />
      <motion.circle
        cx={knot.cx}
        cy={knot.cy}
        initial={{ r: knot.r, opacity: 1 }}
        animate={{ r: [knot.r, knot.r * 1.08, knot.r * 0.35, knot.r * 0.35, knot.r], opacity: [1, 1, 0.18, 0.18, 1] }}
        transition={{ duration: LOOP_DURATION, times: [0, 0.15, 0.45, 0.75, 1], delay: knot.delay, repeat: Infinity, repeatDelay: 0.6, ease: 'easeInOut' }}
        fill={LAVENDER}
        style={{ filter: `drop-shadow(0 0 10px ${VIOLET})` }}
      />
    </>
  )
}

function ReleaseHeroIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const silhouettePath = useMemo(buildSilhouettePath, [])

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full"
    >
      <defs>
        <radialGradient id="releaseGlow" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor={VIOLET} stopOpacity={0.18} />
          <stop offset="100%" stopColor={VIOLET} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="url(#releaseGlow)" />
      <path d={silhouettePath} fill={VIOLET} opacity={0.32} />
      <path d={silhouettePath} fill="none" stroke={LAVENDER} strokeOpacity={0.25} strokeWidth={2} />
      {KNOTS.map((k) => (
        <TensionKnot key={k.label} knot={k} reducedMotion={reducedMotion} />
      ))}
    </svg>
  )
}

// Visual-only — HeroCopy now lives in its own SplitScreen half rather than
// being overlaid on top of this illustration.
function DynamicHeroVisual() {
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
      className="relative overflow-hidden w-full h-full min-h-[50vh]"
      style={{ background: `linear-gradient(180deg, ${PLUM_DEEP} 0%, ${PLUM} 55%, ${PLUM_DEEP} 100%)` }}
    >
      <ReleaseHeroIllustration reducedMotion={reducedMotion} />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl px-6 md:px-0 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${LAVENDER}55`, background: 'rgba(18,10,32,0.55)', color: LAVENDER }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Certified — Personalized Treatment
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: MIST }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CLOUD }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: LAVENDER }}
          className="inline-flex items-center justify-center gap-2 text-[#1A0E2E] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${MIST}30`, color: MIST }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Treatments
        </a>
      </div>
    </div>
  )
}
export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: PLUM, color: MIST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(26,14,46,0.85)', borderColor: 'rgba(243,232,255,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: MIST }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: LAVENDER, color: PLUM }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. Flat SVG illustration (shoulder/upper-back
          tension knots pulse then dissolve, drifting silk ribbons fading up
          and out, looping gently) now sits in its own half instead of full-
          bleed behind the centered copy. */}
      <SplitScreen
        palette={PALETTE}
        visualSide="right"
        minHeight="85vh"
        visual={<DynamicHeroVisual />}
        copy={<HeroCopy data={data} />}
      />

      {/* Trust strip — TR1 CounterStrip, same real numbers as before */}
      <CounterStrip
        palette={PALETTE}
        stats={[
          { label: 'Years in Practice', target: 12, suffix: '+' },
          { label: 'Clients Relaxed', target: 6200, suffix: '+' },
          { label: '5-Star Reviews', target: 480, suffix: '+' },
          { label: 'Modalities Offered', target: 8, suffix: '+' },
        ]}
      />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={PALETTE}
        title="Treatments Tailored to You"
        subtitle={`Personalized massage therapy for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={PALETTE} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={PALETTE} title="How It Works" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={PALETTE} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={PALETTE} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready to Let the Tension Go?"
        subline={`Serving ${data.city}, ${data.state} — personalized sessions, call now`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(243,232,255,0.4)', borderTop: '1px solid rgba(243,232,255,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
