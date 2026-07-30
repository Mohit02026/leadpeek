import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, Layers, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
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

const SERVICE_ICONS = [Sparkles, ShieldCheck, Layers]

// Same abstract almond/gem silhouette as the Dynamic tier (hand-authored,
// independent of the Cinematic tier's Three.js shape — see that file's note
// on why coordinates never get ported unchanged between the two coordinate
// systems). Shown here already finished: no bare/rising/gloss narrative,
// just the calm, top-coated end state with a soft breathing halo.
const NAIL_PATH = 'M50 8 C64 8 78 30 78 58 C78 92 64 132 50 132 C36 132 22 92 22 58 C22 30 36 8 50 8 Z'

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

// ─── Static, calmly lit, already-glossy nail-gem illustration ───────────────

function NailGemPortrait() {
  return (
    <div className="relative w-64 h-64 md:w-80 md:h-[26rem] mx-auto">
      <div
        className="absolute rounded-full"
        style={{
          width: '115%',
          height: '115%',
          left: '-7.5%',
          top: '-7.5%',
          background: `radial-gradient(circle, ${BERRY}22, transparent 68%)`,
          filter: 'blur(30px)',
          animation: 'nail-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <svg viewBox="0 0 100 140" className="relative w-full h-full drop-shadow-2xl">
        <defs>
          <linearGradient id="nail-refined-lacquer" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0%" stopColor="#F0637F" />
            <stop offset="45%" stopColor={BERRY} />
            <stop offset="100%" stopColor="#8F1F3C" />
          </linearGradient>
          <linearGradient id="nail-refined-highlight" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="nail-refined-champagne-edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHAMPAGNE} stopOpacity="0.9" />
            <stop offset="100%" stopColor={CHAMPAGNE} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={NAIL_PATH} fill="url(#nail-refined-lacquer)" stroke={`${INK}22`} strokeWidth="0.6" />
        {/* faceted gem cut lines — abstract, purely decorative */}
        <g stroke={`${CHAMPAGNE}55`} strokeWidth="0.6" fill="none">
          <path d="M50 8 L50 132" />
          <path d="M50 40 L26 58" />
          <path d="M50 40 L74 58" />
          <path d="M50 96 L28 96" />
          <path d="M50 96 L72 96" />
        </g>
        {/* champagne base-line, cuticle-edge accent */}
        <path d="M28 118 C34 128 42 132 50 132 C58 132 66 128 72 118" fill="none" stroke="url(#nail-refined-champagne-edge)" strokeWidth="2.5" />
        <ellipse cx="38" cy="34" rx="10" ry="18" fill="url(#nail-refined-highlight)" opacity="0.75" />
      </svg>
      {/* pedestal glow */}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-[50%]"
        style={{ bottom: '-6%', width: '56%', height: '9%', background: `radial-gradient(ellipse, ${BERRY}30, transparent 72%)`, filter: 'blur(4px)' }}
      />
      <style>{`
        @keyframes nail-refined-breathe {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="nail-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// ─── Hero copy (rendered as the anchored copy block of AsymmetricAnchored) ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <p style={{ fontFamily: SANS, color: CHAMPAGNE }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${TEXT}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: BERRY }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <AsymmetricAnchored
      anchor="bottom-left"
      palette={palette}
      visual={
        <div className="relative w-full h-full flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(135deg, ${INK} 0%, ${INK} 30%, #23131c 55%, #201810 75%, ${INK} 100%)` }}
          />
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(ellipse 60% 50% at 20% 20%, ${BERRY}22, transparent 60%), radial-gradient(ellipse 60% 50% at 80% 80%, ${CHAMPAGNE}1a, transparent 60%)` }}
          />
          <div className="relative z-10">
            <NailGemPortrait />
          </div>
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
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

      <RefinedHero data={data} />

      {/* Trust — TR1 CounterStrip */}
      <FadeUp>
        <CounterStrip
          palette={palette}
          stats={[
            { label: 'Years Serving Clients', target: 9, suffix: '+' },
            { label: 'Manicures & Pedicures', target: 15000, suffix: '+' },
            { label: '5-Star Reviews', target: 600, suffix: '+' },
            { label: 'Polish Shades In Stock', target: 150, suffix: '+' },
          ]}
        />
      </FadeUp>

      {/* Services — S1 GridCards */}
      <FadeUp>
        <GridCards
          id="services"
          items={data.services}
          icons={SERVICE_ICONS}
          palette={palette}
          title="Our Services"
          subtitle={`Gel, dip powder, and acrylic options for ${data.city}, ${data.state} — walk-ins welcome`}
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Chooses Us`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="Your Visit, Step by Step" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </FadeUp>

      {/* FAQ — F2 Accordion */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Nail Care Questions" />
      </FadeUp>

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
