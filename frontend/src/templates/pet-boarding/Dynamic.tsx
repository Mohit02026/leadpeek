import { useEffect, useMemo, useRef } from 'react'
import { motion, useInView } from 'framer-motion'
import { Phone, Clock, Video, Thermometer, PawPrint, BedDouble, Sun, Moon, HeartHandshake, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — this tier is pure Canvas2D + Framer Motion, a genuinely
// different rendering technique from Cinematic's WebGL scene (only the named
// `usePrefersReducedMotion` hook is shared, per convention).

const DISPLAY = "'Manrope Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#1C1712'
const AMBER = '#E0A458'
const DUSK = '#7C93A8'
const TEXT = '#F3ECE1'
const TEXT_MUTED = 'rgba(243,236,225,0.7)'
const WARM_FLAP = '#E8C79A'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: DUSK,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: '24/7 Supervised Care', icon: Clock },
  { label: 'Live Webcam Updates', icon: Video },
  { label: 'Climate-Controlled Suites', icon: Thermometer },
]

const serviceIcons = [BedDouble, PawPrint, Sun, Moon, HeartHandshake, ShieldCheck]

// ─── Same "The Stay" concept as Cinematic (a scattered, honeycomb-ish cluster
// of den pods igniting cool-to-warm one at a time in a staggered sequence,
// each pod's own cloth flap relaxing flatter as it warms) told with a
// genuinely different technique: immediate-mode Canvas2D drawing on a
// continuously looping ambient cycle, zero WebGL. Pod layout, colors, and
// flap-crease math are all re-derived fresh for this Y-DOWN canvas space
// rather than ported from the Cinematic (Y-up, Three.js-unit) file — see the
// coordinate note below. ─────────────────────────────────────────────────────

function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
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

const COOL_POD_RGB = hexToRgb('#333A40')
const WARM_POD_RGB = hexToRgb(AMBER)
const COOL_FLAP_RGB = hexToRgb('#3E4A56')
const WARM_FLAP_RGB = hexToRgb(WARM_FLAP)

// Canvas logical drawing space is Y-DOWN (the opposite of Cinematic's
// Three.js Y-up space). There, the largest pod sat lowest using the most
// NEGATIVE y; here "lowest on screen" means the LARGEST y instead — the
// inverse relationship — so this layout was re-authored directly in canvas
// coordinates, not derived by flipping the 3D file's numbers.
const VIEW_W = 480
const VIEW_H = 420

interface PodLayout2D {
  cx: number
  cy: number
  rx: number
  ry: number
}

const POD_LAYOUT_2D: PodLayout2D[] = [
  { cx: 240, cy: 330, rx: 96, ry: 78 }, // largest, lowest on screen (largest cy)
  { cx: 94, cy: 232, rx: 68, ry: 58 },
  { cx: 388, cy: 250, rx: 66, ry: 56 },
  { cx: 150, cy: 118, rx: 54, ry: 46 },
  { cx: 330, cy: 108, rx: 56, ry: 48 },
  { cx: 38, cy: 186, rx: 45, ry: 40 },
  { cx: 240, cy: 52, rx: 44, ry: 38 }, // smallest, highest on screen (smallest cy)
]

const WARM_WINDOW = 0.3

/** Evenly spans starts across [0, 1-window], shuffles the order, then
 * jitters — staggered-but-irregular, never a uniform simultaneous ignition. */
function assignStaggeredStarts(count: number, window: number): number[] {
  const span = 1 - window
  const slots = Array.from({ length: count }, (_, i) => (i / count) * span)
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[slots[i], slots[j]] = [slots[j], slots[i]]
  }
  const jitterRange = (span / count) * 0.6
  return slots.map((s) => clamp01(s + (Math.random() - 0.5) * jitterRange))
}

interface CreaseDef2D {
  freq: number
  phase: number
  ampShare: number
}

interface PodDef2D {
  cx: number
  cy: number
  rx: number
  ry: number
  start: number
  flapOffsetX: number
  flapOffsetY: number
  flapWidth: number
  creases: CreaseDef2D[]
}

function buildPods2D(): PodDef2D[] {
  const starts = assignStaggeredStarts(POD_LAYOUT_2D.length, WARM_WINDOW)
  return POD_LAYOUT_2D.map((p, i) => {
    const creaseCount = 2 + Math.floor(Math.random() * 2)
    const creases: CreaseDef2D[] = Array.from({ length: creaseCount }, () => ({
      freq: 0.02 + Math.random() * 0.025,
      phase: Math.random() * Math.PI * 2,
      ampShare: 0.5 + Math.random() * 0.5,
    }))
    return {
      cx: p.cx,
      cy: p.cy,
      rx: p.rx * (0.94 + Math.random() * 0.12),
      ry: p.ry * (0.94 + Math.random() * 0.12),
      start: starts[i],
      flapOffsetX: (Math.random() - 0.5) * p.rx * 0.3,
      flapOffsetY: p.ry * (0.42 + Math.random() * 0.14),
      flapWidth: p.rx * (1.1 + Math.random() * 0.2),
      creases,
    }
  })
}

/** Draws one pod as a radial-gradient-filled ellipse whose color/brightness
 * lerps from cool/dim to warm/glowing as `eased` (this pod's own local
 * ignition progress) advances. */
function drawPod(ctx: CanvasRenderingContext2D, p: PodDef2D, eased: number) {
  const rgb = lerpRgb(COOL_POD_RGB, WARM_POD_RGB, eased)
  const innerAlpha = Math.min(0.55 + eased * 0.4, 1)
  const outerAlpha = 0.3 + eased * 0.4
  const grad = ctx.createRadialGradient(p.cx - p.rx * 0.3, p.cy - p.ry * 0.35, p.rx * 0.15, p.cx, p.cy, Math.max(p.rx, p.ry))
  grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${innerAlpha})`)
  grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${outerAlpha})`)
  ctx.beginPath()
  ctx.ellipse(p.cx, p.cy, p.rx, p.ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = grad
  ctx.fill()
}

/** Draws one pod's cloth flap as a stroked wavy path near its opening — a
 * few summed sine creases whose combined amplitude lerps toward flat/smooth
 * as THIS pod's own `eased` ignition progress advances (the settling motion
 * lives on the flap, not the pod body). Idle drift fades out in lockstep so
 * a fully-warmed pod's flap goes fully static. */
function drawFlap(ctx: CanvasRenderingContext2D, p: PodDef2D, eased: number, t: number) {
  const amp = 8 - eased * 7
  const baseX = p.cx + p.flapOffsetX
  const baseY = p.cy + p.flapOffsetY
  const half = p.flapWidth / 2
  const drift = (1 - eased) * t * 0.6
  const steps = 12

  ctx.beginPath()
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const x = baseX - half + u * p.flapWidth
    let dy = 0
    for (const c of p.creases) {
      dy += c.ampShare * Math.sin(x * c.freq + c.phase + drift)
    }
    const y = baseY + dy * amp
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  const rgb = lerpRgb(COOL_FLAP_RGB, WARM_FLAP_RGB, eased)
  ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.85)`
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.stroke()
}

// Each cycle: a brief hold with the whole cluster cool/dim (0 → 0.05), the
// full staggered ignition sequence (0.05 → 0.95), then a brief hold once
// everything has warmed/relaxed (0.95 → 1) before the cycle resets.
const CYCLE_MS = 12000
const CYCLE_HOLD = 0.05

function PodCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pods = useMemo(buildPods2D, [])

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
      const glow = ctx.createRadialGradient(VIEW_W / 2, VIEW_H * 0.55, 30, VIEW_W / 2, VIEW_H * 0.55, VIEW_W * 0.75)
      glow.addColorStop(0, 'rgba(224,164,88,0.10)')
      glow.addColorStop(1, 'rgba(224,164,88,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)

      pods.forEach((p) => {
        const local = clamp01((cycle - p.start) / WARM_WINDOW)
        const eased = easeInOutCubic(local)
        drawPod(ctx, p, eased)
        drawFlap(ctx, p, eased, t)
      })
    }

    if (reducedMotion) {
      // Mostly-ignited, mostly-relaxed static frame, no rAF loop.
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
  }, [pods, reducedMotion])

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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${AMBER}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${DUSK}14, transparent 60%), ${BASE}` }}
    >
      <div className="w-full max-w-lg">{play && <PodCanvas reducedMotion={reducedMotion} />}</div>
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

// ─── Hero copy — DOM sibling placed AFTER the canvas via AsymmetricAnchored;
// TR3 Integrated trust chips folded directly into the hero copy. ───────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#1C1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
    <div style={{ fontFamily: SANS, background: BASE, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: BASE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored: Canvas2D den-pod-cluster loop, pods
          igniting one at a time and flaps relaxing flatter underneath, on a
          continuously looping ambient cycle (this tier's established
          convention — no scroll-pin, unlike Cinematic). */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<HeroVisualGate reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S2 AlternatingRows */}
      <Reveal>
        <AlternatingRows
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Boarding & Daycare Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </Reveal>

      {/* Benefits — B3 ComparisonTable */}
      <Reveal>
        <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </Reveal>

      {/* Process — P4 ConnectedCards */}
      <Reveal>
        <ConnectedCards items={data.process_steps} palette={palette} title="Your Pet's Stay, Step by Step" />
      </Reveal>

      {/* Testimonials — T3 MarqueeTicker */}
      <Reveal>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Pet Parents Say" />
      </Reveal>

      {/* FAQ — F3 TwoColumnSplit */}
      <Reveal>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Book Your Pet's Stay Today."
        subline={`24/7 supervised care in ${data.city}, ${data.state} — live webcam updates, climate-controlled suites`}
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
