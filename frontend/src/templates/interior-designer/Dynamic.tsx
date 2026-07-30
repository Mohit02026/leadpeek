import { useEffect, useMemo, useRef } from 'react'
import { Phone, Sparkles, Sofa, Palette, Ruler, Lightbulb, PenTool, Home, ShieldCheck, Layers, CalendarCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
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

// ─── Same "The Space" concept as Cinematic (a room's mood warms from cold and
// sparse to rich and styled, a rug blooms underneath the sofa, 3 fabric
// swatches drift in near it) told with a genuinely different rendering
// technique: immediate-mode Canvas2D on a continuously looping cycle (warm up
// → hold styled → cool back down → repeat), zero WebGL/three/@react-three/*
// imports and no shared hero wrapper. The sofa here is a hand-authored
// illustrated silhouette (never LatheGeometry — n/a in 2D anyway, but also
// never a lookalike photoreal claim), re-drawn fresh for this Y-DOWN canvas
// space rather than derived from the Cinematic (Y-up, Three.js-unit) file —
// see the sign notes on the swatch arrival offsets below. ───────────────────

function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t)
  const g = Math.round(a[1] + (b[1] - a[1]) * t)
  const bl = Math.round(a[2] + (b[2] - a[2]) * t)
  return `rgb(${r},${g},${bl})`
}

function rgbStr(rgb: [number, number, number]): string {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
}

const WALL_COLD_RGB = hexToRgb('#242322')
const WALL_WARM_RGB = hexToRgb('#3A2C20')
const FLOOR_COLD_RGB = hexToRgb('#38362F')
const FLOOR_WARM_RGB = hexToRgb('#5C4634')
const SOFA_COLD_RGB = hexToRgb('#6C7268')
const SOFA_WARM_RGB = hexToRgb('#AC6740')
const RUG_RGB = hexToRgb(SAGE)
const TERRACOTTA_RGB = hexToRgb(TERRACOTTA)
const SAGE_RGB = hexToRgb(SAGE)
const WALNUT_RGB = hexToRgb(WALNUT)

// Canvas logical drawing space — Y-DOWN. The floor line sits well below
// center; the sofa's base rests ON that line and its silhouette extends
// UPWARD (toward smaller y), the opposite accumulation direction from a
// Three.js Y-up scene.
//
// Every position/size below is computed from the canvas's REAL rendered
// width/height each frame (see `computeLayout`), not a fixed logical box —
// a fixed-aspect canvas (even one that letterboxes cleanly with a matching
// background color) still reads as a bounded shape sitting in the hero,
// exactly the "boxed" look this whole redesign was meant to eliminate.
// Sizing everything as a function of the actual container means the scene
// genuinely fills whatever shape the hero is, at any viewport.
interface Layout {
  w: number
  h: number
  centerX: number
  floorLineY: number
  sofaBaseY: number
  sofaW: number
  sofaH: number
}

function computeLayout(w: number, h: number): Layout {
  const sofaW = Math.min(w * 0.38, h * 0.5)
  const sofaH = sofaW * (190 / 300)
  const floorLineY = h * 0.672
  return { w, h, centerX: w * 0.5, floorLineY, sofaBaseY: floorLineY - 2, sofaW, sofaH }
}

/** Traces a stylized sofa silhouette (two armrests + a two-cushion back) as
 * one continuous authored path — hand-drawn fresh for this space, not a
 * lookalike render. Symmetric about `cx`. */
function drawSofaSilhouette(ctx: CanvasRenderingContext2D, cx: number, baseY: number, w: number, h: number, fillStyle: string) {
  const hw = w / 2
  const P = (fx: number, fy: number): [number, number] => [cx + fx * hw, baseY + fy * h]

  const p0 = P(-1, 0)
  const p1 = P(-1, -0.42)
  const p2 = P(-0.62, -0.5)
  const p3 = P(-0.6, -0.34)
  const p4 = P(-0.34, -0.86)
  const p5 = P(0, -0.7)
  const p6 = P(0.34, -0.86)
  const p7 = P(0.6, -0.34)
  const p8 = P(0.62, -0.5)
  const p9 = P(1, -0.42)
  const p10 = P(1, 0)

  ctx.beginPath()
  ctx.moveTo(p0[0], p0[1])
  ctx.lineTo(p1[0], p1[1])
  ctx.quadraticCurveTo(p2[0], p2[1], p3[0], p3[1])
  ctx.quadraticCurveTo(p3[0], p3[1], p4[0], p4[1])
  ctx.quadraticCurveTo(cx - hw * 0.1, baseY - h * 0.94, p5[0], p5[1])
  ctx.quadraticCurveTo(cx + hw * 0.1, baseY - h * 0.94, p6[0], p6[1])
  ctx.quadraticCurveTo(p7[0], p7[1], p7[0], p7[1])
  ctx.quadraticCurveTo(p8[0], p8[1], p9[0], p9[1])
  ctx.lineTo(p10[0], p10[1])
  ctx.closePath()
  ctx.fillStyle = fillStyle
  ctx.fill()
}

/** Draws a filled rounded rectangle centered at (0,0) in local space, already
 * translated/rotated onto the canvas by the caller. */
function fillRoundedRectLocal(ctx: CanvasRenderingContext2D, w: number, h: number, r: number, fillStyle: string) {
  const x = -w / 2
  const y = -h / 2
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
  ctx.fillStyle = fillStyle
  ctx.fill()
}

// ─── Fabric swatches — 3 distinct panels, each with its own color, size,
// warmth threshold (arrival/departure timing) and arrival DIRECTION. Offsets
// are authored directly for this Y-DOWN space: "from above" needs a NEGATIVE
// y offset (up is smaller y here), the opposite sign from a Y-up 3D scene's
// "from above" offset — re-derived, never copied (hard rule 7). ────────────

// All distances stored as FRACTIONS of the sofa's own current w/h (per
// `Layout`), not fixed pixels — so the swatches stay correctly proportioned
// and positioned relative to the sofa no matter what size it renders at.
interface SwatchDef2D {
  rgb: [number, number, number]
  wFrac: number
  hFrac: number
  dxFrac: number
  dyFrac: number
  offsetXFrac: number
  offsetYFrac: number
  finalRot: number
  warmStart: number
  warmEnd: number
}

const SWATCH_DEFS: SwatchDef2D[] = [
  // Drifts down from above (offsetY negative = higher up on screen).
  { rgb: TERRACOTTA_RGB, wFrac: 46 / 300, hFrac: 62 / 190, dxFrac: 168 / 300, dyFrac: -150 / 190, offsetXFrac: 6 / 300, offsetYFrac: -90 / 190, finalRot: 0.12, warmStart: 0.28, warmEnd: 0.55 },
  // Slides in from the right (offsetX positive = off-canvas to the right).
  { rgb: SAGE_RGB, wFrac: 40 / 300, hFrac: 54 / 190, dxFrac: 190 / 300, dyFrac: -90 / 190, offsetXFrac: 95 / 300, offsetYFrac: 4 / 190, finalRot: -0.08, warmStart: 0.42, warmEnd: 0.68 },
  // Rises up from below (offsetY POSITIVE = further down on screen — the
  // inverse sign of a Y-up scene's "from below", re-derived for this space).
  { rgb: WALNUT_RGB, wFrac: 36 / 300, hFrac: 48 / 190, dxFrac: 148 / 300, dyFrac: -44 / 190, offsetXFrac: 30 / 300, offsetYFrac: 70 / 190, finalRot: 0.22, warmStart: 0.56, warmEnd: 0.82 },
]

const MAX_LOOP_MS = 12000

function computeWarmth(frac: number): number {
  if (frac < 0.4) return easeInOutCubic(frac / 0.4)
  if (frac < 0.62) return 1
  return easeInOutCubic(1 - (frac - 0.62) / 0.38)
}

function HeroCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const layoutRef = useRef<Layout>(computeLayout(960, 640))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const container = canvas.parentElement
    if (!container) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    // Canvas sized to its REAL rendered container every time it resizes,
    // never a fixed logical box — a fixed-aspect canvas letterboxed to fit
    // (even with a matching background color) still reads as a bounded
    // shape sitting in the hero. `resize` reassigns width/height, which
    // also resets the 2D context's transform matrix as a side effect — so
    // `setTransform` here is naturally idempotent even under React
    // StrictMode's dev-mode double-effect-invocation (confirmed the earlier
    // bug: a canvas whose width/height are set once via JSX, never
    // reassigned, compounds `ctx.scale()` on the second invocation).
    const resize = () => {
      const rect = container.getBoundingClientRect()
      const w = Math.max(1, rect.width)
      const h = Math.max(1, rect.height)
      layoutRef.current = computeLayout(w, h)
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(container)

    const draw = (warmth: number) => {
      const { w: W, h: H, centerX, floorLineY, sofaBaseY, sofaW, sofaH } = layoutRef.current
      ctx.clearRect(0, 0, W, H)

      // Page-matching base fill first — the canvas reads as one continuous
      // surface with the page, never a boxed embed.
      ctx.fillStyle = CHARCOAL
      ctx.fillRect(0, 0, W, H)

      // Back wall + floor, both lerping cold → warm.
      ctx.fillStyle = lerpColor(WALL_COLD_RGB, WALL_WARM_RGB, warmth)
      ctx.fillRect(0, 0, W, floorLineY)
      ctx.fillStyle = lerpColor(FLOOR_COLD_RGB, FLOOR_WARM_RGB, warmth)
      ctx.fillRect(0, floorLineY, W, H - floorLineY)

      // Soft ambient glow that blooms with warmth, centered behind the sofa.
      const glowR = Math.max(W, H) * 0.55
      const glow = ctx.createRadialGradient(centerX, sofaBaseY - sofaH * 0.6, 20, centerX, sofaBaseY - sofaH * 0.6, glowR)
      glow.addColorStop(0, `rgba(192,107,74,${0.05 + warmth * 0.14})`)
      glow.addColorStop(1, 'rgba(192,107,74,0)')
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, W, H)

      // Rug — blooms in under/in front of the sofa alongside warmth.
      ctx.save()
      ctx.globalAlpha = warmth * 0.85
      ctx.beginPath()
      ctx.ellipse(centerX, sofaBaseY + 34 * (sofaH / 190), (sofaW * 0.62) * (0.5 + warmth * 0.5), (sofaH * 0.137) * (0.5 + warmth * 0.5), 0, 0, Math.PI * 2)
      ctx.fillStyle = rgbStr(RUG_RGB)
      ctx.fill()
      ctx.restore()

      // Sofa — desaturated/cool at low warmth, rich and warm at high warmth.
      drawSofaSilhouette(ctx, centerX, sofaBaseY, sofaW, sofaH, lerpColor(SOFA_COLD_RGB, SOFA_WARM_RGB, warmth))

      // Contact shadow.
      ctx.beginPath()
      ctx.ellipse(centerX, sofaBaseY + 6 * (sofaH / 190), sofaW * 0.52, sofaH * 0.0526, 0, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(10,8,6,0.35)'
      ctx.fill()

      // Fabric swatches — each fades/settles in on its own warmth threshold,
      // sized/positioned as fractions of the sofa's own current size.
      SWATCH_DEFS.forEach((s) => {
        const t = smoothstep(s.warmStart, s.warmEnd, warmth)
        if (t <= 0.001) return
        const finalX = centerX + s.dxFrac * sofaW
        const finalY = sofaBaseY + s.dyFrac * sofaH
        const x = lerp(finalX + s.offsetXFrac * sofaW, finalX, t)
        const y = lerp(finalY + s.offsetYFrac * sofaH, finalY, t)
        const rot = s.finalRot + (1 - t) * 0.5
        const w = s.wFrac * sofaW
        const h = s.hFrac * sofaH
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(rot)
        ctx.globalAlpha = t * 0.97
        fillRoundedRectLocal(ctx, w, h, Math.min(w, h) * 0.18, rgbStr(s.rgb))
        ctx.restore()
      })
    }

    if (reducedMotion) {
      draw(1)
      return () => ro.disconnect()
    }

    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const frac = ((now - start) % MAX_LOOP_MS) / MAX_LOOP_MS
      draw(computeWarmth(frac))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [reducedMotion])

  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true" />
}

function DynamicHeroVisual() {
  const reducedMotion = usePrefersReducedMotion()
  return (
    <div className="absolute inset-0" style={{ background: CHARCOAL }}>
      <HeroCanvas reducedMotion={reducedMotion} />
    </div>
  )
}

// ─── Animated gradient-border "beam" CTA — same technique as Cinematic,
// reauthored in this file (each tier is self-contained). ───────────────────

function BeamCTA({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="intdes-dyn-beam inline-flex items-center rounded-full">
      <span
        className="intdes-dyn-beam-inner inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 font-semibold text-base"
        style={{ fontFamily: SANS, background: TERRACOTTA, color: CHARCOAL }}
      >
        <Phone size={18} />
        {label}
      </span>
      <style>{`
        .intdes-dyn-beam { position: relative; padding: 2px; isolation: isolate; overflow: hidden; }
        .intdes-dyn-beam::before {
          content: '';
          position: absolute;
          inset: -60%;
          background: conic-gradient(from 0deg, transparent 0deg, ${SAGE} 35deg, transparent 90deg, transparent 210deg, ${TERRACOTTA} 255deg, transparent 300deg, transparent 360deg);
          animation: intdes-dyn-beam-spin 5.5s linear infinite;
        }
        .intdes-dyn-beam-inner { position: relative; z-index: 1; box-shadow: 0 8px 24px ${CHARCOAL}66; }
        @keyframes intdes-dyn-beam-spin { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .intdes-dyn-beam::before { animation: none; }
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
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6 mt-1"
      >
        {data.hero.headline}
      </h1>
      <p
        style={{ fontFamily: SANS, color: 'rgba(220,224,200,0.88)', textShadow: `0 1px 2px ${CHARCOAL}, 0 2px 16px ${CHARCOAL}f0` }}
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

export default function Dynamic({ data }: { data: PageData }) {
  const glows = useMemo(
    () => [
      { width: 520, height: 420, left: '-8%', bottom: '-70px', color: `${TERRACOTTA}33`, blur: 70 },
      { width: 380, height: 320, right: '-6%', bottom: '-90px', color: `${SAGE}26`, blur: 60 },
      { width: 300, height: 260, left: '40%', bottom: '-110px', color: `${WALNUT}2e`, blur: 55 },
    ],
    []
  )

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

      {/* Hero — bespoke, centered, full-bleed Canvas2D looping room scene.
          Zero WebGL; glow shapes bleed past the hero's own bottom edge. */}
      <div className="relative min-h-screen">
        <DynamicHeroVisual />

        {glows.map((g, i) => (
          <div
            key={i}
            className="absolute rounded-full pointer-events-none"
            style={{ width: g.width, height: g.height, left: g.left, right: g.right, bottom: g.bottom, background: `radial-gradient(circle, ${g.color}, transparent 70%)`, filter: `blur(${g.blur}px)` }}
          />
        ))}

        <div className="absolute inset-0 flex items-center justify-center px-6">
          <HeroCopy data={data} />
        </div>
      </div>

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={PALETTE}
        title="Our Design Services"
        subtitle={`Bespoke interiors for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={PALETTE} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={PALETTE} title="Our Design Process" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={PALETTE} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={PALETTE} title="Design Questions" />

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
