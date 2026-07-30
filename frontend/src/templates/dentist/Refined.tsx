import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, Smile, CheckCircle2 } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import Integrated from '../shared/sections/trust/Integrated'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0B1220'
const PORCELAIN = '#F7F5F2'
const BLUE = '#0EA5E9'
const CYAN = '#7DD3FC'

const palette: SectionPalette = {
  accent: BLUE,
  accent2: CYAN,
  text: PORCELAIN,
  textMuted: `${PORCELAIN}b3`,
  surface: `${PORCELAIN}08`,
  surfaceBorder: `${PORCELAIN}14`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const TRUST_BADGES = [
  { label: 'Gentle, painless care', icon: Smile },
  { label: 'Licensed & certified', icon: ShieldCheck },
  { label: 'Most insurance accepted', icon: CheckCircle2 },
]

const TOOTH_PATH =
  'M50 4c-11 0-16 6-22 6-7 0-11-5-16-3-6 2-8 9-7 17 1 9 5 16 6 26 1 11-2 19 1 30 2 9 7 17 14 17 8 0 9-13 12-13 3 0 4 13 12 13 7 0 12-8 14-17 3-11 0-19 1-30 1-10 5-17 6-26 1-8-1-15-7-17-5-2-9 3-16 3-6 0-11-6-22-6z'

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

// ─── Static, calmly lit tooth illustration on a pedestal ─────────────────────

function ToothPortrait() {
  return (
    <div className="relative w-64 h-64 md:w-80 md:h-80 mx-auto">
      <div
        className="absolute rounded-full"
        style={{
          width: '110%',
          height: '110%',
          left: '-5%',
          top: '-5%',
          background: `radial-gradient(circle, ${BLUE}20, transparent 68%)`,
          filter: 'blur(30px)',
          animation: 'dentist-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <svg viewBox="0 0 100 130" className="relative w-full h-full drop-shadow-2xl">
        <defs>
          <linearGradient id="dentist-refined-porcelain" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor={PORCELAIN} />
            <stop offset="100%" stopColor="#E4E0D8" />
          </linearGradient>
          <linearGradient id="dentist-refined-highlight" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={TOOTH_PATH} fill="url(#dentist-refined-porcelain)" stroke={`${NAVY}18`} strokeWidth="0.6" />
        <ellipse cx="38" cy="28" rx="10" ry="16" fill="url(#dentist-refined-highlight)" opacity="0.8" />
      </svg>
      {/* pedestal */}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-[50%]"
        style={{ bottom: '-6%', width: '58%', height: '10%', background: `radial-gradient(ellipse, ${BLUE}30, transparent 72%)`, filter: 'blur(4px)' }}
      />
      <style>{`
        @keyframes dentist-refined-breathe {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="dentist-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// ─── Hero copy (rendered as the `copy` half of the SplitScreen hero) ────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 text-left" style={{ color: PORCELAIN }}>
      <p style={{ fontFamily: SANS, color: CYAN }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-bold leading-[1.1] mb-6 tracking-tight">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${PORCELAIN}b3` }} className="text-lg max-w-xl mb-7 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <Integrated palette={palette} badges={TRUST_BADGES} />
      <a
        href={`tel:${data.phone}`}
        style={{ background: BLUE }}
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
    <SplitScreen
      palette={palette}
      minHeight="90vh"
      visualSide="right"
      visual={
        <div className="relative w-full h-full flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(135deg, ${NAVY} 0%, ${NAVY} 30%, #0f2436 55%, #0d2b30 75%, ${NAVY} 100%)` }}
          />
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(ellipse 60% 50% at 20% 20%, ${BLUE}20, transparent 60%), radial-gradient(ellipse 60% 50% at 80% 80%, ${CYAN}1a, transparent 60%)` }}
          />
          <div className="relative z-10">
            <ToothPortrait />
          </div>
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: PORCELAIN }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${PORCELAIN}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: PORCELAIN }} className="font-bold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BLUE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services — S4 NumberedEditorial */}
      <FadeUp>
        <NumberedEditorial
          id="services"
          items={data.services}
          palette={palette}
          title="Our Services"
          subtitle={`Dental care for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="How It Works" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="What Patients Say" />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Love Your Smile?"
        subline={`Serving ${data.city}, ${data.state} — gentle, painless care`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${PORCELAIN}66`, borderTop: `1px solid ${PORCELAIN}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
