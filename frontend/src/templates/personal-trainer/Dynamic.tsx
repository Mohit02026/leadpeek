import { useEffect, useRef } from 'react'
import { motion, useInView } from 'framer-motion'
import { Phone, Dumbbell, Target, TrendingUp, Users, CalendarCheck, Flame, GraduationCap, ClipboardList, Home } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — pure SVG geometry driven by requestAnimationFrame + direct
// DOM attribute mutation, a genuinely different rendering technique from
// Cinematic's WebGL scene, executing the same "bar bends as plates load"
// concept rather than a dialed-down copy of the canvas.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#16141B'
const BASE_DEEP = '#0B0A0F'
const ACCENT = '#E8543A'
const ACCENT_GLOW = '#FF8265'
const ACCENT2 = '#9CA3AB'
const STEEL_DARK = '#4B4F57'
const TEXT = '#F3F1F5'
const TEXT_MUTED = 'rgba(243,241,245,0.7)'

const palette: SectionPalette = {
  accent: ACCENT,
  accent2: ACCENT2,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Personal Trainers', icon: GraduationCap },
  { label: 'Custom Program Design', icon: ClipboardList },
  { label: 'In-Home & Gym Sessions', icon: Home },
]

const serviceIcons = [Dumbbell, Target, TrendingUp, Users, CalendarCheck, Flame]

function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}
function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}
/** Same Robert Penner "bounce out" easing as Cinematic — reused verbatim as
 * plain math (no Three.js dependency here), so the arrival impact reads
 * identically even though this tier draws it with SVG attributes instead of
 * a WebGL mesh transform. */
function easeOutBounce(x: number): number {
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) {
    const t = x - 1.5 / d1
    return n1 * t * t + 0.75
  }
  if (x < 2.5 / d1) {
    const t = x - 2.25 / d1
    return n1 * t * t + 0.9375
  }
  const t = x - 2.625 / d1
  return n1 * t * t + 0.984375
}

// ─── "The Load" (SVG technique) — same concept as Cinematic: matched plate
// pairs load one at a time, each settling with a real bounce impact and a
// glowing power burst, while the bar visibly sags more the more weight has
// loaded. Told with a genuinely different technique — a sampled polyline
// `<path>` whose points are recomputed and written directly via
// `setAttribute` on a continuously looping ambient cycle (not scroll-linked,
// this tier's established convention), rather than a WebGL TubeGeometry
// scrubbed by scroll.
//
// RE-DERIVATION NOTE (per project rule on porting math between a Y-up 3D
// file and a Y-down SVG file): "sag downward" is NOT the same arithmetic
// here. In Cinematic (Three.js, Y-up) sagging down means SUBTRACTING from y
// (`-MAX_SAG * profile(x) * loadFrac`). Here, SVG's y-axis increases
// DOWNWARD, so sagging down means ADDING to y
// (`BAR_Y + MAX_SAG_PX * profile(x) * loadFrac`) — the sign was re-derived
// fresh for this file, not copied. Plate weight classes and their
// left/right load order are duplicated as plain data (not imported from
// Cinematic) per this project's per-tier-file convention; the plates
// themselves stay deliberately uniform within a weight class for the same
// reason documented there — real plates are cast from a matched mold. ──────

const VIEW_W = 480
const VIEW_H = 320
const BAR_Y = 150
const BAR_X1 = 150
const BAR_X2 = 330
const MAX_SAG_PX = 20
const SLEEVE_LEN_PX = 46
const BAR_SAMPLES = 28

interface PlateClass {
  weight: number
  height: number
  color: string
}

const PLATE_CLASSES: PlateClass[] = [
  { weight: 45, height: 96, color: ACCENT },
  { weight: 35, height: 78, color: ACCENT2 },
  { weight: 25, height: 64, color: ACCENT2 },
]

interface PlateOrderEntry {
  side: -1 | 1
  pairIndex: number
  rangeStart: number
  rangeEnd: number
}

const PLATE_ORDER: PlateOrderEntry[] = [
  { side: -1, pairIndex: 0, rangeStart: 0.0, rangeEnd: 0.15 },
  { side: 1, pairIndex: 0, rangeStart: 0.09, rangeEnd: 0.24 },
  { side: -1, pairIndex: 1, rangeStart: 0.22, rangeEnd: 0.37 },
  { side: 1, pairIndex: 1, rangeStart: 0.3, rangeEnd: 0.45 },
  { side: -1, pairIndex: 2, rangeStart: 0.43, rangeEnd: 0.58 },
  { side: 1, pairIndex: 2, rangeStart: 0.51, rangeEnd: 0.66 },
]

interface PlateCfg extends PlateOrderEntry, PlateClass {}

const PLATE_CFGS: PlateCfg[] = PLATE_ORDER.map((o) => ({ ...o, ...PLATE_CLASSES[o.pairIndex] }))
const TOTAL_WEIGHT = PLATE_CFGS.reduce((sum, c) => sum + c.weight, 0)
const PLATE_WIDTH = 18
const PLATE_GAP = 5
const SLIDE_DISTANCE_PX = 60
const LOOP_SECONDS = 10
const FADE_START = 0.92
const FADE_MIN = 0.94
const FADE_END = 1.0

function plateLocalT(p: number, cfg: PlateOrderEntry) {
  return clamp01((p - cfg.rangeStart) / (cfg.rangeEnd - cfg.rangeStart))
}
function loadFraction(p: number) {
  let sum = 0
  for (const c of PLATE_CFGS) sum += c.weight * plateLocalT(p, c)
  return sum / TOTAL_WEIGHT
}
function impactJolt(p: number) {
  let sum = 0
  for (const c of PLATE_CFGS) {
    const grow = smoothstep(c.rangeEnd - 0.04, c.rangeEnd, p)
    const fade = 1 - smoothstep(c.rangeEnd, c.rangeEnd + 0.1, p)
    sum += grow * fade
  }
  return Math.min(sum, 1)
}
/** Bell-shaped falloff, 1 at the bar's center and 0 exactly at the two
 * sleeve welds — mirrors Cinematic's `sagProfile`, re-derived for SVG's
 * pixel coordinate space rather than Three.js world units. */
function sagProfile(x: number) {
  const localX = clamp01((x - BAR_X1) / (BAR_X2 - BAR_X1)) * 2 - 1 // -1..1
  return Math.cos((localX * Math.PI) / 2)
}
function restX(cfg: PlateCfg) {
  const anchor = cfg.side === 1 ? BAR_X2 : BAR_X1
  const offset = PLATE_WIDTH / 2 + cfg.pairIndex * (PLATE_WIDTH + PLATE_GAP) + 6
  return anchor + cfg.side * offset
}
function startX(cfg: PlateCfg) {
  return restX(cfg) + cfg.side * SLIDE_DISTANCE_PX
}

function buildBarPoints(sagFactor: number): string {
  const pts: string[] = []
  for (let i = 0; i < BAR_SAMPLES; i++) {
    const x = THREE_lerp(BAR_X1, BAR_X2, i / (BAR_SAMPLES - 1))
    const y = BAR_Y + MAX_SAG_PX * sagProfile(x) * sagFactor
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
  }
  return pts.join(' ')
}
// Tiny local lerp — avoids pulling in Three.js just for one utility.
function THREE_lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function LoadIllustration({ play, reducedMotion }: { play: boolean; reducedMotion: boolean }) {
  const barPathRef = useRef<SVGPathElement>(null)
  const plateRefs = useRef<(SVGRectElement | null)[]>([])
  const flashRefs = useRef<(SVGCircleElement | null)[]>([])
  const ringRefs = useRef<(SVGCircleElement | null)[]>([])
  const groupRef = useRef<SVGGElement>(null)

  useEffect(() => {
    const pathEl = barPathRef.current
    if (!pathEl) return

    const drawFrame = (p: number, opacity: number) => {
      const sagFactor = Math.min(loadFraction(p) + impactJolt(p) * 0.55, 1.2)
      pathEl.setAttribute('d', buildBarPoints(sagFactor))
      if (groupRef.current) groupRef.current.setAttribute('opacity', String(opacity))

      PLATE_CFGS.forEach((cfg, i) => {
        const t = plateLocalT(p, cfg)
        const eased = easeOutBounce(t)
        const cx = THREE_lerp(startX(cfg), restX(cfg), eased)
        const rect = plateRefs.current[i]
        if (rect) {
          rect.setAttribute('x', String(cx - PLATE_WIDTH / 2))
          rect.setAttribute('y', String(BAR_Y - cfg.height / 2))
        }
        const grow = smoothstep(cfg.rangeEnd - 0.04, cfg.rangeEnd, p)
        const fade = 1 - smoothstep(cfg.rangeEnd, cfg.rangeEnd + 0.14, p)
        const v = grow * fade
        const flash = flashRefs.current[i]
        if (flash) {
          flash.setAttribute('cx', String(cx))
          flash.setAttribute('cy', String(BAR_Y))
          flash.setAttribute('r', String(2 + v * 16))
          flash.setAttribute('opacity', String(v * 0.9))
        }
        const ring = ringRefs.current[i]
        if (ring) {
          ring.setAttribute('cx', String(cx))
          ring.setAttribute('cy', String(BAR_Y))
          ring.setAttribute('r', String(6 + v * 30))
          ring.setAttribute('opacity', String(v * 0.6))
        }
      })
    }

    if (reducedMotion) {
      // Static, fully-loaded, fully-sagged frame — no rAF loop.
      drawFrame(1, 1)
      return
    }
    if (!play) return

    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const elapsedSec = (now - start) / 1000
      const p = (elapsedSec % LOOP_SECONDS) / LOOP_SECONDS
      let opacity = 1
      if (p > FADE_START && p <= FADE_MIN) {
        opacity = 1 - smoothstep(FADE_START, FADE_MIN, p) * 0.85
      } else if (p > FADE_MIN) {
        opacity = 0.15 + smoothstep(FADE_MIN, FADE_END, p) * 0.85
      }
      drawFrame(p, opacity)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [play, reducedMotion])

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="A barbell loading with matched weight plates one at a time, the bar sagging more as more weight loads">
      <defs>
        <filter id="ptGlow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g ref={groupRef}>
        {/* static sleeves — never touched by the loop, only the shaft between them bends */}
        <line x1={BAR_X1 - SLEEVE_LEN_PX} y1={BAR_Y} x2={BAR_X1} y2={BAR_Y} stroke={STEEL_DARK} strokeWidth={13} strokeLinecap="round" />
        <line x1={BAR_X2} y1={BAR_Y} x2={BAR_X2 + SLEEVE_LEN_PX} y2={BAR_Y} stroke={STEEL_DARK} strokeWidth={13} strokeLinecap="round" />

        {/* the bendable shaft, resampled every frame */}
        <path ref={barPathRef} d={buildBarPoints(0)} stroke={ACCENT2} strokeWidth={9} strokeLinecap="round" fill="none" />

        {/* power-burst rings, behind the plates */}
        {PLATE_CFGS.map((_, i) => (
          <circle key={`ring-${i}`} ref={(el) => { ringRefs.current[i] = el }} r={0} fill="none" stroke={ACCENT_GLOW} strokeWidth={2} opacity={0} />
        ))}

        {/* plates — deliberately uniform within a weight class, real plates are cast from a matched mold */}
        {PLATE_CFGS.map((cfg, i) => (
          <rect
            key={`plate-${i}`}
            ref={(el) => { plateRefs.current[i] = el }}
            x={startX(cfg) - PLATE_WIDTH / 2}
            y={BAR_Y - cfg.height / 2}
            width={PLATE_WIDTH}
            height={cfg.height}
            rx={4}
            fill={cfg.color}
          />
        ))}

        {/* power-burst flashes, on top */}
        {PLATE_CFGS.map((_, i) => (
          <circle key={`flash-${i}`} ref={(el) => { flashRefs.current[i] = el }} r={0} fill={ACCENT_GLOW} opacity={0} filter="url(#ptGlow)" />
        ))}
      </g>
    </svg>
  )
}

function DynamicHeroVisual({ play, reducedMotion }: { play: boolean; reducedMotion: boolean }) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center px-6"
      style={{ background: `radial-gradient(ellipse at 65% 55%, ${ACCENT}1a, transparent 58%), radial-gradient(ellipse at 25% 25%, ${ACCENT2}12, transparent 60%), ${BASE}` }}
    >
      <div className="w-full max-w-xl">
        <LoadIllustration play={play} reducedMotion={reducedMotion} />
      </div>
    </div>
  )
}

function HeroVisualGate({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { once: true, amount: 0.3 })
  return (
    <div ref={containerRef} className="absolute inset-0">
      <DynamicHeroVisual play={inView} reducedMotion={reducedMotion} />
    </div>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the visual via AsymmetricAnchored;
// TR3 Integrated trust chips folded directly into the hero copy. ───────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT, textShadow: `0 2px 24px ${BASE_DEEP}e6` }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: `0 2px 12px ${BASE_DEEP}e6` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: ACCENT }}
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
          Our Programs
        </a>
      </div>
    </div>
  )
}

/** Section-level scroll reveal, kept as a thin wrapper around shared
 * components so this tier still gets its own scroll choreography without
 * touching the shared library's internals. */
function Reveal({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.2 })
  const reducedMotion = usePrefersReducedMotion()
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
  const reducedMotion = usePrefersReducedMotion()

  return (
    <div style={{ fontFamily: SANS, background: BASE, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ACCENT }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored: looping SVG "Load" illustration, a
          bendable bar re-sampled every frame while matched plate pairs slide
          in one at a time with a bounce-impact and a power-burst flash
          (this tier's established convention — continuously looping, no
          scroll-pin, unlike Cinematic). */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<HeroVisualGate reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S3 BentoGrid */}
      <Reveal>
        <BentoGrid
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Training Built Around You"
          subtitle={`Certified personal training in ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B4 BadgeRow */}
      <Reveal>
        <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </Reveal>

      {/* Process — P4 ConnectedCards */}
      <Reveal>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Build Your Program" />
      </Reveal>

      {/* Testimonials — T2 FeaturedCarousel */}
      <Reveal>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="Real Results, Real Clients" />
      </Reveal>

      {/* FAQ — F3 TwoColumnSplit */}
      <Reveal>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        palette={palette}
        headline="Ready to Load Up and Get Stronger?"
        subline={`Custom-built training programs for ${data.city}, ${data.state} — in-home or in-gym sessions available.`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${TEXT}66`, borderTop: `1px solid ${TEXT}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
