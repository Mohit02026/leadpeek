import { useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { motion, useInView } from 'framer-motion'
import { Phone, Salad, Users, Wine } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — this tier is pure Canvas2D + Framer Motion, a genuinely
// different rendering technique from Cinematic's WebGL scene (only the named
// `usePrefersReducedMotion` hook is shared, per convention).

const DISPLAY = "'Fraunces Variable', serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const ESPRESSO = '#1E1712'
const ESPRESSO_DEEP = '#120D09'
const SAFFRON = '#E0A030'
const SAGE = '#8FAE7D'
const TEXT = '#F6EFE4'
const TEXT_MUTED = 'rgba(246,239,228,0.72)'

const palette: SectionPalette = {
  accent: SAFFRON,
  accent2: SAGE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: ESPRESSO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Custom Menus & Dietary Accommodations', icon: Salad },
  { label: 'Full-Service Event Staffing', icon: Users },
  { label: 'Complimentary Tastings Available', icon: Wine },
]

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

const SAFFRON_RGB = hexToRgb(SAFFRON)
const SAGE_RGB = hexToRgb(SAGE)
const DOME_COLD_RGB: [number, number, number] = [58, 46, 30]
const TEXT_RGB = hexToRgb(TEXT)

// ─── "The Spread" (Canvas2D technique) — same concept as Cinematic: a row of
// individually sized cloche dome lids physically lift, slide, and tilt away
// in a staggered left-to-right sweep, revealing a warm glow, rising steam,
// and cascading garnish accents underneath each. Told via immediate-mode
// Canvas2D drawing on a continuously looping ambient cycle (not scroll-
// linked — this tier's convention), zero WebGL. Canvas logical space is
// Y-DOWN (the opposite of Cinematic's Three.js Y-up space) — "lifting" a lid
// here means SUBTRACTING from its y coordinate, not adding, so this layout
// and all lift/rise math is re-authored fresh in canvas coordinates rather
// than ported from the 3D file's numbers. ───────────────────────────────────

const VIEW_W = 560
const VIEW_H = 340
const TABLE_Y = 258

interface DomeLayout2D {
  cx: number
  rx: number
  ry: number
}

// Unevenly spaced, individually sized — never uniform gaps or identical domes.
const DOME_LAYOUT_2D: DomeLayout2D[] = [
  { cx: 52, rx: 34, ry: 42 },
  { cx: 146, rx: 46, ry: 58 },
  { cx: 234, rx: 38, ry: 46 },
  { cx: 332, rx: 50, ry: 64 },
  { cx: 430, rx: 36, ry: 44 },
  { cx: 512, rx: 42, ry: 52 },
]

const LIFT_WINDOW = 0.3

/** Sequential-with-jitter left-to-right — a legible "unveiling the spread"
 * sweep down the table, matching the Cinematic tier's stagger convention. */
function assignStaggeredStarts(count: number, window: number): number[] {
  const span = 1 - window
  const jitterRange = (span / count) * 0.55
  return Array.from({ length: count }, (_, i) => {
    const base = (i / count) * span
    return clamp01(base + (Math.random() - 0.5) * jitterRange)
  })
}

interface GarnishDef2D {
  sphereOffset: [number, number]
  ringOffset: [number, number]
  coneAngle: number
  sphereR: number
  ringR: number
  coneSize: number
  t0: number
  t1: number
  t2: number
  window: number
  sphereRgb: [number, number, number]
  ringRgb: [number, number, number]
  coneRgb: [number, number, number]
}

interface SteamSeed2D {
  xOff: number
  phase: number
  speed: number
  riseHeight: number
  r: number
}

interface DomeDef2D {
  cx: number
  rx: number
  ry: number
  knobR: number
  liftStart: number
  liftPx: number
  slidePx: number
  tiltRad: number
  tiltSign: 1 | -1
  garnish: GarnishDef2D
  steam: SteamSeed2D[]
}

function buildGarnish2D(rx: number): GarnishDef2D {
  const useSaffronFirst = Math.random() < 0.5
  const r = rx * 0.42
  const a0 = Math.random() * Math.PI * 2
  const a1 = a0 + Math.PI * (0.6 + Math.random() * 0.5)
  return {
    sphereOffset: [Math.cos(a0) * r, Math.sin(a0) * r * 0.5],
    ringOffset: [Math.cos(a1) * r * 0.9, Math.sin(a1) * r * 0.45],
    coneAngle: a0 - Math.PI * (0.7 + Math.random() * 0.4),
    sphereR: rx * (0.14 + Math.random() * 0.05),
    ringR: rx * (0.22 + Math.random() * 0.05),
    coneSize: rx * (0.16 + Math.random() * 0.06),
    t0: 0.28 + Math.random() * 0.1,
    t1: 0.46 + Math.random() * 0.1,
    t2: 0.64 + Math.random() * 0.1,
    window: 0.32,
    sphereRgb: useSaffronFirst ? SAFFRON_RGB : SAGE_RGB,
    ringRgb: useSaffronFirst ? SAGE_RGB : SAFFRON_RGB,
    coneRgb: useSaffronFirst ? SAFFRON_RGB : SAGE_RGB,
  }
}

function buildSteam2D(): SteamSeed2D[] {
  const count = 3 + Math.floor(Math.random() * 2)
  return Array.from({ length: count }, () => ({
    xOff: (Math.random() - 0.5) * 16,
    phase: Math.random(),
    speed: 0.11 + Math.random() * 0.07,
    riseHeight: 46 + Math.random() * 30,
    r: 2 + Math.random() * 1.6,
  }))
}

function buildDomes2D(): DomeDef2D[] {
  const starts = assignStaggeredStarts(DOME_LAYOUT_2D.length, LIFT_WINDOW)
  return DOME_LAYOUT_2D.map((layout, i) => {
    const dir: 1 | -1 = (layout.cx < VIEW_W / 2 ? -1 : 1) as 1 | -1
    return {
      cx: layout.cx,
      rx: layout.rx * (0.94 + Math.random() * 0.12),
      ry: layout.ry * (0.94 + Math.random() * 0.12),
      knobR: layout.rx * (0.18 + Math.random() * 0.06),
      liftStart: starts[i],
      liftPx: layout.ry * (1.5 + Math.random() * 0.6),
      slidePx: dir * (18 + Math.random() * 14),
      tiltRad: (dir * (40 + Math.random() * 24) * Math.PI) / 180,
      tiltSign: dir,
      garnish: buildGarnish2D(layout.rx),
      steam: buildSteam2D(),
    }
  })
}

/** Draws one dome as a bronze-gradient half-ellipse arch + small knob, PHYSICALLY
 * translated up (y subtracted) and sideways, then rotated, about its own base
 * point — a genuine transform, never an in-place style change. */
function drawDome(ctx: CanvasRenderingContext2D, d: DomeDef2D, eased: number) {
  ctx.save()
  ctx.translate(d.cx + eased * d.slidePx, TABLE_Y - eased * d.liftPx)
  ctx.rotate(d.tiltSign * eased * d.tiltRad)

  const rgb = lerpRgb(DOME_COLD_RGB, hexToRgb('#6a4a26'), 0.5)
  const grad = ctx.createLinearGradient(-d.rx, -d.ry, d.rx, 0)
  grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.98)`)
  grad.addColorStop(1, `rgba(${DOME_COLD_RGB[0]},${DOME_COLD_RGB[1]},${DOME_COLD_RGB[2]},0.98)`)

  ctx.beginPath()
  ctx.moveTo(-d.rx, 0)
  ctx.ellipse(0, 0, d.rx, d.ry, 0, Math.PI, 2 * Math.PI)
  ctx.lineTo(d.rx, 0)
  ctx.closePath()
  ctx.fillStyle = grad
  ctx.fill()
  ctx.strokeStyle = `rgba(${SAFFRON_RGB[0]},${SAFFRON_RGB[1]},${SAFFRON_RGB[2]},0.35)`
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(0, -d.ry - d.knobR * 0.6, d.knobR, 0, Math.PI * 2)
  ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`
  ctx.fill()

  ctx.restore()
}

/** Warm glow disc resting on the table under the lid — fixed in place,
 * opacity-scaled by lift progress. */
function drawGlow(ctx: CanvasRenderingContext2D, d: DomeDef2D, eased: number) {
  const grad = ctx.createRadialGradient(d.cx, TABLE_Y, 2, d.cx, TABLE_Y, d.rx * 1.1)
  grad.addColorStop(0, `rgba(${SAFFRON_RGB[0]},${SAFFRON_RGB[1]},${SAFFRON_RGB[2]},${0.55 * eased})`)
  grad.addColorStop(1, `rgba(${SAFFRON_RGB[0]},${SAFFRON_RGB[1]},${SAFFRON_RGB[2]},0)`)
  ctx.beginPath()
  ctx.ellipse(d.cx, TABLE_Y, d.rx * 1.1, d.rx * 0.4, 0, 0, Math.PI * 2)
  ctx.fillStyle = grad
  ctx.fill()
}

/** Three cascading garnish accents — sphere / ring / cone, never a lathe-style
 * revolve — scaling and rising into place on their own nested schedule inside
 * the dome's own reveal window. */
function drawGarnish(ctx: CanvasRenderingContext2D, d: DomeDef2D, local: number) {
  const g = d.garnish
  const sphereP = easeInOutCubic(clamp01((local - g.t0) / g.window))
  const ringP = easeInOutCubic(clamp01((local - g.t1) / g.window))
  const coneP = easeInOutCubic(clamp01((local - g.t2) / g.window))

  if (sphereP > 0) {
    const sx = d.cx + g.sphereOffset[0]
    const sy = TABLE_Y + g.sphereOffset[1] - sphereP * 6
    ctx.beginPath()
    ctx.arc(sx, sy, g.sphereR * sphereP, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${g.sphereRgb[0]},${g.sphereRgb[1]},${g.sphereRgb[2]},0.95)`
    ctx.fill()
  }
  if (ringP > 0) {
    const rx0 = d.cx + g.ringOffset[0]
    const ry0 = TABLE_Y + g.ringOffset[1] - ringP * 4
    ctx.beginPath()
    ctx.ellipse(rx0, ry0, g.ringR * ringP, g.ringR * 0.4 * ringP, 0, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(${g.ringRgb[0]},${g.ringRgb[1]},${g.ringRgb[2]},0.9)`
    ctx.lineWidth = 2
    ctx.stroke()
  }
  if (coneP > 0) {
    const cx0 = d.cx + Math.cos(g.coneAngle) * d.rx * 0.4
    const cy0 = TABLE_Y + Math.sin(g.coneAngle) * d.rx * 0.2 - coneP * 7
    const size = g.coneSize * coneP
    ctx.beginPath()
    ctx.moveTo(cx0, cy0 - size)
    ctx.lineTo(cx0 - size * 0.55, cy0 + size * 0.4)
    ctx.lineTo(cx0 + size * 0.55, cy0 + size * 0.4)
    ctx.closePath()
    ctx.fillStyle = `rgba(${g.coneRgb[0]},${g.coneRgb[1]},${g.coneRgb[2]},0.95)`
    ctx.fill()
  }
}

/** Small additive-style steam particles rising continuously (Y subtracted =
 * up) once the lid has visibly lifted, fading in/out across each rise. */
function drawSteam(ctx: CanvasRenderingContext2D, d: DomeDef2D, eased: number, t: number) {
  const gate = clamp01((eased - 0.12) / 0.3)
  if (gate <= 0) return
  d.steam.forEach((seed) => {
    const cycle = (t * seed.speed + seed.phase) % 1
    const x = d.cx + seed.xOff + Math.sin(t * 1.1 + seed.phase * 6) * 2
    const y = TABLE_Y - cycle * seed.riseHeight
    const fade = Math.sin(cycle * Math.PI)
    ctx.beginPath()
    ctx.arc(x, y, seed.r * (0.6 + cycle * 0.7), 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${TEXT_RGB[0]},${TEXT_RGB[1]},${TEXT_RGB[2]},${fade * gate * 0.4})`
    ctx.fill()
  })
}

// Each cycle: brief hold at rest (0 → 0.04), the full staggered lift sequence
// (0.04 → 0.96), then a brief hold fully revealed (0.96 → 1) before reset.
const CYCLE_MS = 13000
const CYCLE_HOLD = 0.04

function SpreadCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const domes = useMemo(buildDomes2D, [])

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

      const ambient = ctx.createRadialGradient(VIEW_W / 2, TABLE_Y * 0.7, 30, VIEW_W / 2, TABLE_Y * 0.7, VIEW_W * 0.7)
      ambient.addColorStop(0, 'rgba(224,160,48,0.08)')
      ambient.addColorStop(1, 'rgba(224,160,48,0)')
      ctx.fillStyle = ambient
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)

      // Serving table line
      ctx.fillStyle = '#2A2019'
      ctx.fillRect(0, TABLE_Y, VIEW_W, 10)

      domes.forEach((d) => {
        const local = clamp01((cycle - d.liftStart) / LIFT_WINDOW)
        const eased = easeInOutCubic(local)
        drawGlow(ctx, d, eased)
        drawGarnish(ctx, d, local)
        drawSteam(ctx, d, eased, t)
        drawDome(ctx, d, eased)
      })
    }

    if (reducedMotion) {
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
  }, [domes, reducedMotion])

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
      className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6"
      style={{ background: `radial-gradient(ellipse at 50% 60%, ${SAFFRON}18, transparent 62%), linear-gradient(180deg, ${ESPRESSO_DEEP} 0%, ${ESPRESSO} 60%, ${ESPRESSO_DEEP} 100%)` }}
    >
      <div className="w-full max-w-xl">{play && <SpreadCanvas reducedMotion={reducedMotion} />}</div>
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

// ─── Hero copy — left/center-neutral for SplitScreen ────────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SAFFRON}55`, background: `${ESPRESSO_DEEP}88`, color: SAFFRON }}
      >
        <Wine size={13} />
        Custom Menus · Tastings Available
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: SAFFRON }}
          className="inline-flex items-center justify-center gap-2 text-[#1E1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
    </div>
  )
}

/** Section-level scroll reveal — a thin wrapper so this tier gets its own
 * scroll choreography without touching the shared library's internals. */
function Reveal({ children }: { children: ReactNode }) {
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
    <div style={{ fontFamily: SANS, background: ESPRESSO, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${ESPRESSO}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SAFFRON, color: ESPRESSO }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: a looping Canvas2D dome row, lids lifting,
          sliding, and tilting away in a staggered sweep on a continuously
          looping ambient cycle (this tier's convention — no scroll-pin,
          unlike Cinematic). */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<HeroVisualGate reducedMotion={reducedMotion} />} />

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S4 NumberedEditorial */}
      <Reveal>
        <NumberedEditorial
          id="services"
          items={data.services}
          palette={palette}
          title="What We Cater"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </Reveal>

      {/* Benefits — B3 ComparisonTable */}
      <Reveal>
        <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </Reveal>

      {/* Process — P1 VerticalNumbered */}
      <Reveal>
        <VerticalNumbered items={data.process_steps} palette={palette} title="Booking Your Event" />
      </Reveal>

      {/* Testimonials — T1 GridCards */}
      <Reveal>
        <GridCards items={data.testimonials} palette={palette} title="What Hosts Are Saying" />
      </Reveal>

      {/* FAQ — F2 Accordion */}
      <Reveal>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Let's Plan Your Menu"
        subline={`Custom menus and full-service staffing for ${data.city}, ${data.state} — tastings available.`}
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
