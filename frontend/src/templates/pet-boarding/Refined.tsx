import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Phone, Clock, Video, Thermometer, PawPrint, BedDouble, Sun, Moon, HeartHandshake, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Manrope Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#1C1712'
const AMBER = '#E0A458'
const DUSK = '#7C93A8'
const TEXT = '#F3ECE1'
const TEXT_MUTED = 'rgba(243,236,225,0.7)'
const WARM_FLAP = '#E8C79A'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: DUSK,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: '24/7 Supervised Care', icon: Clock },
  { label: 'Live Webcam Updates', icon: Video },
  { label: 'Climate-Controlled Suites', icon: Thermometer },
]

const serviceIcons = [BedDouble, PawPrint, Sun, Moon, HeartHandshake, ShieldCheck]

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

// ─── Hero — the resolved end-state of "The Stay" concept: the whole den-pod
// cluster already warmed and glowing, every cloth flap already relaxed flat.
// Per tier convention this shows the payoff rather than re-telling the
// staggered ignition sequence from the other two tiers — only one slow
// ambient breathing glow animates behind the cluster; the pods and flaps are
// otherwise entirely static. Same Y-DOWN canvas/SVG coordinate space as the
// Dynamic tier (both re-derived fresh from the Cinematic Y-up scene, not
// ported from it — reused directly between Dynamic and Refined here since
// both already share the same Y-down convention). ───────────────────────────

interface PodLayout2D {
  cx: number
  cy: number
  rx: number
  ry: number
}

const POD_LAYOUT_2D: PodLayout2D[] = [
  { cx: 240, cy: 330, rx: 96, ry: 78 },
  { cx: 94, cy: 232, rx: 68, ry: 58 },
  { cx: 388, cy: 250, rx: 66, ry: 56 },
  { cx: 150, cy: 118, rx: 54, ry: 46 },
  { cx: 330, cy: 108, rx: 56, ry: 48 },
  { cx: 38, cy: 186, rx: 45, ry: 40 },
  { cx: 240, cy: 52, rx: 44, ry: 38 },
]

const VIEW_W = 480
const VIEW_H = 420

interface ResolvedPod {
  cx: number
  cy: number
  rx: number
  ry: number
  gradId: string
  flapPath: string
}

/** Every pod resolved to its fully-warmed state: its own randomized final
 * size, and a flap path that is nearly flat (a small fixed, individually-
 * varied sag — never a repeating formula — since it's fully relaxed, no
 * wrinkle transition here). */
function buildResolvedPods(): ResolvedPod[] {
  return POD_LAYOUT_2D.map((p, i) => {
    const rx = p.rx * (0.94 + Math.random() * 0.12)
    const ry = p.ry * (0.94 + Math.random() * 0.12)
    const flapOffsetX = (Math.random() - 0.5) * rx * 0.3
    const flapOffsetY = ry * (0.42 + Math.random() * 0.14)
    const flapWidth = rx * (1.1 + Math.random() * 0.2)
    const baseX = p.cx + flapOffsetX
    const baseY = p.cy + flapOffsetY
    const half = flapWidth / 2
    const sagDepth = 1 + Math.random() * 1.6
    const steps = 10
    let d = ''
    for (let s = 0; s <= steps; s++) {
      const u = s / steps
      const x = baseX - half + u * flapWidth
      const y = baseY + Math.sin(u * Math.PI) * sagDepth
      d += `${s === 0 ? 'M' : 'L'} ${x.toFixed(1)},${y.toFixed(1)} `
    }
    return { cx: p.cx, cy: p.cy, rx, ry, gradId: `stay-refined-pod-${i}`, flapPath: d.trim() }
  })
}

function PodIllustration() {
  const pods = useMemo(buildResolvedPods, [])
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="A warmly lit cluster of pet boarding suites, softly glowing, flaps resting flat">
      <defs>
        <radialGradient id="stay-refined-ambient" cx="50%" cy="55%" r="65%">
          <stop offset="0%" stopColor={AMBER} stopOpacity="0.18" />
          <stop offset="100%" stopColor={AMBER} stopOpacity="0" />
        </radialGradient>
        {pods.map((p) => (
          <radialGradient key={p.gradId} id={p.gradId} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={AMBER} stopOpacity="0.95" />
            <stop offset="100%" stopColor={AMBER} stopOpacity="0.55" />
          </radialGradient>
        ))}
      </defs>
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="url(#stay-refined-ambient)" />

      {pods.map((p, i) => (
        <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={`url(#${p.gradId})`} />
      ))}

      <g stroke={WARM_FLAP} strokeOpacity={0.85} strokeWidth={2.5} strokeLinecap="round" fill="none">
        {pods.map((p, i) => (
          <path key={i} d={p.flapPath} />
        ))}
      </g>
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(135deg, ${BASE} 0%, ${BASE} 30%, #241d14 55%, #241d14 75%, ${BASE} 100%)` }}
      />
      <div
        className="absolute rounded-full"
        style={{
          width: 560,
          height: 420,
          left: '50%',
          top: '52%',
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse, ${AMBER}22, transparent 70%)`,
          filter: 'blur(56px)',
          animation: 'stay-refined-breathe 6s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes stay-refined-breathe {
          0%, 100% { opacity: 0.5; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.9; transform: translate(-50%, -50%) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="stay-refined-breathe"] { animation: none !important; }
        }
      `}</style>
      <div className="absolute inset-0 flex items-center justify-center px-8">
        <div className="w-full max-w-lg opacity-95">
          <PodIllustration />
        </div>
      </div>
    </div>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy; TR3 Integrated
// trust chips folded directly into the hero copy.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.1] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <a
        href={`tel:${data.phone}`}
        style={{ background: AMBER }}
        className="inline-flex items-center justify-center gap-2 text-[#1C1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
      >
        <Phone size={18} />
        {data.hero.cta}
      </a>
    </div>
  )
}

function RefinedHero({ data }: { data: PageData }) {
  return (
    <AsymmetricAnchored anchor="bottom-left" palette={palette} visual={<RefinedHeroVisual />} copy={<HeroCopy data={data} />} />
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: BASE, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: BASE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <RefinedHero data={data} />

      {/* Services — S2 AlternatingRows */}
      <FadeUp>
        <AlternatingRows
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={palette}
          title="Boarding & Daycare Services"
          subtitle={`Serving ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B3 ComparisonTable */}
      <FadeUp>
        <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Trusts ${data.business_name}`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={palette} title="Your Pet's Stay, Step by Step" />
      </FadeUp>

      {/* Testimonials — T3 MarqueeTicker */}
      <FadeUp>
        <MarqueeTicker items={data.testimonials} palette={palette} title="What Pet Parents Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </FadeUp>

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Book Your Pet's Stay Today."
        subline={`24/7 supervised care in ${data.city}, ${data.state} — live webcam updates, climate-controlled suites`}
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
