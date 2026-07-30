import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, ShieldCheck, CloudRain, BadgeCheck, HomeIcon, Star } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import Checklist from '../shared/sections/benefits/Checklist'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1C2027'
const CEDAR = '#8B5A2B'
const STORM = '#3D6B8C'
const STONE = '#E8E4DC'

const palette: SectionPalette = {
  accent: CEDAR,
  accent2: STORM,
  text: STONE,
  textMuted: `${STONE}cc`,
  surface: `${STONE}08`,
  surfaceBorder: `${STONE}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}


const trustBadges: TrustBadgeDef[] = [
  { label: '22+ Years Experience', icon: BadgeCheck },
  { label: '3,400+ Roofs Installed', icon: HomeIcon },
  { label: '510+ 5-Star Reviews', icon: Star },
  { label: '25-Year Warranty', icon: ShieldCheck },
]

// ─── Flat SVG roof cross-section: 3 stacked layers peel apart + rain deflects ─

/** A single falling raindrop that bounces sideways once it reaches the shingle line. */
function RainDrop({ x, delay, reducedMotion }: { x: number; delay: number; reducedMotion: boolean }) {
  const shingleY = 108
  const startY = -20

  if (reducedMotion) {
    return <circle cx={x} cy={shingleY - 6} r={3} fill="#D6E6F0" opacity={0.5} />
  }

  return (
    <motion.circle
      cx={x}
      r={3}
      fill="#D6E6F0"
      initial={{ cy: startY, opacity: 0 }}
      animate={{
        cy: [startY, shingleY, shingleY - 4, shingleY - 4],
        cx: [x, x, x + (x % 2 === 0 ? 14 : -14), x + (x % 2 === 0 ? 22 : -22)],
        opacity: [0, 1, 1, 0],
      }}
      transition={{
        duration: 1.8,
        delay,
        repeat: Infinity,
        repeatDelay: 0.4,
        times: [0, 0.72, 0.86, 1],
        ease: ['easeIn', 'easeOut', 'easeOut'],
      }}
    />
  )
}

function RoofLayerDiagram({ reducedMotion }: { reducedMotion: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(containerRef, { once: true, amount: 0.3 })
  const play = inView && !reducedMotion

  // Layer resting offsets once "peeled" apart (negative = up, toward viewer)
  const layerVariants: Variants = {
    stacked: { y: 0 },
    peeled: (i: number) => ({
      y: -i * 16,
      transition: { duration: 0.9, delay: 0.15 + i * 0.16, ease: [0.22, 1, 0.36, 1] },
    }),
  }

  const dropXs = [70, 130, 190, 250, 310, 370]

  return (
    <div ref={containerRef} className="relative w-full max-w-md mx-auto" style={{ aspectRatio: '440/300' }}>
      <svg viewBox="0 0 440 300" className="w-full h-full" role="img" aria-label="Roof cross-section showing shingle, underlayment, and decking layers">
        <defs>
          <linearGradient id="deckingGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B9853B" />
            <stop offset="100%" stopColor="#8f611f" />
          </linearGradient>
          <linearGradient id="underlaymentGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9c6a37" />
            <stop offset="100%" stopColor={CEDAR} />
          </linearGradient>
          <linearGradient id="shingleGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b3038" />
            <stop offset="100%" stopColor="#181b20" />
          </linearGradient>
        </defs>

        {/* rain, clipped so drops don't render below the shingle layer's travel */}
        <g clipPath="none">
          {dropXs.map((x, i) => (
            <RainDrop key={i} x={x} delay={i * 0.28} reducedMotion={reducedMotion} />
          ))}
        </g>

        {/* decking (bottom, wood tone) */}
        <motion.g
          custom={0}
          initial="stacked"
          animate={play ? 'peeled' : reducedMotion ? 'peeled' : 'stacked'}
          variants={layerVariants}
        >
          <rect x={60} y={190} width={320} height={54} rx={6} fill="url(#deckingGrad)" stroke="#6b4a1f" strokeWidth={1.5} />
          {[...Array(7)].map((_, i) => (
            <line key={i} x1={60 + (i + 1) * 40} y1={190} x2={60 + (i + 1) * 40} y2={244} stroke="#6b4a1f" strokeWidth={1} opacity={0.5} />
          ))}
        </motion.g>

        {/* underlayment (middle, cedar tone) */}
        <motion.g
          custom={1}
          initial="stacked"
          animate={play ? 'peeled' : reducedMotion ? 'peeled' : 'stacked'}
          variants={layerVariants}
        >
          <rect x={68} y={150} width={304} height={44} rx={5} fill="url(#underlaymentGrad)" stroke="#6e4423" strokeWidth={1.5} />
          <line x1={68} y1={172} x2={372} y2={172} stroke="#6e4423" strokeWidth={1} opacity={0.4} strokeDasharray="6 5" />
        </motion.g>

        {/* shingle layer (top, charcoal) */}
        <motion.g
          custom={2}
          initial="stacked"
          animate={play ? 'peeled' : reducedMotion ? 'peeled' : 'stacked'}
          variants={layerVariants}
        >
          <rect x={76} y={108} width={288} height={40} rx={4} fill="url(#shingleGrad)" stroke="#0e1013" strokeWidth={1.5} />
          {[...Array(9)].map((_, i) => (
            <line key={i} x1={76 + (i + 1) * 28.8} y1={108} x2={76 + (i + 1) * 28.8} y2={148} stroke="#0e1013" strokeWidth={1} opacity={0.6} />
          ))}
        </motion.g>

        {/* labels */}
        <text x={220} y={278} textAnchor="middle" fill={`${STONE}99`} fontSize="11" fontFamily={SANS} letterSpacing="0.5">
          Shingle · Underlayment · Decking
        </text>
      </svg>
    </div>
  )
}

function DynamicHeroVisual({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center px-6"
      style={{ background: `radial-gradient(ellipse at 30% 40%, ${STORM}22, transparent 60%), radial-gradient(ellipse at 70% 60%, ${CEDAR}22, transparent 60%), ${CHARCOAL}` }}
    >
      <RoofLayerDiagram reducedMotion={reducedMotion} />
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment now comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: STONE }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${STORM}66`, background: `${STORM}1a`, color: STORM }}
      >
        <ShieldCheck size={13} />
        {data.tagline}
        <CloudRain size={13} />
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${STONE}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CEDAR }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${STONE}40`, color: STONE }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

/** Section-level scroll reveal, kept as a thin wrapper around shared components
 * so Dynamic tier still gets its own scroll choreography without touching the
 * shared library's internals. */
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
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: STONE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${STONE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: STONE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CEDAR }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — flat SVG exploded roof-layer illustration, asymmetric-anchored composition */}
      <AsymmetricAnchored
        anchor="bottom-left"
        palette={palette}
        visual={<DynamicHeroVisual reducedMotion={reducedMotion} />}
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S4 NumberedEditorial */}
      <Reveal>
        <NumberedEditorial
          items={data.services}
          palette={palette}
          title="Built to Weather Anything"
          subtitle={`Roofing services for ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B1 Checklist */}
      <Reveal>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </Reveal>

      {/* Process — P4 ConnectedCards */}
      <Reveal>
        <ConnectedCards items={data.process_steps} palette={palette} />
      </Reveal>

      {/* Testimonials — T1 GridCards */}
      <Reveal>
        <GridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />
      </Reveal>

      {/* FAQ — F2 Accordion */}
      <Reveal>
        <Accordion items={data.faq} palette={palette} />
      </Reveal>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Protect What Matters Most"
        subline={`Serving ${data.city}, ${data.state} — free inspection, fast estimates`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${STONE}66`, borderTop: `1px solid ${STONE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
