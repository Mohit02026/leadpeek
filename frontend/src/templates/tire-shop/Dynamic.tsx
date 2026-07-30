import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, Gauge, CircleDot, RotateCw, ShieldCheck, Wrench } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#141619'
const CHARCOAL_DEEP = '#0A0B0D'
const RACING_RED = '#C81D30'
const RACING_RED_GLOW = '#E8425A'
const WARNING_YELLOW = '#F2B705'
const STEEL = '#9AA1AC'
const TEXT = '#EDEFF2'
const TEXT_MUTED = 'rgba(237,239,242,0.7)'

const palette: SectionPalette = {
  accent: RACING_RED,
  accent2: WARNING_YELLOW,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(237,239,242,0.04)',
  surfaceBorder: 'rgba(237,239,242,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years in Business', target: 16, suffix: '+' },
  { label: 'Tires Installed', target: 52000, suffix: '+' },
  { label: 'Major Brands Stocked', target: 14, suffix: '+' },
  { label: '5-Star Reviews', target: 640, suffix: '+' },
]

const serviceIcons = [CircleDot, Gauge, RotateCw, ShieldCheck, Wrench]

// ─── "The Grip Test" — flat SVG re-execution, zero WebGL ────────────────────
// Same story as Cinematic (a spinning tire's contact patch rolls through
// dry → wet → snow, water/snow deflected near the tread) told with a
// genuinely different technique: a looping SVG illustration driven entirely
// by Framer Motion keyframes, not a scroll-scrubbed 3D scene. Tread blocks
// and rim spokes are placed at evenly-spaced angles (uniform spacing is
// correct for a manufactured pattern, same as Cinematic), while every
// droplet/flake gets its own randomized size/position/timing.
//
// NOTE ON COORDINATE SYSTEMS: SVG's y-axis increases DOWNWARD, the opposite
// of Three.js's y-up world used in Cinematic. Every formula below was
// re-derived for that, not copied — e.g. "the tire's bottom contact point"
// is `cy + R` here (a positive offset, since down is positive in SVG),
// whereas Cinematic's contact point was `-R` (down is negative in a y-up
// world). Same for the droplet fall: here `y` counts UP from a small
// top value toward a larger bottom value, the reverse arithmetic direction
// from Cinematic's y-up fall.

const CX = 230
const CY = 160
const R_TIRE = 92
const R_TREAD = R_TIRE * 0.86
const R_RIM = R_TIRE * 0.5
const TREAD_COUNT = 22
const SPOKE_COUNT = 6
const ROAD_Y = CY + R_TIRE + 6 // tire's bottom edge sits just above the road line

const TIMES = [0, 0.3, 0.36, 0.63, 0.69, 0.97, 1]
const WET_OP = [0, 0, 1, 1, 0, 0, 0]
const SNOW_OP = [0, 0, 0, 0, 1, 1, 0]
const ROAD_COLOR = ['#2b2b2e', '#2b2b2e', '#15171b', '#15171b', '#e7e9ee', '#e7e9ee', '#2b2b2e']
const PATCH_COLOR = [WARNING_YELLOW, WARNING_YELLOW, WARNING_YELLOW, WARNING_YELLOW, RACING_RED_GLOW, RACING_RED_GLOW, WARNING_YELLOW]
const CYCLE = { duration: 11, repeat: Infinity, times: TIMES, ease: 'easeInOut' as const }

/** Evenly-spaced tread block positions around the tire's circumference —
 * uniform spacing is the mechanically correct choice for a manufactured
 * tread pattern, so it's deliberately not varied like the droplets/flakes
 * below are. */
function buildTreadTicks() {
  return Array.from({ length: TREAD_COUNT }, (_, i) => {
    const theta = (i / TREAD_COUNT) * Math.PI * 2
    return { x: CX + Math.cos(theta) * R_TREAD, y: CY + Math.sin(theta) * R_TREAD, rot: (theta * 180) / Math.PI + 90 }
  })
}
const TREAD_TICKS = buildTreadTicks()

function buildSpokes() {
  return Array.from({ length: SPOKE_COUNT }, (_, i) => (i / SPOKE_COUNT) * 360)
}
const SPOKE_ANGLES = buildSpokes()

interface DropCfg { x: number; delay: number; duration: number; r: number; channel: number }
function buildDroplets(n: number): DropCfg[] {
  return Array.from({ length: n }, () => ({
    x: CX + (Math.random() - 0.5) * 130,
    delay: Math.random() * 2.2,
    duration: 1.1 + Math.random() * 1.1,
    r: 1.4 + Math.random() * 2,
    channel: (Math.random() - 0.5) * 26,
  }))
}
const DROPLETS = buildDroplets(16)

interface FlakeCfg { x: number; delay: number; duration: number; r: number; sway: number }
function buildFlakes(n: number): FlakeCfg[] {
  return Array.from({ length: n }, () => ({
    x: CX + (Math.random() - 0.5) * 150,
    delay: Math.random() * 4,
    duration: 3 + Math.random() * 2.4,
    r: 1.6 + Math.random() * 2.4,
    sway: 8 + Math.random() * 14,
  }))
}
const FLAKES = buildFlakes(20)

function GripIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A tire spins in place while its contact patch rolls through dry, wet, and snowy road conditions">
      <defs>
        <radialGradient id="tire-rubber" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#1c1e22" />
          <stop offset="100%" stopColor={CHARCOAL_DEEP} />
        </radialGradient>
      </defs>

      {/* Road surface — color-cycles dry / wet / snow */}
      <motion.rect
        x={20} y={ROAD_Y} width={420} height={40}
        initial={{ fill: ROAD_COLOR[0] }}
        animate={shouldAnimate ? { fill: ROAD_COLOR } : { fill: reducedMotion ? ROAD_COLOR[0] : ROAD_COLOR[0] }}
        transition={shouldAnimate ? CYCLE : undefined}
      />

      {/* Contact patch glow beneath the tire */}
      <motion.ellipse
        cx={CX} cy={ROAD_Y} rx={30} ry={7}
        initial={{ fill: PATCH_COLOR[0], opacity: 0.5 }}
        animate={
          shouldAnimate
            ? { fill: PATCH_COLOR, opacity: [0.45, 0.45, 0.75, 0.75, 0.95, 0.95, 0.45] }
            : { fill: PATCH_COLOR[0], opacity: 0.5 }
        }
        transition={shouldAnimate ? CYCLE : undefined}
      />
      {/* A quick independent flicker layered on the contact patch, standing
          in for tread blocks periodically passing under it — deliberately a
          separate short loop rather than trying to lock it to the tire's
          continuous rotation. */}
      <motion.ellipse
        cx={CX} cy={ROAD_Y} rx={20} ry={4.5} fill="#ffffff"
        initial={{ opacity: 0 }}
        animate={shouldAnimate ? { opacity: [0, 0.5, 0] } : { opacity: 0 }}
        transition={shouldAnimate ? { duration: 0.7, repeat: Infinity, ease: 'easeInOut' } : undefined}
      />

      {/* Water droplets — wet-phase only, each with independently randomized
          fall timing/speed/lateral position, plus a sideways "channel" kick
          near the tread standing in for groove deflection */}
      <motion.g
        initial={{ opacity: 0 }}
        animate={shouldAnimate ? { opacity: WET_OP } : { opacity: 0 }}
        transition={shouldAnimate ? CYCLE : undefined}
      >
        {DROPLETS.map((d, i) => (
          <motion.circle
            key={i}
            cx={d.x}
            r={d.r}
            fill="#bcd6e8"
            initial={{ cy: CY - 40 }}
            animate={shouldAnimate ? { cy: [CY - 40, ROAD_Y - 2, ROAD_Y - 2], cx: [d.x, d.x, d.x + d.channel] } : { cy: CY - 40 }}
            transition={shouldAnimate ? { duration: d.duration, delay: d.delay, repeat: Infinity, ease: 'easeIn' } : undefined}
          />
        ))}
      </motion.g>

      {/* Snowflakes — snow-phase only, slower and swaying rather than
          falling straight, each independently randomized */}
      <motion.g
        initial={{ opacity: 0 }}
        animate={shouldAnimate ? { opacity: SNOW_OP } : { opacity: 0 }}
        transition={shouldAnimate ? CYCLE : undefined}
      >
        {FLAKES.map((f, i) => (
          <motion.circle
            key={i}
            r={f.r}
            fill="#ffffff"
            initial={{ cy: CY - 60, cx: f.x }}
            animate={shouldAnimate ? { cy: [CY - 60, ROAD_Y - 2], cx: [f.x, f.x + f.sway, f.x - f.sway, f.x] } : { cy: CY - 60 }}
            transition={shouldAnimate ? { duration: f.duration, delay: f.delay, repeat: Infinity, ease: 'linear' } : undefined}
          />
        ))}
      </motion.g>

      {/* Spinning tire — carcass, tread ticks, rim + spokes all rotate as one
          continuous loop */}
      <motion.g
        style={{ transformOrigin: `${CX}px ${CY}px` }}
        initial={{ rotate: 0 }}
        animate={shouldAnimate ? { rotate: 360 } : { rotate: 0 }}
        transition={shouldAnimate ? { duration: 6, repeat: Infinity, ease: 'linear' } : undefined}
      >
        <circle cx={CX} cy={CY} r={R_TIRE} fill="url(#tire-rubber)" stroke="#050506" strokeWidth={3} />
        {TREAD_TICKS.map((t, i) => (
          <rect
            key={i}
            x={t.x - 6} y={t.y - 3.2} width={12} height={6.4} rx={1.4}
            fill="#101113"
            transform={`rotate(${t.rot} ${t.x} ${t.y})`}
          />
        ))}
        <circle cx={CX} cy={CY} r={R_RIM} fill={RACING_RED} stroke="#5c1414" strokeWidth={1.5} />
        <circle cx={CX} cy={CY} r={R_RIM * 0.24} fill={STEEL} />
        {SPOKE_ANGLES.map((deg, i) => (
          <rect
            key={i}
            x={CX - R_RIM * 0.82} y={CY - 4} width={R_RIM * 1.64} height={8} rx={3}
            fill={STEEL}
            transform={`rotate(${deg} ${CX} ${CY})`}
          />
        ))}
      </motion.g>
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
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 60%, rgba(200,29,48,0.14) 0%, transparent 65%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)` }}
    >
      <div className="w-full max-w-lg">
        <GripIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${WARNING_YELLOW}55`, background: 'rgba(10,11,13,0.5)', color: WARNING_YELLOW }}
      >
        <Gauge size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: RACING_RED }}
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
        Major Tire Brands · Free Alignment Check · Road-Hazard Warranty
      </p>
    </div>
  )
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

/** Section-level scroll reveal, kept as a thin wrapper around shared
 * components so this tier still gets its own scroll choreography without
 * touching the shared library's internals. */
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
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(20,22,25,0.85)', borderColor: 'rgba(237,239,242,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RACING_RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. Looping SVG "Grip Test" illustration: a
          spinning tire whose contact patch and road surface cycle through
          dry / wet / snow, with droplets and snowflakes independently
          randomized and deflected near the tread. */}
      <SplitScreen
        palette={palette}
        visualSide="right"
        copy={<HeroCopy data={data} />}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
      />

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
          title="Tires, Alignment & Wheel Care"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B4 BadgeRow */}
      <Reveal>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </Reveal>

      {/* Process — P4 ConnectedCards */}
      <Reveal>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Get You Rolling" />
      </Reveal>

      {/* Testimonials — T4 SplitFeatured */}
      <Reveal>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Drivers Say" />
      </Reveal>

      {/* FAQ — F1 StaticList */}
      <Reveal>
        <StaticList items={data.faq} palette={palette} title="Tire & Alignment Questions" />
      </Reveal>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Grip You Can Trust, Year-Round."
        subline={`Major tire brands, free alignment checks, and road-hazard warranty coverage for ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(237,239,242,0.4)', borderTop: '1px solid rgba(237,239,242,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
