import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Phone, BadgeCheck, Clock, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1A1614'
const CHARCOAL_DEEP = '#0F0C0B'
const ROSE_GOLD = '#C98B6B'
const CREAM = '#F3E9DE'
const DULL_HAIR = '#4A403A'

const PALETTE: SectionPalette = {
  accent: ROSE_GOLD,
  accent2: CREAM,
  text: CREAM,
  textMuted: 'rgba(243,233,222,0.65)',
  surface: 'rgba(243,233,222,0.03)',
  surfaceBorder: 'rgba(243,233,222,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Stylists', icon: BadgeCheck },
  { label: 'Walk-Ins Welcome', icon: Clock },
  { label: 'Color-Safe & Keratin Lines Carried', icon: ShieldCheck },
]

// ─── Fade-up-on-scroll wrapper (respects prefers-reduced-motion) — hand-rolled
// per template, matching this codebase's established Refined-tier convention
// rather than a shared component. ─────────────────────────────────────────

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

// ─── Hero — a calm, already-transformed hair glyph: smooth, glossy,
// rose-gold-tinted flowing strands, plus a couple of faint desaturated
// "echo" wisps hinting at the before-state. Fully static SVG — no scroll
// mechanic, no loop, just one ambient breathing glow behind it. ───────────

const GLYPH_VIEW_W = 200
const GLYPH_VIEW_H = 280
const GLYPH_TOP_Y = 20

interface RefinedStrand {
  anchorX: number
  length: number
  curlAmp: number
  curlFreq: number
  phase: number
  bendX: number
  width: number
  dull: boolean
}

// Hand-varied per strand (own anchor, length, curl, thickness) rather than a
// repeating index-driven formula — most strands render sleek/glossy
// (small residual wave, long period); a minority render as faint, shorter,
// higher-curl "echo" wisps in the dull tone, hinting at the untransformed
// state without any motion.
function buildRefinedStrands(): RefinedStrand[] {
  const strands: RefinedStrand[] = []
  const count = 11
  for (let i = 0; i < count; i++) {
    const spread = Math.sqrt(Math.random())
    const side = Math.random() < 0.5 ? -1 : 1
    const dull = spread > 0.72 && Math.random() < 0.4
    const anchorX = GLYPH_VIEW_W / 2 + side * spread * 68
    const length = dull ? 55 + Math.random() * 45 : 145 + Math.random() * 90
    const curlAmp = dull ? 9 + Math.random() * 7 : 4 + Math.random() * 5
    const curlFreq = dull ? 2.1 + Math.random() * 1.3 : 0.6 + Math.random() * 0.5
    const phase = Math.random() * Math.PI * 2
    const bendX = (Math.random() - 0.5) * 20
    const width = dull ? 1 + Math.random() * 0.6 : 2.2 + Math.random() * 1.6
    strands.push({ anchorX, length, curlAmp, curlFreq, phase, bendX, width, dull })
  }
  return strands
}

const GLYPH_STEPS = 10

function buildStrandPath(s: RefinedStrand): string {
  const pts: [number, number][] = []
  for (let j = 0; j <= GLYPH_STEPS; j++) {
    const t = j / GLYPH_STEPS
    const envelope = Math.min(1, t / 0.15)
    const x = s.anchorX + s.curlAmp * envelope * Math.sin(t * s.curlFreq * Math.PI * 2 + s.phase) + s.bendX * t
    const y = GLYPH_TOP_Y + t * s.length
    pts.push([x, y])
  }
  let d = `M ${pts[0][0]},${pts[0][1]} `
  for (let j = 1; j < pts.length - 1; j++) {
    const midX = (pts[j][0] + pts[j + 1][0]) / 2
    const midY = (pts[j][1] + pts[j + 1][1]) / 2
    d += `Q ${pts[j][0]},${pts[j][1]} ${midX},${midY} `
  }
  d += `L ${pts[pts.length - 1][0]},${pts[pts.length - 1][1]}`
  return d
}

function HairGlyph() {
  const strands = useMemo(buildRefinedStrands, [])
  return (
    <svg viewBox={`0 0 ${GLYPH_VIEW_W} ${GLYPH_VIEW_H}`} className="w-40 md:w-48 h-auto mx-auto" aria-hidden="true">
      <defs>
        <linearGradient id="hairSalonGloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CREAM} stopOpacity={0.9} />
          <stop offset="100%" stopColor={ROSE_GOLD} stopOpacity={0.95} />
        </linearGradient>
      </defs>
      {strands.map((s, i) => (
        <path
          key={i}
          d={buildStrandPath(s)}
          fill="none"
          stroke={s.dull ? DULL_HAIR : 'url(#hairSalonGloss)'}
          strokeWidth={s.width}
          strokeLinecap="round"
          opacity={s.dull ? 0.26 : 0.88}
        />
      ))}
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="relative overflow-hidden w-full h-full min-h-[50vh] flex items-center justify-center">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(160deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 55%, ${CHARCOAL} 100%)` }}
      />
      {/* single subtle breathing glow — the only motion in this tier */}
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 560,
          left: '50%',
          top: '48%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${ROSE_GOLD}22, transparent 70%)`,
          filter: 'blur(60px)',
          animation: 'hairsalon-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes hairsalon-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.08); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="hairsalon-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10">
        <HairGlyph />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl px-6 md:px-0 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${ROSE_GOLD}40`, background: 'rgba(201,139,107,0.1)', color: ROSE_GOLD }}
      >
        <BadgeCheck size={13} />
        Licensed Stylists — Walk-Ins Welcome
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: 'rgba(243,233,222,0.7)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: ROSE_GOLD, color: CHARCOAL }}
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
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(26,22,20,0.85)', borderColor: 'rgba(243,233,222,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ROSE_GOLD, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The calm, already-transformed hair glyph sits
          in its own half instead of full-bleed behind centered copy. */}
      <SplitScreen
        palette={PALETTE}
        visualSide="right"
        minHeight="85vh"
        visual={<RefinedHeroVisual />}
        copy={<HeroCopy data={data} />}
      />

      {/* Trust strip — TR2 BadgeRow */}
      <FadeUp>
        <BadgeRow badges={trustBadges} palette={PALETTE} />
      </FadeUp>

      {/* Services — S4 NumberedEditorial */}
      <FadeUp>
        <NumberedEditorial
          id="services"
          items={data.services}
          palette={PALETTE}
          title="Our Services"
          subtitle={`Professional styling for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B3 ComparisonTable */}
      <FadeUp>
        <ComparisonTable
          items={data.benefits}
          palette={PALETTE}
          businessName={data.business_name}
          title={`Why ${data.city} Chooses ${data.business_name}`}
        />
      </FadeUp>

      {/* Process — P1 VerticalNumbered */}
      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={PALETTE} title="Your Transformation, Step by Step" />
      </FadeUp>

      {/* Testimonials — T3 MarqueeTicker */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={PALETTE} title="Client Love" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={PALETTE} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready for Your Transformation?"
        subline={`Serving ${data.city}, ${data.state} — licensed stylists, walk-ins welcome`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(243,233,222,0.4)', borderTop: '1px solid rgba(243,233,222,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
