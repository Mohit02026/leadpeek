import { useEffect, useMemo, useRef } from 'react'
import { motion, useInView } from 'framer-motion'
import { Phone, Scissors, Droplets, PawPrint, Sparkles, HeartHandshake, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — this tier is pure Canvas2D + Framer Motion, a genuinely
// different rendering technique from Cinematic's WebGL scene (only the named
// `usePrefersReducedMotion` hook is shared, per convention).

const DISPLAY = "'Sora Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#1D1712'
const TEAL = '#4FB0A5'
const CREAM = '#F2E8D8'
const PAD_COLOR = '#2A1F16'
const FUR_MATTED = '#332619'
const FUR_FLUFFED = '#E7D8B8'

const palette: SectionPalette = {
  accent: TEAL,
  accent2: CREAM,
  text: CREAM,
  textMuted: `${CREAM}b3`,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const serviceIcons = [Scissors, Droplets, PawPrint, Sparkles, HeartHandshake]

const trustStats: TrustStatDef[] = [
  { label: 'Certified Groomers', target: 7, suffix: '+' },
  { label: 'Dogs Groomed', target: 9200, suffix: '+' },
  { label: 'Breeds Styled', target: 140, suffix: '+' },
  { label: '5-Star Reviews', target: 640, suffix: '+' },
]

// ─── Same "Bath" concept as Cinematic (an abstract paw-print silhouette,
// individually-varied soap bubbles popping one at a time, fur fluffing up
// underneath) told with a genuinely different technique: immediate-mode
// Canvas2D drawing on a continuously looping ambient cycle, zero WebGL. Pad
// layout, bubble placement, and fuzz direction math are all re-derived fresh
// for this Y-DOWN canvas space rather than ported from the Cinematic (Y-up,
// Three.js-unit) file — see the coordinate note below. ──────────────────────

function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}
function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3)
}
function easeInCubic(t: number) {
  return t * t * t
}
function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
function lerpRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

const FUR_MATTED_RGB = hexToRgb(FUR_MATTED)
const FUR_FLUFFED_RGB = hexToRgb(FUR_FLUFFED)
const TEAL_RGB = hexToRgb(TEAL)
const CREAM_RGB = hexToRgb(CREAM)

// Canvas logical drawing space is Y-DOWN (the opposite of Cinematic's
// Three.js Y-up space). There, the main pad sat LOWER using a smaller/negative
// y and toes sat HIGHER using a larger y. Here "lower on screen" means a
// LARGER y and "higher on screen" means a SMALLER y — the inverse relationship
// — so the pad layout below was re-authored directly in canvas coordinates,
// not derived by flipping the 3D file's numbers.
const VIEW_W = 460
const VIEW_H = 460

interface PadDef2D { cx: number; cy: number; rx: number; ry: number }

const PADS: PadDef2D[] = [
  { cx: 230, cy: 300, rx: 112, ry: 86 }, // main pad — lowest on screen, largest cy
  { cx: 96, cy: 158, rx: 44, ry: 50 }, // far-left toe
  { cx: 186, cy: 96, rx: 54, ry: 60 }, // inner-left toe
  { cx: 278, cy: 100, rx: 52, ry: 58 }, // inner-right toe
  { cx: 366, cy: 162, rx: 42, ry: 48 }, // far-right toe
]

const POP_WINDOW = 0.07
const PARTICLES_PER_BUBBLE = 5

interface BurstDir2D { dx: number; dy: number; maxDist: number; size: number }

interface BubbleDef2D {
  padIndex: number
  x: number
  y: number
  radius: number
  start: number
  shimmerPhase: number
  bursts: BurstDir2D[]
}

/** Evenly spans starts across [0, 1-window], shuffles the order, then jitters
 * — staggered-but-irregular, never a uniform simultaneous pop. */
function assignStaggeredStarts(count: number, window: number): number[] {
  const span = 1 - window
  const slots = Array.from({ length: count }, (_, i) => (i / count) * span)
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[slots[i], slots[j]] = [slots[j], slots[i]]
  }
  const jitterRange = (span / count) * 0.6
  return slots.map((s) => Math.min(Math.max(s + (Math.random() - 0.5) * jitterRange, 0), span))
}

function buildBubbles2D(): BubbleDef2D[] {
  const partial: Omit<BubbleDef2D, 'start'>[] = []
  PADS.forEach((p, padIndex) => {
    const count = padIndex === 0 ? 10 : 4
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const radial = Math.sqrt(Math.random()) * 0.78
      const x = p.cx + Math.cos(angle) * radial * p.rx
      const y = p.cy + Math.sin(angle) * radial * p.ry
      const radius = 9 + Math.random() * 13
      const bursts: BurstDir2D[] = Array.from({ length: PARTICLES_PER_BUBBLE }, () => {
        const bAngle = Math.random() * Math.PI * 2
        return {
          dx: Math.cos(bAngle),
          dy: Math.sin(bAngle),
          maxDist: 14 + Math.random() * 22,
          size: 1.4 + Math.random() * 2,
        }
      })
      partial.push({ padIndex, x, y, radius, shimmerPhase: Math.random() * Math.PI * 2, bursts })
    }
  })
  const starts = assignStaggeredStarts(partial.length, POP_WINDOW)
  return partial.map((b, i) => ({ ...b, start: starts[i] }))
}

const FUR_COUNT_MAIN = 70
const FUR_COUNT_TOE = 26
const REVEAL_WINDOW = 0.32

interface FuzzDef2D {
  x: number
  y: number
  radialAngle: number
  angleJitter: number
  lengthMatted: number
  lengthFluffed: number
  lineWidth: number
  revealStart: number
}

function buildFuzz2D(bubbles: BubbleDef2D[]): FuzzDef2D[] {
  const defs: FuzzDef2D[] = []
  PADS.forEach((p, padIndex) => {
    const count = padIndex === 0 ? FUR_COUNT_MAIN : FUR_COUNT_TOE
    const padBubbles = bubbles.filter((b) => b.padIndex === padIndex)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const radial = Math.sqrt(Math.random()) * 0.88
      const x = p.cx + Math.cos(angle) * radial * p.rx
      const y = p.cy + Math.sin(angle) * radial * p.ry

      let nearest: BubbleDef2D | null = null
      let bestDist = Infinity
      for (const b of padBubbles) {
        const dx = b.x - x
        const dy = b.y - y
        const d = dx * dx + dy * dy
        if (d < bestDist) {
          bestDist = d
          nearest = b
        }
      }
      const baseStart = nearest ? nearest.start + POP_WINDOW * 0.35 : Math.random() * 0.6

      defs.push({
        x,
        y,
        radialAngle: Math.atan2(y - p.cy, x - p.cx),
        angleJitter: (Math.random() - 0.5) * (Math.PI / 4.5),
        lengthMatted: 2.5 + Math.random() * 2,
        lengthFluffed: 13 + Math.random() * 13,
        lineWidth: 0.8 + Math.random() * 1,
        revealStart: Math.min(Math.max(baseStart + Math.random() * 0.08, 0), 1 - REVEAL_WINDOW),
      })
    }
  })
  return defs
}

/** Draws one pad as a filled ellipse. */
function drawPad(ctx: CanvasRenderingContext2D, p: PadDef2D) {
  ctx.beginPath()
  ctx.ellipse(p.cx, p.cy, p.rx, p.ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = PAD_COLOR
  ctx.fill()
}

/** Draws one fur strand as a short stroke rotating from mostly-tangential
 * (matted, flat against the pad) toward mostly-radial/outward (fluffed,
 * standing up and away from the pad center) as `revealCycle` advances past
 * its own reveal window — length and lean both increase together. */
function drawFuzz(ctx: CanvasRenderingContext2D, f: FuzzDef2D, cycle: number) {
  const local = clamp01((cycle - f.revealStart) / REVEAL_WINDOW)
  const eased = easeInOutCubic(local)
  const tangentAngle = f.radialAngle + Math.PI / 2
  const mattedDir = tangentAngle + f.angleJitter * 0.4
  const fluffedDir = f.radialAngle + f.angleJitter
  const dir = mattedDir + (fluffedDir - mattedDir) * eased
  const length = f.lengthMatted + (f.lengthFluffed - f.lengthMatted) * eased
  const rgb = lerpRgb(FUR_MATTED_RGB, FUR_FLUFFED_RGB, eased)

  ctx.beginPath()
  ctx.moveTo(f.x, f.y)
  ctx.lineTo(f.x + Math.cos(dir) * length, f.y + Math.sin(dir) * length)
  ctx.lineWidth = f.lineWidth
  ctx.strokeStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
  ctx.lineCap = 'round'
  ctx.stroke()
}

/** Draws one bubble: idle shimmer, brief swell, then a discrete collapse-to-
 * nothing burst with a small handful of particles flying outward and fading —
 * never a continuous opacity fade. */
function drawBubble(ctx: CanvasRenderingContext2D, b: BubbleDef2D, cycle: number, t: number) {
  const local = clamp01((cycle - b.start) / POP_WINDOW)
  const growT = clamp01(local / 0.35)
  const burstT = clamp01((local - 0.35) / 0.65)
  const shimmer = 1 + Math.sin(t * 1.6 + b.shimmerPhase) * 0.025

  let scale: number
  let alpha: number
  if (local <= 0) {
    scale = shimmer
    alpha = 0.8
  } else if (burstT <= 0) {
    scale = (1 + (1.3 - 1) * easeOutCubic(growT)) * shimmer
    alpha = 0.8
  } else {
    scale = 1.3 * (1 - easeInCubic(burstT))
    alpha = 0.8 * (1 - burstT)
  }

  if (scale > 0.01 && alpha > 0.01) {
    const r = b.radius * scale
    const grad = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, r * 0.1, b.x, b.y, r)
    grad.addColorStop(0, `rgba(${CREAM_RGB[0]},${CREAM_RGB[1]},${CREAM_RGB[2]},${alpha * 0.9})`)
    grad.addColorStop(0.55, `rgba(${TEAL_RGB[0]},${TEAL_RGB[1]},${TEAL_RGB[2]},${alpha * 0.55})`)
    grad.addColorStop(1, `rgba(${TEAL_RGB[0]},${TEAL_RGB[1]},${TEAL_RGB[2]},${alpha * 0.15})`)
    ctx.beginPath()
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2)
    ctx.fillStyle = grad
    ctx.fill()
    ctx.beginPath()
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(${CREAM_RGB[0]},${CREAM_RGB[1]},${CREAM_RGB[2]},${alpha * 0.5})`
    ctx.lineWidth = 1
    ctx.stroke()
  }

  if (local > 0.35) {
    for (const p of b.bursts) {
      const dist = burstT * p.maxDist
      const px = b.x + p.dx * dist
      const py = b.y + p.dy * dist
      const pAlpha = 1 - burstT
      const pSize = p.size * (1 - burstT)
      if (pAlpha > 0.02 && pSize > 0.1) {
        ctx.beginPath()
        ctx.arc(px, py, pSize, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${CREAM_RGB[0]},${CREAM_RGB[1]},${CREAM_RGB[2]},${pAlpha * 0.85})`
        ctx.fill()
      }
    }
  }
}

// Each cycle: a brief hold with everything intact (0 → 0.05), the full
// staggered pop-and-fluff sequence (0.05 → 0.95), then a brief hold once
// everything is popped/fluffed (0.95 → 1) before the cycle resets.
const CYCLE_MS = 11000
const CYCLE_HOLD = 0.05

function PawCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const bubbles = useMemo(buildBubbles2D, [])
  const fuzz = useMemo(() => buildFuzz2D(bubbles), [bubbles])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = VIEW_W * dpr
    canvas.height = VIEW_H * dpr
    ctx.scale(dpr, dpr)

    const draw = (cycle: number, t: number) => {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H)
      const glow = ctx.createRadialGradient(VIEW_W / 2, VIEW_H * 0.4, 20, VIEW_W / 2, VIEW_H * 0.4, VIEW_W * 0.75)
      glow.addColorStop(0, 'rgba(79,176,165,0.14)')
      glow.addColorStop(1, 'rgba(79,176,165,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)

      PADS.forEach((p) => drawPad(ctx, p))
      fuzz.forEach((f) => drawFuzz(ctx, f, cycle))
      bubbles.forEach((b) => drawBubble(ctx, b, cycle, t))
    }

    if (reducedMotion) {
      // Mostly-popped, mostly-fluffed static frame, no rAF loop.
      draw(0.9, 0)
      return
    }

    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const elapsed = (now - start) % CYCLE_MS
      const raw = elapsed / CYCLE_MS
      const cycle = clamp01((raw - CYCLE_HOLD) / (1 - CYCLE_HOLD * 2))
      draw(cycle, now / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [bubbles, fuzz, reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      // `object-fit` has no effect on <canvas> (not a replaced element like
      // <img>/<video>) — width:100%/height:100% was silently stretching the
      // drawing buffer into whatever box the hero actually is. Fixed by
      // preserving the real aspect ratio and letterboxing instead.
      style={{ height: '100%', width: 'auto', maxWidth: '100%', aspectRatio: `${VIEW_W} / ${VIEW_H}`, display: 'block', margin: '0 auto' }}
      aria-hidden="true"
    />
  )
}

function DynamicHeroVisual({ play, reducedMotion }: { play: boolean; reducedMotion: boolean }) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center px-6"
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${TEAL}1f, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CREAM}14, transparent 60%), ${BASE}` }}
    >
      <div className="w-full max-w-md">{play && <PawCanvas reducedMotion={reducedMotion} />}</div>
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

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${TEAL}66`, background: `${TEAL}1a`, color: CREAM }}
      >
        <BadgeCheck size={13} />
        Certified Groomers · Calm With Anxious Pets
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CREAM}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: TEAL }}
          className="inline-flex items-center justify-center gap-2 text-[#1D1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CREAM}40`, color: CREAM }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

/** Section-level scroll reveal — a thin wrapper so this tier gets its own
 * scroll choreography without touching the shared library's internals. */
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
    <div style={{ fontFamily: SANS, background: BASE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TEAL, color: '#1D1712' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored: Canvas2D paw-print-and-bubbles loop,
          bubbles popping one at a time and fur fluffing up underneath, on a
          continuously looping ambient cycle (this tier's established
          convention — no scroll-pin, unlike Cinematic). */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<HeroVisualGate reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Trust strip — TR1 CounterStrip */}
      <Reveal>
        <CounterStrip stats={trustStats} palette={palette} />
      </Reveal>

      {/* Services — S5 HorizontalScroll */}
      <Reveal>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Grooming Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B4 BadgeRow */}
      <Reveal>
        <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </Reveal>

      {/* Process — P2 HorizontalTimeline */}
      <Reveal>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="Your Dog's Groom, Step by Step" />
      </Reveal>

      {/* Testimonials — T1 GridCards */}
      <Reveal>
        <GridCards items={data.testimonials} palette={palette} title="What Pet Parents Say" />
      </Reveal>

      {/* FAQ — F2 Accordion */}
      <Reveal>
        <Accordion items={data.faq} palette={palette} title="Grooming Questions" />
      </Reveal>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready for a Fresh, Fluffy Coat?"
        subline={`Certified groomers serving ${data.city}, ${data.state} — gentle handling, breed-specific styling`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CREAM}66`, borderTop: `1px solid ${CREAM}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
