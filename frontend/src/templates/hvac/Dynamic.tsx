import { motion } from 'framer-motion'
import { Phone, Flame, Snowflake, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import type { SectionPalette } from '../shared/sections/types'
import ServicesGridCards from '../shared/sections/services/GridCards'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0B1D26'
const EMBER = '#FF6A3D'
const TEAL = '#2FD5C8'
const IVORY = '#F5EFE6'

const palette: SectionPalette = {
  accent: EMBER,
  accent2: TEAL,
  text: IVORY,
  textMuted: `${IVORY}99`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

// ─── Animated gradient-blob hero (no WebGL) ──────────────────────────────────

function HeroBlobs() {
  const reducedMotion = usePrefersReducedMotion()

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <motion.div
        className="absolute rounded-full"
        style={{ width: 520, height: 520, left: '8%', top: '10%', background: `radial-gradient(circle, ${EMBER}55, transparent 70%)`, filter: 'blur(40px)' }}
        animate={reducedMotion ? undefined : { x: [0, 40, -10, 0], y: [0, 20, 60, 0], scale: [1, 1.08, 0.96, 1] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute rounded-full"
        style={{ width: 480, height: 480, right: '6%', bottom: '5%', background: `radial-gradient(circle, ${TEAL}55, transparent 70%)`, filter: 'blur(40px)' }}
        animate={reducedMotion ? undefined : { x: [0, -30, 15, 0], y: [0, -25, -50, 0], scale: [1, 0.94, 1.1, 1] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute rounded-full"
        style={{ width: 300, height: 300, left: '45%', top: '35%', background: `radial-gradient(circle, ${IVORY}22, transparent 70%)`, filter: 'blur(30px)' }}
        animate={reducedMotion ? undefined : { x: [0, 20, -20, 0], y: [0, -15, 15, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: EMBER }}
            className="inline-flex items-center gap-2 text-[#0D0D0D] font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero */}
      <div className="relative overflow-hidden min-h-[85vh] flex items-center">
        <div className="absolute inset-0" style={{ background: NAVY }} />
        <HeroBlobs />
        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
            style={{ borderColor: `${TEAL}55`, background: `${TEAL}14`, color: TEAL }}
          >
            <Flame size={13} style={{ color: EMBER }} />
            {data.tagline}
            <Snowflake size={13} />
          </div>
          <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">{data.hero.headline}</h1>
          <p style={{ color: `${IVORY}b3` }} className="text-lg max-w-xl mx-auto mb-10 leading-relaxed">{data.hero.subheadline}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href={`tel:${data.phone}`}
              style={{ background: EMBER }}
              className="inline-flex items-center justify-center gap-2 text-[#0D0D0D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
            >
              <Phone size={18} />
              {data.hero.cta}
            </a>
            <a
              href="#services"
              style={{ borderColor: `${IVORY}40`, color: IVORY }}
              className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
            >
              Explore Services
            </a>
          </div>
        </div>
      </div>

      {/* Trust strip — TR1 CounterStrip, the same real numbers this file already hardcoded */}
      <CounterStrip
        palette={palette}
        stats={[
          { label: 'SEER Rating', target: 20, suffix: '+' },
          { label: '5-Star Reviews', target: 480, suffix: '+' },
          { label: 'Years Experience', target: 18 },
          { label: 'Same-Day Response', target: 100, suffix: '%' },
        ]}
      />

      {/* Services — S1 GridCards */}
      <ServicesGridCards
        items={data.services}
        palette={palette}
        icons={[Flame, Snowflake, ShieldCheck]}
        title="Comfort, Delivered"
        subtitle={`Heating and cooling services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable
        items={data.benefits}
        palette={palette}
        businessName={data.business_name}
        title={`Why ${data.city} Trusts Us`}
      />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Customers Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready for Year-Round Comfort?"
        subline={`Serving ${data.city}, ${data.state} — call now for fast service`}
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
