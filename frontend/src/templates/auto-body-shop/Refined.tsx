import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Car, Wrench, Hammer, ShieldCheck, Sparkles, ClipboardCheck, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#16181D'
const RED = '#B91C1C'
const CHROME = '#E5E7EB'

const palette: SectionPalette = {
  accent: RED,
  accent2: CHROME,
  text: CHROME,
  textMuted: `${CHROME}b3`,
  surface: `${CHROME}08`,
  surfaceBorder: `${CHROME}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Insurance Approved', icon: ShieldCheck },
  { label: 'Free Estimates', icon: ClipboardCheck },
  { label: 'Lifetime Warranty', icon: Award },
]

const serviceIcons = [Car, Hammer, Wrench, ShieldCheck, Sparkles]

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

// ─── Hero — calm, already-restored panel; smooth, glossy, no dent at all ────
// Per tier convention: Refined shows the resolved end-state of the concept
// (a flawless, glossy body panel — no dent, no scuff) rather than re-telling
// the dent-to-shape transformation like the other two tiers. Only one slow
// ambient glow breathes; everything else is static.

function RestoredIllustration() {
  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A smooth, glossy, fully restored car body panel">
      <defs>
        <linearGradient id="bodyshop-refined-gloss" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E23B3B" />
          <stop offset="45%" stopColor={RED} />
          <stop offset="100%" stopColor="#7f1414" />
        </linearGradient>
        <linearGradient id="bodyshop-refined-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* smooth, unified panel — no dent, no scuffing */}
      <rect x={40} y={40} width={380} height={240} rx={18} fill="url(#bodyshop-refined-gloss)" stroke="#5c1414" strokeWidth={1.5} />
      <rect x={40} y={40} width={380} height={240} rx={18} fill="url(#bodyshop-refined-sheen)" />

      {/* static chrome trim strip, ordinary bodyline detail */}
      <rect x={56} y={246} width={348} height={7} rx={3.5} fill={CHROME} opacity={0.9} />

      {/* fixed specular highlight band, resting rather than sweeping */}
      <rect x={150} y={40} width={46} height={240} rx={18} fill={CHROME} opacity={0.16} transform="skewX(-10)" />
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, ${CHARCOAL} 0%, ${CHARCOAL} 30%, #23181a 55%, #2c1c1e 75%, ${CHARCOAL} 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${RED}22, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${CHROME}14, transparent 60%)`,
        }}
      />
      {/* single subtle breathing glow */}
      <div
        className="absolute rounded-full"
        style={{
          width: 620,
          height: 620,
          left: '52%',
          top: '48%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${CHROME}12, transparent 70%)`,
          filter: 'blur(55px)',
          animation: 'bodyshop-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-90">
          <RestoredIllustration />
        </div>
      </div>
      <style>{`
        @keyframes bodyshop-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="bodyshop-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CHROME }}>
      <p style={{ fontFamily: SANS, color: CHROME }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-80">
        {data.tagline}
      </p>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${CHROME}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: RED }}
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
      visual={<RefinedHeroVisual />}
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: CHROME }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${CHROME}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: CHROME }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services — S5 HorizontalScroll */}
      <FadeUp>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Collision & Bodywork Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="From Damage to Done" />
      </FadeUp>

      {/* Testimonials — T4 SplitFeatured */}
      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Our Customers Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Body Shop Questions" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Restore It Like New."
        subline={`Free estimates for ${data.city}, ${data.state} — insurance-approved repairs, backed by our lifetime warranty.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CHROME}66`, borderTop: `1px solid ${CHROME}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
