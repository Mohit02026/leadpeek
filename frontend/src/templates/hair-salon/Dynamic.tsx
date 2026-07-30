import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Phone, BadgeCheck, Clock, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1A1614'
const CHARCOAL_DEEP = '#0F0C0B'
const ROSE_GOLD = '#C98B6B'
const CREAM = '#F3E9DE'
const DULL_HAIR = '#4A403A'

const PALETTE: SectionPalette = {
  accent: ROSE_GOLD,
  accent2: CREAM,
  text: CREAM,
  textMuted: 'rgba(243,233,222,0.65)',
  surface: 'rgba(243,233,222,0.03)',
  surfaceBorder: 'rgba(243,233,222,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Stylists', icon: BadgeCheck },
  { label: 'Walk-Ins Welcome', icon: Clock },
  { label: 'Color-Safe & Keratin Lines Carried', icon: ShieldCheck },
]

// ─── Same "Transformation" concept as Cinematic (a hanging bundle of
// individually-curved strands going frizzy → sleek), told with a genuinely
// different rendering technique: immediate-mode Canvas2D curve drawing, zero
// WebGL/three/@react-three/* imports. Rather than mirroring Cinematic's
// scroll-pin exactly, this tier uses a continuously looping ambient
// transformation cycle (ramp frizzy→sleek, hold, ramp back) — matching this
// codebase's established Dynamic-tier convention (see Massage Therapist's
// Dynamic: "not a dialed-down copy of the 3D scene ... just a gentle,
// continuously looping ambient animation", no scroll-pin, no particle pool).
// Every strand still gets its own randomized anchor/length/curl/thickness —
// this file re-authors that randomization independently for Canvas2D's
// pixel/Y-down coordinate space rather than porting the Cinematic (Y-up,
// Three.js-unit) formulas unchanged. ───────────────────────────────────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t)
  const g = Math.round(a[1] + (b[1] - a[1]) * t)
  const bl = Math.round(a[2] + (b[2] - a[2]) * t)
  return `rgb(${r},${g},${bl})`
}

const DULL_RGB = hexToRgb(DULL_HAIR)
const GLOSS_RGB = hexToRgb(ROSE_GOLD)

// Canvas logical drawing space — Y-DOWN (canvas/SVG convention), the opposite
// of Cinematic's Three.js Y-up space. "Anchor near the top" therefore means a
// SMALL anchorY here, and the strand's tip is reached by INCREASING y as t
// grows — the inverse sign relationship from the Cinematic tier's
// `y = anchorY - t * length`. These coordinates and this envelope math were
// authored fresh for this canvas, not derived by flipping the 3D file's
// numbers.
const VIEW_W = 460
const VIEW_H = 640
const CANVAS_SCALE = 2 // fixed supersample for crisp strokes, independent of container size

interface StrandDef2D {
  anchorX: number
  anchorY: number
  length: number
  lineWidth: number
  curlAmpFrizzy: number
  curlFreqFrizzy: number
  curlAmpSleek: number
  curlFreqSleek: number
  phase: number
  bendX: number
  start: number // stagger offset within the loop cycle, 0..1-WINDOW
  isWisp: boolean
}

const CORE_COUNT = 20
const WISP_COUNT = 8
const WINDOW = 0.55
const BUNDLE_TOP_Y = 70
const BUNDLE_HALF_WIDTH = 150

function buildStrands2D(): StrandDef2D[] {
  const strands: StrandDef2D[] = []
  for (let i = 0; i < CORE_COUNT + WISP_COUNT; i++) {
    const spread = Math.sqrt(Math.random()) // even distribution across the bundle width, not clustered at center
    const side = Math.random() < 0.5 ? -1 : 1
    const isWisp = spread > 0.72 && Math.random() < 0.6
    const anchorX = VIEW_W / 2 + side * spread * BUNDLE_HALF_WIDTH
    const anchorY = BUNDLE_TOP_Y + (Math.random() - 0.5) * 24
    const length = isWisp ? 130 + Math.random() * 110 : 260 + Math.random() * 200
    const lineWidth = isWisp ? 1.6 + Math.random() * 1.4 : 3.2 + Math.random() * 2.6
    const curlAmpFrizzy = isWisp ? 34 + Math.random() * 26 : 16 + Math.random() * 24
    const curlFreqFrizzy = 2.0 + Math.random() * 2.0
    const curlAmpSleek = curlAmpFrizzy * (0.05 + Math.random() * 0.05)
    const curlFreqSleek = 0.55 + Math.random() * 0.45
    const phase = Math.random() * Math.PI * 2
    const bendX = (Math.random() - 0.5) * 60
    const start = Math.random() * (1 - WINDOW)
    strands.push({ anchorX, anchorY, length, lineWidth, curlAmpFrizzy, curlFreqFrizzy, curlAmpSleek, curlFreqSleek, phase, bendX, start, isWisp })
  }
  return strands
}

const SAMPLE_STEPS = 24

/** Draws one strand as a smooth curve through sampled points, lerping curl
 * amplitude/frequency between its frizzy and sleek extremes based on that
 * strand's own eased local progress within the shared cycle progress. */
function drawStrand(ctx: CanvasRenderingContext2D, s: StrandDef2D, cycleProgress: number) {
  const local = clamp01((cycleProgress - s.start) / WINDOW)
  const eased = easeInOutCubic(local)
  const curlAmp = s.curlAmpFrizzy + (s.curlAmpSleek - s.curlAmpFrizzy) * eased
  const curlFreq = s.curlFreqFrizzy + (s.curlFreqSleek - s.curlFreqFrizzy) * eased

  const pts: [number, number][] = []
  for (let j = 0; j <= SAMPLE_STEPS; j++) {
    const t = j / SAMPLE_STEPS
    const envelope = Math.min(1, t / 0.15)
    const x = s.anchorX + curlAmp * envelope * Math.sin(t * curlFreq * Math.PI * 2 + s.phase) + s.bendX * t
    const y = s.anchorY + t * s.length
    pts.push([x, y])
  }

  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let j = 1; j < pts.length - 1; j++) {
    const midX = (pts[j][0] + pts[j + 1][0]) / 2
    const midY = (pts[j][1] + pts[j + 1][1]) / 2
    ctx.quadraticCurveTo(pts[j][0], pts[j][1], midX, midY)
  }
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1])
  ctx.lineWidth = s.isWisp ? s.lineWidth * (1 - eased * 0.25) : s.lineWidth
  ctx.strokeStyle = lerpColor(DULL_RGB, GLOSS_RGB, eased)
  ctx.globalAlpha = s.isWisp ? 0.55 + eased * 0.3 : 0.92
  ctx.lineCap = 'round'
  ctx.stroke()
}

/** Comb accent — sweeps down through the bundle once per cycle, fading in
 * and out; decorative only, does not drive the strand transform (each
 * strand's draw call reads `cycleProgress` directly). Tooth lengths jitter
 * per-tooth so they never read as identical copies. */
function drawComb(ctx: CanvasRenderingContext2D, teeth: number[], cycleProgress: number) {
  const sweepY = BUNDLE_TOP_Y - 40 + cycleProgress * (VIEW_H - BUNDLE_TOP_Y + 40)
  const fade = Math.sin(Math.PI * clamp01(cycleProgress))
  if (fade <= 0.02) return
  const centerX = VIEW_W / 2 + Math.sin(cycleProgress * Math.PI * 2) * 18
  ctx.globalAlpha = fade * 0.7
  ctx.strokeStyle = '#B9B9B9'
  ctx.lineCap = 'round'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(centerX - 80, sweepY)
  ctx.lineTo(centerX + 80, sweepY)
  ctx.stroke()
  ctx.lineWidth = 2.5
  teeth.forEach((len, i) => {
    const tx = centerX + (i - (teeth.length - 1) / 2) * 18
    ctx.beginPath()
    ctx.moveTo(tx, sweepY + 2)
    ctx.lineTo(tx, sweepY + 2 + len)
    ctx.stroke()
  })
  ctx.globalAlpha = 1
}

const LOOP_MS = 9000

function HairCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strands = useMemo(buildStrands2D, [])
  const teeth = useMemo(() => Array.from({ length: 8 }, () => 20 + (Math.random() - 0.5) * 8), [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // `setTransform` (absolute) instead of `scale` (cumulative) — React
    // StrictMode double-invokes effects once in development, and since this
    // canvas's width/height aren't reassigned here to reset the transform,
    // a second `ctx.scale()` call on the same persistent 2D context would
    // compound to CANVAS_SCALE^2 instead of CANVAS_SCALE, pushing content
    // drawn at "logical" coordinates outside the visible buffer.
    // `setTransform` sets the same correct scale unconditionally no matter
    // how many times it's called.
    ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0)

    const draw = (cycleProgress: number) => {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H)
      const glow = ctx.createRadialGradient(VIEW_W / 2, VIEW_H * 0.35, 10, VIEW_W / 2, VIEW_H * 0.35, VIEW_W * 0.7)
      glow.addColorStop(0, 'rgba(201,139,107,0.14)')
      glow.addColorStop(1, 'rgba(201,139,107,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)
      strands.forEach((s) => drawStrand(ctx, s, cycleProgress))
      drawComb(ctx, teeth, cycleProgress)
    }

    if (reducedMotion) {
      // Mostly-sleek static frame, no rAF loop.
      draw(0.85)
      return
    }

    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const elapsed = (now - start) % LOOP_MS
      const half = LOOP_MS / 2
      // Triangle wave 0→1→0 across the loop: ramp frizzy→sleek, then back.
      const triangle = elapsed < half ? elapsed / half : 1 - (elapsed - half) / half
      draw(easeInOutCubic(clamp01(triangle)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [strands, teeth, reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      width={VIEW_W * CANVAS_SCALE}
      height={VIEW_H * CANVAS_SCALE}
      // `object-fit` has no effect on <canvas> (not a replaced element like
      // <img>/<video>) — width:100%/height:100% was silently stretching the
      // portrait drawing buffer into whatever box the hero actually is.
      // Fixed by preserving the real aspect ratio and letterboxing instead.
      style={{ height: '100%', width: 'auto', maxWidth: '100%', aspectRatio: `${VIEW_W} / ${VIEW_H}`, display: 'block', margin: '0 auto' }}
      aria-hidden="true"
    />
  )
}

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
      style={{ background: `linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 55%, ${CHARCOAL_DEEP} 100%)` }}
    >
      <HairCanvas reducedMotion={reducedMotion} />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl px-6 md:px-0 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${ROSE_GOLD}55`, background: 'rgba(15,12,11,0.55)', color: ROSE_GOLD }}
      >
        <BadgeCheck size={13} />
        Licensed Stylists — Walk-Ins Welcome
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: 'rgba(243,233,222,0.75)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: ROSE_GOLD }}
          className="inline-flex items-center justify-center gap-2 text-[#1A1614] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CREAM}30`, color: CREAM }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          See Our Services
        </a>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(26,22,20,0.85)', borderColor: 'rgba(243,233,222,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ROSE_GOLD, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. Canvas2D ambient loop: the bundle cycles
          frizzy→sleek→frizzy, strand-by-strand, with a comb accent sweeping
          through — zero WebGL. */}
      <SplitScreen
        palette={PALETTE}
        visualSide="right"
        minHeight="85vh"
        visual={<DynamicHeroVisual />}
        copy={<HeroCopy data={data} />}
      />

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={PALETTE} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={PALETTE}
        title="Our Services"
        subtitle={`Professional styling for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable
        items={data.benefits}
        palette={PALETTE}
        businessName={data.business_name}
        title={`Why ${data.city} Chooses ${data.business_name}`}
      />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={PALETTE} title="Your Transformation, Step by Step" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={PALETTE} title="Client Love" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={PALETTE} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready for Your Transformation?"
        subline={`Serving ${data.city}, ${data.state} — licensed stylists, walk-ins welcome`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(243,233,222,0.4)', borderTop: '1px solid rgba(243,233,222,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
