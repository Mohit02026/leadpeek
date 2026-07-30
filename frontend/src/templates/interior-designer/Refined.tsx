import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Phone, Sparkles, Sofa, Palette, Ruler, Lightbulb, PenTool, Home, ShieldCheck, Layers, CalendarCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1B1714'
const CHARCOAL_DEEP = '#120F0D'
const TERRACOTTA = '#C06B4A'
const SAGE = '#DCE0C8'
const WALNUT = '#8A6F4B'

const PALETTE: SectionPalette = {
  accent: TERRACOTTA,
  accent2: SAGE,
  text: SAGE,
  textMuted: 'rgba(220,224,200,0.65)',
  surface: 'rgba(220,224,200,0.04)',
  surfaceBorder: 'rgba(220,224,200,0.12)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed & Insured Design Team', icon: ShieldCheck },
  { label: 'Full-Service — Concept to Install', icon: Layers },
  { label: 'Free Initial Consultation', icon: CalendarCheck },
]

const serviceIcons = [Sofa, Palette, Ruler, Lightbulb, PenTool, Home]

// ─── Refined tier — the resolved END-STATE of "The Space": the room already
// warm and styled, the sofa richly toned, the rug settled underneath, 3
// fabric swatches calmly arranged nearby — a single static illustration, no
// settle/warm-up sequence retold here (per this codebase's Refined
// convention — see Spa's Refined). Only one slow, subtle glow pulse breathes
// behind the sofa; everything else is still. Hand-authored SVG path/shapes,
// never THREE.LatheGeometry (n/a for SVG, but the rule's spirit — no
// revolve-based shortcuts — is honored: every shape here is an explicit
// path/rect). ────────────────────────────────────────────────────────────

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

// ─── Static illustration — a warm, already-styled room: sofa, rug, 3 fabric
// swatches, each with its own size/position/rotation/color (never identical
// copies — hard rule 5). ────────────────────────────────────────────────────

function buildSofaPath(cx: number, baseY: number, w: number, h: number): string {
  const hw = w / 2
  const pt = (fx: number, fy: number) => `${(cx + fx * hw).toFixed(1)},${(baseY + fy * h).toFixed(1)}`
  return [
    `M ${pt(-1, 0)}`,
    `L ${pt(-1, -0.42)}`,
    `Q ${pt(-0.62, -0.5)} ${pt(-0.6, -0.34)}`,
    `Q ${pt(-0.5, -0.62)} ${pt(-0.34, -0.86)}`,
    `Q ${pt(-0.1, -0.94)} ${pt(0, -0.7)}`,
    `Q ${pt(0.1, -0.94)} ${pt(0.34, -0.86)}`,
    `Q ${pt(0.5, -0.62)} ${pt(0.6, -0.34)}`,
    `Q ${pt(0.62, -0.5)} ${pt(1, -0.42)}`,
    `L ${pt(1, 0)}`,
    'Z',
  ].join(' ')
}

const SOFA_CX = 240
const SOFA_BASE_Y = 250
const SOFA_W = 260
const SOFA_H = 150
const SOFA_PATH = buildSofaPath(SOFA_CX, SOFA_BASE_Y, SOFA_W, SOFA_H)

interface SwatchStatic {
  x: number
  y: number
  w: number
  h: number
  rot: number
  color: string
}

// Hand-authored, deterministic — 3 swatches, each its own size, position and
// tilt, arranged as if just set down by a designer near the sofa's arm.
const SWATCHES: SwatchStatic[] = [
  { x: SOFA_CX + 150, y: SOFA_BASE_Y - 130, w: 30, h: 40, rot: 8, color: TERRACOTTA },
  { x: SOFA_CX + 174, y: SOFA_BASE_Y - 82, w: 26, h: 34, rot: -7, color: SAGE },
  { x: SOFA_CX + 140, y: SOFA_BASE_Y - 40, w: 24, h: 30, rot: 15, color: WALNUT },
]

function RefinedRoomIllustration() {
  return (
    <svg
      viewBox="0 0 480 340"
      // `xMidYMid slice` is SVG's native equivalent of CSS `object-fit:
      // cover` — the illustration fills its container completely (cropping
      // excess) rather than shrinking to fit-with-letterbox (the default
      // `meet` behavior, which is what was creating a visible bounded
      // "square box" sitting in the middle of the hero) or stretching with
      // distortion. Combined with the wrapper below now being a true
      // `absolute inset-0` (no `max-w-2xl` cap), the room genuinely fills
      // the hero at any aspect ratio.
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full"
      role="img"
      aria-label="A warmly lit, styled living room with a sofa, an area rug and fabric swatches arranged nearby"
    >
      <defs>
        <linearGradient id="intdes-refined-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3A2C20" />
          <stop offset="100%" stopColor="#2E2318" />
        </linearGradient>
        <linearGradient id="intdes-refined-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5C4634" />
          <stop offset="100%" stopColor="#4A3729" />
        </linearGradient>
        <radialGradient id="intdes-refined-glow" cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor={TERRACOTTA} stopOpacity={0.22} />
          <stop offset="100%" stopColor={TERRACOTTA} stopOpacity={0} />
        </radialGradient>
        <linearGradient id="intdes-refined-sofa" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#B4703F" />
          <stop offset="100%" stopColor="#8C5936" />
        </linearGradient>
      </defs>

      <rect x={0} y={0} width={480} height={190} fill="url(#intdes-refined-wall)" />
      <rect x={0} y={190} width={480} height={150} fill="url(#intdes-refined-floor)" />

      {/* the only motion in this tier — a slow ambient glow breathing behind the sofa */}
      <rect x={0} y={0} width={480} height={340} fill="url(#intdes-refined-glow)" className="intdes-refined-breathe" />

      {/* rug */}
      <ellipse cx={SOFA_CX} cy={SOFA_BASE_Y + 32} rx={148} ry={22} fill={SAGE} opacity={0.42} />

      {/* contact shadow */}
      <ellipse cx={SOFA_CX} cy={SOFA_BASE_Y + 6} rx={132} ry={10} fill="#0A0806" opacity={0.35} />

      {/* sofa */}
      <path d={SOFA_PATH} fill="url(#intdes-refined-sofa)" stroke="rgba(10,8,6,0.3)" strokeWidth={1.4} />

      {/* fabric swatches */}
      {SWATCHES.map((s, i) => (
        <rect
          key={i}
          x={s.x - s.w / 2}
          y={s.y - s.h / 2}
          width={s.w}
          height={s.h}
          rx={Math.min(s.w, s.h) * 0.18}
          fill={s.color}
          stroke="rgba(10,8,6,0.25)"
          strokeWidth={1}
          transform={`rotate(${s.rot} ${s.x} ${s.y})`}
        />
      ))}

      <style>{`
        @keyframes intdes-refined-breathe {
          0%, 100% { opacity: 0.75; }
          50% { opacity: 1; }
        }
        .intdes-refined-breathe { animation: intdes-refined-breathe 6.5s ease-in-out infinite; transform-origin: center; transform-box: fill-box; }
        @media (prefers-reduced-motion: reduce) {
          .intdes-refined-breathe { animation: none !important; }
        }
      `}</style>
    </svg>
  )
}

function RefinedHeroVisual() {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: CHARCOAL }}>
      <div className="absolute inset-0" style={{ background: `linear-gradient(165deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 55%, ${CHARCOAL} 100%)` }} />
      {/* two soft, fully static glow blobs — deliberately no motion here */}
      <div
        className="absolute rounded-full"
        style={{ width: 360, height: 240, left: '4%', top: '12%', background: `radial-gradient(circle, ${TERRACOTTA}12, transparent 70%)`, filter: 'blur(54px)' }}
      />
      <div
        className="absolute rounded-full"
        style={{ width: 280, height: 200, right: '2%', top: '8%', background: `radial-gradient(circle, ${SAGE}10, transparent 70%)`, filter: 'blur(48px)' }}
      />
      {/* Genuinely full-bleed — no max-width cap. A capped, centered
          illustration is exactly the "square box sitting in the hero" look
          this was meant to avoid; `preserveAspectRatio="slice"` on the SVG
          itself (see above) handles filling any aspect ratio without
          letterboxing or distortion. */}
      <div className="absolute inset-0">
        <RefinedRoomIllustration />
      </div>
    </div>
  )
}

// ─── Animated gradient-border "beam" CTA — same subtle technique as the
// other two tiers, reauthored here (each tier is self-contained). ─────────

function BeamCTA({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="intdes-ref-beam inline-flex items-center rounded-full">
      <span
        className="intdes-ref-beam-inner inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 font-semibold text-base"
        style={{ fontFamily: SANS, background: TERRACOTTA, color: CHARCOAL }}
      >
        <Phone size={18} />
        {label}
      </span>
      <style>{`
        .intdes-ref-beam { position: relative; padding: 2px; isolation: isolate; overflow: hidden; }
        .intdes-ref-beam::before {
          content: '';
          position: absolute;
          inset: -60%;
          background: conic-gradient(from 0deg, transparent 0deg, ${SAGE} 35deg, transparent 90deg, transparent 210deg, ${TERRACOTTA} 255deg, transparent 300deg, transparent 360deg);
          animation: intdes-ref-beam-spin 6s linear infinite;
        }
        .intdes-ref-beam-inner { position: relative; z-index: 1; box-shadow: 0 8px 24px ${CHARCOAL}66; }
        @keyframes intdes-ref-beam-spin { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .intdes-ref-beam::before { animation: none; }
        }
      `}</style>
    </a>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative max-w-2xl flex flex-col items-center text-center" style={{ color: SAGE }}>
      {/* No backing scrim/box of any kind — per explicit direction, nothing
          should read as "text boxed over the visual." Legibility comes
          entirely from a two-layer text-shadow (a tight dark edge + a
          softer ambient glow) on each text element instead, so the copy
          always sits directly on the real background with no separate
          shape to go out of sync with it. */}
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-5 border"
        style={{ borderColor: `${TERRACOTTA}66`, background: `${TERRACOTTA}22`, color: SAGE, fontFamily: SANS }}
      >
        <Sparkles size={13} color={TERRACOTTA} />
        {data.tagline || 'Design That Feels Like Home'}
      </div>
      <Integrated badges={trustBadges} palette={PALETTE} />
      <h1
        style={{ fontFamily: DISPLAY, textShadow: `0 1px 3px ${CHARCOAL}, 0 4px 32px ${CHARCOAL}f0` }}
        className="text-4xl md:text-5xl font-semibold leading-[1.1] mb-6 mt-1"
      >
        {data.hero.headline}
      </h1>
      <p
        style={{ fontFamily: SANS, color: 'rgba(220,224,200,0.85)', textShadow: `0 1px 2px ${CHARCOAL}, 0 2px 16px ${CHARCOAL}f0` }}
        className="text-lg mb-10 leading-relaxed max-w-xl"
      >
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <BeamCTA href={`tel:${data.phone}`} label={data.hero.cta} />
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SAGE}33`, color: SAGE }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          View Our Work
        </a>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: SAGE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${SAGE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SAGE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TERRACOTTA, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — bespoke, centered, calm static illustration. Not using a
          shared hero wrapper: the illustration is a full-bleed absolute
          layer, glow shapes bleed past the hero's own bottom edge, hero copy
          is a centered DOM sibling placed after the visual. */}
      <div className="relative min-h-screen">
        <RefinedHeroVisual />

        <div
          className="absolute rounded-full pointer-events-none"
          style={{ width: 520, height: 420, left: '-8%', bottom: '-70px', background: `radial-gradient(circle, ${TERRACOTTA}2e, transparent 70%)`, filter: 'blur(70px)' }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{ width: 380, height: 320, right: '-6%', bottom: '-90px', background: `radial-gradient(circle, ${SAGE}22, transparent 70%)`, filter: 'blur(60px)' }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{ width: 300, height: 260, left: '40%', bottom: '-110px', background: `radial-gradient(circle, ${WALNUT}28, transparent 70%)`, filter: 'blur(55px)' }}
        />

        <div className="absolute inset-0 flex items-center justify-center px-6">
          <HeroCopy data={data} />
        </div>
      </div>

      {/* Services — S3 BentoGrid */}
      <FadeUp>
        <BentoGrid
          id="services"
          items={data.services}
          icons={serviceIcons}
          palette={PALETTE}
          title="Our Design Services"
          subtitle={`Bespoke interiors for ${data.city}, ${data.state}`}
        />
      </FadeUp>

      {/* Benefits — B1 Checklist */}
      <FadeUp>
        <Checklist items={data.benefits} palette={PALETTE} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </FadeUp>

      {/* Process — P4 ConnectedCards */}
      <FadeUp>
        <ConnectedCards items={data.process_steps} palette={PALETTE} title="Our Design Process" />
      </FadeUp>

      {/* Testimonials — T2 FeaturedCarousel */}
      <FadeUp>
        <FeaturedCarousel items={data.testimonials} palette={PALETTE} title="What Clients Say" />
      </FadeUp>

      {/* FAQ — F3 TwoColumnSplit */}
      <FadeUp>
        <TwoColumnSplit items={data.faq} palette={PALETTE} title="Design Questions" />
      </FadeUp>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready to Transform Your Space?"
        subline={`Serving ${data.city}, ${data.state} — free initial consultation, concept through install`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(220,224,200,0.4)', borderTop: '1px solid rgba(220,224,200,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
