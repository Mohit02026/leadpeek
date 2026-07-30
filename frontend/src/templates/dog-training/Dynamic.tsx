import { useEffect, useMemo, useRef } from 'react'
import { Phone, GraduationCap, Heart, Users, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — pure SVG geometry driven by requestAnimationFrame + direct
// DOM attribute mutation, a genuinely different rendering technique from
// Cinematic's WebGL scene, executing the same "winding course + gates +
// comet trail" concept rather than a dialed-down copy of the canvas.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#14181D'
const CHARCOAL_DEEP = '#0A0D11'
const CYAN = '#4FD1E8'
const GOLD = '#E8C468'
const TEXT = '#EEF2F4'
const TEXT_MUTED = 'rgba(238,242,244,0.7)'

const palette: SectionPalette = {
  accent: CYAN,
  accent2: GOLD,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Professional Trainers', icon: GraduationCap },
  { label: 'Positive-Reinforcement Methods', icon: Heart },
  { label: 'Group & Private Sessions Available', icon: Users },
]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Course" (SVG technique) — same concept as Cinematic: a comet
// travels a winding path through a series of glowing ring gates, wobbly and
// imprecise early in its run, settling smooth and precise as it advances.
// Told with a genuinely different technique — an SVG `<path>` sampled via
// `getPointAtLength`, looping continuously (not scroll-linked), rather than
// a WebGL scene scrubbed by scroll. Ring gates lock gold purely by comparing
// the run's own current fraction against each gate's own fixed fraction
// along the path — never a hardcoded, path-independent threshold.
//
// Re-derivation note (per project rule on porting math between a Y-up 3D
// file and a Y-down SVG file): the Cinematic file's perpendicular-jitter
// math is NOT copied as-is. Here the path tangent is sampled directly from
// two nearby `getPointAtLength` calls in SVG's own down-positive screen
// space, and the normal is the tangent rotated 90 degrees in that same
// screen space (`nx,ny = -ty,tx`) — derived fresh for 2D, not assumed from
// the 3D normal/binormal pair. ──────────────────────────────────────────────

const VIEW_W = 640
const VIEW_H = 420
const COURSE_PATH_D =
  'M 55,355 C 130,355 165,225 245,205 C 325,185 300,85 385,75 C 460,66 470,175 540,195 C 590,210 605,140 565,95'

interface GateCfg {
  id: number
  /** Fixed position-along-path, 0..1 — compared each frame against the
   * run's own current fraction to decide lock-in, never a hardcoded time. */
  t: number
  rx: number
  ry: number
  rollDeg: number
}

// Unevenly spaced, individually sized and rotated — never uniform.
const GATE_CONFIGS: GateCfg[] = [
  { id: 0, t: 0.08, rx: 34, ry: 14, rollDeg: 8 },
  { id: 1, t: 0.24, rx: 26, ry: 11, rollDeg: -14 },
  { id: 2, t: 0.39, rx: 40, ry: 17, rollDeg: 18 },
  { id: 3, t: 0.56, rx: 29, ry: 12, rollDeg: -9 },
  { id: 4, t: 0.73, rx: 36, ry: 15, rollDeg: 12 },
  { id: 5, t: 0.92, rx: 30, ry: 13, rollDeg: -16 },
]

const TRAIL_HISTORY = 14
const JITTER_MAX = 26
const JITTER_MIN = 1
const LOOP_SECONDS = 7
const LOCK_HYSTERESIS = 0.025
const PULSE_DURATION = 0.8

function lockColor(amount: number) {
  const r = Math.round(0x4f + (0xe8 - 0x4f) * amount)
  const g = Math.round(0xd1 + (0xc4 - 0xd1) * amount)
  const b = Math.round(0xe8 + (0x68 - 0xe8) * amount)
  return `rgb(${r},${g},${b})`
}

function CourseIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const pathRef = useRef<SVGPathElement>(null)
  const headRef = useRef<SVGCircleElement>(null)
  const particleRefs = useRef<(SVGCircleElement | null)[]>([])
  const gateRefs = useRef<(SVGEllipseElement | null)[]>([])
  const pulseRefs = useRef<(SVGCircleElement | null)[]>([])
  const totalLenRef = useRef(0)
  const lockAmounts = useRef<number[]>(GATE_CONFIGS.map(() => 0))
  const locked = useRef<boolean[]>(GATE_CONFIGS.map(() => false))
  const pulseStart = useRef<(number | null)[]>(GATE_CONFIGS.map(() => null))
  const history = useRef<{ x: number; y: number }[]>(Array.from({ length: TRAIL_HISTORY }, () => ({ x: 0, y: 0 })))
  const seedA = useMemo(() => Math.random() * Math.PI * 2, [])
  const seedB = useMemo(() => Math.random() * Math.PI * 2, [])
  const startRef = useRef<number | null>(null)

  useEffect(() => {
    const pathEl = pathRef.current
    if (!pathEl) return
    const totalLen = pathEl.getTotalLength()
    totalLenRef.current = totalLen

    // Place each gate once at its own fixed position-along-path, oriented to
    // the local tangent plus its own roll offset.
    GATE_CONFIGS.forEach((cfg, i) => {
      const len = cfg.t * totalLen
      const p0 = pathEl.getPointAtLength(Math.max(0, len - 1))
      const p1 = pathEl.getPointAtLength(Math.min(totalLen, len + 1))
      const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x) * (180 / Math.PI)
      const p = pathEl.getPointAtLength(len)
      const gate = gateRefs.current[i]
      const pulse = pulseRefs.current[i]
      if (gate) gate.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${angle + cfg.rollDeg})`)
      if (pulse) pulse.setAttribute('transform', `translate(${p.x} ${p.y})`)
    })

    if (reducedMotion) {
      // Static completed state: full course drawn, comet resting at the
      // finish, every gate already locked gold — no rAF loop.
      pathEl.setAttribute('stroke-dasharray', `${totalLen} ${totalLen}`)
      pathEl.setAttribute('stroke-dashoffset', '0')
      const end = pathEl.getPointAtLength(totalLen)
      const head = headRef.current
      if (head) {
        head.setAttribute('cx', String(end.x))
        head.setAttribute('cy', String(end.y))
      }
      GATE_CONFIGS.forEach((_, i) => {
        const gate = gateRefs.current[i]
        if (gate) {
          gate.setAttribute('stroke', GOLD)
          gate.setAttribute('opacity', '0.9')
        }
      })
      return
    }

    let raf = 0
    const tick = (now: number) => {
      if (startRef.current == null) startRef.current = now
      const elapsedSec = (now - startRef.current) / 1000
      const loopT = (elapsedSec % LOOP_SECONDS) / LOOP_SECONDS
      const eased = easeInOutCubic(loopT)
      const len = eased * totalLen

      pathEl.setAttribute('stroke-dasharray', `${totalLen} ${totalLen}`)
      pathEl.setAttribute('stroke-dashoffset', String(totalLen - len))

      const p0 = pathEl.getPointAtLength(Math.max(0, len - 1))
      const p1 = pathEl.getPointAtLength(Math.min(totalLen, len + 1))
      let tx = p1.x - p0.x
      let ty = p1.y - p0.y
      const tlen = Math.hypot(tx, ty) || 1
      tx /= tlen
      ty /= tlen
      // Perpendicular to the 2D tangent, in SVG's own down-positive space —
      // a fresh 90-degree rotation, not a reused 3D normal/binormal.
      const nx = -ty
      const ny = tx

      const point = pathEl.getPointAtLength(len)
      // Wobble amplitude lerps from large (imprecise) down to near-zero
      // (precise) as the run's own progress along the path advances.
      const amp = eased * JITTER_MIN + (1 - eased) * JITTER_MAX
      const wobble = Math.sin(elapsedSec * 7.4 + seedA) * amp
      const drift = Math.cos(elapsedSec * 5.2 + seedB) * amp * 0.5
      const hx = point.x + nx * wobble + tx * drift
      const hy = point.y + ny * wobble + ty * drift

      const head = headRef.current
      if (head) {
        head.setAttribute('cx', String(hx))
        head.setAttribute('cy', String(hy))
      }

      const hist = history.current
      for (let i = hist.length - 1; i > 0; i--) hist[i] = hist[i - 1]
      hist[0] = { x: hx, y: hy }
      for (let i = 0; i < particleRefs.current.length; i++) {
        const el = particleRefs.current[i]
        if (!el) continue
        const p = hist[i]
        el.setAttribute('cx', String(p.x))
        el.setAttribute('cy', String(p.y))
        const age = i / (TRAIL_HISTORY - 1)
        el.setAttribute('r', String(5 * (1 - age) + 0.6))
        el.setAttribute('opacity', String(Math.max(0, (0.75 - age * 0.75) * (1 - eased * 0.5))))
      }

      GATE_CONFIGS.forEach((cfg, i) => {
        const gate = gateRefs.current[i]
        const pulse = pulseRefs.current[i]
        if (loopT >= cfg.t) locked.current[i] = true
        else if (loopT < cfg.t - LOCK_HYSTERESIS * 3) locked.current[i] = false
        const target = locked.current[i] ? 1 : 0
        lockAmounts.current[i] += (target - lockAmounts.current[i]) * 0.12
        const amount = lockAmounts.current[i]
        if (gate) {
          gate.setAttribute('stroke', lockColor(amount))
          gate.setAttribute('opacity', String(0.55 + amount * 0.35))
        }

        if (locked.current[i] && pulseStart.current[i] == null) pulseStart.current[i] = elapsedSec
        else if (!locked.current[i]) pulseStart.current[i] = null

        if (pulse) {
          const start = pulseStart.current[i]
          if (start != null) {
            const age2 = elapsedSec - start
            const pt = Math.min(age2 / PULSE_DURATION, 1)
            pulse.setAttribute('r', String(6 + pt * 30))
            pulse.setAttribute('opacity', String(pt < 1 ? (1 - pt) * 0.7 : 0))
          } else {
            pulse.setAttribute('opacity', '0')
          }
        }
      })

      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reducedMotion, seedA, seedB])

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="Animated winding training course with glowing gates">
      <defs>
        <filter id="dogCourseGlow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* faint full-length reference track */}
      <path d={COURSE_PATH_D} stroke={CYAN} strokeOpacity={0.14} strokeWidth={3} fill="none" />

      {/* bright already-traveled portion, revealed via stroke-dashoffset */}
      <path ref={pathRef} d={COURSE_PATH_D} stroke={CYAN} strokeWidth={4} fill="none" strokeLinecap="round" filter="url(#dogCourseGlow)" />

      {/* radiating lock-in pulses, rendered behind the gates */}
      {GATE_CONFIGS.map((cfg, i) => (
        <circle key={`pulse-${cfg.id}`} ref={(el) => { pulseRefs.current[i] = el }} r={0} fill="none" stroke={GOLD} strokeWidth={2} opacity={0} />
      ))}

      {/* ring gates — individually sized and rotated */}
      {GATE_CONFIGS.map((cfg, i) => (
        <ellipse
          key={cfg.id}
          ref={(el) => { gateRefs.current[i] = el }}
          rx={cfg.rx}
          ry={cfg.ry}
          fill="none"
          stroke={CYAN}
          strokeWidth={4}
          opacity={0.55}
          filter="url(#dogCourseGlow)"
        />
      ))}

      {/* trailing sparkle particles */}
      {Array.from({ length: TRAIL_HISTORY }).map((_, i) => (
        <circle key={i} ref={(el) => { particleRefs.current[i] = el }} r={0} fill={CYAN} opacity={0} />
      ))}

      {/* comet head */}
      <circle ref={headRef} r={7} fill={CYAN} filter="url(#dogCourseGlow)" />
    </svg>
  )
}

function DynamicVisual({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div
      className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6"
      style={{ background: `radial-gradient(ellipse at 50% 45%, ${CYAN}1a, transparent 62%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)` }}
    >
      <div className="w-full max-w-xl">
        <CourseIllustration reducedMotion={reducedMotion} />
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
        style={{ borderColor: `${GOLD}55`, background: 'rgba(10,13,17,0.55)', color: GOLD }}
      >
        <Award size={13} />
        Certified Positive-Reinforcement Trainers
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
          style={{ fontFamily: SANS, background: CYAN }}
          className="inline-flex items-center justify-center gap-2 text-[#14181D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(238,242,244,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><GraduationCap size={13} color={GOLD} /> Certified Trainers</span>
        <span className="inline-flex items-center gap-1.5"><Heart size={13} color={GOLD} /> Positive Reinforcement</span>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = usePrefersReducedMotion()

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CYAN, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. A looping SVG comet run through the same
          winding-course-with-gates concept as Cinematic, told via
          getPointAtLength sampling rather than WebGL — wobbly early,
          precise late, each gate locking gold as the run reaches it. */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<DynamicVisual reducedMotion={reducedMotion} />} />

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="Training Programs"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="Your Dog's Training Journey" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Owners Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Give Your Dog the Foundation They Deserve"
        subline={`Certified, positive-reinforcement training for ${data.city}, ${data.state} — group and private sessions available.`}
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
