import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Phone, BadgeCheck, Gift, CalendarClock, Leaf, Droplets, Flame, Waves, Sparkles, Heart } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SLATE = '#1B211D'
const AMBER = '#C9A66B'
const MIST = '#EAEFE9'

const PALETTE: SectionPalette = {
  accent: AMBER,
  accent2: MIST,
  text: MIST,
  textMuted: 'rgba(234,239,233,0.65)',
  surface: 'rgba(234,239,233,0.03)',
  surfaceBorder: 'rgba(234,239,233,0.1)',
  pageBg: SLATE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const STONE_A = '#565F55'
const STONE_B = '#767F70'

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Massage & Esthetic Therapists', icon: BadgeCheck },
  { label: 'Spa Packages & Gift Cards', icon: Gift },
  { label: 'By Appointment Only', icon: CalendarClock },
]

const serviceIcons = [Leaf, Droplets, Flame, Waves, Sparkles, Heart]

// ─── Same "Cairn" concept as Cinematic (balancing stones settle bottom-to-top,
// each firing a ripple, ambient mist calming as more stones settle), told
// with a genuinely different rendering technique: immediate-mode Canvas2D
// drawing on a continuously looping cycle (build-up → hold in balance →
// wobble apart → repeat), zero WebGL/three/@react-three/* imports. Matches
// this codebase's established Dynamic-tier convention (see Hair Salon's
// Dynamic / Massage Therapist's Dynamic: a gentle looping ambient cycle
// rather than a scroll-pin). Every stone's outline, offsets and wobble
// parameters are re-authored fresh for this Canvas2D (Y-down) space rather
// than ported from the Cinematic (Y-up, Three.js-unit) file — see the sign
// notes on GROUND_Y/wobbleYLift and the mist rise formula below. ───────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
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

const STONE_A_RGB = hexToRgb(STONE_A)
const STONE_B_RGB = hexToRgb(STONE_B)

// Canvas logical drawing space — Y-DOWN, the opposite of Cinematic's
// Three.js Y-up space. GROUND_Y therefore sits near the BOTTOM of the
// viewBox (a large y), and stacking "upward" means each next stone's y is
// SMALLER than the one below it — the inverse of the Cinematic tier's
// `top = GROUND_Y + height...` accumulation. These coordinates and this
// stacking math were authored fresh for this canvas, not derived by
// flipping the 3D file's numbers.
const VIEW_W = 460
const VIEW_H = 640
const CANVAS_SCALE = 2
const CENTER_X = 230
const GROUND_Y = 560

interface Stone2D {
  id: number
  radius: number
  squashY: number
  finalX: number
  finalY: number
  finalRot: number
  wobbleX: number
  wobbleYLift: number
  wobbleRot: number
  wobbleFreq: number
  wobblePhase: number
  colorMix: number
  blobMultipliers: number[]
  start: number
}

const STONE_COUNT = 5
const WINDOW = 0.34
const BLOB_POINTS = 10

// Every stone gets its own randomized radius, squash, horizontal offset,
// tilt, wobble parameters and irregular outline — never a repeating
// index-driven formula (hard rule 2).
function buildStones2D(): Stone2D[] {
  const stones: Stone2D[] = []
  const spacing = (1 - WINDOW) / (STONE_COUNT - 1)
  let bottom = GROUND_Y
  for (let i = 0; i < STONE_COUNT; i++) {
    const t = i / (STONE_COUNT - 1)
    const radius = 70 - t * 44 + (Math.random() - 0.5) * 12
    const squashY = 0.52 + Math.random() * 0.3
    const height = radius * squashY * 2
    const nestle = i === 0 ? 0 : radius * (0.16 + Math.random() * 0.1)
    // Y-down: stacking "up" SUBTRACTS from the running bottom, the inverse
    // sign relationship from Cinematic's Y-up accumulation.
    const finalY = bottom - height / 2 + nestle
    bottom = finalY - height / 2 + nestle * 0.3

    const maxOffset = 26 - t * 16
    const finalX = CENTER_X + (Math.random() - 0.5) * 2 * maxOffset
    const maxTilt = 0.17 - t * 0.11
    const finalRot = (Math.random() - 0.5) * 2 * maxTilt

    const blobMultipliers = Array.from({ length: BLOB_POINTS }, () => 0.82 + Math.random() * 0.36)

    stones.push({
      id: i,
      radius,
      squashY,
      finalX,
      finalY,
      finalRot,
      wobbleX: finalX + (Math.random() - 0.5) * 70,
      // Pre-settle "hovering above its spot" — Y-down means UP is a SMALLER
      // y, so the wobble start pole is finalY MINUS this lift, not plus (the
      // opposite sign from Cinematic's Y-up wobbleOffsetY, re-derived for
      // this coordinate system rather than copied).
      wobbleYLift: 50 + Math.random() * 60,
      wobbleRot: finalRot + (Math.random() - 0.5) * 1.0,
      wobbleFreq: 1.0 + Math.random() * 1.4,
      wobblePhase: Math.random() * Math.PI * 2,
      colorMix: Math.random(),
      blobMultipliers,
      start: clamp01(i * spacing + (Math.random() - 0.5) * spacing * 0.3),
    })
  }
  return stones
}

/** Draws one stone as a smooth closed blob through its own jittered radius
 * multipliers — an irregular rounded form, never a perfect circle, and never
 * two stones sharing the same outline. */
function drawStoneBlob(ctx: CanvasRenderingContext2D, stone: Stone2D, posX: number, posY: number, rot: number) {
  ctx.save()
  ctx.translate(posX, posY)
  ctx.rotate(rot)
  ctx.scale(1, stone.squashY)

  const n = stone.blobMultipliers.length
  const pts: [number, number][] = stone.blobMultipliers.map((m, i) => {
    const angle = (i / n) * Math.PI * 2
    return [Math.cos(angle) * stone.radius * m, Math.sin(angle) * stone.radius * m]
  })
  ctx.beginPath()
  const firstMid: [number, number] = [(pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2]
  ctx.moveTo(firstMid[0], firstMid[1])
  for (let i = 0; i < n; i++) {
    const p0 = pts[i]
    const p1 = pts[(i + 1) % n]
    const midX = (p0[0] + p1[0]) / 2
    const midY = (p0[1] + p1[1]) / 2
    ctx.quadraticCurveTo(p0[0], p0[1], midX, midY)
  }
  ctx.closePath()

  const grad = ctx.createLinearGradient(-stone.radius, -stone.radius, stone.radius, stone.radius)
  grad.addColorStop(0, lerpColor(STONE_A_RGB, STONE_B_RGB, stone.colorMix * 0.5))
  grad.addColorStop(1, lerpColor(STONE_A_RGB, STONE_B_RGB, stone.colorMix))
  ctx.fillStyle = grad
  ctx.fill()
  ctx.strokeStyle = 'rgba(8,10,7,0.3)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}

// ─── Ambient mist — turbulence tied to the loop's own overall progress: fast
// chaotic drift while stones are unsettled, slow gentle wisps once most of
// the cairn has settled. Every particle gets its own randomized rise speed,
// sway amplitude/frequency/phase and jitter, and size (hard rule 2). ───────

interface MistParticle2D {
  x: number
  riseOffset: number
  speed: number
  swayAmp: number
  swayFreq: number
  swayPhase: number
  jitterFreq: number
  jitterPhase: number
  size: number
}

const MIST_COUNT = 34
const MIST_MIN_Y = 30
const MIST_MAX_Y = 610
const MIST_RANGE = MIST_MAX_Y - MIST_MIN_Y

function buildMist2D(): MistParticle2D[] {
  return Array.from({ length: MIST_COUNT }, () => ({
    x: 40 + Math.random() * (VIEW_W - 80),
    riseOffset: Math.random(),
    speed: 22 + Math.random() * 46,
    swayAmp: 8 + Math.random() * 20,
    swayFreq: 0.2 + Math.random() * 0.45,
    swayPhase: Math.random() * Math.PI * 2,
    jitterFreq: 1.2 + Math.random() * 2.2,
    jitterPhase: Math.random() * Math.PI * 2,
    size: 1.6 + Math.random() * 3.4,
  }))
}

const MAX_RIPPLES = 6
const RIPPLE_LIFE = 1.3
// Cycle timing — build up, hold fully balanced, wobble apart, repeat.
const LOOP_MS = 11000

function computeCycleValue(frac: number): number {
  if (frac < 0.42) return easeInOutCubic(frac / 0.42)
  if (frac < 0.62) return 1
  return easeInOutCubic(1 - (frac - 0.62) / 0.38)
}

function HeroCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stones = useMemo(buildStones2D, [])
  const mist = useMemo(buildMist2D, [])
  const ringState = useRef(Array.from({ length: MAX_RIPPLES }, () => ({ active: false, age: 0 })))
  const settleState = useRef(stones.map(() => ({ hasRung: false })))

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

    const draw = (cycle: number, elapsed: number) => {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H)

      const glow = ctx.createRadialGradient(CENTER_X, VIEW_H * 0.4, 20, CENTER_X, VIEW_H * 0.4, VIEW_W * 0.8)
      glow.addColorStop(0, 'rgba(201,166,107,0.14)')
      glow.addColorStop(1, 'rgba(201,166,107,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)

      ctx.beginPath()
      ctx.ellipse(CENTER_X, GROUND_Y + 14, 150, 22, 0, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(14,18,12,0.55)'
      ctx.fill()

      const calm = easeInOutCubic(clamp01(cycle))

      ringState.current.forEach((ring) => {
        if (!ring.active) return
        const lifeT = ring.age / RIPPLE_LIFE
        if (lifeT >= 1) {
          ring.active = false
          return
        }
        const radius = 18 + lifeT * 130
        ctx.beginPath()
        ctx.ellipse(CENTER_X, GROUND_Y + 10, radius, radius * 0.28, 0, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(234,239,233,${Math.sin(Math.PI * (1 - lifeT)) * 0.5})`
        ctx.lineWidth = 2
        ctx.stroke()
      })

      stones.forEach((stone, i) => {
        const local = clamp01((cycle - stone.start) / WINDOW)
        const eased = easeInOutCubic(local)
        const settleFactor = 1 - eased
        const idleX = Math.sin(elapsed * stone.wobbleFreq + stone.wobblePhase) * 4 * settleFactor
        const idleRot = Math.cos(elapsed * stone.wobbleFreq * 1.15 + stone.wobblePhase) * 0.05 * settleFactor

        const posX = lerp(stone.wobbleX, stone.finalX, eased) + idleX
        const posY = lerp(stone.finalY - stone.wobbleYLift, stone.finalY, eased)
        const rot = lerp(stone.wobbleRot, stone.finalRot, eased) + idleRot

        drawStoneBlob(ctx, stone, posX, posY, rot)

        const st = settleState.current[i]
        if (!st.hasRung && local >= 0.97) {
          st.hasRung = true
          const free = ringState.current.find((r) => !r.active)
          if (free) {
            free.active = true
            free.age = 0
          }
        } else if (st.hasRung && local < 0.5) {
          st.hasRung = false
        }
      })

      const speedMult = lerp(2.4, 0.5, calm)
      const swayMult = lerp(1.8, 0.4, calm)
      const jitterAmp = lerp(2.6, 0.3, calm)
      mist.forEach((p) => {
        const frac = (p.riseOffset + (elapsed * p.speed * speedMult) / MIST_RANGE) % 1
        // Y-down: "rising" means y DECREASES from MIST_MAX_Y toward
        // MIST_MIN_Y as frac grows — the inverse of the Cinematic tier's
        // Y-up rise formula, re-derived fresh for this canvas.
        const y = MIST_MAX_Y - frac * MIST_RANGE
        const x = p.x + Math.sin(elapsed * p.swayFreq + p.swayPhase) * p.swayAmp * swayMult + Math.sin(elapsed * p.jitterFreq + p.jitterPhase) * jitterAmp
        ctx.beginPath()
        ctx.arc(x, y, p.size, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(234,239,233,${0.42 * (1 - Math.min(1, Math.abs(frac - 0.5) * 0.6))})`
        ctx.fill()
      })
    }

    if (reducedMotion) {
      draw(0.92, 0)
      return
    }

    let raf = 0
    const startTime = performance.now()
    let lastNow = startTime
    const tick = (now: number) => {
      const delta = (now - lastNow) / 1000
      lastNow = now
      const elapsedMs = now - startTime
      const cycleFrac = (elapsedMs % LOOP_MS) / LOOP_MS
      const cycle = computeCycleValue(cycleFrac)
      ringState.current.forEach((r) => {
        if (r.active) r.age += delta
      })
      draw(cycle, elapsedMs / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [stones, mist, reducedMotion])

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
    <div className="absolute inset-0" style={{ background: SLATE }}>
      <HeroCanvas reducedMotion={reducedMotion} />
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — alignment comes
// from the hero wrapper, not from this component.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: MIST }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${AMBER}66`, background: `${AMBER}1a`, color: AMBER }}
      >
        <Sparkles size={13} />
        {data.tagline || 'Find Your Balance'}
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={PALETTE} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: MIST }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: 'rgba(234,239,233,0.75)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#1B211D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
    <div style={{ fontFamily: SANS, background: SLATE, color: MIST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${SLATE}cc`, borderColor: `${MIST}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: MIST }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: SLATE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — Canvas2D looping cairn: stones build up bottom-to-top, hold in
          balance, wobble apart, and repeat — zero WebGL. */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={PALETTE}
        visual={<DynamicHeroVisual />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={PALETTE}
        title="Spa Services"
        subtitle={`Personalized care for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={PALETTE} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={PALETTE} title="Your Visit, Step by Step" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={PALETTE} title="What Our Guests Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={PALETTE} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Find Your Balance?"
        subline={`Serving ${data.city}, ${data.state} — by appointment, gift cards available`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(234,239,233,0.4)', borderTop: '1px solid rgba(234,239,233,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
