import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, Home, Search, KeyRound, FileCheck, Handshake, BadgeCheck, MapPin, Calculator } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import Accordion from '../shared/sections/faq/Accordion'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const AMBER = '#B45309'
const GOLD = '#FCD34D'
const IVORY = '#F3EFE6'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: GOLD,
  text: IVORY,
  textMuted: `${IVORY}b3`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Realtor', icon: BadgeCheck },
  { label: 'Local Market Expert', icon: MapPin },
  { label: 'Free Home Valuation', icon: Calculator },
]

const serviceIcons = [Home, Search, KeyRound, FileCheck, Handshake]

// ─── "The Blueprint" — flat SVG re-execution, zero WebGL ────────────────────
// Same wireframe-to-solid materialization story as Cinematic, told with a
// genuinely different technique: a looping SVG/Framer Motion cycle (not
// scroll-linked) instead of a scroll-scrubbed WebGL scene. The house is drawn
// as a set of dashed blueprint outlines that morph into filled shapes
// (stroke-dasharray sweep + fill-opacity crossfade) rather than any 3D
// edges-to-solid technique — a genuinely different rendering approach for the
// same "becomes real" idea. Windows and landscaping are hand-placed with
// varied sizes/positions, never a uniform repeated row.

const TIMES = [0, 0.08, 0.32, 0.5, 0.7, 0.88, 1]
const SHARED_TRANSITION = { duration: 7, repeat: Infinity, repeatDelay: 1, times: TIMES, ease: 'easeInOut' as const }

function BlueprintIllustration({ reducedMotion, play }: { reducedMotion: boolean; play: boolean }) {
  const shouldAnimate = play && !reducedMotion

  // Walls + door solidify first, roof/chimney next, windows glow last,
  // landscaping grows in at the end — mirrors the Cinematic tier's staggered
  // threshold ranges, just expressed as keyframe arrays instead of a scroll
  // progress ref.
  const wallFill = shouldAnimate ? { fillOpacity: [0, 0, 0.95, 0.95, 0.95, 0.95, 0.95] } : { fillOpacity: reducedMotion ? 0.95 : 0 }
  const wallStroke = shouldAnimate ? { strokeOpacity: [1, 1, 0.25, 0.25, 0.25, 0.25, 0.25] } : { strokeOpacity: reducedMotion ? 0.25 : 1 }
  const roofFill = shouldAnimate ? { fillOpacity: [0, 0, 0, 0.95, 0.95, 0.95, 0.95] } : { fillOpacity: reducedMotion ? 0.95 : 0 }
  const roofStroke = shouldAnimate ? { strokeOpacity: [1, 1, 1, 0.25, 0.25, 0.25, 0.25] } : { strokeOpacity: reducedMotion ? 0.25 : 1 }
  const glowIn = shouldAnimate ? { opacity: [0, 0, 0, 0, 0, 1, 1] } : { opacity: reducedMotion ? 1 : 0 }
  const growIn = (scale: number) => shouldAnimate
    ? { scale: [0, 0, 0, 0, 0, scale, scale], opacity: [0, 0, 0, 0, 0, 1, 1] }
    : { scale: reducedMotion ? scale : 0, opacity: reducedMotion ? 1 : 0 }

  return (
    <svg viewBox="0 0 480 340" className="w-full h-full" role="img" aria-label="A wireframe house blueprint materializes into a fully-built home with landscaping">
      <defs>
        <linearGradient id="re-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={NAVY} />
          <stop offset="100%" stopColor="#131a2e" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={480} height={340} fill="url(#re-sky)" />

      {/* ground */}
      <motion.ellipse
        cx={240} cy={296} rx={190} ry={26}
        fill="#3f6b40"
        initial={{ opacity: 0, scale: 0.5 }}
        animate={shouldAnimate ? { opacity: [0, 0, 0, 0, 0.9, 0.9, 0.9], scale: [0.5, 0.5, 0.5, 0.5, 1, 1, 1] } : { opacity: reducedMotion ? 0.9 : 0, scale: reducedMotion ? 1 : 0.5 }}
        transition={shouldAnimate ? SHARED_TRANSITION : undefined}
        style={{ transformOrigin: '240px 296px' }}
      />
      <ellipse cx={240} cy={296} rx={190} ry={26} fill="none" stroke={GOLD} strokeOpacity={0.25} strokeDasharray="4 4" />

      {/* porch block */}
      <motion.rect x={70} y={210} width={90} height={80} fill="#C2895D" stroke={GOLD} strokeWidth={1.5}
        initial={{ fillOpacity: 0, strokeOpacity: 1 }} animate={{ ...wallFill, ...wallStroke }} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
      {/* porch lean-to roof */}
      <motion.polygon points="60,210 170,210 160,190 70,190" fill="#2b241f" stroke={GOLD} strokeWidth={1.5}
        initial={{ fillOpacity: 0, strokeOpacity: 1 }} animate={{ ...roofFill, ...roofStroke }} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
      {/* porch door */}
      <motion.rect x={95} y={250} width={30} height={40} fill="#3b2a1a" stroke={GOLD} strokeWidth={1}
        initial={{ fillOpacity: 0, strokeOpacity: 1 }} animate={{ ...wallFill, ...wallStroke }} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
      {/* porch window */}
      <rect x={138} y={225} width={22} height={26} fill="#1a2436" stroke={GOLD} strokeWidth={1} />
      <motion.rect x={138} y={225} width={22} height={26} fill={GOLD}
        initial={{ opacity: 0 }} animate={glowIn} transition={shouldAnimate ? SHARED_TRANSITION : undefined} style={{ mixBlendMode: 'screen' }} />

      {/* main house body */}
      <motion.rect x={170} y={160} width={220} height={130} fill="#C99464" stroke={GOLD} strokeWidth={1.5}
        initial={{ fillOpacity: 0, strokeOpacity: 1 }} animate={{ ...wallFill, ...wallStroke }} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
      {/* main gable roof */}
      <motion.polygon points="155,160 405,160 280,95" fill="#2b241f" stroke={GOLD} strokeWidth={1.5}
        initial={{ fillOpacity: 0, strokeOpacity: 1 }} animate={{ ...roofFill, ...roofStroke }} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
      {/* chimney */}
      <motion.rect x={335} y={100} width={16} height={55} fill="#7c3f2e" stroke={GOLD} strokeWidth={1}
        initial={{ fillOpacity: 0, strokeOpacity: 1 }}
        animate={shouldAnimate ? { fillOpacity: [0, 0, 0, 0, 0.95, 0.95, 0.95], strokeOpacity: [1, 1, 1, 1, 0.3, 0.3, 0.3] } : { fillOpacity: reducedMotion ? 0.95 : 0, strokeOpacity: reducedMotion ? 0.3 : 1 }}
        transition={shouldAnimate ? SHARED_TRANSITION : undefined}
      />

      {/* windows — irregular sizes, never a uniform row */}
      {[
        { x: 196, y: 195, w: 34, h: 40 },
        { x: 250, y: 200, w: 30, h: 36 },
        { x: 306, y: 192, w: 36, h: 42 },
      ].map((w, i) => (
        <g key={i}>
          <rect x={w.x} y={w.y} width={w.w} height={w.h} fill="#1a2436" stroke={GOLD} strokeWidth={1} />
          <line x1={w.x + w.w / 2} y1={w.y} x2={w.x + w.w / 2} y2={w.y + w.h} stroke={GOLD} strokeWidth={1} opacity={0.5} />
          <motion.rect x={w.x} y={w.y} width={w.w} height={w.h} fill={GOLD}
            initial={{ opacity: 0 }} animate={glowIn} transition={shouldAnimate ? SHARED_TRANSITION : undefined} style={{ mixBlendMode: 'screen' }} />
        </g>
      ))}

      {/* landscaping — two tree species + hedges, irregular sizes/positions */}
      <motion.g style={{ transformOrigin: '90px 300px' }} initial={{ scale: 0, opacity: 0 }} animate={growIn(1)} transition={shouldAnimate ? SHARED_TRANSITION : undefined}>
        <rect x={86} y={278} width={8} height={22} fill="#4a3420" />
        <polygon points="90,240 74,278 106,278" fill="#2f5233" />
        <polygon points="90,255 78,282 102,282" fill="#356439" />
      </motion.g>
      <motion.g style={{ transformOrigin: '410px 292px' }} initial={{ scale: 0, opacity: 0 }} animate={growIn(0.85)} transition={shouldAnimate ? SHARED_TRANSITION : undefined}>
        <rect x={406} y={272} width={8} height={20} fill="#4a3420" />
        <circle cx={410} cy={258} r={20} fill="#3c6b3f" />
      </motion.g>
      <motion.g style={{ transformOrigin: '440px 300px' }} initial={{ scale: 0, opacity: 0 }} animate={growIn(1.1)} transition={shouldAnimate ? SHARED_TRANSITION : undefined}>
        <rect x={436} y={280} width={7} height={20} fill="#4a3420" />
        <polygon points="440,245 426,280 454,280" fill="#2f5233" />
      </motion.g>
      <motion.ellipse cx={175} cy={296} rx={22} ry={13} fill="#3c6b3f" style={{ transformOrigin: '175px 296px' }} initial={{ scale: 0, opacity: 0 }} animate={growIn(1)} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
      <motion.ellipse cx={320} cy={300} rx={17} ry={10} fill="#3c6b3f" style={{ transformOrigin: '320px 300px' }} initial={{ scale: 0, opacity: 0 }} animate={growIn(0.9)} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
      <motion.ellipse cx={55} cy={294} rx={14} ry={9} fill="#3c6b3f" style={{ transformOrigin: '55px 294px' }} initial={{ scale: 0, opacity: 0 }} animate={growIn(0.8)} transition={shouldAnimate ? SHARED_TRANSITION : undefined} />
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${AMBER}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${GOLD}1c, transparent 60%), ${NAVY}` }}
    >
      <div className="w-full max-w-lg">
        <BlueprintIllustration reducedMotion={reducedMotion} play={inView} />
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: IVORY }}>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${AMBER}66`, background: `${AMBER}1a`, color: GOLD }}
      >
        <Home size={13} />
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
          style={{ fontFamily: SANS, background: AMBER }}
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
    <div style={{ fontFamily: SANS, background: NAVY, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — looping SVG wireframe-to-solid house illustration, asymmetric-anchored composition */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S2 AlternatingRows */}
      <Reveal>
        <AlternatingRows
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="How We Help You Move"
          subtitle={`Real estate services for ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B2 StatBlocks */}
      <Reveal>
        <StatBlocks items={data.benefits} palette={palette} title={`Why Work With ${data.business_name}`} />
      </Reveal>

      {/* Process — P3 StepWheel */}
      <Reveal>
        <StepWheel items={data.process_steps} palette={palette} title="Your Path to Home" />
      </Reveal>

      {/* Testimonials — T2 FeaturedCarousel */}
      <Reveal>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </Reveal>

      {/* FAQ — F2 Accordion */}
      <Reveal>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Make Your Move?"
        subline={`Free, no-obligation home valuation for ${data.city}, ${data.state}.`}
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
