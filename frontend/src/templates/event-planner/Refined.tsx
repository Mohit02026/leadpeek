import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, PartyPopper, Utensils, Music4, Camera as CameraIcon, Flower2, CalendarCheck, Handshake } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import Checklist from '../shared/sections/benefits/Checklist'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const AUBERGINE = '#211320'
const AUBERGINE_DEEP = '#170f18'
const GOLD = '#D4AF6A'
const BLUSH = '#E8B4C0'
const CREAM = '#F6EEE9'
const CREAM_MUTED = `${CREAM}b3`

const palette: SectionPalette = {
  accent: GOLD,
  accent2: BLUSH,
  text: CREAM,
  textMuted: CREAM_MUTED,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}14`,
  pageBg: AUBERGINE,
  displayFont: SERIF,
  bodyFont: SANS,
}

const TRUST_STATS: TrustStatDef[] = [
  { label: 'Events Planned', target: 450, suffix: '+' },
  { label: 'Vendor Partners', target: 60, suffix: '+' },
  { label: 'Years Coordinating', target: 12, suffix: '+' },
  { label: '5-Star Reviews', target: 300, suffix: '+' },
]

const serviceIcons = [PartyPopper, Utensils, Music4, CameraIcon, Flower2]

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

// ─── "The Reveal" (resolved) — the venue already fully dressed: every
// festoon bulb lit, every drape hung, every centerpiece in place. No
// build-in transition; per tier convention this shows the resolved
// end-state of the concept rather than re-telling the fill-in transform of
// the other two tiers. Only one slow ambient bulb-glow breathes; everything
// else — drapes, centerpieces, orbit accents — is static. ──────────────────

const VENUE_LEFT = 55
const VENUE_RIGHT = 425
const VENUE_TOP = 55
const FLOOR_TOP = 250
const FLOOR_BOTTOM = 278

interface StringDef { x1: number; y1: number; x2: number; y2: number; sagY: number; bulbCount: number }

const STRING_DEFS: StringDef[] = [
  { x1: 70, y1: 78, x2: 410, y2: 70, sagY: 60, bulbCount: 9 },
  { x1: 70, y1: 100, x2: 410, y2: 92, sagY: 46, bulbCount: 8 },
  { x1: 110, y1: 118, x2: 370, y2: 118, sagY: 30, bulbCount: 7 },
]

function quadPoint(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, t: number) {
  const mt = 1 - t
  return {
    x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
    y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2,
  }
}

interface DrapeDef { x: number; width: number; height: number }

const DRAPE_DEFS: DrapeDef[] = [
  { x: 110, width: 46, height: 195 },
  { x: 210, width: 50, height: 208 },
  { x: 300, width: 44, height: 190 },
  { x: 390, width: 46, height: 200 },
]
const DRAPE_TOP_Y = 62

interface CenterpieceDef { x: number; scale: number; orbitAngleDeg: number }

const CENTERPIECE_DEFS: CenterpieceDef[] = [
  { x: 150, scale: 1.0, orbitAngleDeg: 30 },
  { x: 270, scale: 0.85, orbitAngleDeg: 150 },
  { x: 360, scale: 1.1, orbitAngleDeg: 260 },
]
const CENTERPIECE_FLOOR_Y = FLOOR_TOP

function VaseGlyph() {
  return (
    <path
      d="M -14,0 L 14,0 C 12,-6 8,-9 7,-14 C 15,-24 19,-34 14,-44 C 10,-48 -10,-48 -14,-44 C -19,-34 -15,-24 -7,-14 C -8,-9 -12,-6 -14,0 Z"
      fill={GOLD}
    />
  )
}

function VenueDressedIllustration() {
  return (
    <svg viewBox="0 0 480 340" className="w-full h-full" role="img" aria-label="A fully dressed event venue with lit string lights, hanging drapery, and centerpieces">
      <defs>
        <linearGradient id="ep-refined-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={AUBERGINE} />
          <stop offset="100%" stopColor="#2a1a29" />
        </linearGradient>
        <radialGradient id="ep-refined-bulb-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={GOLD} stopOpacity="0.9" />
          <stop offset="100%" stopColor={GOLD} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={480} height={340} fill="url(#ep-refined-sky)" />

      {/* venue shell */}
      <rect x={VENUE_LEFT} y={FLOOR_TOP} width={VENUE_RIGHT - VENUE_LEFT} height={FLOOR_BOTTOM - FLOOR_TOP} fill={AUBERGINE_DEEP} />
      <rect x={VENUE_LEFT} y={VENUE_TOP} width={VENUE_RIGHT - VENUE_LEFT} height={FLOOR_TOP - VENUE_TOP} fill="none" stroke={GOLD} strokeOpacity={0.14} strokeDasharray="5 6" />

      {/* drapes — fully hung, static */}
      {DRAPE_DEFS.map((d, i) => {
        const half = d.width / 2
        const path = `M ${-half} 0 L ${half} 0 L ${half} ${d.height} Q ${half * 0.5} ${d.height - 10} ${half * 0.1} ${d.height} Q ${-half * 0.4} ${d.height + 8} ${-half} ${d.height} Z`
        return <path key={i} d={path} fill={BLUSH} fillOpacity={0.85} transform={`translate(${d.x}, ${DRAPE_TOP_Y})`} />
      })}

      {/* festoon strings — every bulb lit, one gentle breathing glow per bulb */}
      {STRING_DEFS.map((def, si) => {
        const cx = (def.x1 + def.x2) / 2
        const cy = (def.y1 + def.y2) / 2 + def.sagY
        const cablePath = `M ${def.x1} ${def.y1} Q ${cx} ${cy} ${def.x2} ${def.y2}`
        const bulbs = Array.from({ length: def.bulbCount }, (_, i) => {
          const t = def.bulbCount === 1 ? 0.5 : i / (def.bulbCount - 1)
          return quadPoint(def.x1, def.y1, cx, cy, def.x2, def.y2, t)
        })
        return (
          <g key={si}>
            <path d={cablePath} fill="none" stroke="#3a2a35" strokeWidth={1} />
            {bulbs.map((b, i) => (
              <g key={i}>
                <circle cx={b.x} cy={b.y} r={12} fill="url(#ep-refined-bulb-glow)" className="ep-refined-bulb-pulse" style={{ animationDelay: `${(si * 3 + i) * 0.25}s` }} />
                <circle cx={b.x} cy={b.y} r={4.2} fill={GOLD} />
              </g>
            ))}
          </g>
        )
      })}

      {/* centerpieces — risen and settled, orbit accents frozen in place */}
      {CENTERPIECE_DEFS.map((def, i) => {
        const rad = (def.orbitAngleDeg * Math.PI) / 180
        const orbitRadius = 15
        return (
          <g key={i} transform={`translate(${def.x}, ${CENTERPIECE_FLOOR_Y}) scale(${def.scale})`}>
            <VaseGlyph />
            <circle cx={Math.cos(rad) * orbitRadius} cy={-24 + Math.sin(rad) * orbitRadius * 0.4} r={3.2} fill={BLUSH} />
            <circle cx={Math.cos(rad + Math.PI) * orbitRadius * 0.75} cy={-24 + Math.sin(rad + Math.PI) * orbitRadius * 0.3} r={2.4} fill={BLUSH} opacity={0.85} />
          </g>
        )
      })}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(135deg, ${AUBERGINE} 0%, ${AUBERGINE} 30%, #2a1a29 55%, #332030 75%, ${AUBERGINE} 100%)` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 25% 25%, ${GOLD}1c, transparent 60%), radial-gradient(ellipse 55% 50% at 78% 75%, ${BLUSH}16, transparent 60%)` }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-95">
          <VenueDressedIllustration />
        </div>
      </div>
      <style>{`
        @keyframes ep-refined-bulb-pulse {
          0%, 100% { opacity: 0.5; }
          50% { opacity: 0.9; }
        }
        .ep-refined-bulb-pulse { animation: ep-refined-bulb-pulse 6s ease-in-out infinite; transform-origin: center; }
        @media (prefers-reduced-motion: reduce) {
          .ep-refined-bulb-pulse { animation: none !important; opacity: 0.75; }
        }
      `}</style>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <p style={{ fontFamily: SANS, color: GOLD }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6">
        {data.tagline}
      </p>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: CREAM_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: GOLD }}
        className="inline-flex items-center justify-center gap-2 text-[#211320] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg mb-8"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: `${CREAM}a6` }}>
        <span className="inline-flex items-center gap-1.5"><CalendarCheck size={13} color={GOLD} /> Full-Service Coordination</span>
        <span className="inline-flex items-center gap-1.5"><Handshake size={13} color={GOLD} /> Established Vendor Network</span>
      </div>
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
    <div style={{ fontFamily: SANS, background: AUBERGINE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${AUBERGINE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GOLD, color: AUBERGINE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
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
          title="Services We Coordinate"
          subtitle={`Full-service event planning for ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B1 Checklist */}
      <FadeUp>
        <Checklist items={data.benefits} palette={palette} title={`Why Host With ${data.business_name}`} />
      </FadeUp>

      {/* Process — P3 StepWheel */}
      <FadeUp>
        <StepWheel items={data.process_steps} palette={palette} title="Planning Your Event" />
      </FadeUp>

      {/* Testimonials — T4 SplitFeatured */}
      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Our Clients Say" />
      </FadeUp>

      {/* FAQ — F1 StaticList */}
      <FadeUp>
        <StaticList items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* Trust strip — TR1 CounterStrip */}
      <FadeUp>
        <CounterStrip stats={TRUST_STATS} palette={palette} />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Let's Plan Something Unforgettable"
        subline={`Full-service coordination for ${data.city}, ${data.state} — day-of support available.`}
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
