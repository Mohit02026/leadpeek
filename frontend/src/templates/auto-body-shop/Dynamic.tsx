import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, Car, Wrench, Hammer, ShieldCheck, Sparkles, ClipboardCheck, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#16181D'
const RED = '#B91C1C'
const CHROME = '#E5E7EB'

const palette: SectionPalette = {
  accent: RED,
  accent2: CHROME,
  text: CHROME,
  textMuted: `${CHROME}b3`,
  surface: `${CHROME}08`,
  surfaceBorder: `${CHROME}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Insurance Approved', icon: ShieldCheck },
  { label: 'Free Estimates', icon: ClipboardCheck },
  { label: 'Lifetime Warranty', icon: Award },
]

const serviceIcons = [Car, Hammer, Wrench, ShieldCheck, Sparkles]

// ─── "The Restoration" — flat SVG re-execution, zero WebGL ──────────────────
// Same story as Cinematic (an irregular dent pops back to shape, dull paint
// glosses over) told with a genuinely different technique: a looping,
// hand-authored SVG path morph (not a scroll-scrubbed vertex displacement).
// The dent is one closed path built from 8 control points at varying radii
// (never a uniform circle) that morphs to a near-flat variant built from the
// SAME point structure, so the interpolation itself reads as the surface
// pulling back into shape — a different mechanism than Cinematic's per-vertex
// geometry lerp, not a dialed-down copy of it. No roller/brush/paint-tool
// prop anywhere, consistent with the Cinematic tier.

const PANEL_X = 40
const PANEL_Y = 40
const PANEL_W = 380
const PANEL_H = 240
const BLOB_CX = 248
const BLOB_CY = 148

/** Builds a smooth closed blob path through evenly-spaced angles at the given
 * per-point radii. Two radii arrays with the SAME length/order produce paths
 * with identical command structure, so animating between their `d` strings
 * reads as a true shape morph rather than a crossfade. */
function buildBlobPath(cx: number, cy: number, radii: number[]): string {
  const n = radii.length
  const pts = radii.map((r, i) => {
    const angle = (i / n) * Math.PI * 2
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const
  })
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} `
  for (let i = 0; i < n; i++) {
    const p0 = pts[i]
    const p1 = pts[(i + 1) % n]
    const midX = (p0[0] + p1[0]) / 2
    const midY = (p0[1] + p1[1]) / 2
    d += `Q ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)} `
  }
  return `${d}Z`
}

// Irregular, organic dent — asymmetric radii, deliberately not a uniform circle.
const DENT_RADII = [58, 34, 50, 70, 40, 64, 36, 54]
// Same 8-point structure, collapsed near-flat — the panel corrected back to shape.
const HEALED_RADII = [4, 4, 4, 4, 4, 4, 4, 4]

const DENT_PATH = buildBlobPath(BLOB_CX, BLOB_CY, DENT_RADII)
const HEALED_PATH = buildBlobPath(BLOB_CX, BLOB_CY, HEALED_RADII)

const TIMES = [0, 0.06, 0.4, 0.42, 0.9, 1]
const SHARED_TRANSITION = { duration: 6.5, repeat: Infinity, repeatDelay: 1.1, times: TIMES, ease: 'easeInOut' as const }

const SWEEP_X_START = PANEL_X - 30
const SWEEP_X_END = PANEL_X + PANEL_W + 30

function RestorationIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A dented car body panel pops back into shape as its scuffed paint turns glossy">
      <defs>
        <linearGradient id="bodyshop-dull" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8a5a56" />
          <stop offset="100%" stopColor="#5c3230" />
        </linearGradient>
        <linearGradient id="bodyshop-gloss" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E23B3B" />
          <stop offset="55%" stopColor={RED} />
          <stop offset="100%" stopColor="#7f1414" />
        </linearGradient>
        <linearGradient id="bodyshop-sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={CHROME} stopOpacity="0" />
          <stop offset="50%" stopColor={CHROME} stopOpacity="0.85" />
          <stop offset="100%" stopColor={CHROME} stopOpacity="0" />
        </linearGradient>
        <clipPath id="bodyshop-panel-clip">
          <rect x={PANEL_X} y={PANEL_Y} width={PANEL_W} height={PANEL_H} rx={18} />
        </clipPath>
      </defs>

      {/* panel base — dull scuffed gradient always underneath */}
      <rect x={PANEL_X} y={PANEL_Y} width={PANEL_W} height={PANEL_H} rx={18} fill="url(#bodyshop-dull)" stroke="#3a2422" strokeWidth={1.5} />

      {/* dent shadow — the irregular blob, morphing from dented to healed */}
      <g clipPath="url(#bodyshop-panel-clip)">
        <motion.path
          d={DENT_PATH}
          fill="#1c0f0e"
          opacity={0.55}
          initial={{ d: DENT_PATH }}
          animate={shouldAnimate ? { d: [DENT_PATH, DENT_PATH, DENT_PATH, DENT_PATH, HEALED_PATH, HEALED_PATH] } : { d: reducedMotion ? HEALED_PATH : DENT_PATH }}
          transition={shouldAnimate ? SHARED_TRANSITION : undefined}
        />
        <motion.path
          d={DENT_PATH}
          fill="none"
          stroke="#0e0605"
          strokeWidth={2}
          opacity={0.4}
          initial={{ d: DENT_PATH }}
          animate={shouldAnimate ? { d: [DENT_PATH, DENT_PATH, DENT_PATH, DENT_PATH, HEALED_PATH, HEALED_PATH] } : { d: reducedMotion ? HEALED_PATH : DENT_PATH }}
          transition={shouldAnimate ? SHARED_TRANSITION : undefined}
        />
      </g>

      {/* glossy gradient crossfades in as the dent flattens */}
      <motion.rect
        x={PANEL_X} y={PANEL_Y} width={PANEL_W} height={PANEL_H} rx={18}
        fill="url(#bodyshop-gloss)"
        initial={{ opacity: 0 }}
        animate={shouldAnimate ? { opacity: [0, 0, 0, 0, 1, 1] } : { opacity: reducedMotion ? 1 : 0 }}
        transition={shouldAnimate ? SHARED_TRANSITION : undefined}
      />

      {/* static chrome trim strip, ordinary bodyline detail */}
      <rect x={PANEL_X + 16} y={PANEL_Y + PANEL_H - 34} width={PANEL_W - 32} height={7} rx={3.5} fill={CHROME} opacity={0.85} />

      {/* traveling specular sweep, gated to the glossing window */}
      <g clipPath="url(#bodyshop-panel-clip)">
        <motion.rect
          y={PANEL_Y - 10} width={70} height={PANEL_H + 20}
          fill="url(#bodyshop-sweep)"
          initial={{ x: SWEEP_X_START, opacity: 0 }}
          animate={
            shouldAnimate
              ? { x: [SWEEP_X_START, SWEEP_X_START, SWEEP_X_START, SWEEP_X_START, SWEEP_X_END, SWEEP_X_END], opacity: [0, 0, 0, 0.9, 0.9, 0] }
              : { x: SWEEP_X_END, opacity: 0 }
          }
          transition={shouldAnimate ? SHARED_TRANSITION : undefined}
          transform="skewX(-12)"
        />
      </g>
    </svg>
  )
}

function DynamicHeroVisual({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { once: true, amount: 0.3 })
  return (
    <div
      ref={containerRef}
      className="absolute inset-0 flex items-center justify-center px-6"
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${RED}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHROME}14, transparent 60%), ${CHARCOAL}` }}
    >
      <div className="w-full max-w-lg">
        <RestorationIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CHROME }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${RED}66`, background: `${RED}1a`, color: CHROME }}
      >
        <Wrench size={13} />
        {data.tagline}
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CHROME}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: RED }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CHROME}40`, color: CHROME }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

/** Section-level scroll reveal, kept as a thin wrapper around shared
 * components so this tier still gets its own scroll choreography without
 * touching the shared library's internals. */
function Reveal({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.2 })
  const reducedMotion = useReducedMotion() ?? false
  return (
    <motion.div
      ref={ref}
      initial={reducedMotion ? undefined : 'hidden'}
      animate={reducedMotion ? undefined : inView ? 'visible' : 'hidden'}
      variants={fadeUp}
    >
      {children}
    </motion.div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = useReducedMotion() ?? false

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: CHROME }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${CHROME}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: CHROME }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — looping SVG dent-pops-to-shape / dull-to-glossy illustration, asymmetric-anchored composition */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S5 HorizontalScroll */}
      <Reveal>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Collision & Bodywork Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B4 BadgeRow */}
      <Reveal>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </Reveal>

      {/* Process — P4 ConnectedCards */}
      <Reveal>
        <ConnectedCards items={data.process_steps} palette={palette} title="From Damage to Done" />
      </Reveal>

      {/* Testimonials — T4 SplitFeatured */}
      <Reveal>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Our Customers Say" />
      </Reveal>

      {/* FAQ — F3 TwoColumnSplit */}
      <Reveal>
        <TwoColumnSplit items={data.faq} palette={palette} title="Body Shop Questions" />
      </Reveal>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Restore It Like New."
        subline={`Free estimates for ${data.city}, ${data.state} — insurance-approved repairs, backed by our lifetime warranty.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CHROME}66`, borderTop: `1px solid ${CHROME}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
