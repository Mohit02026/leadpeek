import { useEffect, useRef } from 'react'
import { motion, animate, useMotionValue, useMotionValueEvent, useInView } from 'framer-motion'
import { Phone, Sparkles, Droplet, Sun, Flower2, Waves, ShieldCheck, ClipboardCheck, FlaskConical } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const TAUPE = '#1E1A17'
const CORAL = '#E8927C'
const CHAMPAGNE = '#F2E4D8'
const DULL = '#5C534A' // desaturated matte "unpolished" tone — matches the Cinematic tier's rest state
const DULL_HIGHLIGHT = '#7A6E62' // slightly lifted center-highlight shade of DULL, for the gradient's inner stop
const EMBER = '#FFB088' // hotter than CORAL — reads as emitted light, not just a surface-color match
const EMBER_HIGHLIGHT = '#FFD9BE'

const palette: SectionPalette = {
  accent: CORAL,
  accent2: CHAMPAGNE,
  text: CHAMPAGNE,
  textMuted: `${CHAMPAGNE}b3`,
  surface: `${CORAL}0d`,
  surfaceBorder: `${CHAMPAGNE}14`,
  pageBg: TAUPE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sparkles, Droplet, Sun, Flower2, Waves, ShieldCheck]

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Estheticians', icon: ShieldCheck },
  { label: 'Customized Treatment Plans', icon: ClipboardCheck },
  { label: 'Medical-Grade Product Lines', icon: FlaskConical },
]

// ─── SVG turbulence-displaced glowing orb — zero WebGL ──────────────────────
// Same concept as the Cinematic tier (a fully abstract orb whose entire
// surface smooths from bumpy/dull to luminous, with an emissive inner glow
// ramping in lockstep) but executed with a genuinely different technique: an
// SVG <feTurbulence> + <feDisplacementMap> filter chain applied to a plain
// circle, whose displacement `scale` is animated down toward 0 (per the
// project convention for this rendering approach) rather than a Three.js
// per-vertex mesh. No three/@react-three imports anywhere in this file — the
// "surface" here is a 2D vector shape distorted by an SVG filter, not
// geometry. A radial-gradient's stop colors and a blurred glow circle's
// opacity are driven by the same 0→1 value so the smoothing and glow ramps
// stay in lockstep, matching the Cinematic tier's pairing.
//
// The orb here is a plain centered circle (no directional index-to-angle
// formula is being ported from the Cinematic tier's Y-up Three.js scene at
// all — the noise-turbulence displacement is isotropic/radial-symmetric by
// construction), so there is no coordinate-system re-derivation needed the
// way a ported position/angle formula would require.

const CYCLE_TIMES = [0, 0.12, 0.6, 0.72, 1]
const T_KEYFRAMES = [0, 0, 1, 1, 0]
const CYCLE_DURATION = 6.5
const CYCLE_REPEAT_DELAY = 1.2

function hexToRgb(hex: string): [number, number, number] {
  const v = hex.replace('#', '')
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]
}

function lerpHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const r = Math.round(ar + (br - ar) * t)
  const g = Math.round(ag + (bg - ag) * t)
  const bl = Math.round(ab + (bb - ab) * t)
  return `#${[r, g, bl].map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('')}`
}

function RadianceOrbSVG() {
  const reducedMotion = usePrefersReducedMotion()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inView = useInView(wrapperRef, { once: true, amount: 0.4 })
  const t = useMotionValue(0)

  const turbRef = useRef<SVGFETurbulenceElement>(null)
  const displaceRef = useRef<SVGFEDisplacementMapElement>(null)
  const glowRef = useRef<SVGCircleElement>(null)
  const haloRef = useRef<SVGCircleElement>(null)
  const stopCenterRef = useRef<SVGStopElement>(null)
  const stopEdgeRef = useRef<SVGStopElement>(null)

  const applyT = (v: number) => {
    // Displacement scale (and turbulence frequency) animate DOWN toward 0 —
    // the whole-surface smoothing. Glow opacity ramps UP in lockstep.
    if (displaceRef.current) displaceRef.current.setAttribute('scale', String(30 * (1 - v)))
    if (turbRef.current) turbRef.current.setAttribute('baseFrequency', String(0.9 - 0.75 * v))
    if (stopCenterRef.current) stopCenterRef.current.setAttribute('stop-color', lerpHex(DULL_HIGHLIGHT, EMBER_HIGHLIGHT, v))
    if (stopEdgeRef.current) stopEdgeRef.current.setAttribute('stop-color', lerpHex(DULL, CORAL, v))
    if (glowRef.current) glowRef.current.setAttribute('opacity', String(0.75 * v))
    if (haloRef.current) haloRef.current.setAttribute('opacity', String(0.5 * v))
  }

  useMotionValueEvent(t, 'change', applyT)

  useEffect(() => {
    if (!inView) return
    if (reducedMotion) {
      t.set(1)
      applyT(1)
      return
    }
    const controls = animate(t, T_KEYFRAMES, {
      duration: CYCLE_DURATION,
      times: CYCLE_TIMES,
      ease: 'easeInOut',
      repeat: Infinity,
      repeatDelay: CYCLE_REPEAT_DELAY,
    })
    return () => controls.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reducedMotion])

  return (
    <div ref={wrapperRef} className="relative w-72 h-72 md:w-96 md:h-96 mx-auto">
      <svg viewBox="0 0 200 200" className="w-full h-full">
        <defs>
          <filter id="esth-orb-displace" x="-60%" y="-60%" width="220%" height="220%">
            <feTurbulence ref={turbRef} type="fractalNoise" baseFrequency="0.9" numOctaves={3} seed={7} result="esth-noise" />
            <feDisplacementMap ref={displaceRef} in="SourceGraphic" in2="esth-noise" scale="30" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <filter id="esth-orb-blur" x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
          <radialGradient id="esth-orb-fill" cx="38%" cy="35%" r="65%">
            <stop ref={stopCenterRef} offset="0%" stopColor={DULL_HIGHLIGHT} />
            <stop ref={stopEdgeRef} offset="100%" stopColor={DULL} />
          </radialGradient>
        </defs>

        {/* soft ambient halo behind the orb, ramps in with the glow */}
        <circle ref={haloRef} cx="100" cy="100" r="92" fill={EMBER} opacity={0} filter="url(#esth-orb-blur)" />

        {/* inner glow core — blurred so it reads as emitted light, not a shape */}
        <circle ref={glowRef} cx="100" cy="100" r="44" fill={EMBER} opacity={0} filter="url(#esth-orb-blur)" style={{ mixBlendMode: 'screen' }} />

        {/* the orb surface — turbulence-displaced, smoothing to a plain circle as t ramps */}
        <circle cx="100" cy="100" r="70" fill="url(#esth-orb-fill)" filter="url(#esth-orb-displace)" />

        <circle cx="100" cy="100" r="70" fill="none" stroke={`${TAUPE}55`} strokeWidth="1" />
      </svg>

      {!reducedMotion && <RisingSparkles active={inView} />}
    </div>
  )
}

/** A few warm motes drifting up past the orb — ambient baseline liveliness,
 * time-cycled like the orb itself, independent DOM layer above the SVG. */
function RisingSparkles({ active }: { active: boolean }) {
  const motes = [
    { left: '30%', delay: 0.3 },
    { left: '68%', delay: 1.6 },
    { left: '48%', delay: 3.0 },
    { left: '58%', delay: 4.4 },
  ]
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {motes.map((m, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ left: m.left, width: 4, height: 4, background: EMBER }}
          initial={{ bottom: '18%', opacity: 0 }}
          animate={active ? { bottom: ['18%', '82%'], opacity: [0, 0.85, 0] } : { opacity: 0 }}
          transition={{ duration: CYCLE_DURATION * 0.55, delay: m.delay, repeat: Infinity, repeatDelay: CYCLE_DURATION * 0.45 + CYCLE_REPEAT_DELAY, ease: 'easeInOut' }}
        />
      ))}
    </div>
  )
}

// ─── Hero copy (rendered as the copy half of SplitScreen) ───────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CHAMPAGNE }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${CORAL}66`, background: `${CORAL}1a`, color: CHAMPAGNE }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CHAMPAGNE}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CORAL }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CHAMPAGNE}40`, color: CHAMPAGNE }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

function EstheticianDynamicHero({ data }: { data: PageData }) {
  return (
    <SplitScreen
      palette={palette}
      visual={
        <div className="relative w-full h-full flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(ellipse at 50% 50%, ${CORAL}22, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHAMPAGNE}18, transparent 60%), ${TAUPE}` }}
          />
          <div className="relative p-8">
            <RadianceOrbSVG />
          </div>
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: TAUPE, color: CHAMPAGNE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${TAUPE}cc`, borderColor: `${CHAMPAGNE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CHAMPAGNE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CORAL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen, SVG turbulence-displaced orb */}
      <EstheticianDynamicHero data={data} />

      {/* Trust strip — TR2 BadgeRow */}
      <TrustBadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={palette}
        title="Our Treatments"
        subtitle={`Personalized skincare for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Your Treatment Journey" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Skincare Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Reveal Your Radiance."
        subline={`Licensed estheticians, customized treatment plans, and medical-grade product lines — serving ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CHAMPAGNE}66`, borderTop: `1px solid ${CHAMPAGNE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
