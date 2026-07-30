import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, GraduationCap, Heart, Users, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#14181D'
const CHARCOAL_DEEP = '#0A0D11'
const CYAN = '#4FD1E8'
const GOLD = '#E8C468'
const TEXT = '#EEF2F4'
const TEXT_MUTED = 'rgba(238,242,244,0.7)'

const palette: SectionPalette = {
  accent: CYAN,
  accent2: GOLD,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Professional Trainers', icon: GraduationCap },
  { label: 'Positive-Reinforcement Methods', icon: Heart },
  { label: 'Group & Private Sessions Available', icon: Users },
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

// ─── "The Course" (resolved) — the winding course already fully run, every
// gate already locked gold, a single resting orb at the finish. No morph, no
// wobble, no lock-in animation — just the calm, already-achieved state, plus
// one gentle ambient breathing glow behind the finish. Same underlying path
// + gate concept as Cinematic/Dynamic, told with zero motion beyond that one
// halo — the "top design quality, few transitions" tier. Positions are
// still derived from real `getPointAtLength` geometry (computed once on
// mount), not hand-guessed pixel coordinates. ──────────────────────────────

const VIEW_W = 640
const VIEW_H = 420
const COURSE_PATH_D =
  'M 55,355 C 130,355 165,225 245,205 C 325,185 300,85 385,75 C 460,66 470,175 540,195 C 590,210 605,140 565,95'

interface GateCfg {
  id: number
  t: number
  rx: number
  ry: number
  rollDeg: number
}

const GATE_CONFIGS: GateCfg[] = [
  { id: 0, t: 0.08, rx: 34, ry: 14, rollDeg: 8 },
  { id: 1, t: 0.24, rx: 26, ry: 11, rollDeg: -14 },
  { id: 2, t: 0.39, rx: 40, ry: 17, rollDeg: 18 },
  { id: 3, t: 0.56, rx: 29, ry: 12, rollDeg: -9 },
  { id: 4, t: 0.73, rx: 36, ry: 15, rollDeg: 12 },
  { id: 5, t: 0.92, rx: 30, ry: 13, rollDeg: -16 },
]

function ResolvedCourseGlyph() {
  const pathRef = useRef<SVGPathElement>(null)
  const gateRefs = useRef<(SVGEllipseElement | null)[]>([])
  const orbRef = useRef<SVGCircleElement>(null)

  useEffect(() => {
    const pathEl = pathRef.current
    if (!pathEl) return
    const totalLen = pathEl.getTotalLength()

    GATE_CONFIGS.forEach((cfg, i) => {
      const len = cfg.t * totalLen
      const p0 = pathEl.getPointAtLength(Math.max(0, len - 1))
      const p1 = pathEl.getPointAtLength(Math.min(totalLen, len + 1))
      const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x) * (180 / Math.PI)
      const p = pathEl.getPointAtLength(len)
      const gate = gateRefs.current[i]
      if (gate) {
        gate.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${angle + cfg.rollDeg})`)
        gate.setAttribute('opacity', '0.85')
      }
    })

    const end = pathEl.getPointAtLength(totalLen)
    const orb = orbRef.current
    if (orb) {
      orb.setAttribute('cx', String(end.x))
      orb.setAttribute('cy', String(end.y))
      orb.setAttribute('opacity', '1')
    }
  }, [])

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full max-w-2xl h-auto mx-auto" aria-hidden="true">
      <defs>
        <filter id="dogCourseGlowRefined" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <path ref={pathRef} d={COURSE_PATH_D} stroke={GOLD} strokeWidth={4} fill="none" strokeLinecap="round" filter="url(#dogCourseGlowRefined)" />

      {GATE_CONFIGS.map((cfg, i) => (
        <ellipse
          key={cfg.id}
          ref={(el) => { gateRefs.current[i] = el }}
          rx={cfg.rx}
          ry={cfg.ry}
          fill="none"
          stroke={GOLD}
          strokeWidth={3.5}
          opacity={0}
          filter="url(#dogCourseGlowRefined)"
        />
      ))}

      <circle ref={orbRef} r={8} fill={GOLD} opacity={0} filter="url(#dogCourseGlowRefined)" />
    </svg>
  )
}

function RefinedVisual() {
  return (
    <div className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 55%, ${CHARCOAL} 100%)` }} />
      {/* single subtle breathing glow behind the finish — the "steady,
          already achieved" ambient highlight */}
      <div
        className="absolute rounded-full"
        style={{
          width: 420,
          height: 340,
          right: '12%',
          top: '30%',
          background: `radial-gradient(ellipse, ${GOLD}1c, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'dog-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes dog-refined-breathe {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.9; transform: scale(1.06); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="dog-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="relative z-10 w-full">
        <ResolvedCourseGlyph />
      </div>
    </div>
  )
}

// ─── Hero copy — left/center-neutral for SplitScreen ───────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${GOLD}40`, background: 'rgba(232,196,104,0.1)', color: GOLD }}
      >
        <Award size={13} />
        Certified Positive-Reinforcement Trainers
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ background: CYAN }}
          className="inline-flex items-center justify-center gap-2 text-[#14181D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ color: 'rgba(238,242,244,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><GraduationCap size={13} color={GOLD} /> Certified Trainers</span>
        <span className="inline-flex items-center gap-1.5"><Heart size={13} color={GOLD} /> Positive Reinforcement</span>
      </div>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CYAN, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. The winding course already fully run, every
          gate already locked gold, one calm ambient glow — no wobble, no
          morph, no lock-in animation. */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<RefinedVisual />} />

      <FadeUp>
        <BadgeRow badges={trustBadges} palette={palette} />
      </FadeUp>

      <FadeUp>
        <NumberedEditorial
          id="services"
          items={data.services}
          palette={palette}
          title="Training Programs"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </FadeUp>

      <FadeUp>
        <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      <FadeUp>
        <VerticalNumbered items={data.process_steps} palette={palette} title="Your Dog's Training Journey" />
      </FadeUp>

      <FadeUp>
        <SplitFeatured items={data.testimonials} palette={palette} title="What Owners Say" />
      </FadeUp>

      <FadeUp>
        <Accordion items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      <CenteredBand
        headline="Give Your Dog the Foundation They Deserve"
        subline={`Certified, positive-reinforcement training for ${data.city}, ${data.state} — group and private sessions available.`}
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
