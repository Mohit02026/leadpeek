import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Gavel, Landmark, Award, ShieldCheck, Star, BookOpenCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#161311'
const BRASS = '#A8834A'
const BRASS_SOFT = '#C9A66B'
const IVORY = '#EDE8DE'

const palette: SectionPalette = {
  accent: BRASS,
  accent2: BRASS_SOFT,
  text: IVORY,
  textMuted: `${IVORY}b3`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'State Bar Certified', icon: Landmark },
  { label: '15+ Years of Practice', icon: Award },
  { label: 'Free Case Consultation', icon: Gavel },
  { label: '500+ Cases Resolved', icon: ShieldCheck },
  { label: '5-Star Client Reviews', icon: Star },
]

const serviceIcons = [Gavel, ShieldCheck, Landmark, Award, BookOpenCheck]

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

// ─── Hero — calm, already-healed marble; a resting gavel, minimal motion ─────
// Per tier convention: Refined shows the resolved end-state of the concept
// (smooth, unified marble — no cracks at all, gavel already down and at
// rest) rather than re-telling the strike/heal transformation like the other
// two tiers. Only one slow ambient glow breathes; everything else is static.

function ResolvedIllustration() {
  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A gavel resting on a smooth, unified marble surface">
      <defs>
        <linearGradient id="lawyer-refined-marble" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E9E4D8" />
          <stop offset="100%" stopColor="#CFC7B6" />
        </linearGradient>
        <linearGradient id="lawyer-refined-gloss" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* smooth, unified marble slab — no cracks */}
      <rect x={40} y={210} width={380} height={70} rx={10} fill="url(#lawyer-refined-marble)" stroke="#a89f8c" strokeWidth={1.25} />
      <path d="M70,225 Q160,245 230,232 T400,255" stroke="#b3aa97" strokeWidth={1} fill="none" opacity={0.5} />
      <path d="M90,268 Q200,255 300,270 T410,262" stroke="#b3aa97" strokeWidth={1} fill="none" opacity={0.4} />
      <rect x={40} y={210} width={380} height={70} rx={10} fill="url(#lawyer-refined-gloss)" />

      {/* sound block */}
      <ellipse cx={230} cy={210} rx={44} ry={12} fill="#2b1f16" />
      <ellipse cx={230} cy={205} rx={44} ry={10} fill={BRASS} opacity={0.9} />

      {/* gavel — already resting, head down on the block */}
      <g>
        <rect x={224} y={104} width={12} height={90} rx={5} fill="#4a3420" />
        <circle cx={230} cy={104} r={9} fill="#4a3420" />
        <rect x={221} y={190} width={18} height={8} rx={3} fill={BRASS} />
        <rect x={184} y={198} width={92} height={52} rx={12} fill="#3b2a1a" />
        <rect x={184} y={198} width={12} height={52} rx={5} fill={BRASS} />
        <rect x={264} y={198} width={12} height={52} rx={5} fill={BRASS} />
      </g>
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, ${CHARCOAL} 0%, ${CHARCOAL} 30%, #251d14 55%, #2f2417 75%, ${CHARCOAL} 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${BRASS}22, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${BRASS_SOFT}1c, transparent 60%)`,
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
          background: `radial-gradient(circle, ${IVORY}12, transparent 70%)`,
          filter: 'blur(55px)',
          animation: 'lawyer-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-90">
          <ResolvedIllustration />
        </div>
      </div>
      <style>{`
        @keyframes lawyer-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="lawyer-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: IVORY }}>
      <p style={{ fontFamily: SANS, color: BRASS_SOFT }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${IVORY}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: BRASS }}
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
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BRASS }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services — S3 BentoGrid */}
      <FadeUp>
        <BentoGrid
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Areas of Practice"
          subtitle={`Legal representation for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why Clients Choose ${data.business_name}`} />
      </FadeUp>

      {/* Process — P1 VerticalNumbered */}
      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={palette} title="How We Resolve Your Case" />
      </FadeUp>

      {/* Testimonials — T3 MarqueeTicker */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* Trust — TR2 BadgeRow (standalone) */}
      <FadeUp>
        <TrustBadgeRow badges={trustBadges} palette={palette} id="trust" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Every Case Deserves Resolution."
        subline={`Free consultation for ${data.city}, ${data.state} — no obligation, no pressure.`}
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
