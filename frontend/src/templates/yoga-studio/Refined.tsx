import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, GraduationCap, Users, CalendarClock, Leaf, Wind, Sunrise, Heart, Sparkles, Infinity as InfinityIcon } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const TEAL = '#16211E'
const TEAL_DEEP = '#0D1512'
const TERRACOTTA = '#C97B5A'
const CREAM = '#F0E6D8'
const TEXT = CREAM
const TEXT_MUTED = 'rgba(240,230,216,0.7)'

const palette: SectionPalette = {
  accent: TERRACOTTA,
  accent2: CREAM,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: TEAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Instructors', icon: GraduationCap },
  { label: 'All-Levels Classes Welcome', icon: Users },
  { label: 'Drop-In & Membership Options', icon: CalendarClock },
]

const serviceIcons = [Leaf, Wind, Sunrise, Heart, Sparkles, InfinityIcon]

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

// ─── Hero — a single, already-settled closed loop: calm, continuous, fully
// flowing (tension already resolved) — a static glyph plus one gentle ambient
// breathing glow. No shape-morph, no scroll mechanic, minimal transitions. ──

const VIEW = 220
const CENTER: [number, number] = [110, 108]
const LOOP_POINTS = 10

// Fresh, independently-authored radii for this smaller viewBox (not scaled
// from the Dynamic tier's numbers) — a gentle, continuous two-lobe loop.
const SETTLED_BASE = 62
const SETTLED_AMP = 8

function settledLoopPoints(): [number, number][] {
  return Array.from({ length: LOOP_POINTS }, (_, i) => {
    const angle = (i / LOOP_POINTS) * Math.PI * 2
    const r = SETTLED_BASE + SETTLED_AMP * Math.sin(angle * 2)
    const drawAngle = angle - Math.PI / 2
    return [CENTER[0] + r * Math.cos(drawAngle), CENTER[1] + r * Math.sin(drawAngle)]
  })
}

function closedSmoothPath(points: [number, number][]): string {
  const n = points.length
  const mids: [number, number][] = points.map((p, i) => {
    const next = points[(i + 1) % n]
    return [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2]
  })
  let d = `M ${mids[n - 1][0].toFixed(2)},${mids[n - 1][1].toFixed(2)} `
  for (let i = 0; i < n; i++) {
    d += `Q ${points[i][0].toFixed(2)},${points[i][1].toFixed(2)} ${mids[i][0].toFixed(2)},${mids[i][1].toFixed(2)} `
  }
  return `${d}Z`
}

function SettledLoopGlyph() {
  const loopPath = closedSmoothPath(settledLoopPoints())
  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="w-40 md:w-48 h-auto mx-auto mb-8" aria-hidden="true">
      <path
        d={loopPath}
        fill="none"
        stroke={TERRACOTTA}
        strokeWidth={5}
        strokeLinecap="round"
        style={{ filter: `drop-shadow(0 0 8px ${TERRACOTTA}88)` }}
      />
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[50vh] flex items-center justify-center">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(160deg, ${TEAL_DEEP} 0%, ${TEAL} 55%, ${TEAL} 100%)` }}
      />
      {/* single subtle breathing glow — the loop's tension is already resolved */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 560,
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${TERRACOTTA}22, transparent 70%)`,
          filter: 'blur(60px)',
          animation: 'yoga-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes yoga-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="yoga-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10">
        <SettledLoopGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${TERRACOTTA}40`, background: 'rgba(201,123,90,0.1)', color: TERRACOTTA }}
      >
        <GraduationCap size={13} />
        Certified Instructors — All Levels Welcome
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: TERRACOTTA, color: TEAL }}
        className="inline-flex items-center justify-center gap-2 font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: TEAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${TEAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TERRACOTTA, color: TEAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. A calm, already-settled closed loop glyph sits
          in its own half, copy in the other. */}
      <SplitScreen
        palette={palette}
        minHeight="85vh"
        copy={<HeroCopy data={data} />}
        visual={<RefinedHeroVisual />}
      />

      {/* Trust strip — TR2 BadgeRow */}
      <FadeUp>
        <BadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      {/* Services — S1 GridCards */}
      <FadeUp>
        <GridCards
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Find Your Practice"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B2 StatBlocks */}
      <FadeUp>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Practices With ${data.business_name}`} />
      </FadeUp>

      {/* Process — P2 HorizontalTimeline */}
      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={palette} title="Your First Class" />
      </FadeUp>

      {/* Testimonials — T3 MarqueeTicker */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Students Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Find Your Flow."
        subline={`Certified instructors, all-levels classes, drop-in and membership options — serving ${data.city}, ${data.state}.`}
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
