import { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Phone, ShieldCheck, Clock, HeartPulse, Activity, ClipboardCheck, Sparkles, BadgeCheck, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import BentoGrid from '../shared/sections/services/BentoGrid'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell/StudioEnvironment imports here —
// this tier is pure SVG + Framer Motion, a genuinely different rendering
// technique from Cinematic's WebGL scene, not a dialed-down copy of it.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#131B24'
const NAVY_DEEP = '#0B1017'
const AMBER = '#E8A94A'
const MINT = '#C9E8D8'
const TEXT = '#EDEFF1'
const TEXT_MUTED = 'rgba(237,239,241,0.72)'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: MINT,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Veterinarians', icon: ShieldCheck },
  { label: 'Emergency & Urgent Care Available', icon: Clock },
  { label: 'Wellness & Preventive Care Plans', icon: CalendarClock },
]

const serviceIcons = [HeartPulse, ShieldCheck, Activity, ClipboardCheck, Sparkles, BadgeCheck]

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1)
  return t * t * (3 - 2 * t)
}

function bump(u: number, halfWidth: number, power = 2) {
  const x = Math.min(Math.max(1 - Math.pow(u / halfWidth, 2), 0), 1)
  return Math.pow(x, power)
}

// ─── "The Steady Pulse" — same concept as Cinematic (jagged distress settles
// into a calm, textbook heartbeat, then a paw-print stamp seals the payoff)
// told with a genuinely different, zero-WebGL technique: a single flat SVG
// `<path>` whose `d` string is animated by Framer Motion between two
// point-for-point-compatible coordinate lists (same point count, same "M/L"
// command structure — only the coordinates differ — which is what lets the
// browser interpolate the path smoothly), looping continuously (erratic hold
// -> settle calm -> hold calm -> back to erratic), not scroll-linked.
//
// IMPORTANT re-derivation note (per project rule on porting 3D<->SVG math):
// this is NOT the Cinematic file's Y-up Three.js math copy-pasted. SVG's
// y-axis increases DOWNWARD. An "offset" below is a unitless positive-up
// value (mirroring the 3D file's convention in spirit only); it is converted
// to a screen y-coordinate via `baselineY - offset * amplitude` — SUBTRACTING
// because moving up on screen means a SMALLER y in SVG space. The paw-print
// stamp's toe lobes are likewise placed at NEGATIVE dy ("above" the pad),
// re-derived fresh for this coordinate system rather than assumed. ─────────

const N = 90
const X_MIN = 20
const X_MAX = 620
const BASELINE_Y = 165
const EDGE_FADE = 0.08
const AMP_ERRATIC = 68
const AMP_CALM = 74

const BEAT_COUNT = 3
const BEAT_SPAN: [number, number] = [0.14, 0.86]

function buildWavePaths() {
  const xs = Array.from({ length: N }, (_, i) => X_MIN + (X_MAX - X_MIN) * (i / (N - 1)))
  const phase1 = Math.random() * Math.PI * 2
  const phase2 = Math.random() * Math.PI * 2
  const jitter = Array.from({ length: N }, () => Math.random() - 0.5)

  const beatWidth = (BEAT_SPAN[1] - BEAT_SPAN[0]) / BEAT_COUNT
  const beatCenters = Array.from({ length: BEAT_COUNT }, (_, i) => BEAT_SPAN[0] + (BEAT_SPAN[1] - BEAT_SPAN[0]) * ((i + 0.5) / BEAT_COUNT))

  let erraticD = ''
  let calmD = ''

  for (let i = 0; i < N; i++) {
    const t = i / (N - 1)
    const env = smoothstep(0, EDGE_FADE, t) * smoothstep(0, EDGE_FADE, 1 - t)

    const erraticOffset = (Math.sin(t * 54 + phase1) * 0.5 + Math.sin(t * 121 + phase2) * 0.32 + jitter[i] * 0.55) * 0.62 * env
    let calmOffset = 0
    for (const bc of beatCenters) {
      const u = (t - bc) / beatWidth
      calmOffset += bump(u + 0.28, 0.09, 2) * 0.16 // P wave
      calmOffset += bump(u, 0.045, 1) * 0.95 // R spike
      calmOffset -= bump(u - 0.07, 0.05, 2) * 0.4 // S dip
      calmOffset += bump(u - 0.24, 0.13, 2) * 0.26 // T wave
    }

    const x = xs[i]
    // Subtract because a positive "offset above baseline" must decrease y in SVG's down-positive space.
    const yErratic = BASELINE_Y - erraticOffset * AMP_ERRATIC
    const yCalm = BASELINE_Y - calmOffset * AMP_CALM
    const cmd = i === 0 ? 'M' : 'L'
    erraticD += `${cmd} ${x.toFixed(2)},${yErratic.toFixed(2)} `
    calmD += `${cmd} ${x.toFixed(2)},${yCalm.toFixed(2)} `
  }

  return { erraticD: erraticD.trim(), calmD: calmD.trim() }
}

const LOOP_DURATION = 10
const WAVE_TIMES = [0, 0.28, 0.48, 0.78, 1]
const STAMP_TIMES = [0, 0.46, 0.52, 0.74, 0.82, 1]
const RING_TIMES = [0, 0.46, 0.5, 0.62, 0.64, 1]

// Paw-print stamp — a base pad ellipse plus four distinct, asymmetrically
// placed toe ellipses (never rotationally symmetric). No LatheGeometry
// analog here either — plain SVG primitives. Positioned below the wave
// baseline (+y, since SVG grows downward); toes sit at NEGATIVE dy ("above"
// the pad, i.e. a smaller y) — the up/down convention re-derived for this
// file, not copied from the 3D Cinematic version.
const STAMP_CX = 320
const STAMP_CY = 258
const TOE_OFFSETS_2D = [
  { dx: -24, dy: -30, rx: 12, ry: 15 },
  { dx: -8, dy: -36, rx: 13, ry: 16 },
  { dx: 10, dy: -34, rx: 12.5, ry: 15.5 },
  { dx: 27, dy: -26, rx: 11, ry: 14 },
]

function PulseWaveformIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const { erraticD, calmD } = useMemo(() => buildWavePaths(), [])

  const waveAnimate = reducedMotion
    ? undefined
    : { d: [erraticD, erraticD, calmD, calmD, erraticD], stroke: [AMBER, AMBER, MINT, MINT, AMBER], strokeWidth: [4, 4, 6, 6, 4] }
  const waveTransition = reducedMotion ? undefined : { duration: LOOP_DURATION, times: WAVE_TIMES, repeat: Infinity, ease: 'easeInOut' as const }

  const stampAnimate = reducedMotion ? undefined : { scale: [0, 0, 1, 1, 0, 0], opacity: [0, 0, 1, 1, 0, 0] }
  const stampTransition = reducedMotion ? undefined : { duration: LOOP_DURATION, times: STAMP_TIMES, repeat: Infinity, ease: 'easeInOut' as const }

  const ringAnimate = reducedMotion ? undefined : { scale: [0.4, 0.4, 0.4, 2.4, 2.4, 0.4], opacity: [0, 0, 0.7, 0, 0, 0] }
  const ringTransition = reducedMotion ? undefined : { duration: LOOP_DURATION, times: RING_TIMES, repeat: Infinity, ease: 'easeInOut' as const }

  return (
    <svg viewBox="0 0 640 320" className="w-full h-full">
      <defs>
        <filter id="vetPulseGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* faint baseline reference track */}
      <line x1={X_MIN} y1={BASELINE_Y} x2={X_MAX} y2={BASELINE_Y} stroke={TEXT} strokeOpacity={0.08} strokeWidth={1} />

      {/* glowing pulse trace — one path, morphed between erratic and calm coordinate lists */}
      <motion.path
        d={reducedMotion ? calmD : erraticD}
        animate={waveAnimate}
        transition={waveTransition}
        stroke={reducedMotion ? MINT : undefined}
        strokeWidth={reducedMotion ? 6 : undefined}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#vetPulseGlow)"
      />

      {/* paw-print stamp + radiating impact ring, appearing once the trace settles calm */}
      <motion.g
        initial={reducedMotion ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
        animate={stampAnimate}
        transition={stampTransition}
        style={{ transformOrigin: `${STAMP_CX}px ${STAMP_CY}px` }}
      >
        <ellipse cx={STAMP_CX} cy={STAMP_CY} rx={30} ry={22} fill={MINT} opacity={0.92} />
        {TOE_OFFSETS_2D.map((o, i) => (
          <ellipse key={i} cx={STAMP_CX + o.dx} cy={STAMP_CY + o.dy} rx={o.rx} ry={o.ry} fill={MINT} opacity={0.92} />
        ))}
      </motion.g>
      <motion.circle
        cx={STAMP_CX}
        cy={STAMP_CY}
        r={40}
        fill="none"
        stroke={MINT}
        strokeWidth={3}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={ringAnimate}
        transition={ringTransition}
        style={{ transformOrigin: `${STAMP_CX}px ${STAMP_CY}px` }}
      />
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = Boolean(useReducedMotion())
  return (
    <div
      className="relative overflow-hidden w-full h-full min-h-[60vh] flex items-center justify-center"
      style={{ background: `radial-gradient(ellipse at 50% 45%, ${AMBER}1a, transparent 62%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    >
      <div className="w-full h-full max-w-3xl">
        <PulseWaveformIllustration reducedMotion={reducedMotion} />
      </div>
    </div>
  )
}

// ─── Hero copy — centered on top of the full-bleed illustration ────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${AMBER}55`, background: 'rgba(11,16,23,0.55)', color: AMBER }}
      >
        <ShieldCheck size={13} />
        Licensed Veterinary Care Team
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#131B24] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(237,239,241,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={MINT} /> Licensed Veterinarians</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={13} color={MINT} /> Emergency &amp; Urgent Care</span>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H1 FullBleedCentered. A horizontal glowing pulse waveform needs
          the full canvas width to read as one continuous line rather than
          being cropped awkwardly in a half-screen split composition, so the
          full-bleed H1 is a deliberate, justified exception here (same
          justification pattern as HVAC, Landscaper, Physical Therapist). One
          continuously-looping SVG path morph (erratic -> calm -> hold ->
          erratic), not a scroll-linked scrub — a genuinely different
          technique from Cinematic's scroll-scrubbed WebGL scene. */}
      <FullBleedCentered minHeight="85vh" copy={<HeroCopy data={data} />} visual={<DynamicHeroVisual />} />

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Complete Veterinary Care"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Your Visit, Step by Step" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Pet Owners Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Same-Day Appointments Available."
        subline={`Compassionate, licensed veterinary care for ${data.city}, ${data.state} — emergency and wellness visits welcome.`}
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
