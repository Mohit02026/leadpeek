import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Sprout, Droplets, ShieldCheck, CheckCircle2, Leaf, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import type { SectionPalette } from '../shared/sections/types'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BoldTypography from '../shared/sections/cta/BoldTypography'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SOIL = '#3D2817'
const GRASS = '#3A7D44'
const IRRIGATION = '#4A90D9'
const CREAM = '#F5F0E6'

const palette: SectionPalette = {
  accent: GRASS,
  accent2: IRRIGATION,
  text: SOIL,
  textMuted: `${SOIL}99`,
  surface: `${SOIL}05`,
  surfaceBorder: `${SOIL}14`,
  pageBg: CREAM,
  displayFont: SERIF,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sprout, Droplets, ShieldCheck, CheckCircle2, Leaf, Sparkles]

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

// ─── Hero — static soil-to-grass gradient with one subtle breathing glow ─────

function RefinedHero({ data }: { data: PageData }) {
  return (
    <div className="relative overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(150deg, ${SOIL} 0%, ${SOIL} 32%, ${GRASS} 88%, ${GRASS} 100%)` }}
      />
      {/* single subtle breathing glow, suggesting sunlight over the lawn */}
      <div
        className="absolute rounded-full"
        style={{
          width: 620,
          height: 620,
          left: '58%',
          top: '38%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${CREAM}22, transparent 70%)`,
          filter: 'blur(60px)',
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

      <div className="relative z-10 max-w-3xl mx-auto px-6 py-28 text-center" style={{ color: CREAM }}>
        <p style={{ fontFamily: SANS, color: CREAM }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-80">
          {data.tagline}
        </p>
        <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
          {data.hero.headline}
        </h1>
        <p style={{ color: `${CREAM}cc` }} className="text-lg max-w-xl mx-auto mb-10 leading-relaxed">
          {data.hero.subheadline}
        </p>
        <a
          href={`tel:${data.phone}`}
          style={{ background: CREAM, color: GRASS }}
          className="inline-flex items-center justify-center gap-2 font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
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
    <div style={{ fontFamily: SANS, background: CREAM, color: SOIL }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}cc`, borderColor: `${SOIL}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: SOIL }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GRASS }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Trust strip — TR1 CounterStrip (same stats the other tiers show; Refined
          previously omitted a trust strip entirely, added here for consistency
          with the type's assigned combo) */}
      <FadeUp>
        <CounterStrip
          palette={palette}
          stats={[
            { label: 'Years Experience', target: 14, suffix: '+' },
            { label: 'Yards Transformed', target: 2400, suffix: '+' },
            { label: '5-Star Reviews', target: 510, suffix: '+' },
            { label: 'Satisfaction Guarantee', target: 100, suffix: '%' },
          ]}
        />
      </FadeUp>

      {/* Services — S2 AlternatingRows */}
      <FadeUp>
        <AlternatingRows
          id="services"
          items={data.services}
          palette={palette}
          icons={SERVICE_ICONS}
          title="Our Services"
          subtitle={`Landscaping craftsmanship for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      {/* Process — P2 HorizontalTimeline */}
      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="How It Works" />
      </FadeUp>

      {/* Testimonials — T3 MarqueeTicker */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Customers Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        palette={palette}
        headline="Ready for a Yard You'll Love?"
        subline={`Serving ${data.city}, ${data.state} — free estimate, call now`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${SOIL}80`, borderTop: `1px solid ${SOIL}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
