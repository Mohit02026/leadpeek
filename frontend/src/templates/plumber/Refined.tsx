import { useEffect, useRef, useState } from 'react'
import { Phone } from 'lucide-react'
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

/** Fades a section up into view once, via IntersectionObserver + CSS class toggle. Skips animation under prefers-reduced-motion. */
function useFadeUpOnScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setVisible(true)
      return
    }
    if (!ref.current) return
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect() } },
      { threshold: 0.15 }
    )
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [])

  return { ref, className: visible ? 'refined-fade-in' : 'refined-fade-pending' }
}

function FadeSection({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const { ref, className: fadeClass } = useFadeUpOnScroll<HTMLDivElement>()
  return (
    <div ref={ref} className={`${fadeClass} ${className}`}>
      {children}
    </div>
  )
}

// ─── Hero visual — quiet breathing gradient glow, no WebGL/SVG motif ──────

function GlowVisual() {
  return (
    <div
      className="absolute inset-0 refined-glow"
      style={{
        background: `radial-gradient(ellipse at 30% 20%, rgba(14,124,134,0.55) 0%, transparent 55%),
                     radial-gradient(ellipse at 75% 70%, rgba(199,123,59,0.3) 0%, transparent 50%),
                     linear-gradient(180deg, ${NAVY} 0%, #081726 100%)`,
      }}
    />
  )
}

// ─── Hero copy — left-aligned to sit beside the visual in SplitScreen ────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="w-full max-w-xl text-left">
      <p className="text-xs font-medium uppercase tracking-[0.2em] mb-6" style={{ color: TEAL }}>
        {data.tagline}
      </p>
      <h1
        style={{ fontFamily: DISPLAY_FONT, fontWeight: 500, color: CREAM }}
        className="text-4xl md:text-5xl leading-tight mb-6"
      >
        {data.hero.headline}
      </h1>
      <p className="text-base md:text-lg max-w-xl mb-10 leading-relaxed" style={{ color: 'rgba(244,241,234,0.7)' }}>
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        className="font-semibold px-8 py-3.5 rounded-full inline-block text-sm transition-colors"
        style={{ background: AQUA, color: NAVY }}
      >
        {data.hero.cta}
      </a>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: BODY_FONT, background: NAVY, color: CREAM }} className="min-h-screen">
      <style>{`
        @keyframes refined-breathe {
          0%, 100% { opacity: 0.7; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.04); }
        }
        .refined-glow {
          animation: refined-breathe 10s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .refined-glow { animation: none; }
        }
        .refined-fade-pending {
          opacity: 0;
          transform: translateY(18px);
        }
        .refined-fade-in {
          opacity: 1;
          transform: translateY(0);
          transition: opacity 0.8s ease, transform 0.8s ease;
        }
      `}</style>

      {/* Nav */}
      <nav className="sticky top-0 z-50 border-b" style={{ background: 'rgba(10,31,51,0.92)', borderColor: 'rgba(244,241,234,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY_FONT, fontWeight: 500 }} className="text-lg tracking-tight">
            {data.business_name}
          </span>
          <a
            href={`tel:${data.phone}`}
            className="flex items-center gap-2 font-medium text-sm px-5 py-2 rounded-full border transition-colors"
            style={{ borderColor: AQUA, color: AQUA }}
          >
            <Phone size={14} strokeWidth={2} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: calm breathing gradient on one half, copy on the other */}
      <SplitScreen
        palette={palette}
        minHeight="70vh"
        visualSide="right"
        copy={<HeroCopy data={data} />}
        visual={<GlowVisual />}
      />

      {/* Trust strip — TR1 CounterStrip (only real hardcoded number in the prior badges was the 5-star rating) */}
      <CounterStrip stats={[{ label: 'Star Rating', target: 5 }]} palette={palette} />

      {/* Services — S2 AlternatingRows */}
      <FadeSection>
        <AlternatingRows
          items={data.services}
          palette={palette}
          title="What We Do"
          subtitle={`Professional plumbing services for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeSection>

      {/* Benefits — B2 StatBlocks */}
      <FadeSection>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeSection>

      {/* Process — P1 VerticalNumbered */}
      <FadeSection>
        <VerticalNumbered items={data.process_steps} palette={palette} title="How It Works" />
      </FadeSection>

      {/* Testimonials — T1 GridCards */}
      <FadeSection>
        <TestimonialGridCards items={data.testimonials} palette={palette} title="What Neighbors Say" />
      </FadeSection>

      {/* FAQ — F2 Accordion */}
      <FadeSection>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeSection>

      {/* CTA Banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready for Reliable Plumbing?"
        subline={`Serving ${data.city}, ${data.state} — call us today`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs border-t" style={{ borderColor: 'rgba(244,241,234,0.08)', color: 'rgba(244,241,234,0.45)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
