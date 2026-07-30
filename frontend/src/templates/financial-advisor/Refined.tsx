import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Coins, Award, Users, Landmark, ShieldCheck, PiggyBank, TrendingUp, Sprout } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import GridCards from '../shared/sections/testimonials/GridCards'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const EMERALD = '#064E3B'
const MINT = '#6EE7B7'
const GOLD = '#D4AF37'
const BARK = '#1D3327'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: MINT,
  accent2: EMERALD,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: '22+ Years Guiding Clients', icon: Award },
  { label: '1,900+ Clients Served', icon: Users },
  { label: '$180M+ Client Assets Guided', icon: Landmark },
  { label: 'Fiduciary, Licensed Advisor', icon: ShieldCheck },
]

const serviceIcons = [PiggyBank, TrendingUp, Landmark, ShieldCheck, Sprout]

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

// ─── Hero — the tree already fully grown, coins already settled at the base.
// No growth mechanic at all, no looping story beats — just one gentle
// ambient mint-glow pulse behind a calm, static illustration. Same hand
// placed, non-uniform coins/roots/branches/leaves as the other two tiers,
// just rendered in their finished state. ───────────────────────────────────

interface CoinDef { cx: number; cy: number; rx: number; ry: number; rot: number; mint: boolean }

const COINS: CoinDef[] = [
  { cx: 250, cy: 416, rx: 27, ry: 10, rot: 4, mint: false },
  { cx: 230, cy: 412, rx: 24, ry: 9, rot: -8, mint: false },
  { cx: 272, cy: 410, rx: 25, ry: 9, rot: 10, mint: true },
  { cx: 245, cy: 400, rx: 23, ry: 8.5, rot: -4, mint: false },
  { cx: 262, cy: 396, rx: 22, ry: 8, rot: 14, mint: false },
  { cx: 238, cy: 390, rx: 20, ry: 7.5, rot: -12, mint: true },
  { cx: 255, cy: 382, rx: 19, ry: 7, rot: 6, mint: false },
  { cx: 216, cy: 414, rx: 22, ry: 8, rot: -18, mint: false },
  { cx: 284, cy: 416, rx: 21, ry: 8, rot: 20, mint: false },
  { cx: 248, cy: 372, rx: 16, ry: 6, rot: -2, mint: true },
]

const ROOTS = [
  'M 250,412 Q 225,445 185,468',
  'M 250,412 Q 278,448 315,472',
  'M 250,412 Q 232,452 205,492',
  'M 250,412 Q 268,452 292,490',
  'M 250,412 Q 248,458 252,502',
  'M 250,412 Q 205,438 165,448',
]

const TRUNK = 'M 250,408 C 246,350 254,290 249,150'

const BRANCHES = [
  'M 250,340 Q 205,325 165,300',
  'M 248,305 Q 300,290 345,262',
  'M 252,270 Q 200,245 155,215',
  'M 249,235 Q 312,218 358,185',
  'M 251,200 Q 218,168 190,130',
  'M 248,175 Q 298,148 335,105',
  'M 250,150 Q 250,115 252,75',
]

interface LeafDef { cx: number; cy: number; rx: number; ry: number; rot: number; mint: boolean }

const LEAVES: LeafDef[] = [
  { cx: 165, cy: 300, rx: 14, ry: 7, rot: 20, mint: true },
  { cx: 185, cy: 313, rx: 12, ry: 6, rot: -10, mint: false },
  { cx: 145, cy: 292, rx: 11, ry: 5, rot: 35, mint: false },
  { cx: 345, cy: 262, rx: 13, ry: 6.5, rot: -15, mint: false },
  { cx: 322, cy: 278, rx: 12, ry: 6, rot: 12, mint: true },
  { cx: 360, cy: 248, rx: 10, ry: 5, rot: -30, mint: false },
  { cx: 155, cy: 215, rx: 14, ry: 7, rot: 8, mint: false },
  { cx: 178, cy: 232, rx: 11, ry: 5.5, rot: -22, mint: true },
  { cx: 135, cy: 205, rx: 10, ry: 5, rot: 18, mint: false },
  { cx: 358, cy: 185, rx: 13, ry: 6.5, rot: 25, mint: false },
  { cx: 332, cy: 202, rx: 12, ry: 6, rot: -8, mint: false },
  { cx: 375, cy: 168, rx: 10, ry: 5, rot: 15, mint: true },
  { cx: 190, cy: 130, rx: 13, ry: 6.5, rot: -18, mint: true },
  { cx: 208, cy: 150, rx: 11, ry: 5.5, rot: 22, mint: false },
  { cx: 172, cy: 115, rx: 10, ry: 5, rot: -6, mint: false },
  { cx: 335, cy: 105, rx: 13, ry: 6.5, rot: 12, mint: false },
  { cx: 312, cy: 125, rx: 11, ry: 5.5, rot: -25, mint: true },
  { cx: 352, cy: 88, rx: 10, ry: 5, rot: 20, mint: false },
  { cx: 252, cy: 75, rx: 13, ry: 6.5, rot: 5, mint: true },
  { cx: 250, cy: 100, rx: 11, ry: 5.5, rot: -14, mint: false },
  { cx: 268, cy: 68, rx: 10, ry: 5, rot: 24, mint: false },
]

function GrowthGlyph() {
  return (
    <svg viewBox="0 0 500 520" className="w-64 md:w-80 h-auto mx-auto" aria-hidden="true">
      {/* soil */}
      <ellipse cx={250} cy={430} rx={190} ry={26} fill={NAVY_DEEP} opacity={0.7} />

      {ROOTS.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={BARK} strokeWidth={4 - i * 0.2} strokeLinecap="round" />
      ))}

      <path d={TRUNK} fill="none" stroke={BARK} strokeWidth={14} strokeLinecap="round" />

      {BRANCHES.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={BARK} strokeWidth={7 - i * 0.4} strokeLinecap="round" />
      ))}

      {LEAVES.map((l, i) => (
        <ellipse
          key={i}
          cx={l.cx}
          cy={l.cy}
          rx={l.rx}
          ry={l.ry}
          fill={l.mint ? MINT : EMERALD}
          transform={`rotate(${l.rot} ${l.cx} ${l.cy})`}
        />
      ))}

      {COINS.map((c, i) => (
        <g key={i}>
          <ellipse cx={c.cx} cy={c.cy} rx={c.rx} ry={c.ry} fill={c.mint ? '#BFE8D4' : GOLD} transform={`rotate(${c.rot} ${c.cx} ${c.cy})`} stroke="#00000022" strokeWidth={1} />
          <ellipse cx={c.cx} cy={c.cy} rx={c.rx * 0.55} ry={c.ry * 0.5} fill="none" stroke={c.mint ? MINT : '#F2D97A'} strokeWidth={0.75} opacity={0.7} transform={`rotate(${c.rot} ${c.cx} ${c.cy})`} />
        </g>
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[55vh] flex items-center justify-center">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY} 100%)` }} />
      {/* single subtle breathing glow — the settled-growth mint highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 560,
          left: '50%',
          top: '48%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${MINT}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'fa-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes fa-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="fa-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10">
        <GrowthGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${EMERALD}40`, background: 'rgba(6,78,59,0.16)', color: MINT }}
      >
        <Coins size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: SERIF, color: TEXT }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: EMERALD }}
        className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
      <p style={{ color: TEXT_MUTED, fontFamily: SANS }} className="mt-6 text-xs uppercase tracking-wider">
        Fiduciary Standard · Licensed Advisor · Free Consultation
      </p>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,15,30,0.85)', borderColor: 'rgba(236,238,243,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: EMERALD }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The tree sits already grown, coins already
          settled — calm and near-static, no growth mechanic, no scroll tie-in. */}
      <SplitScreen palette={palette} visualSide="right" minHeight="85vh" visual={<RefinedHeroVisual />} copy={<HeroCopy data={data} />} />

      <FadeUp>
        <BadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      <FadeUp>
        <HorizontalScroll
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Our Services"
          subtitle={`Financial advisory services for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      <FadeUp>
        <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </FadeUp>

      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Work Together" />
      </FadeUp>

      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Clients Say" />
      </FadeUp>

      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <CenteredBand
        palette={palette}
        headline="Ready to Grow Your Financial Future?"
        subline={`Serving ${data.city}, ${data.state} — free consultation, no obligation`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
