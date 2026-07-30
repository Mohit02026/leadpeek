import { Phone, ShieldCheck, GraduationCap, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#12161F'
const NAVY_DEEP = '#0A0D13'
const CYAN = '#4FA8E8'
const AMBER = '#E8B84F'
const TEXT = '#EEF1F6'
const TEXT_MUTED = 'rgba(238,241,246,0.7)'

const palette: SectionPalette = {
  accent: CYAN,
  accent2: AMBER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified, Background-Checked Tutors', icon: ShieldCheck },
  { label: 'All Subjects & Grade Levels', icon: GraduationCap },
  { label: 'Personalized Learning Plans', icon: Sparkles },
]

// ─── "The Connection" (resolved) — the same 11-node scatter as
// Cinematic/Dynamic, already fully wired into its finished constellation:
// every one of the 18 connections already drawn, every node already at full
// brightness. No draw-in animation, no loop — just the calm, already-achieved
// state, plus one gentle ambient breathing glow behind it. The "top design
// quality, few transitions" tier. Node/edge coordinates are hand-placed
// directly in this file's own 640x420, y-down SVG viewBox (not derived from
// the 3D or looping-SVG files' coordinate math). ────────────────────────────

const VIEW_W = 640
const VIEW_H = 420

interface NodeCfg {
  id: number
  x: number
  y: number
  r: number
}

const NODES: NodeCfg[] = [
  { id: 0, x: 120, y: 150, r: 8 },
  { id: 1, x: 215, y: 75, r: 6 },
  { id: 2, x: 335, y: 165, r: 7.5 },
  { id: 3, x: 455, y: 90, r: 6.5 },
  { id: 4, x: 560, y: 185, r: 9 },
  { id: 5, x: 90, y: 260, r: 5.5 },
  { id: 6, x: 200, y: 325, r: 9.5 },
  { id: 7, x: 320, y: 285, r: 6.5 },
  { id: 8, x: 460, y: 310, r: 7.5 },
  { id: 9, x: 270, y: 200, r: 5.5 },
  { id: 10, x: 535, y: 255, r: 8 },
]

interface EdgeCfg {
  id: number
  a: number
  b: number
  color: string
}

const EDGES: EdgeCfg[] = [
  { id: 0, a: 0, b: 1, color: CYAN },
  { id: 1, a: 6, b: 10, color: CYAN },
  { id: 2, a: 2, b: 3, color: AMBER },
  { id: 3, a: 8, b: 4, color: CYAN },
  { id: 4, a: 0, b: 5, color: CYAN },
  { id: 5, a: 9, b: 2, color: CYAN },
  { id: 6, a: 5, b: 6, color: AMBER },
  { id: 7, a: 3, b: 9, color: CYAN },
  { id: 8, a: 1, b: 9, color: CYAN },
  { id: 9, a: 7, b: 10, color: AMBER },
  { id: 10, a: 6, b: 7, color: CYAN },
  { id: 11, a: 0, b: 6, color: CYAN },
  { id: 12, a: 3, b: 4, color: CYAN },
  { id: 13, a: 10, b: 4, color: AMBER },
  { id: 14, a: 9, b: 5, color: CYAN },
  { id: 15, a: 7, b: 8, color: CYAN },
  { id: 16, a: 1, b: 2, color: AMBER },
  { id: 17, a: 10, b: 8, color: CYAN },
]

function ResolvedConstellationGlyph() {
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full max-w-2xl h-auto mx-auto" aria-hidden="true">
      <defs>
        <filter id="tutorGlowRefined" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {EDGES.map((e) => (
        <line
          key={e.id}
          x1={NODES[e.a].x}
          y1={NODES[e.a].y}
          x2={NODES[e.b].x}
          y2={NODES[e.b].y}
          stroke={e.color}
          strokeWidth={2.5}
          strokeLinecap="round"
          opacity={0.9}
          filter="url(#tutorGlowRefined)"
        />
      ))}

      {NODES.map((n) => (
        <circle key={`halo-${n.id}`} cx={n.x} cy={n.y} r={n.r * 2.6} fill={CYAN} opacity={0.28} />
      ))}
      {NODES.map((n) => (
        <circle key={n.id} cx={n.x} cy={n.y} r={n.r} fill={CYAN} filter="url(#tutorGlowRefined)" />
      ))}
    </svg>
  )
}

function RefinedVisual() {
  return (
    <div className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY} 100%)` }} />
      {/* single subtle breathing glow behind the constellation — the
          "steady, already achieved" ambient highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 460,
          height: 360,
          left: '50%',
          top: '48%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse, ${CYAN}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'tutor-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes tutor-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="tutor-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10 w-full">
        <ResolvedConstellationGlyph />
      </div>
    </div>
  )
}

// ─── Hero copy — left/center-neutral for SplitScreen. TR3 Integrated trust
// chips folded directly in, no separate trust section. ─────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6 text-center md:text-left">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg max-w-xl mb-8 leading-relaxed text-center md:text-left">
        {data.hero.subheadline}
      </p>
      <div className="flex justify-center md:justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ background: CYAN }}
          className="inline-flex items-center justify-center gap-2 text-[#0A0D13] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CYAN, color: NAVY_DEEP }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The constellation already fully wired, every
          node already glowing — no draw-in animation, one calm ambient
          breathing glow behind it. */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<RefinedVisual />} />

      {/* Services — S1 GridCards */}
      <GridCards
        items={data.services}
        palette={palette}
        title="How We Help You Learn"
        subtitle={`Tutoring for every subject and grade level in ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why Families Trust ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Getting Started Is Simple" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Parents & Students Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        palette={palette}
        headline="Ready to Build Real Confidence?"
        subline={`Personalized tutoring plans for students in ${data.city}, ${data.state} — every subject, every grade level.`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${TEXT}66`, borderTop: `1px solid ${TEXT}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
