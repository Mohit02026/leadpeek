import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Sparkles, Droplets, Wind, Home, Leaf, ShieldCheck, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#12181A'
const MINT = '#4FD9C4'
const ICE = '#E4F5F0'

const palette: SectionPalette = {
  accent: MINT,
  accent2: ICE,
  text: ICE,
  textMuted: `${ICE}b3`,
  surface: `${ICE}0d`,
  surfaceBorder: `${ICE}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Bonded & Insured', icon: ShieldCheck },
  { label: 'Eco-Friendly Products Available', icon: Leaf },
  { label: 'Satisfaction Guaranteed', icon: BadgeCheck },
]

const serviceIcons = [Sparkles, Droplets, Wind, Home, Leaf]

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

// ─── Hero — calm, already-clean floor; smooth glossy finish, no motes in
// flight ───────────────────────────────────────────────────────────────────
// Per tier convention: Refined shows the resolved end-state of the concept
// (a floor already brightened to a glossy finish, baseboard already clean)
// rather than re-telling the debris-converges-to-a-point transformation like
// the other two tiers. Two faint, static, almost-vanished specks near the
// frame's edge are the only nod to the story — everything else is settled.
// Only one slow ambient glow breathes; no motes travel, no sheen sweeps.

const FLOOR_POLY = `40,300 90,150 370,150 420,300`
const BASEBOARD_POLY = `90,150 370,150 366,140 94,140`

function CleanFloorIllustration() {
  return (
    <svg viewBox="0 0 460 340" className="w-full h-full" role="img" aria-label="A clean, glossy floor with a hint of baseboard, fully finished">
      <defs>
        <linearGradient id="housecleaning-refined-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor={ICE} />
          <stop offset="100%" stopColor="#c9dfd9" />
        </linearGradient>
        <linearGradient id="housecleaning-refined-baseboard" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f4fbf9" />
          <stop offset="100%" stopColor={ICE} />
        </linearGradient>
      </defs>

      {/* floor — clean, glossy ice-white finish */}
      <polygon points={FLOOR_POLY} fill="url(#housecleaning-refined-floor)" stroke="#a9c4bd" strokeWidth={1.5} strokeLinejoin="round" />
      {/* soft specular highlight reading as gloss */}
      <polygon points="150,175 210,175 175,270 130,270" fill="#ffffff" opacity={0.35} />

      {/* baseboard hint — already clean */}
      <polygon points={BASEBOARD_POLY} fill="url(#housecleaning-refined-baseboard)" stroke="#9fbdb5" strokeWidth={1} strokeLinejoin="round" />

      {/* two faint, nearly-vanished specks near the frame's edge — the only
          nod to the debris-convergence story, otherwise fully settled */}
      <circle cx={412} cy={104} r={2.2} fill="#5E6461" opacity={0.35} />
      <circle cx={424} cy={118} r={1.4} fill="#4B5250" opacity={0.22} />
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(135deg, ${BASE} 0%, ${BASE} 32%, #16302b 58%, #1a3b34 78%, ${BASE} 100%)` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${MINT}22, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${ICE}14, transparent 60%)` }}
      />
      <GlowShapes />
      {/* single subtle breathing mist glow */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 560,
          left: '52%',
          top: '46%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${MINT}16, transparent 70%)`,
          filter: 'blur(55px)',
          animation: 'housecleaning-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-90">
          <CleanFloorIllustration />
        </div>
      </div>
      <style>{`
        @keyframes housecleaning-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="housecleaning-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

function GlowShapes() {
  return (
    <>
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 560, height: 560, left: '4%', top: '52%', background: `radial-gradient(circle, ${MINT}20, transparent 70%)`, filter: 'blur(70px)' }}
      />
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 460, height: 460, right: '2%', top: '18%', background: `radial-gradient(circle, ${ICE}18, transparent 70%)`, filter: 'blur(60px)' }}
      />
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 640, height: 640, left: '32%', bottom: '-260px', background: `radial-gradient(circle, ${MINT}1c, transparent 70%)`, filter: 'blur(80px)' }}
      />
    </>
  )
}

function BeamCta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="housecleaning-cta-beam inline-flex">
      <span
        className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 text-base font-semibold housecleaning-cta-beam-inner"
        style={{ fontFamily: SANS, background: MINT, color: BASE }}
      >
        {children}
      </span>
    </a>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative flex flex-col items-center text-center max-w-2xl px-6" style={{ color: ICE }}>
      <div
        className="absolute -inset-x-10 -inset-y-8 -z-10 pointer-events-none"
        style={{ background: `radial-gradient(ellipse 70% 65% at 50% 50%, ${BASE}b3, transparent 72%)` }}
      />
      <p style={{ fontFamily: SANS, color: ICE }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-80">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY, textShadow: `0 2px 24px ${BASE}` }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${ICE}c9`, textShadow: `0 1px 16px ${BASE}` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <BeamCta href={`tel:${data.phone}`}>
        <Phone size={18} />
        {data.hero.cta}
      </BeamCta>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <section className="relative" style={{ minHeight: '100vh' }}>
      <RefinedHeroVisual />
      <div className="relative z-10 min-h-screen flex items-center justify-center">
        <HeroCopy data={data} />
      </div>
    </section>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: BASE, color: ICE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${ICE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: ICE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: MINT, color: BASE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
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

      {/* Services — S5 HorizontalScroll */}
      <FadeUp>
        <HorizontalScroll
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Cleaning Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B3 ComparisonTable */}
      <FadeUp>
        <ComparisonTable
          items={data.benefits}
          palette={palette}
          businessName={data.business_name}
          title={`Why ${data.city} Chooses ${data.business_name}`}
        />
      </FadeUp>

      {/* Process — P2 HorizontalTimeline */}
      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="Our Cleaning Process" />
      </FadeUp>

      {/* Testimonials — T3 MarqueeTicker */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Cleaning Questions" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Come Home To Clean."
        subline={`Bonded & insured cleaning for ${data.city}, ${data.state} — eco-friendly products available, satisfaction guaranteed.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${ICE}66`, borderTop: `1px solid ${ICE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>

      <style>{`
        .housecleaning-cta-beam {
          position: relative;
          border-radius: 9999px;
          padding: 2px;
          overflow: hidden;
        }
        .housecleaning-cta-beam::before {
          content: '';
          position: absolute;
          inset: -45%;
          background: conic-gradient(from 0deg, ${MINT}, ${ICE} 30%, transparent 55%, ${MINT} 100%);
          animation: housecleaning-cta-spin 5s linear infinite;
          z-index: 0;
        }
        .housecleaning-cta-beam-inner {
          position: relative;
          z-index: 1;
        }
        @keyframes housecleaning-cta-spin {
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .housecleaning-cta-beam::before { animation: none; }
        }
      `}</style>
    </div>
  )
}
