import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Hammer, Ruler, Home, Building2, ShieldCheck, PencilRuler, Wallet } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SLATE = '#16191C'
const TEAL = '#4FA893'
const CREAM = '#EDE3D3'

const palette: SectionPalette = {
  accent: TEAL,
  accent2: CREAM,
  text: CREAM,
  textMuted: `${CREAM}b3`,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}1a`,
  pageBg: SLATE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed & Insured', icon: ShieldCheck },
  { label: 'Design-Build Service', icon: PencilRuler },
  { label: 'Financing Available', icon: Wallet },
]

const serviceIcons = [Hammer, Ruler, Home, Building2, ShieldCheck]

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

// ─── Hero — calm, already-renovated room corner; smooth, clean, no cracks ───
// Per tier convention: Refined shows the resolved end-state of the concept
// (a fully renovated room corner — clean teal walls, warm cream floor,
// fixtures already in place) rather than re-telling the worn-to-renovated
// wipe transformation like the other two tiers. Only one slow ambient glow
// breathes; everything else is static. Same flat isometric-corner geometry
// as the Dynamic tier's illustration, drawn once in its finished state.

const T = { x: 230, y: 70 }
const B = { x: 230, y: 195 }
const LT = { x: 78, y: 112 }
const LB = { x: 78, y: 238 }
const RT = { x: 382, y: 112 }
const RB = { x: 382, y: 238 }
const F = { x: 230, y: 302 }

const pt = (p: { x: number; y: number }) => `${p.x},${p.y}`

const WALL_SIDE_POLY = `${pt(T)} ${pt(LT)} ${pt(LB)} ${pt(B)}`
const WALL_BACK_POLY = `${pt(T)} ${pt(RT)} ${pt(RB)} ${pt(B)}`
const FLOOR_POLY = `${pt(B)} ${pt(LB)} ${pt(F)} ${pt(RB)}`

function RenovatedIllustration() {
  return (
    <svg viewBox="0 0 460 340" className="w-full h-full" role="img" aria-label="A fully renovated room corner with clean walls, floor, and fixtures">
      <defs>
        <linearGradient id="remodeler-refined-wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6bc7ac" />
          <stop offset="55%" stopColor={TEAL} />
          <stop offset="100%" stopColor="#2f7561" />
        </linearGradient>
        <linearGradient id="remodeler-refined-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#faf5ec" />
          <stop offset="100%" stopColor={CREAM} />
        </linearGradient>
      </defs>

      {/* floor — clean, warm cream tone */}
      <polygon points={FLOOR_POLY} fill="url(#remodeler-refined-floor)" stroke="#c9bda6" strokeWidth={1.5} strokeLinejoin="round" />

      {/* back wall — clean, saturated teal */}
      <polygon points={WALL_BACK_POLY} fill="url(#remodeler-refined-wall)" stroke="#204b3e" strokeWidth={1.5} strokeLinejoin="round" />
      {/* floating shelf accent, already in place */}
      <rect x={296} y={148} width={46} height={9} rx={2} fill={SLATE} stroke={CREAM} strokeWidth={1} />
      {/* recessed light disc, already in place */}
      <circle cx={320} cy={110} r={6} fill={CREAM} opacity={0.95} />

      {/* side wall — clean, saturated teal */}
      <polygon points={WALL_SIDE_POLY} fill="url(#remodeler-refined-wall)" stroke="#204b3e" strokeWidth={1.5} strokeLinejoin="round" />
      {/* recessed light disc, already in place */}
      <circle cx={110} cy={150} r={7} fill={CREAM} opacity={0.95} />
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, ${SLATE} 0%, ${SLATE} 30%, #1b2b26 55%, #223a32 75%, ${SLATE} 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${TEAL}22, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${CREAM}14, transparent 60%)`,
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
          background: `radial-gradient(circle, ${CREAM}12, transparent 70%)`,
          filter: 'blur(55px)',
          animation: 'remodeler-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-90">
          <RenovatedIllustration />
        </div>
      </div>
      <style>{`
        @keyframes remodeler-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="remodeler-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <p style={{ fontFamily: SANS, color: CREAM }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-80">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${CREAM}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: TEAL }}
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
    <div style={{ fontFamily: SANS, background: SLATE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${SLATE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TEAL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Trust — TR2 BadgeRow */}
      <FadeUp>
        <BadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      {/* Services — S3 BentoGrid */}
      <FadeUp>
        <BentoGrid
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Remodeling Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B1 Checklist */}
      <FadeUp>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </FadeUp>

      {/* Process — P1 VerticalNumbered */}
      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={palette} title="Our Remodeling Process" />
      </FadeUp>

      {/* Testimonials — T1 GridCards */}
      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Remodeling Questions" />
      </FadeUp>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Let's Reimagine Your Space."
        subline={`Design-build remodeling for ${data.city}, ${data.state} — licensed, insured, and financing available.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CREAM}66`, borderTop: `1px solid ${CREAM}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
