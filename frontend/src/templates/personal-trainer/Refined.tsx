import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Dumbbell, Target, TrendingUp, Users, CalendarCheck, Flame, GraduationCap, ClipboardList, Home } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#16141B'
const BASE_DEEP = '#0B0A0F'
const ACCENT = '#E8543A'
const ACCENT2 = '#9CA3AB'
const STEEL_DARK = '#4B4F57'
const TEXT = '#F3F1F5'
const TEXT_MUTED = 'rgba(243,241,245,0.7)'

const palette: SectionPalette = {
  accent: ACCENT,
  accent2: ACCENT2,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Personal Trainers', icon: GraduationCap },
  { label: 'Custom Program Design', icon: ClipboardList },
  { label: 'In-Home & Gym Sessions', icon: Home },
]

const serviceIcons = [Dumbbell, Target, TrendingUp, Users, CalendarCheck, Flame]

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

// ─── Hero — the bar already fully loaded and resting under its own weight:
// all 3 matched plate pairs already racked, a fixed, calm bend already
// settled in the shaft, no loading sequence, no bounce, no burst. Per tier
// convention (see Spa's Refined / Tire Shop's Refined), Refined shows the
// resolved END-STATE of the concept rather than re-telling the load
// animation — only one slow ambient glow breathes near the plates; the bar
// and every plate are otherwise completely static.
//
// Plates stay deliberately uniform within a weight class here too — same
// justification as the other two tiers, real plates are cast from a matched
// mold, so there is nothing to vary. ────────────────────────────────────────

const VIEW_W = 480
const VIEW_H = 320
const BAR_Y = 150
const BAR_X1 = 150
const BAR_X2 = 330
const MAX_SAG_PX = 20
const RESTED_SAG_FACTOR = 0.72 // a calm, already-settled bend — not the max
const SLEEVE_LEN_PX = 46
const BAR_SAMPLES = 28

interface PlateClass {
  weight: number
  height: number
  color: string
}

const PLATE_CLASSES: PlateClass[] = [
  { weight: 45, height: 96, color: ACCENT },
  { weight: 35, height: 78, color: ACCENT2 },
  { weight: 25, height: 64, color: ACCENT2 },
]

const PLATE_WIDTH = 18
const PLATE_GAP = 5

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

/** Same bell-shaped falloff as the other two tiers — 1 at center, 0 exactly
 * at the sleeve welds — evaluated once here for a fixed rest state instead
 * of every animation frame. */
function sagProfile(x: number) {
  const localX = Math.max(0, Math.min(1, (x - BAR_X1) / (BAR_X2 - BAR_X1))) * 2 - 1
  return Math.cos((localX * Math.PI) / 2)
}

function buildRestedBarPath(): string {
  const pts: string[] = []
  for (let i = 0; i < BAR_SAMPLES; i++) {
    const x = lerp(BAR_X1, BAR_X2, i / (BAR_SAMPLES - 1))
    const y = BAR_Y + MAX_SAG_PX * sagProfile(x) * RESTED_SAG_FACTOR
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
  }
  return pts.join(' ')
}
const RESTED_BAR_D = buildRestedBarPath()

function plateRestX(side: -1 | 1, pairIndex: number) {
  const anchor = side === 1 ? BAR_X2 : BAR_X1
  const offset = PLATE_WIDTH / 2 + pairIndex * (PLATE_WIDTH + PLATE_GAP) + 6
  return anchor + side * offset
}

function LoadedBarbellIllustration() {
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="A fully loaded barbell resting with a calm, settled bend in the bar">
      <defs>
        <radialGradient id="pt-refined-glow" cx="50%" cy="47%" r="55%">
          <stop offset="0%" stopColor={ACCENT} stopOpacity={0.14} />
          <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="url(#pt-refined-glow)" />

      {/* static sleeves */}
      <line x1={BAR_X1 - SLEEVE_LEN_PX} y1={BAR_Y} x2={BAR_X1} y2={BAR_Y} stroke={STEEL_DARK} strokeWidth={13} strokeLinecap="round" />
      <line x1={BAR_X2} y1={BAR_Y} x2={BAR_X2 + SLEEVE_LEN_PX} y2={BAR_Y} stroke={STEEL_DARK} strokeWidth={13} strokeLinecap="round" />

      {/* the bar, already settled into its calm rest bend */}
      <path d={RESTED_BAR_D} stroke={ACCENT2} strokeWidth={9} strokeLinecap="round" fill="none" />

      {/* fully racked plates, both sides, all 3 matched classes */}
      {([-1, 1] as const).map((side) =>
        PLATE_CLASSES.map((cls, pairIndex) => {
          const cx = plateRestX(side, pairIndex)
          return (
            <rect
              key={`${side}-${pairIndex}`}
              x={cx - PLATE_WIDTH / 2}
              y={BAR_Y - cls.height / 2}
              width={PLATE_WIDTH}
              height={cls.height}
              rx={4}
              fill={cls.color}
            />
          )
        })
      )}

      {/* one slow ambient breathing glow near the heaviest, innermost plates — the only motion in this tier */}
      <ellipse
        cx={BAR_X1 - PLATE_WIDTH / 2 - 6}
        cy={BAR_Y}
        rx={30}
        ry={54}
        fill={ACCENT}
        opacity={0.16}
        className="pt-refined-breathe"
      />
      <ellipse
        cx={BAR_X2 + PLATE_WIDTH / 2 + 6}
        cy={BAR_Y}
        rx={30}
        ry={54}
        fill={ACCENT}
        opacity={0.16}
        className="pt-refined-breathe"
      />

      <style>{`
        @keyframes pt-refined-breathe-pulse {
          0%, 100% { opacity: 0.1; transform: scale(1); }
          50% { opacity: 0.24; transform: scale(1.06); }
        }
        .pt-refined-breathe { animation: pt-refined-breathe-pulse 6s ease-in-out infinite; transform-origin: center; transform-box: fill-box; }
        @media (prefers-reduced-motion: reduce) {
          .pt-refined-breathe { animation: none !important; }
        }
      `}</style>
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${BASE_DEEP} 0%, ${BASE} 55%, ${BASE} 100%)` }} />
      <div
        className="absolute rounded-full"
        style={{ width: 340, height: 220, left: '10%', top: '16%', background: `radial-gradient(circle, ${ACCENT2}12, transparent 70%)`, filter: 'blur(50px)' }}
      />
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-xl">
          <LoadedBarbellIllustration />
        </div>
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — alignment comes
// from the hero wrapper, not from this component.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <p style={{ fontFamily: SANS, color: ACCENT }} className="text-xs font-semibold uppercase tracking-[0.2em] mb-6 opacity-90">
        {data.tagline}
      </p>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: ACCENT }}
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
    <div style={{ fontFamily: SANS, background: BASE, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ACCENT }}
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
          palette={palette}
          icons={serviceIcons}
          title="Training Built Around You"
          subtitle={`Certified personal training in ${data.city}, ${data.state}`}
          id="services"
        />
      </FadeUp>

      {/* Benefits — B4 BadgeRow */}
      <FadeUp>
        <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Build Your Program" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={palette} title="Real Results, Real Clients" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        palette={palette}
        headline="Ready to Load Up and Get Stronger?"
        subline={`Custom-built training programs for ${data.city}, ${data.state} — in-home or in-gym sessions available.`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${TEXT}66`, borderTop: `1px solid ${TEXT}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
