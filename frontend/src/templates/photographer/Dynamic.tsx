import { useEffect, useRef } from 'react'
import { useInView } from 'framer-motion'
import { Phone, Camera, Aperture as ApertureIcon, Image, Printer, Sparkles, ShieldCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import type { SectionPalette } from '../shared/sections/types'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

// Zero three/@react-three-fiber/drei/postprocessing/PerfShell(component)/
// StudioEnvironment imports here — pure SVG geometry driven by
// requestAnimationFrame + direct DOM attribute mutation, plus a CSS
// `filter: blur()` transition standing in for the WebGL depth-of-field pass.
// A genuinely different rendering technique from Cinematic's WebGL scene,
// executing the same "iris closes, light converges, shutter flashes, print
// slides in" concept rather than a dialed-down copy of the canvas.

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#17151A'
const CHARCOAL_DEEP = '#0B0A0D'
const BRASS = '#C08552'
const SILVER = '#E8E6E0'
const BLADE_METAL = '#241F1C'

const palette: SectionPalette = {
  accent: BRASS,
  accent2: SILVER,
  text: SILVER,
  textMuted: `${SILVER}b3`,
  surface: `${SILVER}0a`,
  surfaceBorder: `${SILVER}18`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Fast Turnaround Delivery', icon: Clock },
  { label: 'Licensed for Commercial & Event Use', icon: ShieldCheck },
  { label: 'Print & Digital Delivery', icon: Printer },
]

const serviceIcons = [Camera, ApertureIcon, Image, Printer, Sparkles]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
function clamp01(x: number) {
  return Math.max(0, Math.min(1, x))
}

// ─── "The Aperture" (SVG technique) — same concept as Cinematic: 7 iris
// blades pivoted around a housing ring sweep together from wide-open to a
// small closed opening, then a shutter flash and a print panel slide-reveal.
// Told with a genuinely different technique — an SVG `<path>`-based blade
// shape rotated via direct `transform` attribute mutation on a group whose
// origin sits exactly at the pivot, looping continuously (not scroll-linked,
// matching this project's established Dynamic-tier convention) rather than a
// WebGL scene scrubbed by scroll.
//
// Re-derivation note (per project rule on porting math between a Y-up 3D
// file and a Y-down SVG file): the placement of the 7 pivots on a circle
// (`cx = CX + cos(a)*R`, `cy = CY + sin(a)*R`) is coordinate-agnostic and
// reused as-is — a circle is a circle regardless of axis direction. The
// SWEEP rotation is NOT reused as-is: SVG's `rotate()` is positive-clockwise
// on screen (Y increases downward) whereas Cinematic's `group.rotation.z`
// increase is positive-counterclockwise when viewed from +Z in Three's
// right-handed Y-up world — the opposite screen-space handedness for the
// same-signed delta. The blade path below was authored fresh for this
// file's own local pivot space rather than reusing Cinematic's shape
// coordinates, and the sweep direction was chosen (not assumed) so that
// increasing `closeAmount` visibly sweeps every blade the same way inward.

const VIEW = 300
const CENTER = VIEW / 2
const BLADE_COUNT = 7
const PIVOT_RING = 92
const BLADE_LENGTH = 118
const BLADE_WIDTH = 46
const ROTATION_OPEN_DEG = 90 // blade retracted, tangential to the rim
const ROTATION_SWEEP_DEG = 112 // additional sweep toward radial-inward as the iris closes

/** Local pivot-relative blade path — pivot at (0,0), body curving out toward
 * its cutting tip along +x. All 7 blades share this exact path; see the
 * uniform-blade exception documented in Cinematic.tsx (same real-world
 * justification applies here). */
function buildBladePath(): string {
  const L = BLADE_LENGTH
  const W = BLADE_WIDTH
  const p = (n: number) => n.toFixed(1)
  return [
    `M 0 ${p(-W * 0.2)}`,
    `L ${p(L * 0.88)} ${p(-W * 0.08)}`,
    `Q ${p(L * 1.02)} 0 ${p(L * 0.86)} ${p(W * 0.4)}`,
    `Q ${p(L * 0.42)} ${p(W * 0.68)} ${p(L * 0.04)} ${p(W * 0.3)}`,
    `Q ${p(-W * 0.08)} ${p(W * 0.06)} 0 ${p(-W * 0.2)}`,
    'Z',
  ].join(' ')
}
const BLADE_PATH_D = buildBladePath()

const PIVOTS = Array.from({ length: BLADE_COUNT }, (_, i) => {
  const angle = (i / BLADE_COUNT) * Math.PI * 2
  return {
    x: CENTER + Math.cos(angle) * PIVOT_RING,
    y: CENTER + Math.sin(angle) * PIVOT_RING,
    baseDeg: (angle * 180) / Math.PI,
  }
})

const RAY_COUNT = 10

const LOOP_SECONDS = 9
const CLOSE_END = 0.5
const FLASH_CENTER = 0.56
const FLASH_WIDTH = 0.05
const PRINT_IN_START = 0.58
const PRINT_IN_END = 0.72
const RESET_START = 0.9

function ApertureIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { once: true, amount: 0.3 })
  const bladeRefs = useRef<(SVGGElement | null)[]>([])
  const rayRefs = useRef<(SVGRectElement | null)[]>([])
  const flashRef = useRef<HTMLDivElement>(null)
  const printRef = useRef<SVGGElement>(null)
  const blurLayerRef = useRef<HTMLDivElement>(null)
  const startRef = useRef<number | null>(null)

  useEffect(() => {
    if (reducedMotion) {
      // Static completed state — iris fully closed, print already resting in view.
      bladeRefs.current.forEach((g, i) => {
        if (g) g.setAttribute('transform', `translate(${PIVOTS[i].x} ${PIVOTS[i].y}) rotate(${PIVOTS[i].baseDeg + ROTATION_OPEN_DEG + ROTATION_SWEEP_DEG})`)
      })
      rayRefs.current.forEach((r) => {
        if (r) { r.setAttribute('height', '95'); r.setAttribute('opacity', '0.45') }
      })
      if (printRef.current) printRef.current.setAttribute('opacity', '1')
      if (printRef.current) printRef.current.setAttribute('transform', 'translate(0 0)')
      return
    }
    if (!inView) return

    let raf = 0
    const tick = (now: number) => {
      if (startRef.current == null) startRef.current = now
      const elapsedSec = (now - startRef.current) / 1000
      const loopT = (elapsedSec % LOOP_SECONDS) / LOOP_SECONDS

      const closingPhase = clamp01(loopT / CLOSE_END)
      const reopenPhase = clamp01((loopT - RESET_START) / (1 - RESET_START))
      const closeAmount = easeInOutCubic(closingPhase) * (1 - easeInOutCubic(reopenPhase))

      bladeRefs.current.forEach((g, i) => {
        if (!g) return
        const deg = PIVOTS[i].baseDeg + ROTATION_OPEN_DEG + closeAmount * ROTATION_SWEEP_DEG
        g.setAttribute('transform', `translate(${PIVOTS[i].x} ${PIVOTS[i].y}) rotate(${deg.toFixed(2)})`)
      })

      const rayLen = 26 + closeAmount * 92
      const rayOpacity = 0.06 + closeAmount * 0.5
      rayRefs.current.forEach((r) => {
        if (!r) return
        r.setAttribute('height', String(rayLen))
        r.setAttribute('opacity', String(rayOpacity))
      })

      if (blurLayerRef.current) {
        const blurPx = (1 - closeAmount) * 6.5
        blurLayerRef.current.style.filter = `blur(${blurPx.toFixed(2)}px)`
      }

      const flash = Math.max(0, 1 - Math.abs(loopT - FLASH_CENTER) / FLASH_WIDTH)
      if (flashRef.current) flashRef.current.style.opacity = String(flash * 0.85)

      const printIn = clamp01((loopT - PRINT_IN_START) / (PRINT_IN_END - PRINT_IN_START))
      const printOut = clamp01((loopT - RESET_START) / (1 - RESET_START))
      const printReveal = easeInOutCubic(printIn) * (1 - easeInOutCubic(printOut))
      if (printRef.current) {
        printRef.current.setAttribute('opacity', String(printReveal))
        printRef.current.setAttribute('transform', `translate(0 ${(1 - printReveal) * 26})`)
      }

      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, reducedMotion])

  return (
    <div ref={containerRef} className="relative w-full h-full">
      <div ref={blurLayerRef} className="absolute inset-0" style={{ transition: reducedMotion ? undefined : 'filter 0.4s linear' }}>
        <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="w-full h-full" role="img" aria-label="An animated camera iris closing down around a light source, then a captured print sliding into view">
          <defs>
            <radialGradient id="photog-dyn-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={SILVER} stopOpacity="0.9" />
              <stop offset="100%" stopColor={SILVER} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="photog-dyn-ray" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SILVER} stopOpacity="0.95" />
              <stop offset="100%" stopColor={SILVER} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* radial light rays, behind the blades */}
          <g transform={`translate(${CENTER} ${CENTER})`}>
            {Array.from({ length: RAY_COUNT }).map((_, i) => {
              const deg = (i / RAY_COUNT) * 360
              return (
                <rect
                  key={i}
                  ref={(el) => { rayRefs.current[i] = el }}
                  x={-2}
                  y={0}
                  width={4}
                  height={26}
                  fill="url(#photog-dyn-ray)"
                  opacity={0.06}
                  transform={`rotate(${deg})`}
                />
              )
            })}
          </g>

          {/* central light source, squeezed by the closing iris */}
          <circle cx={CENTER} cy={CENTER} r={44} fill="url(#photog-dyn-glow)" />

          {/* static housing ring — a camera barrel rim genuinely is
              rotationally symmetric, unlike the blades */}
          <circle cx={CENTER} cy={CENTER} r={PIVOT_RING + 14} fill="none" stroke={BRASS} strokeWidth={3} opacity={0.55} />

          {/* 7 iris blades — identical shape, evenly spaced pivots (see the
              uniform-blade exception note above) */}
          {PIVOTS.map((pivot, i) => (
            <g key={i} ref={(el) => { bladeRefs.current[i] = el }} transform={`translate(${pivot.x} ${pivot.y}) rotate(${pivot.baseDeg + ROTATION_OPEN_DEG})`}>
              <path d={BLADE_PATH_D} fill={BLADE_METAL} stroke={BRASS} strokeWidth={0.75} strokeOpacity={0.4} />
            </g>
          ))}
        </svg>
      </div>

      {/* shutter flash — purely a function of the loop's own phase, never a
          one-shot timer, plain additive-feeling white overlay */}
      <div ref={flashRef} className="absolute inset-0 pointer-events-none" style={{ background: SILVER, opacity: 0, mixBlendMode: 'screen' }} />

      {/* the captured print — a distinct final beat, slides/fades in after
          the flash */}
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 w-full h-full pointer-events-none">
        <g ref={printRef} opacity={0}>
          <rect x={CENTER - 62} y={VIEW - 92} width={124} height={80} fill={SILVER} />
          <rect x={CENTER - 58} y={VIEW - 88} width={116} height={57} fill="#3c5064" />
          <rect x={CENTER - 58} y={VIEW - 60} width={116} height={14} fill="#161219" />
          <rect x={CENTER - 58} y={VIEW - 46} width={116} height={15} fill="#0d0b10" />
          <circle cx={CENTER + 18} cy={VIEW - 78} r={9} fill={SILVER} opacity={0.85} />
        </g>
      </svg>
    </div>
  )
}

function HeroVisual({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div
      className="relative w-full h-full flex items-center justify-center p-6"
      style={{ background: `radial-gradient(ellipse at 65% 40%, ${BRASS}22, transparent 55%), radial-gradient(ellipse at 25% 75%, ${SILVER}14, transparent 60%), ${CHARCOAL_DEEP}` }}
    >
      <div className="w-full max-w-md aspect-square">
        <ApertureIllustration reducedMotion={reducedMotion} />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: SILVER }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BRASS}66`, background: `${BRASS}1a`, color: BRASS }}
      >
        <ApertureIcon size={13} />
        {data.tagline}
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6 tracking-tight">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${SILVER}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BRASS }}
          className="inline-flex items-center justify-center gap-2 text-[#17151A] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SILVER}40`, color: SILVER }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          See Our Work
        </a>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = usePrefersReducedMotion()

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${SILVER}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BRASS, color: '#17151A' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — looping SVG "Aperture" illustration: the same iris-closing +
          shutter-flash + print-reveal concept as Cinematic, told via
          transform-attribute mutation on SVG groups rather than a
          scroll-scrubbed WebGL scene. */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<HeroVisual reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S1 GridCards */}
      <GridCards
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="Photography Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="From Booking to Delivery" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Let's Capture It Right"
        subline={`Serving ${data.city}, ${data.state} — fast turnaround, licensed for commercial and event work, print and digital delivery.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${SILVER}66`, borderTop: `1px solid ${SILVER}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
