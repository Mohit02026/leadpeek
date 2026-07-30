import { useMemo, useRef } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { Phone, Sparkles, Droplets, ShieldCheck, Car, Truck, Gem, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell/StudioEnvironment imports here —
// this tier is pure SVG + Framer Motion, a genuinely different rendering
// technique from Cinematic's WebGL scene, not a dialed-down copy of it.

const DISPLAY = "'Manrope Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INK = '#0B0C10'
const GLOSS = '#17191E'
const CHROME = '#D7DBE2'
const BLUE = '#2F6FFF'
const TEXT = '#ECEEF2'
const GRIME = '#6B6047'

const palette: SectionPalette = {
  accent: BLUE,
  accent2: CHROME,
  text: TEXT,
  textMuted: `${TEXT}b3`,
  surface: `${CHROME}0d`,
  surfaceBorder: `${CHROME}1a`,
  pageBg: INK,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Mobile Detailing Available', icon: Truck },
  { label: 'Ceramic Coating Options', icon: Gem },
  { label: 'Satisfaction Guaranteed', icon: BadgeCheck },
]

const serviceIcons = [Sparkles, Droplets, ShieldCheck, Car, Truck]

// ─── "The Shine" — flat SVG re-execution, zero WebGL ────────────────────────
// Same story as Cinematic (a dusty car glosses to a showroom finish) told
// with a genuinely different technique: a looping SVG car-side-profile whose
// dust-film overlay fades, whose scattered water beads form and roll off
// along the hood/trunk slope, and whose gloss layer crossfades in behind a
// traveling specular sweep — opacity/attribute keyframe animation on flat
// shapes, never a per-vertex geometry lerp (that's Cinematic's mechanism)
// and never a path-morph blob (that's Auto Body Shop's mechanism). No
// roller/brush prop anywhere.

const CAR_PATH =
  'M 410 232 C 415 232 417 222 415 210 C 413 198 408 192 402 189 Q 350 172 300 168 Q 275 140 255 120 L 150 118 Q 120 118 100 152 Q 78 168 68 182 C 63 190 61 198 62 206 C 63 218 65 226 68 232 L 130 232 Q 150 176 170 232 L 325 232 Q 345 176 365 232 Z'

const CABIN_GLASS_PATH =
  'M 296 166 L 258 122 L 152 120 L 108 150 L 150 160 L 200 138 L 250 140 L 288 172 Z'

const SWEEP_X_START = 20
const SWEEP_X_END = 430

const LOOP = { duration: 7.5, repeat: Infinity, repeatDelay: 1, ease: 'easeInOut' as const }

const GRIME_TIMES = [0, 0.3, 0.42, 1]
const GRIME_OPACITY = [0.72, 0.72, 0, 0]

const GLOSS_TIMES = [0, 0.62, 0.72, 1]
const GLOSS_OPACITY = [0, 0, 1, 1]

const SWEEP_TIMES = [0, 0.6, 0.64, 0.8, 0.84, 1]
const SWEEP_X = [SWEEP_X_START, SWEEP_X_START, SWEEP_X_START, SWEEP_X_END, SWEEP_X_END, SWEEP_X_END]
const SWEEP_OPACITY = [0, 0, 0.9, 0.9, 0, 0]

// Water beads form between roughly 40%-65% of the loop, each with its own
// stagger, size and roll direction — never a uniform grid of identical drops.
const DROPLET_BASE = 0.4
const DROPLET_STAGGER_SPAN = 0.14

interface DropletSpec { cx: number; cy: number; r: number; delayFrac: number; rollDx: number; rollDy: number }

// SVG's y-axis increases DOWNWARD, so "rolling off/down the panel" here means
// cy growing — re-derived directly for this 2D coordinate system rather than
// assumed from Cinematic's Y-up Three.js roll formula.
function buildDroplets(): DropletSpec[] {
  const drops: DropletSpec[] = []
  for (let i = 0; i < 7; i++) {
    drops.push({
      cx: 312 + Math.random() * 78,
      cy: 155 + Math.random() * 26,
      r: 2.4 + Math.random() * 2.6,
      delayFrac: Math.random(),
      rollDx: 8 + Math.random() * 10, // hood tilts down toward the front (+x)
      rollDy: 10 + Math.random() * 8,
    })
  }
  for (let i = 0; i < 5; i++) {
    drops.push({
      cx: 78 + Math.random() * 48,
      cy: 158 + Math.random() * 20,
      r: 2.2 + Math.random() * 2.4,
      delayFrac: Math.random(),
      rollDx: -(7 + Math.random() * 9), // trunk tilts down toward the rear (-x)
      rollDy: 9 + Math.random() * 7,
    })
  }
  return drops
}

function dropletKeyframes(d: DropletSpec) {
  const start = DROPLET_BASE + d.delayFrac * DROPLET_STAGGER_SPAN
  const grown = start + 0.05
  const rolled = grown + 0.09
  const gone = rolled + 0.03
  return {
    times: [0, start, grown, rolled, gone, 1],
    cx: [d.cx, d.cx, d.cx, d.cx + d.rollDx * 0.6, d.cx + d.rollDx, d.cx + d.rollDx],
    cy: [d.cy, d.cy, d.cy, d.cy + d.rollDy * 0.6, d.cy + d.rollDy, d.cy + d.rollDy],
    r: [0, 0, d.r, d.r * 0.85, 0, 0],
    opacity: [0, 0, 0.85, 0.65, 0, 0],
  }
}

function ShineIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  const droplets = useMemo(buildDroplets, [])

  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A dusty car body gains a glossy showroom finish as water beads form and roll off">
      <defs>
        <linearGradient id="detailing-gloss" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2a2d34" />
          <stop offset="45%" stopColor={GLOSS} />
          <stop offset="100%" stopColor="#050608" />
        </linearGradient>
        <linearGradient id="detailing-sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={BLUE} stopOpacity="0" />
          <stop offset="50%" stopColor={CHROME} stopOpacity="0.9" />
          <stop offset="100%" stopColor={BLUE} stopOpacity="0" />
        </linearGradient>
        <clipPath id="detailing-car-clip">
          <path d={CAR_PATH} />
        </clipPath>
      </defs>

      {/* base paint — always underneath, gloss layer crossfades on top of it */}
      <path d={CAR_PATH} fill="#2f2b22" stroke="#050608" strokeWidth={1.5} />

      <g clipPath="url(#detailing-car-clip)">
        {/* gloss lock-in, crossfades in once the surface is clean */}
        <motion.rect
          x={0} y={0} width={460} height={320}
          fill="url(#detailing-gloss)"
          initial={{ opacity: 0 }}
          animate={shouldAnimate ? { opacity: GLOSS_OPACITY } : { opacity: reducedMotion ? 1 : 0 }}
          transition={shouldAnimate ? { ...LOOP, times: GLOSS_TIMES } : undefined}
        />

        {/* dust/grime overlay, fades independently of the gloss crossfade */}
        <motion.path
          d={CAR_PATH}
          fill={GRIME}
          initial={{ opacity: GRIME_OPACITY[0] }}
          animate={shouldAnimate ? { opacity: GRIME_OPACITY } : { opacity: reducedMotion ? 0 : GRIME_OPACITY[0] }}
          transition={shouldAnimate ? { ...LOOP, times: GRIME_TIMES } : undefined}
        />

        {/* water beads — vary in size, position and roll timing/direction */}
        {droplets.map((d, i) => {
          const kf = dropletKeyframes(d)
          return (
            <motion.circle
              key={i}
              fill="#EAF4FF"
              initial={{ cx: d.cx, cy: d.cy, r: 0, opacity: 0 }}
              animate={shouldAnimate ? kf : { cx: d.cx, cy: d.cy, r: 0, opacity: 0 }}
              transition={shouldAnimate ? { ...LOOP, times: kf.times } : undefined}
            />
          )
        })}

        {/* traveling specular sweep, gated to the gloss-lock window */}
        <motion.rect
          y={100} width={64} height={150}
          fill="url(#detailing-sweep)"
          initial={{ x: SWEEP_X_START, opacity: 0 }}
          animate={shouldAnimate ? { x: SWEEP_X, opacity: SWEEP_OPACITY } : { x: SWEEP_X_END, opacity: 0 }}
          transition={shouldAnimate ? { ...LOOP, times: SWEEP_TIMES } : undefined}
          transform="skewX(-12)"
        />
      </g>

      {/* cabin glass — stays clean throughout, dirt/gloss only affects paint */}
      <path d={CABIN_GLASS_PATH} fill="#0C1016" opacity={0.94} />

      {/* wheels */}
      <circle cx={150} cy={232} r={40} fill="#0B0B0D" />
      <circle cx={150} cy={232} r={22} fill={CHROME} opacity={0.85} />
      <circle cx={345} cy={232} r={40} fill="#0B0B0D" />
      <circle cx={345} cy={232} r={22} fill={CHROME} opacity={0.85} />

      {/* static chrome trim strip along the beltline */}
      <rect x={90} y={196} width={310} height={5} rx={2.5} fill={CHROME} opacity={0.8} />

      {/* electric-blue accent strips, front and rear */}
      <rect x={400} y={205} width={14} height={6} rx={2} fill={BLUE} />
      <rect x={64} y={205} width={12} height={6} rx={2} fill={BLUE} />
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${BLUE}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHROME}14, transparent 60%), ${INK}` }}
    >
      <div className="w-full max-w-lg">
        <ShineIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BLUE}66`, background: `${BLUE}1a`, color: TEXT }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${TEXT}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BLUE }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}40`, color: TEXT }}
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
    <div style={{ fontFamily: SANS, background: INK, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INK}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BLUE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — looping SVG dusty-car-glosses-to-showroom illustration, asymmetric-anchored composition */}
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

      {/* Services — S5 HorizontalScroll */}
      <Reveal>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Detailing Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B2 StatBlocks */}
      <Reveal>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </Reveal>

      {/* Process — P2 HorizontalTimeline */}
      <Reveal>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="How We Get You Showroom-Ready" />
      </Reveal>

      {/* Testimonials — T1 GridCards */}
      <Reveal>
        <GridCards items={data.testimonials} palette={palette} title="What Our Customers Say" />
      </Reveal>

      {/* FAQ — F2 Accordion */}
      <Reveal>
        <Accordion items={data.faq} palette={palette} title="Detailing Questions" />
      </Reveal>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Book Your Shine."
        subline={`Mobile detailing and ceramic coating for ${data.city}, ${data.state} — satisfaction guaranteed.`}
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
