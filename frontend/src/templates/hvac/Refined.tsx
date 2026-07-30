import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Flame, Snowflake, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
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

// ─── Fade-up-on-scroll wrapper (respects prefers-reduced-motion) ─────────────

function FadeUp({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [skip, setSkip] = useState(false)

  useEffect(() => {
    setSkip(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])

  useEffect(() => {
    if (!ref.current || skip) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect() } },
      { threshold: 0.15 }
    )
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [skip])

  return (
    <div
      ref={ref}
      className={className}
      style={
        skip
          ? undefined
          : {
              opacity: visible ? 1 : 0,
              transform: visible ? 'translateY(0)' : 'translateY(20px)',
              transition: 'opacity 0.7s ease-out, transform 0.7s ease-out',
            }
      }
    >
      {children}
    </div>
  )
}

// ─── Hero ─────────────────────────────────────────────────────────────────────

function RefinedHero({ data }: { data: PageData }) {
  return (
    <div className="relative overflow-hidden">
      {/* mesh gradient background, amber-to-teal diagonal */}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, ${NAVY} 0%, ${NAVY} 30%, #16323f 55%, #123a3c 75%, ${NAVY} 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 60% 50% at 20% 20%, ${EMBER}26, transparent 60%), radial-gradient(ellipse 60% 50% at 80% 80%, ${TEAL}26, transparent 60%)`,
        }}
      />
      {/* single subtle breathing glow */}
      <div
        className="absolute rounded-full"
        style={{
          width: 600,
          height: 600,
          left: '50%',
          top: '45%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${IVORY}14, transparent 70%)`,
          filter: 'blur(50px)',
          animation: 'refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.08); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="refined-breathe"] { animation: none !important; }
        }
      `}</style>

      <div className="relative z-10 max-w-3xl mx-auto px-6 py-28 text-center" style={{ color: IVORY }}>
        <p style={{ fontFamily: SANS, color: `${TEAL}` }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
          {data.tagline}
        </p>
        <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
          {data.hero.headline}
        </h1>
        <p style={{ color: `${IVORY}b3` }} className="text-lg max-w-xl mx-auto mb-10 leading-relaxed">
          {data.hero.subheadline}
        </p>
        <a
          href={`tel:${data.phone}`}
          style={{ background: EMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#0D0D0D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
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

      <RefinedHero data={data} />

      {/* Trust strip — TR1 CounterStrip (added for tier consistency; same real numbers Cinematic/Dynamic already hardcode) */}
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
      <FadeUp>
        <ServicesGridCards
          items={data.services}
          palette={palette}
          icons={[Flame, Snowflake, ShieldCheck]}
          title="Our Services"
          subtitle={`Heating and cooling care for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B3 ComparisonTable */}
      <FadeUp>
        <ComparisonTable
          items={data.benefits}
          palette={palette}
          businessName={data.business_name}
          title={`Why ${data.city} Trusts Us`}
        />
      </FadeUp>

      {/* Process — P3 StepWheel */}
      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="How It Works" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="What Customers Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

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
