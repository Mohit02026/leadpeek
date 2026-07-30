import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, CheckCircle2, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FramedObject from '../shared/hero/FramedObject'
import type { SectionPalette } from '../shared/sections/types'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import Accordion from '../shared/sections/faq/Accordion'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INDIGO = '#0B1126'
const STEEL = '#1E3A8A'
const SKY = '#93C5FD'
const FROST = '#EAF0FF'
const PUPIL = '#040611'

// Shared palette reused across every below-the-fold section component so the
// generic layouts still read as this template's own identity.
const palette: SectionPalette = {
  accent: STEEL,
  accent2: SKY,
  text: FROST,
  textMuted: `${FROST}99`,
  surface: `${FROST}08`,
  surfaceBorder: `${FROST}14`,
  pageBg: INDIGO,
  displayFont: DISPLAY,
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

// ─── Static, calmly lit eye illustration — already sharp, minimal motion ─────
// Independently designed for SVG's Y-down coordinate space (no formula reuse
// from Cinematic.tsx's 3D Y-up scene). Unlike Dynamic's looping blur/sharpen,
// this tier stays fully in focus at all times — only the ambient glow behind
// it breathes gently.

function EyePortrait() {
  return (
    <div className="relative w-72 h-56 md:w-96 md:h-72 mx-auto">
      <div
        className="absolute rounded-full"
        style={{
          width: '120%',
          height: '140%',
          left: '-10%',
          top: '-20%',
          background: `radial-gradient(circle, ${STEEL}2a, transparent 68%)`,
          filter: 'blur(30px)',
          animation: 'opt-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <svg viewBox="0 0 200 130" className="relative w-full h-full drop-shadow-2xl overflow-visible">
        <defs>
          <linearGradient id="opt-refined-sclera" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor={FROST} />
          </linearGradient>
          <radialGradient id="opt-refined-iris" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor={SKY} />
            <stop offset="65%" stopColor={STEEL} />
            <stop offset="100%" stopColor="#132456" />
          </radialGradient>
          <linearGradient id="opt-refined-highlight" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        <path
          d="M6 65 C 40 15, 160 15, 194 65 C 160 115, 40 115, 6 65 Z"
          fill="url(#opt-refined-sclera)"
          stroke={`${INDIGO}18`}
          strokeWidth="1.5"
        />
        <circle cx="100" cy="65" r="32" fill="url(#opt-refined-iris)" />
        <circle cx="100" cy="65" r="32" fill="none" stroke={SKY} strokeWidth="1" opacity="0.6" />
        <circle cx="100" cy="65" r="13" fill={PUPIL} />
        <ellipse cx="88" cy="53" rx="9" ry="6" fill="url(#opt-refined-highlight)" opacity="0.9" />
        <path d="M10 63 C 44 22, 156 22, 190 63" fill="none" stroke={`${INDIGO}2a`} strokeWidth="2" />
      </svg>

      {/* soft grounding glow beneath, echoing a pedestal without any motion */}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-[50%]"
        style={{ bottom: '-4%', width: '55%', height: '8%', background: `radial-gradient(ellipse, ${SKY}30, transparent 72%)`, filter: 'blur(4px)' }}
      />
      <style>{`
        @keyframes opt-refined-breathe {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="opt-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// ─── Hero visual — atmosphere backdrop + the eye illustration, sized to fill
// FramedObject's bounded frame instead of the old full-bleed section. No
// padding, so the illustration reads edge-to-edge in the "viewfinder". ──────

function HeroVisual() {
  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(135deg, ${INDIGO} 0%, ${INDIGO} 30%, #0f1d3d 55%, #0d2340 75%, ${INDIGO} 100%)` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 20% 20%, ${STEEL}26, transparent 60%), radial-gradient(ellipse 60% 50% at 80% 80%, ${SKY}1a, transparent 60%)` }}
      />
      <div className="relative z-10">
        <EyePortrait />
      </div>
    </div>
  )
}

// ─── Hero copy (DOM sibling, rendered beside the framed visual) ─────────────
// NOTE: left-aligned (not centered) now that it sits next to FramedObject's
// bounded viewfinder instead of floating over a full-bleed scene.

function HeroCopy({ data }: { data: PageData }) {
  // Cast needed: lucide-react's ForwardRefExoticComponent carries a `propTypes`
  // field whose Validator generic makes it structurally incompatible with the
  // shared component's plain `ComponentType<{size?,color?}>` prop type, even
  // though the icons are functionally interchangeable.
  const trustBadges = [
    { label: 'Licensed optometrist', icon: ShieldCheck },
    { label: 'Same-day exams available', icon: Clock },
    { label: 'Most insurance accepted', icon: CheckCircle2 },
  ] as unknown as TrustBadgeDef[]
  return (
    <div className="text-left" style={{ color: FROST }}>
      <p style={{ fontFamily: SANS, color: SKY }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-bold leading-[1.1] mb-6 tracking-tight">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${FROST}b3` }} className="text-lg mb-7 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <Integrated badges={trustBadges} palette={palette} />
      <a
        href={`tel:${data.phone}`}
        style={{ background: STEEL }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return <FramedObject palette={palette} visual={<HeroVisual />} copy={<HeroCopy data={data} />} />
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: INDIGO, color: FROST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INDIGO}cc`, borderColor: `${FROST}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: FROST }} className="font-bold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: STEEL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services */}
      <FadeUp>
        <AlternatingRows
          items={data.services}
          palette={palette}
          title="Our Services"
          subtitle={`Eye care for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits */}
      <FadeUp>
        <ComparisonTable
          items={data.benefits}
          palette={palette}
          businessName={data.business_name}
          title={`Why ${data.city} Trusts Us`}
        />
      </FadeUp>

      {/* Process */}
      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="How It Works" />
      </FadeUp>

      {/* Testimonials */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Patients Say" />
      </FadeUp>

      {/* FAQ */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner */}
      <SplitDecorative
        headline="See Life More Clearly"
        subline={`Serving ${data.city}, ${data.state} — licensed optometrist, same-day exams`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${FROST}66`, borderTop: `1px solid ${FROST}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
