import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, Gavel, Landmark, Award, ShieldCheck, Star, BookOpenCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#161311'
const BRASS = '#A8834A'
const BRASS_SOFT = '#C9A66B'
const BURGUNDY = '#7A2E2E' // used sparingly — pre-heal crack glow only
const IVORY = '#EDE8DE'

const palette: SectionPalette = {
  accent: BRASS,
  accent2: BRASS_SOFT,
  text: IVORY,
  textMuted: `${IVORY}b3`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'State Bar Certified', icon: Landmark },
  { label: '15+ Years of Practice', icon: Award },
  { label: 'Free Case Consultation', icon: Gavel },
  { label: '500+ Cases Resolved', icon: ShieldCheck },
  { label: '5-Star Client Reviews', icon: Star },
]

const serviceIcons = [Gavel, ShieldCheck, Landmark, Award, BookOpenCheck]

// ─── "The Resolution" — flat SVG re-execution, zero WebGL ────────────────────
// Same story as Cinematic (gavel strikes cracked marble, cracks heal) told
// with a genuinely different technique: a looping SVG/Framer Motion cycle
// (not scroll-linked) instead of a scroll-scrubbed WebGL scene. The crack
// network is a hand-authored irregular, branching set of SVG paths — varying
// length/width/angle, never a repeated uniform pattern — grouped so they all
// scale toward the strike point together as they "heal," mirroring the same
// epicenter-retraction trick used in the 3D version.

const STRIKE_X = 230
const STRIKE_Y = 196

const TIMES = [0, 0.06, 0.4, 0.42, 0.9, 1]
const SHARED_TRANSITION = { duration: 6.5, repeat: Infinity, repeatDelay: 1.1, times: TIMES, ease: 'easeInOut' as const }

const crackPaths: Array<{ d: string; width: number }> = [
  { d: 'M230,196 L205,171 L215,136 L195,101', width: 3 },
  { d: 'M230,196 L262,166 L252,126 L278,96', width: 3.5 },
  { d: 'M230,196 L195,211 L150,221 L108,240', width: 4 },
  { d: 'M230,196 L272,216 L318,226 L362,210', width: 3 },
  { d: 'M230,196 L237,231 L222,266 L248,296', width: 2.5 },
  { d: 'M230,196 L188,190 L150,196', width: 2 },
  { d: 'M215,136 L185,120', width: 1.5 },
  { d: 'M262,166 L293,151', width: 1.5 },
  { d: 'M195,211 L172,187', width: 1.5 },
  { d: 'M272,216 L302,240', width: 1.5 },
]

function ResolutionIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion
  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A gavel strikes a cracked marble surface and the cracks heal">
      <defs>
        <linearGradient id="lawyer-marble" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D8D2C4" />
          <stop offset="100%" stopColor="#B7AF9E" />
        </linearGradient>
        <linearGradient id="lawyer-gloss" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* marble slab */}
      <rect x={40} y={210} width={380} height={70} rx={10} fill="url(#lawyer-marble)" stroke="#8f8676" strokeWidth={1.5} />
      {/* static decorative veins */}
      <path d="M70,225 Q160,245 230,232 T400,255" stroke="#9a9080" strokeWidth={1} fill="none" opacity={0.5} />
      <path d="M90,268 Q200,255 300,270 T410,262" stroke="#9a9080" strokeWidth={1} fill="none" opacity={0.4} />

      {/* sound block */}
      <ellipse cx={STRIKE_X} cy={210} rx={44} ry={12} fill="#2b1f16" />
      <ellipse cx={STRIKE_X} cy={205} rx={44} ry={10} fill={BRASS} opacity={0.9} />

      {/* healed gloss sheen, fades in once cracks close */}
      <motion.rect
        x={40} y={210} width={380} height={70} rx={10}
        fill="url(#lawyer-gloss)"
        initial={{ opacity: 0 }}
        animate={shouldAnimate ? { opacity: [0, 0, 0, 0, 1, 1] } : { opacity: reducedMotion ? 1 : 0 }}
        transition={shouldAnimate ? SHARED_TRANSITION : undefined}
      />

      {/* crack network — all paths share one strike-point transform-origin so
          the whole network visually retracts/heals into the impact point */}
      <motion.g
        style={{ transformOrigin: `${STRIKE_X}px ${STRIKE_Y}px` }}
        initial={{ scale: 1 }}
        animate={shouldAnimate ? { scale: [1, 1, 1, 1, 0.02, 0.02] } : { scale: reducedMotion ? 0.02 : 1 }}
        transition={shouldAnimate ? SHARED_TRANSITION : undefined}
      >
        {crackPaths.map((c, i) => (
          <path key={i} d={c.d} stroke={BURGUNDY} strokeWidth={c.width} strokeLinecap="round" fill="none"
            style={{ filter: `drop-shadow(0 0 3px ${BURGUNDY}aa)` }} />
        ))}
      </motion.g>

      {/* impact shockwave ring */}
      <motion.circle
        cx={STRIKE_X} cy={202} r={26} fill="none" stroke={BRASS} strokeWidth={3}
        initial={{ opacity: 0, scale: 0.3 }}
        animate={shouldAnimate ? { opacity: [0, 0, 0, 0.9, 0, 0], scale: [0.3, 0.3, 0.3, 1, 2.2, 2.2] } : { opacity: 0, scale: 0.3 }}
        transition={shouldAnimate ? SHARED_TRANSITION : undefined}
        style={{ transformOrigin: `${STRIKE_X}px 202px` }}
      />

      {/* gavel — rotates + descends onto the sound block, own pivot above */}
      <motion.g
        style={{ transformOrigin: `${STRIKE_X}px 60px` }}
        initial={{ rotate: -16, y: -64 }}
        animate={shouldAnimate ? { rotate: [-16, -16, 0, 0, 0, 0], y: [-64, -64, 0, 0, 0, 0] } : { rotate: 0, y: 0 }}
        transition={shouldAnimate ? SHARED_TRANSITION : undefined}
      >
        {/* handle */}
        <rect x={STRIKE_X - 6} y={40} width={12} height={90} rx={5} fill="#4a3420" />
        <circle cx={STRIKE_X} cy={40} r={9} fill="#4a3420" />
        <rect x={STRIKE_X - 9} y={126} width={18} height={8} rx={3} fill={BRASS} />
        {/* head (horizontal barrel) */}
        <rect x={STRIKE_X - 46} y={134} width={92} height={52} rx={12} fill="#3b2a1a" />
        <rect x={STRIKE_X - 46} y={134} width={12} height={52} rx={5} fill={BRASS} />
        <rect x={STRIKE_X + 34} y={134} width={12} height={52} rx={5} fill={BRASS} />
      </motion.g>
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${BURGUNDY}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${BRASS}22, transparent 60%), ${CHARCOAL}` }}
    >
      <div className="w-full max-w-lg">
        <ResolutionIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: IVORY }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BRASS}66`, background: `${BRASS}1a`, color: BRASS_SOFT }}
      >
        <Gavel size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${IVORY}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BRASS }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${IVORY}40`, color: IVORY }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Practice Areas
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
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BRASS }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — looping SVG gavel-strike / crack-healing illustration, asymmetric-anchored composition */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S3 BentoGrid */}
      <Reveal>
        <BentoGrid
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Areas of Practice"
          subtitle={`Legal representation for ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B4 BadgeRow */}
      <Reveal>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why Clients Choose ${data.business_name}`} />
      </Reveal>

      {/* Process — P1 VerticalNumbered */}
      <Reveal>
        <VerticalNumbered items={data.process_steps} palette={palette} title="How We Resolve Your Case" />
      </Reveal>

      {/* Testimonials — T3 MarqueeTicker */}
      <Reveal>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />
      </Reveal>

      {/* FAQ — F3 TwoColumnSplit */}
      <Reveal>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* Trust — TR2 BadgeRow (standalone) */}
      <Reveal>
        <TrustBadgeRow badges={trustBadges} palette={palette} id="trust" />
      </Reveal>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Every Case Deserves Resolution."
        subline={`Free consultation for ${data.city}, ${data.state} — no obligation, no pressure.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${IVORY}66`, borderTop: `1px solid ${IVORY}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
