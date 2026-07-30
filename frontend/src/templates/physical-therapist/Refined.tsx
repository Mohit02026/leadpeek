import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, ShieldCheck, BadgeCheck, ClipboardCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import type { SectionPalette } from '../shared/sections/types'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BadgeRowBenefits from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import TrustBadgeRow from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0C1A2E'
const NAVY_DEEP = '#080F1C'
const SKY = '#7DD3FC'
const SILVER = '#E8EAED'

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

// ─── Hero — calm, already-recovered arm at full overhead range, one soft ────
// breathing glow, minimal motion. Static SVG/CSS only, no WebGL.
//
// Same coordinate re-derivation as Dynamic.tsx: SVG's y-axis increases
// downward, so the rest pose is drawn hanging down from the pivot and the
// arc's "down" reference sits at angle=90 (not -90, as it would under
// Cinematic's y-up three.js convention) — here the arm is simply frozen at
// its fully raised end state (rotate 180, arc swept a full 90->270 semicircle)
// rather than animated, since this tier is meant to read as calm and resolved.

const PIVOT_X = 130
const PIVOT_Y = 74
const UPPER_ARM_LEN = 58
const FOREARM_LEN = 52
const ARC_INNER_R = 82
const ARC_OUTER_R = 96

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function describeWedge(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number) {
  const so = polarToCartesian(cx, cy, rOuter, startDeg)
  const eo = polarToCartesian(cx, cy, rOuter, endDeg)
  const ei = polarToCartesian(cx, cy, rInner, endDeg)
  const si = polarToCartesian(cx, cy, rInner, startDeg)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${so.x} ${so.y} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${eo.x} ${eo.y} L ${ei.x} ${ei.y} A ${rInner} ${rInner} 0 ${largeArc} 0 ${si.x} ${si.y} Z`
}

function RecoveredArmGlyph() {
  const tip = polarToCartesian(PIVOT_X, PIVOT_Y, (ARC_INNER_R + ARC_OUTER_R) / 2, 270)
  return (
    <svg viewBox="0 0 260 220" className="w-40 md:w-48 h-auto mx-auto mb-8" aria-hidden="true">
      {/* full-range wedge, fully resolved */}
      <path d={describeWedge(PIVOT_X, PIVOT_Y, ARC_INNER_R, ARC_OUTER_R, 90, 270)} fill={SKY} opacity={0.28} />
      {[90, 135, 180, 225, 270].map((deg) => {
        const inner = polarToCartesian(PIVOT_X, PIVOT_Y, ARC_INNER_R - 4, deg)
        const outer = polarToCartesian(PIVOT_X, PIVOT_Y, ARC_OUTER_R + 4, deg)
        return <line key={deg} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} stroke={SILVER} strokeOpacity={0.2} strokeWidth={1.5} />
      })}
      <circle cx={tip.x} cy={tip.y} r={4} fill={SKY} style={{ filter: `drop-shadow(0 0 5px ${SKY})` }} />

      {/* torso stub */}
      <ellipse cx={PIVOT_X - 22} cy={PIVOT_Y + 38} rx={30} ry={44} fill="#16263d" />

      {/* shoulder joint */}
      <circle cx={PIVOT_X} cy={PIVOT_Y} r={11} fill={SILVER} opacity={0.95} />

      {/* arm frozen at full raise (rotate 180 about the pivot) */}
      <g transform={`rotate(180 ${PIVOT_X} ${PIVOT_Y})`}>
        <rect x={PIVOT_X - 7} y={PIVOT_Y} width={14} height={UPPER_ARM_LEN} rx={7} fill={SILVER} opacity={0.95} />
        <g transform={`translate(0 ${PIVOT_Y + UPPER_ARM_LEN})`}>
          <circle cx={PIVOT_X} cy={0} r={7} fill={SILVER} opacity={0.95} />
          <g transform={`rotate(5 ${PIVOT_X} 0)`}>
            <rect x={PIVOT_X - 5.5} y={0} width={11} height={FOREARM_LEN} rx={5.5} fill={SILVER} opacity={0.95} />
            <circle cx={PIVOT_X} cy={FOREARM_LEN + 4} r={6} fill={SILVER} opacity={0.95} />
          </g>
        </g>
      </g>
    </svg>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <div className="relative overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(160deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY} 100%)` }}
      />
      {/* single subtle breathing glow — calm, restored range */}
      <div
        className="absolute rounded-full"
        style={{
          width: 620,
          height: 620,
          left: '50%',
          top: '36%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, ${SKY}22, transparent 70%)`,
          filter: 'blur(60px)',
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

      <div className="relative z-10 max-w-3xl mx-auto px-6 py-28 text-center">
        <RecoveredArmGlyph />
        <div
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-xs font-semibold mb-6"
          style={{ color: SKY, fontFamily: DISPLAY }}
        >
          94% Range Restored
        </div>
        <div
          className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
          style={{ borderColor: `${SKY}40`, background: 'rgba(125,211,252,0.08)', color: SKY }}
        >
          <BadgeCheck size={13} />
          Licensed &amp; Certified Physical Therapists
        </div>
        <h1 style={{ fontFamily: DISPLAY, color: SILVER }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
          {data.hero.headline}
        </h1>
        <p style={{ color: 'rgba(232,236,239,0.7)' }} className="text-lg max-w-xl mx-auto mb-10 leading-relaxed">
          {data.hero.subheadline}
        </p>
        <a
          href={`tel:${data.phone}`}
          style={{ background: SKY, color: NAVY }}
          className="inline-flex items-center justify-center gap-2 font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs mt-6" style={{ fontFamily: SANS, color: 'rgba(232,236,239,0.6)' }}>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={SKY} /> Personalized Recovery Plans</span>
          <span>Most Insurance Accepted</span>
        </div>
      </div>
    </div>
  )
}

const SECTION_PALETTE: SectionPalette = {
  accent: SKY,
  text: SILVER,
  textMuted: 'rgba(232,236,239,0.75)',
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(12,26,46,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SKY, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Trust badges — same real claims already shown in the hero copy */}
      <FadeUp>
        <TrustBadgeRow
          palette={SECTION_PALETTE}
          badges={[
            { label: 'Licensed & Certified Physical Therapists', icon: BadgeCheck },
            { label: 'Personalized Recovery Plans', icon: ShieldCheck },
            { label: 'Most Insurance Accepted', icon: ClipboardCheck },
          ]}
        />
      </FadeUp>

      {/* Services */}
      <FadeUp>
        <HorizontalScroll
          id="services"
          items={data.services}
          palette={SECTION_PALETTE}
          title="Our Programs"
          subtitle={`Physical therapy care for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits */}
      <FadeUp>
        <BadgeRowBenefits items={data.benefits} palette={SECTION_PALETTE} title={`Why ${data.city} Trusts Our Care`} />
      </FadeUp>

      {/* Process */}
      <FadeUp>
        <HorizontalTimeline items={data.process_steps} palette={SECTION_PALETTE} title="Your Path to Recovery" />
      </FadeUp>

      {/* Testimonials */}
      <FadeUp>
        <GridCards items={data.testimonials} palette={SECTION_PALETTE} title="What Patients Say" />
      </FadeUp>

      {/* FAQ */}
      <FadeUp>
        <StaticList items={data.faq} palette={SECTION_PALETTE} title="Common Questions" />
      </FadeUp>

      {/* CTA banner */}
      <CenteredBand
        headline="Ready to Move Without Limits?"
        subline={`Serving ${data.city}, ${data.state} — personalized recovery plans, most insurance accepted`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={SECTION_PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(232,236,239,0.4)', borderTop: '1px solid rgba(232,236,239,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
