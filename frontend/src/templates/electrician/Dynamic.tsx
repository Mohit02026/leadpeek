import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Phone, Zap, ShieldCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FramedObject from '../shared/hero/FramedObject'
import type { SectionPalette } from '../shared/sections/types'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BadgeRowBenefits from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import TrustBadgeRow from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

const HEAD_FONT = "'Space Grotesk Variable', system-ui, sans-serif"
const BODY_FONT = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#0B0F14'
const AMBER = '#F4A300'
const VOLT_BLUE = '#2E5EFF'
const COOL_WHITE = '#E8ECEF'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: VOLT_BLUE,
  text: COOL_WHITE,
  textMuted: 'rgba(232,236,239,0.7)',
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.10)',
  pageBg: CHARCOAL,
  displayFont: HEAD_FONT,
  bodyFont: BODY_FONT,
}

function useReducedMotionFlag(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])
  return reduced
}

/** Animated SVG circuit-board hero: current pulses travel along fixed traces on mount. */
function CircuitHero() {
  const reducedMotion = useReducedMotionFlag()

  const traces = [
    'M0,120 L180,120 L220,80 L420,80 L460,120 L700,120',
    'M0,220 L120,220 L150,260 L340,260 L380,220 L700,220',
    'M0,340 L260,340 L300,300 L520,300 L560,340 L700,340',
    'M60,0 L60,90 L100,120',
    'M640,0 L640,90 L600,120',
    'M60,400 L60,300 L150,260',
  ]

  return (
    <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, #0B0F14 0%, #0E1420 60%, #0B0F14 100%)` }}>
      <svg viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
        <defs>
          <radialGradient id="pulseGlowDynamicFramed" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={AMBER} stopOpacity="0.9" />
            <stop offset="100%" stopColor={AMBER} stopOpacity="0" />
          </radialGradient>
        </defs>

        {traces.map((d, i) => (
          <path key={`base-${i}`} d={d} fill="none" stroke="rgba(232,236,239,0.08)" strokeWidth={2} />
        ))}

        {!reducedMotion && traces.map((d, i) => (
          <motion.path
            key={`pulse-${i}`}
            d={d}
            fill="none"
            stroke={i % 2 === 0 ? AMBER : VOLT_BLUE}
            strokeWidth={2.5}
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: [0, 1, 1, 0] }}
            transition={{ duration: 2.2, delay: 0.3 + i * 0.25, repeat: Infinity, repeatDelay: 3.5, ease: 'easeInOut' }}
          />
        ))}

        {traces.map((_, i) => (
          <circle key={`node-${i}`} cx={60 + i * 40} cy={120} r="3" fill="rgba(232,236,239,0.15)" />
        ))}
      </svg>

      {!reducedMotion && (
        <motion.div
          className="absolute rounded-full"
          style={{
            width: 220, height: 220, left: '50%', top: '35%', marginLeft: -110, marginTop: -110,
            background: 'radial-gradient(circle, rgba(244,163,0,0.18) 0%, transparent 70%)',
          }}
          animate={{ opacity: [0.5, 0.9, 0.5], scale: [1, 1.08, 1] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
    </div>
  )
}

// ─── Hero copy — majority width beside the framed circuit visual ─────────

function HeroCopy({ data }: { data: PageData }) {
  const shouldReduceMotion = useReducedMotion()
  return (
    <div className="w-full max-w-xl text-left flex flex-col items-start">
      <motion.div
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: 'rgba(244,163,0,0.3)', color: AMBER, backgroundColor: 'rgba(244,163,0,0.08)' }}
      >
        <Zap size={13} strokeWidth={2.5} />
        {data.tagline}
      </motion.div>
      <motion.h1
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.1 }}
        style={{ fontFamily: HEAD_FONT, color: COOL_WHITE }}
        className="text-4xl md:text-6xl font-semibold leading-[1.08] mb-6"
      >
        {data.hero.headline}
      </motion.h1>
      <motion.p
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="text-lg leading-relaxed max-w-xl mb-10"
        style={{ color: 'rgba(232,236,239,0.65)' }}
      >
        {data.hero.subheadline}
      </motion.p>
      <motion.div
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.3 }}
        className="flex flex-col sm:flex-row gap-4"
      >
        <a
          href={`tel:${data.phone}`}
          style={{ backgroundColor: AMBER, color: CHARCOAL }}
          className="font-semibold px-8 py-4 rounded-md text-base hover:brightness-110 transition-all shadow-lg"
        >
          {data.hero.cta}
        </a>
        <a
          href="#services"
          className="font-semibold px-8 py-4 rounded-md text-base border transition-colors"
          style={{ borderColor: 'rgba(232,236,239,0.25)', color: COOL_WHITE }}
        >
          View Services
        </a>
      </motion.div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: BODY_FONT, backgroundColor: CHARCOAL, color: COOL_WHITE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ backgroundColor: 'rgba(11,15,20,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: HEAD_FONT, color: COOL_WHITE }} className="font-semibold text-lg tracking-tight">
            {data.business_name}
          </span>
          <a
            href={`tel:${data.phone}`}
            style={{ backgroundColor: AMBER, color: CHARCOAL }}
            className="font-semibold text-sm px-5 py-2.5 rounded-md hover:brightness-110 transition-all inline-flex items-center gap-2"
          >
            <Phone size={15} strokeWidth={2.5} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H4 FramedObject: SVG circuit-board pulses contained in a bordered frame, copy beside it */}
      <FramedObject
        palette={palette}
        minHeight="85vh"
        frameSide="right"
        copy={<HeroCopy data={data} />}
        visual={<CircuitHero />}
      />

      {/* Trust strip — TR2 BadgeRow, adapted from real hardcoded phrases already in this file */}
      <TrustBadgeRow
        badges={[
          { label: 'Licensed Electricians', icon: ShieldCheck },
          { label: 'Ready When You Need Us', icon: Clock },
        ]}
        palette={palette}
      />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        palette={palette}
        icons={[Zap]}
        title="Our Services"
        subtitle={`Licensed electrical work in ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BadgeRowBenefits items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Frequently Asked Questions" />

      {/* CTA Banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Get Started?"
        subline={`Serving ${data.city}, ${data.state} — licensed electricians ready when you need them.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs border-t" style={{ borderColor: 'rgba(232,236,239,0.08)', color: 'rgba(232,236,239,0.4)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
