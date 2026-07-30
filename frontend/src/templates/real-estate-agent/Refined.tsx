import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Home, Search, KeyRound, FileCheck, Handshake, BadgeCheck, MapPin, Calculator } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import Accordion from '../shared/sections/faq/Accordion'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const AMBER = '#B45309'
const GOLD = '#FCD34D'
const IVORY = '#F3EFE6'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: GOLD,
  text: IVORY,
  textMuted: `${IVORY}b3`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Realtor', icon: BadgeCheck },
  { label: 'Local Market Expert', icon: MapPin },
  { label: 'Free Home Valuation', icon: Calculator },
]

const serviceIcons = [Home, Search, KeyRound, FileCheck, Handshake]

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

// ─── Hero — calm, already-materialized home; no wireframe/build transition ──
// Per tier convention: Refined shows the resolved end-state of the concept
// (a fully solid, detailed house with lit windows and grown-in landscaping)
// rather than re-telling the wireframe-to-solid transformation of the other
// two tiers. Only one slow ambient window-glow breathes; everything else is
// static.

function MaterializedHouseIllustration() {
  return (
    <svg viewBox="0 0 480 340" className="w-full h-full" role="img" aria-label="A fully-built home with warmly lit windows and landscaping">
      <defs>
        <linearGradient id="re-refined-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={NAVY} />
          <stop offset="100%" stopColor="#161e34" />
        </linearGradient>
        <radialGradient id="re-refined-window-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={GOLD} stopOpacity="0.9" />
          <stop offset="100%" stopColor={GOLD} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={480} height={340} fill="url(#re-refined-sky)" />

      {/* ground */}
      <ellipse cx={240} cy={296} rx={190} ry={26} fill="#3f6b40" />

      {/* porch block + lean-to roof */}
      <rect x={70} y={210} width={90} height={80} fill="#C2895D" />
      <polygon points="60,210 170,210 160,190 70,190" fill="#2b241f" />
      <rect x={95} y={250} width={30} height={40} fill="#3b2a1a" />
      <rect x={138} y={225} width={22} height={26} fill="#1a2436" />
      <circle cx={149} cy={238} r={16} fill="url(#re-refined-window-glow)" className="re-refined-window-pulse" />

      {/* main house body + gable roof + chimney */}
      <rect x={170} y={160} width={220} height={130} fill="#C99464" />
      <polygon points="155,160 405,160 280,95" fill="#2b241f" />
      <rect x={335} y={100} width={16} height={55} fill="#7c3f2e" />

      {/* windows — irregular sizes, warmly lit, mullion cross */}
      {[
        { x: 196, y: 195, w: 34, h: 40 },
        { x: 250, y: 200, w: 30, h: 36 },
        { x: 306, y: 192, w: 36, h: 42 },
      ].map((w, i) => (
        <g key={i}>
          <circle cx={w.x + w.w / 2} cy={w.y + w.h / 2} r={w.w * 0.85} fill="url(#re-refined-window-glow)" className="re-refined-window-pulse" style={{ animationDelay: `${i * 0.6}s` }} />
          <rect x={w.x} y={w.y} width={w.w} height={w.h} fill="#1a2436" stroke={GOLD} strokeWidth={1} />
          <rect x={w.x} y={w.y} width={w.w} height={w.h} fill={GOLD} opacity={0.55} />
          <line x1={w.x + w.w / 2} y1={w.y} x2={w.x + w.w / 2} y2={w.y + w.h} stroke={GOLD} strokeWidth={1} opacity={0.7} />
          <line x1={w.x} y1={w.y + w.h / 2} x2={w.x + w.w} y2={w.y + w.h / 2} stroke={GOLD} strokeWidth={1} opacity={0.7} />
        </g>
      ))}
      <rect x={138} y={225} width={22} height={26} fill={GOLD} opacity={0.5} />

      {/* landscaping — two tree species + hedges, irregular sizes/positions */}
      <g>
        <rect x={86} y={278} width={8} height={22} fill="#4a3420" />
        <polygon points="90,240 74,278 106,278" fill="#2f5233" />
        <polygon points="90,255 78,282 102,282" fill="#356439" />
      </g>
      <g>
        <rect x={406} y={272} width={8} height={20} fill="#4a3420" />
        <circle cx={410} cy={258} r={20} fill="#3c6b3f" />
      </g>
      <g>
        <rect x={436} y={280} width={7} height={20} fill="#4a3420" />
        <polygon points="440,245 426,280 454,280" fill="#2f5233" />
      </g>
      <ellipse cx={175} cy={296} rx={22} ry={13} fill="#3c6b3f" />
      <ellipse cx={320} cy={300} rx={17} ry={10} fill="#3c6b3f" />
      <ellipse cx={55} cy={294} rx={14} ry={9} fill="#3c6b3f" />
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(135deg, ${NAVY} 0%, ${NAVY} 30%, #1a2436 55%, #20283d 75%, ${NAVY} 100%)` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${AMBER}1c, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${GOLD}16, transparent 60%)` }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-95">
          <MaterializedHouseIllustration />
        </div>
      </div>
      <style>{`
        @keyframes re-refined-window-pulse {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 0.9; }
        }
        .re-refined-window-pulse { animation: re-refined-window-pulse 6s ease-in-out infinite; transform-origin: center; }
        @media (prefers-reduced-motion: reduce) {
          .re-refined-window-pulse { animation: none !important; opacity: 0.75; }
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
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <p style={{ fontFamily: SANS, color: GOLD }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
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
        style={{ background: AMBER }}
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
    <div style={{ fontFamily: SANS, background: NAVY, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services — S2 AlternatingRows */}
      <FadeUp>
        <AlternatingRows
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="How We Help You Move"
          subtitle={`Real estate services for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why Work With ${data.business_name}`} />
      </FadeUp>

      {/* Process — P3 StepWheel */}
      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="Your Path to Home" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </FadeUp>

      {/* FAQ — F2 Accordion */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Make Your Move?"
        subline={`Free, no-obligation home valuation for ${data.city}, ${data.state}.`}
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
