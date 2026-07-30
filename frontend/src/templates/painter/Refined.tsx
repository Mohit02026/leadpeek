import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Paintbrush, ShieldCheck, Star, CheckCircle2 } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CREAM = '#F5F1EA'
const INK = '#1A1A1A'
const GREEN = '#2D6A4F'
const SAGE = '#8FA98A'

const palette: SectionPalette = {
  accent: GREEN,
  text: INK,
  textMuted: `${INK}cc`,
  surface: `${INK}05`,
  surfaceBorder: `${INK}14`,
  pageBg: CREAM,
  displayFont: SERIF,
  bodyFont: SANS,
}


const trustBadges: TrustBadgeDef[] = [
  { label: '16+ Years Experience', icon: Paintbrush },
  { label: '340+ 5-Star Reviews', icon: Star },
  { label: '1,200+ Projects Completed', icon: CheckCircle2 },
  { label: '100% Satisfaction Guarantee', icon: ShieldCheck },
]

const serviceIcons = [Paintbrush, ShieldCheck, CheckCircle2]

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

// ─── Hero visual — half-painted wall conveyed as a static two-tone split, single breathing glow ─
//
// No WebGL, no roller mesh. The "wall" is suggested by a vertical split: primer
// cream on the left, deep painter's green on the right, blended through a soft
// diagonal seam — reading as "the roller stopped here." Premium feel comes from
// typography and restraint, not motion.

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* two-tone split wall, soft diagonal seam where the roller stopped */}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(100deg, ${CREAM} 0%, ${CREAM} 46%, ${GREEN} 58%, ${GREEN} 100%)`,
        }}
      />
      {/* soften the seam itself so the transition reads as blended paint, not a hard edge */}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(100deg, transparent 40%, ${CREAM}66 50%, ${GREEN}66 56%, transparent 64%)`,
        }}
      />
      {/* faint baseboard line to ground the "wall" metaphor */}
      <div className="absolute bottom-0 left-0 right-0 h-2" style={{ background: `${INK}0d` }} />

      {/* single subtle breathing glow, centered on the seam */}
      <div
        className="absolute rounded-full"
        style={{
          width: 600,
          height: 600,
          left: '52%',
          top: '45%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${SAGE}33, transparent 70%)`,
          filter: 'blur(50px)',
          animation: 'refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.08); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// H2 SplitScreen reads best with left/center-neutral copy — no more
// text-center/mx-auto here, the wrapper's own column handles positioning.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="max-w-lg" style={{ color: INK }}>
      <p style={{ fontFamily: SANS, color: GREEN }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${INK}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: GREEN }}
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
      visualSide="right"
      visual={<RefinedHeroVisual />}
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CREAM, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}cc`, borderColor: `${INK}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GREEN }}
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

      {/* Services — S5 HorizontalScroll */}
      <FadeUp>
        <HorizontalScroll
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Our Services"
          subtitle={`Painting craftsmanship for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </FadeUp>

      {/* Process — P1 VerticalNumbered */}
      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={palette} />
      </FadeUp>

      {/* Testimonials — T4 SplitFeatured */}
      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={palette} />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Transform Your Space?"
        subline={`Serving ${data.city}, ${data.state} — free color consultation, call now`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${INK}66`, borderTop: `1px solid ${INK}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
