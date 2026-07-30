import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { motion, useAnimationFrame, useMotionValue, useReducedMotion, useInView } from 'framer-motion'
import { Phone, Camera, Aperture, Sparkles, Film, Clapperboard, Video } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — SVG geometry driven by Framer Motion motion values updated
// via `useAnimationFrame`, a genuinely different rendering technique from
// Cinematic's WebGL scene, executing the same "scattered filmstrip panels
// converge into an aligned ribbon, record light settles" concept rather than
// a dialed-down copy of the canvas.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INDIGO = '#16141F'
const INDIGO_DEEP = '#0A0912'
const VIOLET = '#8B5CF6'
const AMBER = '#E8A857'
const TEXT = '#F1EEF7'
const TEXT_MUTED = 'rgba(241,238,247,0.7)'

const palette: SectionPalette = {
  accent: VIOLET,
  accent2: AMBER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: INDIGO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Same-Day Highlight Turnaround', target: 24, suffix: 'hr' },
  { label: 'Weddings & Events Filmed', target: 240, suffix: '+' },
  { label: 'Package Tiers Available', target: 3, suffix: '' },
  { label: '5-Star Reviews', target: 310, suffix: '+' },
]

const serviceIcons = [Film, Camera, Clapperboard, Aperture, Video]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function lerpHexColor(from: string, to: string, amount: number): string {
  const f = parseInt(from.slice(1), 16)
  const tt = parseInt(to.slice(1), 16)
  const fr = (f >> 16) & 255, fg = (f >> 8) & 255, fb = f & 255
  const tr = (tt >> 16) & 255, tg = (tt >> 8) & 255, tb = tt & 255
  const r = Math.round(fr + (tr - fr) * amount)
  const g = Math.round(fg + (tg - fg) * amount)
  const b = Math.round(fb + (tb - fb) * amount)
  return `rgb(${r},${g},${b})`
}

// ─── "The Take" (SVG technique) — same concept as Cinematic: a scattered set
// of flat filmstrip panels, each individually varied in size/rotation/
// scatter-offset/jitter-phase, lerps into a single continuous ribbon while a
// recording light settles from an erratic fast pulse to a slow steady one.
// Told with a genuinely different technique — SVG `<rect>`/`<circle>`
// elements whose Framer Motion values are written every frame from a single
// looping (not scroll-linked) progress clock, rather than a WebGL scene
// scrubbed by scroll.
//
// Re-derivation note (per project rule on porting math between a Y-up 3D
// file and a Y-down SVG file): none of Cinematic's numbers are copied
// as-is. The ribbon curve here undulates in screen-space Y (SVG's
// down-positive axis) as a function of X, and panel "banking" is the
// tangent angle of that 2D curve (`atan2(dy, dx)` in screen space) — a
// fresh derivation for this plane, not the 3D XZ-plane yaw used by
// Cinematic. Scatter/jitter ranges and rotation signs are also
// independently randomized in degrees for SVG's clockwise-positive
// rotation convention, not reused from the 3D file's radians. ────────────

const VIEW_W = 640
const VIEW_H = 420
const CX = VIEW_W / 2
const CY = VIEW_H / 2

interface PanelCfg {
  id: number
  width: number
  height: number
  alignedX: number
  alignedY: number
  alignedRotateDeg: number
  scatter: { x: number; y: number; rotateDeg: number }
  jitter: { freqX: number; freqY: number; freqR: number; phaseX: number; phaseY: number; phaseR: number }
}

const PANEL_COUNT = 11
const SPACING = 46
const CURVE_AMP = 26
const CURVE_FREQ = 0.032
const LOOP_SECONDS = 9

function buildPanels(count: number): PanelCfg[] {
  const totalWidth = (count - 1) * SPACING
  const panels: PanelCfg[] = []
  for (let i = 0; i < count; i++) {
    const localX = i * SPACING - totalWidth / 2
    const alignedX = CX + localX
    const alignedY = CY + Math.sin(localX * CURVE_FREQ) * CURVE_AMP
    const slope = CURVE_AMP * CURVE_FREQ * Math.cos(localX * CURVE_FREQ)
    const alignedRotateDeg = Math.atan2(slope, 1) * (180 / Math.PI)
    panels.push({
      id: i,
      width: 34 + Math.random() * 14,
      height: 22 + Math.random() * 9,
      alignedX,
      alignedY,
      alignedRotateDeg,
      scatter: {
        x: (Math.random() - 0.5) * 190,
        y: (Math.random() - 0.5) * 150,
        rotateDeg: (Math.random() - 0.5) * 130,
      },
      jitter: {
        freqX: 2.2 + Math.random() * 2.8,
        freqY: 2.2 + Math.random() * 2.8,
        freqR: 2.2 + Math.random() * 2.8,
        phaseX: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        phaseR: Math.random() * Math.PI * 2,
      },
    })
  }
  return panels
}

const AMBIENT_POS_MAX = 3.2
const AMBIENT_POS_MIN = 0.2
const AMBIENT_ROT_MAX = 4.5
const AMBIENT_ROT_MIN = 0.25

/** Drives one panel's x/y/rotate motion values every frame from the shared
 * loop-progress ref — the SVG-side equivalent of Cinematic's per-mesh
 * `useFrame` reading `progressRef.current`. */
function FilmPanel({ cfg, loopProgressRef, reducedMotion }: { cfg: PanelCfg; loopProgressRef: MutableRefObject<number>; reducedMotion: boolean }) {
  const x = useMotionValue(cfg.alignedX)
  const y = useMotionValue(cfg.alignedY)
  const rotate = useMotionValue(cfg.alignedRotateDeg)
  const strokeColor = useMotionValue(AMBER)

  useAnimationFrame((elapsedMs) => {
    if (reducedMotion) return
    const eased = easeInOutCubic(loopProgressRef.current)
    const t = elapsedMs / 1000

    const ambientAmpPos = AMBIENT_POS_MIN + (AMBIENT_POS_MAX - AMBIENT_POS_MIN) * (1 - eased)
    const ambientAmpRot = AMBIENT_ROT_MIN + (AMBIENT_ROT_MAX - AMBIENT_ROT_MIN) * (1 - eased)

    const scatteredX = cfg.alignedX + cfg.scatter.x
    const scatteredY = cfg.alignedY + cfg.scatter.y
    const scatteredRot = cfg.alignedRotateDeg + cfg.scatter.rotateDeg

    const baseX = scatteredX + (cfg.alignedX - scatteredX) * eased
    const baseY = scatteredY + (cfg.alignedY - scatteredY) * eased
    const baseRot = scatteredRot + (cfg.alignedRotateDeg - scatteredRot) * eased

    const jx = Math.sin(t * cfg.jitter.freqX + cfg.jitter.phaseX) * ambientAmpPos
    const jy = Math.cos(t * cfg.jitter.freqY + cfg.jitter.phaseY) * ambientAmpPos
    const jr = Math.sin(t * cfg.jitter.freqR + cfg.jitter.phaseR) * ambientAmpRot

    x.set(baseX + jx)
    y.set(baseY + jy)
    rotate.set(baseRot + jr)
    strokeColor.set(lerpHexColor(VIOLET, AMBER, eased))
  })

  const sprocketRadius = Math.min(cfg.width, cfg.height) * 0.11
  const insetX = cfg.width * 0.32
  const insetY = cfg.height * 0.5 - sprocketRadius * 1.6

  return (
    <motion.g style={{ x, y, rotate }}>
      <motion.rect
        x={-cfg.width / 2}
        y={-cfg.height / 2}
        width={cfg.width}
        height={cfg.height}
        rx={Math.min(cfg.width, cfg.height) * 0.14}
        fill="#221E2E"
        strokeOpacity={0.5}
        strokeWidth={1}
        style={{ stroke: strokeColor }}
      />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sy) => (
          <circle key={`${sx}-${sy}`} cx={sx * insetX} cy={sy * insetY} r={sprocketRadius} fill={INDIGO_DEEP} />
        ))
      )}
    </motion.g>
  )
}

/** Recording light — pulse frequency and irregularity derive directly from
 * the same loop-progress ref driving panel alignment, never a separate
 * hardcoded timer. */
function RecordLight({ loopProgressRef, reducedMotion }: { loopProgressRef: MutableRefObject<number>; reducedMotion: boolean }) {
  const r = useMotionValue(5)
  const opacity = useMotionValue(0.6)
  const ringR = useMotionValue(9)
  const ringOpacity = useMotionValue(0.25)

  useAnimationFrame((elapsedMs) => {
    if (reducedMotion) return
    const eased = easeInOutCubic(loopProgressRef.current)
    const t = elapsedMs / 1000

    const freq = 11 - 8.4 * eased
    const irregularity = 1 - eased
    const noise = Math.sin(t * 13.7 + 2.3) * Math.cos(t * 5.9 + 0.7)
    const phase = t * freq + noise * irregularity * 3.2
    const pulse = 0.5 + 0.5 * Math.sin(phase)

    r.set(4 + pulse * 2.6)
    opacity.set(0.45 + pulse * 0.5)
    ringR.set(8 + pulse * 9)
    ringOpacity.set((0.1 + pulse * 0.35) * (1 - eased * 0.3))
  })

  return (
    <g transform={`translate(${VIEW_W - 60} 44)`}>
      <motion.circle r={ringR} fill="none" stroke={AMBER} strokeWidth={2} style={{ opacity: ringOpacity }} />
      <motion.circle r={r} fill={AMBER} style={{ opacity }} />
    </g>
  )
}

function FilmstripIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const panels = useMemo(() => buildPanels(PANEL_COUNT), [])
  const loopProgressRef = useRef(1)

  useAnimationFrame((elapsedMs) => {
    if (reducedMotion) {
      loopProgressRef.current = 1
      return
    }
    const u = (elapsedMs / 1000 / LOOP_SECONDS) % 1
    // Triangle wave: chaotic scatter (0) -> aligned ribbon (1) -> back to
    // scatter, a continuous "take after take, then a clean roll" loop.
    loopProgressRef.current = u < 0.5 ? u * 2 : (1 - u) * 2
  })

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="Scattered filmstrip frame panels aligning into a single ribbon strip as a recording light pulse settles">
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="transparent" />
      {panels.map((cfg) => (
        <FilmPanel key={cfg.id} cfg={cfg} loopProgressRef={loopProgressRef} reducedMotion={reducedMotion} />
      ))}
      <RecordLight loopProgressRef={loopProgressRef} reducedMotion={reducedMotion} />
    </svg>
  )
}

function DynamicVisual({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { once: true, amount: 0.2 })
  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6"
      style={{ background: `radial-gradient(ellipse at 50% 45%, ${VIOLET}1a, transparent 62%), linear-gradient(180deg, ${INDIGO_DEEP} 0%, ${INDIGO} 60%, ${INDIGO_DEEP} 100%)` }}
    >
      <div className="w-full max-w-xl">
        {inView && <FilmstripIllustration reducedMotion={reducedMotion} />}
      </div>
    </div>
  )
}

// ─── Hero copy — left/center-neutral for SplitScreen ───────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${AMBER}55`, background: 'rgba(10,9,18,0.55)', color: AMBER }}
      >
        <Sparkles size={13} />
        Same-Day Highlights &middot; Drone Footage Available
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: VIOLET }}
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
          See Packages
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(241,238,247,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Camera size={13} color={AMBER} /> Multiple Package Tiers</span>
        <span className="inline-flex items-center gap-1.5"><Aperture size={13} color={AMBER} /> Aerial &amp; Drone Coverage</span>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = useReducedMotion() ?? false

  return (
    <div style={{ fontFamily: SANS, background: INDIGO, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INDIGO}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: VIOLET, color: '#fff' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. A looping SVG "Take" illustration: 11
          individually-varied flat filmstrip panels scatter and jitter, then
          converge into a single curved ribbon, while a recording light's
          pulse settles from erratic to steady in lockstep with the same
          loop-progress value. */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<DynamicVisual reducedMotion={reducedMotion} />} />

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={trustStats} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="What We Shoot"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Books ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="From Booking to Final Cut" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Let's Capture Your Story"
        subline={`Same-day highlights, drone coverage, and flexible packages for ${data.city}, ${data.state}.`}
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
