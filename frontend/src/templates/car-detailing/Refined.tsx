import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Sparkles, Droplets, ShieldCheck, Car, Truck, Gem, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Manrope Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INK = '#0B0C10'
const GLOSS = '#17191E'
const CHROME = '#D7DBE2'
const BLUE = '#2F6FFF'
const TEXT = '#ECEEF2'

const palette: SectionPalette = {
  accent: BLUE,
  accent2: CHROME,
  text: TEXT,
  textMuted: `${TEXT}b3`,
  surface: `${CHROME}0d`,
  surfaceBorder: `${CHROME}1a`,
  pageBg: INK,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Mobile Detailing Available', icon: Truck },
  { label: 'Ceramic Coating Options', icon: Gem },
  { label: 'Satisfaction Guaranteed', icon: BadgeCheck },
]

const serviceIcons = [Sparkles, Droplets, ShieldCheck, Car, Truck]

const CAR_PATH =
  'M 410 232 C 415 232 417 222 415 210 C 413 198 408 192 402 189 Q 350 172 300 168 Q 275 140 255 120 L 150 118 Q 120 118 100 152 Q 78 168 68 182 C 63 190 61 198 62 206 C 63 218 65 226 68 232 L 130 232 Q 150 176 170 232 L 325 232 Q 345 176 365 232 Z'

const CABIN_GLASS_PATH =
  'M 296 166 L 258 122 L 152 120 L 108 150 L 150 160 L 200 138 L 250 140 L 288 172 Z'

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

// ─── Hero — calm, already-showroom-clean car; smooth, glossy, no dust ───────
// Per tier convention: Refined shows the resolved end-state of the concept
// (a flawless, glossy, dust-free car body) rather than re-telling the
// dust-to-shine transformation like the other two tiers. Only one slow
// ambient glow breathes; everything else is static.

function ShowroomIllustration() {
  return (
    <svg viewBox="0 0 460 320" className="w-full h-full" role="img" aria-label="A clean, glossy, showroom-ready car body">
      <defs>
        <linearGradient id="detailing-refined-gloss" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2a2d34" />
          <stop offset="45%" stopColor={GLOSS} />
          <stop offset="100%" stopColor="#050608" />
        </linearGradient>
        <linearGradient id="detailing-refined-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="detailing-refined-clip">
          <path d={CAR_PATH} />
        </clipPath>
      </defs>

      {/* smooth, unified paint — no dust film, no water beads */}
      <g clipPath="url(#detailing-refined-clip)">
        <rect x={0} y={0} width={460} height={320} fill="url(#detailing-refined-gloss)" />
        <rect x={0} y={0} width={460} height={320} fill="url(#detailing-refined-sheen)" />
        {/* fixed specular highlight band, resting rather than sweeping */}
        <rect x={190} y={100} width={54} height={150} fill={CHROME} opacity={0.14} transform="skewX(-12)" />
      </g>
      <path d={CAR_PATH} fill="none" stroke="#050608" strokeWidth={1.5} />

      {/* cabin glass */}
      <path d={CABIN_GLASS_PATH} fill="#0C1016" opacity={0.94} />

      {/* wheels */}
      <circle cx={150} cy={232} r={40} fill="#0B0B0D" />
      <circle cx={150} cy={232} r={22} fill={CHROME} opacity={0.85} />
      <circle cx={345} cy={232} r={40} fill="#0B0B0D" />
      <circle cx={345} cy={232} r={22} fill={CHROME} opacity={0.85} />

      {/* static chrome trim strip along the beltline */}
      <rect x={90} y={196} width={310} height={5} rx={2.5} fill={CHROME} opacity={0.85} />

      {/* electric-blue accent strips, front and rear */}
      <rect x={400} y={205} width={14} height={6} rx={2} fill={BLUE} />
      <rect x={64} y={205} width={12} height={6} rx={2} fill={BLUE} />
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(135deg, ${INK} 0%, ${INK} 30%, #10151f 55%, #131a26 75%, ${INK} 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${BLUE}22, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${CHROME}14, transparent 60%)`,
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
          background: `radial-gradient(circle, ${BLUE}14, transparent 70%)`,
          filter: 'blur(55px)',
          animation: 'detailing-refined-breathe 7s ease-in-out infinite',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-90">
          <ShowroomIllustration />
        </div>
      </div>
      <style>{`
        @keyframes detailing-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.85; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="detailing-refined-breathe"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <p style={{ fontFamily: SANS, color: TEXT }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-80">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: `${TEXT}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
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
    <div style={{ fontFamily: SANS, background: INK, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INK}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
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
          title="Detailing Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      {/* Process — P2 HorizontalTimeline */}
      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="How We Get You Showroom-Ready" />
      </FadeUp>

      {/* Testimonials — T1 GridCards */}
      <FadeUp>
        <GridCards items={data.testimonials} palette={palette} title="What Our Customers Say" />
      </FadeUp>

      {/* FAQ — F2 Accordion */}
      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Detailing Questions" />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Book Your Shine."
        subline={`Mobile detailing and ceramic coating for ${data.city}, ${data.state} — satisfaction guaranteed.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${TEXT}66`, borderTop: `1px solid ${TEXT}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
