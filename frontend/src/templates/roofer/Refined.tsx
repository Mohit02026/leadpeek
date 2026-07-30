import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, BadgeCheck, HomeIcon, Star } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import Checklist from '../shared/sections/benefits/Checklist'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1C2027'
const CEDAR = '#8B5A2B'
const STORM = '#3D6B8C'
const STONE = '#E8E4DC'

const palette: SectionPalette = {
  accent: CEDAR,
  accent2: STORM,
  text: STONE,
  textMuted: `${STONE}cc`,
  surface: `${STONE}08`,
  surfaceBorder: `${STONE}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}


const trustBadges: TrustBadgeDef[] = [
  { label: '22+ Years Experience', icon: BadgeCheck },
  { label: '3,400+ Roofs Installed', icon: HomeIcon },
  { label: '510+ 5-Star Reviews', icon: Star },
  { label: '25-Year Warranty', icon: ShieldCheck },
]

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

// ─── Hero — static charcoal-to-storm-blue gradient, single ambient glow ──────

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, ${CHARCOAL} 0%, ${CHARCOAL} 30%, #223347 55%, #2c4a5e 75%, ${CHARCOAL} 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 60% 50% at 20% 20%, ${CEDAR}26, transparent 60%), radial-gradient(ellipse 60% 50% at 80% 80%, ${STORM}33, transparent 60%)`,
        }}
      />
      {/* single subtle breathing glow */}
      <div
        className="absolute rounded-full"
        style={{
          width: 600,
          height: 600,
          left: '50%',
          top: '45%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${STONE}14, transparent 70%)`,
          filter: 'blur(50px)',
          animation: 'roofer-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes roofer-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.08); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="roofer-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment now comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: STONE }}>
      <p style={{ fontFamily: SANS, color: STORM }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${STONE}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: CEDAR }}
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
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: STONE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${STONE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: STONE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CEDAR }}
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
          items={data.services}
          palette={palette}
          title="Our Services"
          subtitle={`Roofing care for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B1 Checklist */}
      <FadeUp>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} />
      </FadeUp>

      {/* Testimonials — T1 GridCards */}
      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />
      </FadeUp>

      {/* FAQ — F2 Accordion */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} />
      </FadeUp>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Protect What Matters Most"
        subline={`Serving ${data.city}, ${data.state} — free inspection, fast estimates`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${STONE}66`, borderTop: `1px solid ${STONE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
