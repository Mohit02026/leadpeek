import { useEffect, useRef } from 'react'
import { motion, useInView, useAnimationControls } from 'framer-motion'
import { Phone, Sparkles, Gem, Droplet, Paintbrush, Layers, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INK = '#14121A'
const BERRY = '#D0355C'
const CHAMPAGNE = '#E8C99B'
const TEXT = '#F5EFE6'
const BARE = '#B9AE9C' // unpolished/raw-mineral tone — not a skin tone

const palette: SectionPalette = {
  accent: BERRY,
  accent2: CHAMPAGNE,
  text: TEXT,
  textMuted: `${TEXT}b3`,
  surface: `${CHAMPAGNE}0d`,
  surfaceBorder: `${TEXT}14`,
  pageBg: INK,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sparkles, Gem, Droplet, Paintbrush, Layers, ShieldCheck]

// ─── SVG nail-gem liquid reveal — flat vector illustration, zero WebGL ──────
// Same three-stage concept as the Cinematic tier (bare → rising lacquer fill
// → glossy top-coat sweep) but executed with a completely different
// technique: an animated SVG rect clipped to the gem's silhouette, whose `y`
// attribute is keyframed to rise from the base toward the tip. This is a
// genuine moving fill boundary — not an opacity fade — and it is a distinct
// implementation from the Cinematic tier's Three.js clipping-plane mesh: no
// three/@react-three imports anywhere in this file.
//
// SVG note: this viewBox's y-axis increases DOWNWARD, the opposite of the
// Cinematic tier's Three.js Y-up world. The gem tip sits at the LOW y value
// (y=8, near the top of the viewBox) and the base sits at the HIGH y value
// (y=132, near the bottom). "Rising from base to tip" therefore means the
// fill rect's y attribute must animate from a large number down to a small
// one — the numeric direction is inverted relative to the Cinematic tier's
// fillY, which rises from a low Three.js Y toward a high one. Re-derived
// here from scratch rather than reusing the Cinematic tier's lerp direction.

const NAIL_PATH = 'M50 8 C64 8 78 30 78 58 C78 92 64 132 50 132 C36 132 22 92 22 58 C22 30 36 8 50 8 Z'

const TIP_Y_SVG = 4
const BASE_Y_SVG = 136

// Six-keyframe cycle shared by the fill boundary and the gloss sweep so both
// stay perfectly in sync: [bare, bare-hold, filled, filled-hold, sweep-end, reset]
const CYCLE_TIMES = [0, 0.08, 0.46, 0.5, 0.78, 1]
const FILL_Y_KEYFRAMES = [BASE_Y_SVG, BASE_Y_SVG, TIP_Y_SVG, TIP_Y_SVG, TIP_Y_SVG, BASE_Y_SVG]
const SWEEP_X_KEYFRAMES = [-40, -40, -40, -40, 130, 130]
const SWEEP_OPACITY_KEYFRAMES = [0, 0, 0, 0.9, 0.9, 0]
const CYCLE_DURATION = 7
const CYCLE_REPEAT_DELAY = 1.4

function NailGemReveal() {
  const reducedMotion = usePrefersReducedMotion()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inView = useInView(wrapperRef, { once: true, amount: 0.4 })
  const fillControls = useAnimationControls()
  const meniscusControls = useAnimationControls()
  const sweepControls = useAnimationControls()
  const clipId = 'nail-salon-dynamic-gem-clip'

  useEffect(() => {
    if (!inView) return
    if (reducedMotion) {
      // Freeze on the finished, glossy state rather than animating.
      fillControls.set({ y: TIP_Y_SVG })
      meniscusControls.set({ y: TIP_Y_SVG - 4 })
      sweepControls.set({ x: 130, opacity: 0 })
      return
    }
    const cycle = { duration: CYCLE_DURATION, times: CYCLE_TIMES, ease: 'easeInOut' as const, repeat: Infinity, repeatDelay: CYCLE_REPEAT_DELAY }
    fillControls.start({ y: FILL_Y_KEYFRAMES, transition: cycle })
    meniscusControls.start({ y: FILL_Y_KEYFRAMES.map((v) => v - 4), transition: cycle })
    sweepControls.start({ x: SWEEP_X_KEYFRAMES, opacity: SWEEP_OPACITY_KEYFRAMES, transition: cycle })
  }, [inView, reducedMotion, fillControls, meniscusControls, sweepControls])

  return (
    <div ref={wrapperRef} className="relative w-72 h-72 md:w-96 md:h-[26rem] mx-auto">
      <svg viewBox="0 0 100 140" className="w-full h-full drop-shadow-2xl">
        <defs>
          <clipPath id={clipId}>
            <path d={NAIL_PATH} />
          </clipPath>
          <linearGradient id="nail-bare-fill" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0%" stopColor="#D8CFC0" />
            <stop offset="55%" stopColor={BARE} />
            <stop offset="100%" stopColor="#948A78" />
          </linearGradient>
          <linearGradient id="nail-lacquer-fill" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0%" stopColor="#EB5A82" />
            <stop offset="55%" stopColor={BERRY} />
            <stop offset="100%" stopColor="#8F1F3C" />
          </linearGradient>
          <linearGradient id="nail-meniscus" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={CHAMPAGNE} stopOpacity="0" />
            <stop offset="50%" stopColor={CHAMPAGNE} stopOpacity="0.95" />
            <stop offset="100%" stopColor={CHAMPAGNE} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="nail-gloss-sweep" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="45%" stopColor={CHAMPAGNE} stopOpacity="0.85" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="65%" stopColor={CHAMPAGNE} stopOpacity="0.85" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* bare/matte base layer, always visible */}
        <path d={NAIL_PATH} fill="url(#nail-bare-fill)" />

        {/* rising lacquer fill — clipped rect whose y tracks the boundary */}
        <g clipPath={`url(#${clipId})`}>
          <motion.rect x="-10" y={BASE_Y_SVG} width="120" height="200" fill="url(#nail-lacquer-fill)" initial={{ y: BASE_Y_SVG }} animate={fillControls} />
          {/* meniscus highlight line riding the fill boundary */}
          <motion.rect
            x="-10"
            y={BASE_Y_SVG - 4}
            width="120"
            height="7"
            fill="url(#nail-meniscus)"
            initial={{ y: BASE_Y_SVG - 4 }}
            animate={meniscusControls}
            style={{ mixBlendMode: 'screen' }}
          />
        </g>

        {/* glossy top-coat specular sweep, locks in the shine after fill completes */}
        <g clipPath={`url(#${clipId})`}>
          <motion.rect
            x="0"
            y="-40"
            width="26"
            height="220"
            fill="url(#nail-gloss-sweep)"
            transform="rotate(18 50 70)"
            initial={{ x: -40, opacity: 0 }}
            animate={sweepControls}
            style={{ mixBlendMode: 'screen' }}
          />
        </g>

        <path d={NAIL_PATH} fill="none" stroke={`${INK}33`} strokeWidth="1" />

        {!reducedMotion && <LiquidBubbles active={inView} />}
      </svg>
    </div>
  )
}

function LiquidBubbles({ active }: { active: boolean }) {
  const bubbles = [
    { cx: 40, delay: 0.2 },
    { cx: 58, delay: 1.4 },
    { cx: 47, delay: 2.6 },
    { cx: 63, delay: 3.6 },
  ]
  return (
    <g>
      {bubbles.map((b, i) => (
        <motion.circle
          key={i}
          cx={b.cx}
          r={1.6}
          fill={CHAMPAGNE}
          opacity={0}
          initial={{ cy: 124, opacity: 0 }}
          animate={active ? { cy: [124, 30], opacity: [0, 0.8, 0] } : { opacity: 0 }}
          transition={{ duration: CYCLE_DURATION * 0.6, delay: b.delay, repeat: Infinity, repeatDelay: CYCLE_DURATION * 0.4 + CYCLE_REPEAT_DELAY, ease: 'easeInOut' }}
        />
      ))}
    </g>
  )
}

// ─── Hero copy (rendered as the anchored copy block of AsymmetricAnchored) ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BERRY}66`, background: `${BERRY}1a`, color: TEXT }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${TEXT}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BERRY }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}40`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

function NailSalonHero({ data }: { data: PageData }) {
  return (
    <AsymmetricAnchored
      anchor="bottom-left"
      palette={palette}
      visual={
        <div className="relative w-full h-full">
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(ellipse at 30% 70%, ${BERRY}22, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHAMPAGNE}18, transparent 60%), ${INK}` }}
          />
          <div className="relative h-full flex items-center justify-center p-8">
            <NailGemReveal />
          </div>
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: INK, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INK}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BERRY }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — asymmetric-anchored: copy anchored bottom-left, SVG nail-gem
          liquid reveal filling the rest of the frame */}
      <NailSalonHero data={data} />

      {/* Trust — TR1 CounterStrip */}
      <CounterStrip
        palette={palette}
        stats={[
          { label: 'Years Serving Clients', target: 9, suffix: '+' },
          { label: 'Manicures & Pedicures', target: 15000, suffix: '+' },
          { label: '5-Star Reviews', target: 600, suffix: '+' },
          { label: 'Polish Shades In Stock', target: 150, suffix: '+' },
        ]}
      />

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={palette}
        title="Our Services"
        subtitle={`Gel, dip powder, and acrylic options for ${data.city}, ${data.state} — walk-ins welcome`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Chooses Us`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="Your Visit, Step by Step" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Nail Care Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Your Next Manicure Awaits"
        subline={`Sanitized, single-use tools for every guest — serving ${data.city}, ${data.state}. Walk-ins welcome.`}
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
