import { useEffect, useRef } from 'react'
import { Phone, BadgeCheck, Gift, CalendarClock, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

// ─── GENERAL TEMPLATE — "Bubbles & Light" ───────────────────────────────────
// On-demand build (see frontend/src/data/templates.ts GENERAL_TEMPLATES):
// a light, fun, non-industry-tied spa redesign. Direct inversion of the
// Spa type's dark "Cairn" concept (heavy stones settling down) — here soft
// glowing bubbles rise and pop against a warm blush/gold gradient. Single
// tier, no Cinematic/Dynamic/Refined split — this is a one-off style, not
// a business-type rotation entry.

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CREAM = '#FFF7F2'
const INK = '#3A2A2E'
const CORAL = '#FF6F91'
const GOLD = '#E8B34F'

const PALETTE: SectionPalette = {
  accent: CORAL,
  accent2: GOLD,
  text: INK,
  textMuted: 'rgba(58,42,46,0.62)',
  surface: 'rgba(255,255,255,0.72)',
  surfaceBorder: 'rgba(255,111,145,0.18)',
  pageBg: CREAM,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Massage & Esthetic Therapists', icon: BadgeCheck },
  { label: 'Spa Packages & Gift Cards', icon: Gift },
  { label: 'By Appointment Only', icon: CalendarClock },
]

function usePrefersReducedMotion() {
  const ref = useRef(false)
  useEffect(() => {
    ref.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])
  return ref
}

// ─── Bubble field — every bubble gets its own randomized size, rise speed,
// sway amplitude/frequency/phase, color mix (coral/gold/cream) and pop-cycle
// offset (hard rule: no repeating index-driven formula). Each bubble rises
// from below the frame, sways side to side, and flashes a soft sparkle burst
// right as it reaches the top before looping back to the bottom. Canvas2D
// only, sized via ResizeObserver against the real container — no fixed
// logical drawing box, no ctx.scale (StrictMode-safe via ctx.setTransform). ──

interface Bubble {
  xFrac: number
  size: number
  speed: number
  riseOffset: number
  swayAmp: number
  swayFreq: number
  swayPhase: number
  colorMix: number
  opacity: number
}

const BUBBLE_COUNT = 30

function buildBubbles(): Bubble[] {
  return Array.from({ length: BUBBLE_COUNT }, () => ({
    xFrac: Math.random(),
    size: 8 + Math.random() * 26,
    speed: 0.028 + Math.random() * 0.05,
    riseOffset: Math.random(),
    swayAmp: 10 + Math.random() * 34,
    swayFreq: 0.15 + Math.random() * 0.35,
    swayPhase: Math.random() * Math.PI * 2,
    colorMix: Math.random(),
    opacity: 0.35 + Math.random() * 0.4,
  }))
}

function bubbleColor(mix: number): [number, number, number] {
  // 0 -> coral, 0.5 -> cream/white, 1 -> gold
  if (mix < 0.5) {
    const t = mix / 0.5
    return [
      Math.round(255 + (255 - 255) * t),
      Math.round(111 + (247 - 111) * t),
      Math.round(145 + (242 - 145) * t),
    ]
  }
  const t = (mix - 0.5) / 0.5
  return [
    Math.round(255 + (232 - 255) * t),
    Math.round(247 + (179 - 247) * t),
    Math.round(242 + (79 - 242) * t),
  ]
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = `rgba(255,255,255,0.9)`
  ctx.lineWidth = Math.max(1, radius * 0.12)
  ctx.beginPath()
  ctx.moveTo(x - radius, y)
  ctx.lineTo(x + radius, y)
  ctx.moveTo(x, y - radius)
  ctx.lineTo(x, y + radius)
  ctx.stroke()
  ctx.restore()
}

function BubbleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const bubblesRef = useRef<Bubble[]>(buildBubbles())
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = 0
    let h = 0

    function resize() {
      w = parent!.clientWidth
      h = parent!.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = Math.max(1, Math.round(w * dpr))
      canvas!.height = Math.max(1, Math.round(h * dpr))
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const ro = new ResizeObserver(resize)
    ro.observe(parent)
    resize()

    let raf = 0
    function draw(timeMs: number) {
      const t = timeMs / 1000
      ctx!.clearRect(0, 0, w, h)

      const bg = ctx!.createRadialGradient(w * 0.5, h * 0.62, 0, w * 0.5, h * 0.62, Math.max(w, h) * 0.75)
      bg.addColorStop(0, '#FFEDE4')
      bg.addColorStop(1, CREAM)
      ctx!.fillStyle = bg
      ctx!.fillRect(0, 0, w, h)

      for (const b of bubblesRef.current) {
        const cycle = (b.riseOffset + t * b.speed) % 1
        const y = h + b.size * 2 - cycle * (h + b.size * 4)
        const x = b.xFrac * w + Math.sin(t * b.swayFreq + b.swayPhase) * b.swayAmp
        const [r, g, bl] = bubbleColor(b.colorMix)

        const grad = ctx!.createRadialGradient(x - b.size * 0.3, y - b.size * 0.3, 0, x, y, b.size)
        grad.addColorStop(0, `rgba(255,255,255,${b.opacity + 0.25})`)
        grad.addColorStop(0.4, `rgba(${r},${g},${bl},${b.opacity})`)
        grad.addColorStop(1, `rgba(${r},${g},${bl},0)`)
        ctx!.fillStyle = grad
        ctx!.beginPath()
        ctx!.arc(x, y, b.size, 0, Math.PI * 2)
        ctx!.fill()

        // Pop sparkle as the bubble nears the top of its cycle
        if (cycle > 0.88) {
          const popT = (cycle - 0.88) / 0.12
          const sparkleAlpha = Math.sin(Math.PI * popT) * 0.85
          drawSparkle(ctx!, x, y, b.size * (0.6 + popT * 0.8), sparkleAlpha)
        }
      }

      if (!reducedMotion.current) raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [reducedMotion])

  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true" />
}

// ─── Bespoke centered hero — full-bleed bubble canvas, centered copy, glow
// shapes bleeding past the hero's own bottom edge (never a hard-edged box). ──

function GlowShapes() {
  return (
    <>
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 520, height: 520, left: '2%', top: '55%', background: `radial-gradient(circle, ${CORAL}22, transparent 70%)`, filter: 'blur(70px)' }}
      />
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 440, height: 440, right: '0%', top: '10%', background: `radial-gradient(circle, ${GOLD}26, transparent 70%)`, filter: 'blur(60px)' }}
      />
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 600, height: 600, left: '30%', bottom: '-260px', background: `radial-gradient(circle, ${CORAL}1c, transparent 70%)`, filter: 'blur(80px)' }}
      />
    </>
  )
}

function BeamCta({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="spalight-cta-beam inline-flex">
      <span
        className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 text-base font-semibold spalight-cta-beam-inner"
        style={{ fontFamily: SANS, background: `linear-gradient(135deg, ${CORAL}, ${GOLD})`, color: '#fff' }}
      >
        {children}
      </span>
    </a>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative flex flex-col items-center text-center max-w-2xl px-6" style={{ color: INK }}>
      {/* Soft light halo behind the text block for legibility — no hard-edged box */}
      <div
        className="absolute -inset-x-10 -inset-y-8 -z-10 pointer-events-none"
        style={{ background: `radial-gradient(ellipse 70% 65% at 50% 50%, ${CREAM}cc, transparent 72%)` }}
      />
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${CORAL}55`, background: `${CORAL}14`, color: '#C4416B' }}
      >
        <Sparkles size={13} />
        {data.tagline || 'Feel Good, Look Good'}
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={PALETTE} />
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: INK, textShadow: `0 2px 20px ${CREAM}, 0 1px 8px ${CREAM}` }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: 'rgba(58,42,46,0.75)', textShadow: `0 1px 10px ${CREAM}` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 items-center">
        <BeamCta href={`tel:${data.phone}`}>
          <Phone size={18} />
          {data.hero.cta}
        </BeamCta>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${INK}25`, color: INK }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-black/[0.03] transition-colors"
        >
          Explore Treatments
        </a>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function SpaLightThemed({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CREAM, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}dd`, borderColor: `${INK}12` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: `linear-gradient(135deg, ${CORAL}, ${GOLD})`, color: '#fff' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-105"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — bespoke centered, full-bleed bubble canvas, no boxed wrapper */}
      <div className="relative overflow-hidden" style={{ minHeight: '100vh' }}>
        <div className="absolute inset-0">
          <BubbleCanvas />
        </div>
        <GlowShapes />
        <div className="relative z-10 flex items-center justify-center px-6" style={{ minHeight: '100vh' }}>
          <HeroCopy data={data} />
        </div>
      </div>

      {/* Services */}
      <AlternatingRows
        id="services"
        items={data.services}
        palette={PALETTE}
        title="Spa Services"
        subtitle={`Personalized care for ${data.city}, ${data.state}`}
      />

      {/* Benefits */}
      <Checklist items={data.benefits} palette={PALETTE} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process */}
      <HorizontalTimeline items={data.process_steps} palette={PALETTE} title="Your Visit, Step by Step" />

      {/* Testimonials */}
      <GridCards items={data.testimonials} palette={PALETTE} title="What Our Guests Say" />

      {/* FAQ */}
      <StaticList items={data.faq} palette={PALETTE} title="Common Questions" />

      {/* CTA banner */}
      <SplitDecorative
        headline="Ready to Feel Amazing?"
        subline={`Serving ${data.city}, ${data.state} — by appointment, gift cards available`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(58,42,46,0.45)', borderTop: `1px solid ${INK}12` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>

      <style>{`
        .spalight-cta-beam {
          position: relative;
          border-radius: 9999px;
          padding: 2px;
          overflow: hidden;
        }
        .spalight-cta-beam::before {
          content: '';
          position: absolute;
          inset: -45%;
          background: conic-gradient(from 0deg, ${CORAL}, ${GOLD} 30%, transparent 55%, ${CORAL} 100%);
          animation: spalight-cta-spin 5s linear infinite;
          z-index: 0;
        }
        .spalight-cta-beam-inner {
          position: relative;
          z-index: 1;
        }
        @keyframes spalight-cta-spin {
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .spalight-cta-beam::before { animation: none; }
        }
      `}</style>
    </div>
  )
}
