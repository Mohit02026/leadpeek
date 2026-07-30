import { motion, useReducedMotion } from 'framer-motion'
import { Phone, Wrench, Droplets, CheckCircle2 } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import type { SectionPalette } from '../shared/sections/types'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import TestimonialGridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'

const NAVY = '#0A1F33'
const TEAL = '#0E7C86'
const COPPER = '#C77B3B'
const CREAM = '#F4F1EA'
const AQUA = '#2ED9C3'

const DISPLAY_FONT = "'Fraunces Variable', serif"
const BODY_FONT = "'InterVariable', system-ui, sans-serif"

const palette: SectionPalette = {
  accent: AQUA,
  accent2: TEAL,
  text: CREAM,
  textMuted: 'rgba(244,241,234,0.75)',
  surface: 'rgba(244,241,234,0.04)',
  surfaceBorder: 'rgba(199,123,59,0.2)',
  pageBg: NAVY,
  displayFont: DISPLAY_FONT,
  bodyFont: BODY_FONT,
}

// ─── Hero: concentric ripple rings (CSS/SVG + Framer Motion) ─────────────

function RippleHero() {
  const reduceMotion = useReducedMotion()
  const rings = [120, 190, 260, 330]

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden" style={{ background: `radial-gradient(circle at 50% 45%, ${TEAL} 0%, ${NAVY} 70%)` }}>
      <svg viewBox="0 0 700 700" className="absolute" style={{ width: 'min(120vw, 900px)', height: 'auto', opacity: 0.55 }}>
        {rings.map((r, i) => (
          <motion.circle
            key={r}
            cx={350}
            cy={350}
            r={r}
            fill="none"
            stroke={i % 2 === 0 ? AQUA : COPPER}
            strokeWidth={1.5}
            initial={{ opacity: 0.15, scale: 0.9 }}
            animate={
              reduceMotion
                ? { opacity: 0.35 }
                : { opacity: [0.15, 0.4, 0.15], scale: [0.9, 1.05, 0.9] }
            }
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 6 + i, repeat: Infinity, ease: 'easeInOut', delay: i * 0.4 }
            }
          />
        ))}
      </svg>
    </div>
  )
}

// ─── Hero copy — left-aligned to sit beside the visual in SplitScreen ────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="w-full max-w-xl text-left">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm mb-8 border"
        style={{ background: 'rgba(244,241,234,0.08)', borderColor: 'rgba(46,217,195,0.4)', color: AQUA }}
      >
        <Droplets size={14} />
        {data.tagline}
      </motion.div>
      <motion.h1
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.1 }}
        style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, color: CREAM }}
        className="text-4xl md:text-6xl leading-tight mb-6"
      >
        {data.hero.headline}
      </motion.h1>
      <motion.p
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.2 }}
        className="text-lg max-w-xl mb-10 leading-relaxed"
        style={{ color: 'rgba(244,241,234,0.75)' }}
      >
        {data.hero.subheadline}
      </motion.p>
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.3 }}
        className="flex flex-col sm:flex-row gap-4 justify-start"
      >
        <a
          href={`tel:${data.phone}`}
          className="font-bold px-8 py-4 rounded-full text-base transition-transform hover:scale-105 shadow-lg"
          style={{ background: AQUA, color: NAVY }}
        >
          {data.hero.cta}
        </a>
        <a
          href="#services"
          className="border font-semibold px-8 py-4 rounded-full text-base transition-colors hover:bg-white/10"
          style={{ borderColor: 'rgba(244,241,234,0.35)', color: CREAM }}
        >
          Our Services
        </a>
      </motion.div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: BODY_FONT, background: NAVY, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,31,51,0.85)', borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY_FONT, fontWeight: 600 }} className="text-lg tracking-tight">
            {data.business_name}
          </span>
          <a
            href={`tel:${data.phone}`}
            className="flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-colors"
            style={{ background: AQUA, color: NAVY }}
          >
            <Phone size={15} strokeWidth={2.5} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: animated SVG ripple rings on one half, copy on the other */}
      <SplitScreen
        palette={palette}
        minHeight="80vh"
        visualSide="right"
        copy={<HeroCopy data={data} />}
        visual={<RippleHero />}
      />

      {/* Trust strip — TR1 CounterStrip (only real hardcoded number in the prior badges was the 5-star rating) */}
      <CounterStrip stats={[{ label: 'Star Rating', target: 5 }]} palette={palette} />

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        items={data.services}
        palette={palette}
        icons={[Wrench, Droplets, CheckCircle2]}
        title="What We Do"
        subtitle={`Professional plumbing services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T1 GridCards */}
      <TestimonialGridCards items={data.testimonials} palette={palette} title="What Neighbors Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA Banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready for Reliable Plumbing?"
        subline={`Serving ${data.city}, ${data.state} — call us today`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs border-t" style={{ borderColor: 'rgba(244,241,234,0.1)', color: 'rgba(244,241,234,0.5)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
