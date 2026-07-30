import { useEffect, useMemo, useRef } from 'react'
import { Phone, ShieldCheck, GraduationCap, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

// Zero three/@react-three-fiber/drei/PerfShell(component)/StudioEnvironment
// imports here — pure SVG geometry driven by requestAnimationFrame + direct
// DOM attribute mutation, a genuinely different rendering technique from
// Cinematic's WebGL scene, executing the same "dim scattered nodes wire
// themselves into a glowing constellation" concept rather than a
// dialed-down copy of the canvas.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#12161F'
const NAVY_DEEP = '#0A0D13'
const CYAN = '#4FA8E8'
const AMBER = '#E8B84F'
const NODE_DIM = '#3A4356'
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

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function lerpColor(hexA: string, hexB: string, t: number) {
  const a = parseInt(hexA.slice(1), 16)
  const b = parseInt(hexB.slice(1), 16)
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255
  const r = Math.round(lerp(ar, br, t))
  const g = Math.round(lerp(ag, bg, t))
  const bch = Math.round(lerp(ab, bb, t))
  return `rgb(${r},${g},${bch})`
}

// ─── "The Connection" (SVG technique) — same concept as Cinematic: 11 dim,
// disconnected node points wire themselves into a fully-connected, glowing
// constellation as 18 connections draw in one at a time, in a staggered,
// shuffled sequence, looping continuously (not scroll-linked — this tier
// loops rather than scrubs) rather than a WebGL scene scrubbed by scroll.
// Told via `<line>` elements with animated stroke-dasharray/dashoffset
// (a "line growing from one endpoint to the other") plus direct attribute
// mutation on `<circle>` nodes for the brighten-on-connect step-up — a
// genuinely different technique from Cinematic's cylinder-mesh tubes.
//
// Re-derivation note (per project rule on porting math between a Y-up 3D
// file and a Y-down SVG file): the node scatter below is NOT a projection of
// Cinematic's 3D coordinates — it's a fresh set of positions hand-placed
// directly in this file's own 640x420, y-down SVG viewBox. Only the graph
// topology (which node connects to which, and the stagger order) is shared
// between tiers; the coordinates themselves are authored independently for
// this coordinate system. ───────────────────────────────────────────────────

const VIEW_W = 640
const VIEW_H = 420

interface NodeCfg {
  id: number
  x: number
  y: number
  r: number
}

// Irregular scatter across the viewBox — never a grid or evenly spaced rows.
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
  rangeStart: number
  rangeEnd: number
  color: string
}

// Same topology and shuffled stagger order as Cinematic's tube connections
// (18 edges spanning all 11 nodes), re-expressed for this loop's own 0..1
// cycle fraction instead of scroll progress.
const EDGES: EdgeCfg[] = [
  { id: 0, a: 0, b: 1, rangeStart: 0.0, rangeEnd: 0.14, color: CYAN },
  { id: 1, a: 6, b: 10, rangeStart: 0.46, rangeEnd: 0.6, color: CYAN },
  { id: 2, a: 2, b: 3, rangeStart: 0.08, rangeEnd: 0.22, color: AMBER },
  { id: 3, a: 8, b: 4, rangeStart: 0.62, rangeEnd: 0.76, color: CYAN },
  { id: 4, a: 0, b: 5, rangeStart: 0.04, rangeEnd: 0.18, color: CYAN },
  { id: 5, a: 9, b: 2, rangeStart: 0.3, rangeEnd: 0.44, color: CYAN },
  { id: 6, a: 5, b: 6, rangeStart: 0.1, rangeEnd: 0.24, color: AMBER },
  { id: 7, a: 3, b: 9, rangeStart: 0.52, rangeEnd: 0.66, color: CYAN },
  { id: 8, a: 1, b: 9, rangeStart: 0.2, rangeEnd: 0.34, color: CYAN },
  { id: 9, a: 7, b: 10, rangeStart: 0.68, rangeEnd: 0.82, color: AMBER },
  { id: 10, a: 6, b: 7, rangeStart: 0.16, rangeEnd: 0.3, color: CYAN },
  { id: 11, a: 0, b: 6, rangeStart: 0.58, rangeEnd: 0.72, color: CYAN },
  { id: 12, a: 3, b: 4, rangeStart: 0.26, rangeEnd: 0.4, color: CYAN },
  { id: 13, a: 10, b: 4, rangeStart: 0.74, rangeEnd: 0.88, color: AMBER },
  { id: 14, a: 9, b: 5, rangeStart: 0.36, rangeEnd: 0.5, color: CYAN },
  { id: 15, a: 7, b: 8, rangeStart: 0.42, rangeEnd: 0.56, color: CYAN },
  { id: 16, a: 1, b: 2, rangeStart: 0.12, rangeEnd: 0.26, color: AMBER },
  { id: 17, a: 10, b: 8, rangeStart: 0.78, rangeEnd: 0.9, color: CYAN },
]

const LOOP_SECONDS = 11
const HOLD_FRACTION = 0.12 // dwell fully-connected before the loop resets

function ConstellationIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const lineRefs = useRef<(SVGLineElement | null)[]>([])
  const lineLengths = useMemo(
    () => EDGES.map((e) => Math.hypot(NODES[e.b].x - NODES[e.a].x, NODES[e.b].y - NODES[e.a].y)),
    []
  )
  const nodeRefs = useRef<(SVGCircleElement | null)[]>([])
  const haloRefs = useRef<(SVGCircleElement | null)[]>([])
  const litAmounts = useRef<number[]>(NODES.map(() => 0))
  const incidentByNode = useMemo(
    () => NODES.map((n) => EDGES.filter((e) => e.a === n.id || e.b === n.id)),
    []
  )
  const startRef = useRef<number | null>(null)

  useEffect(() => {
    if (reducedMotion) {
      // Static completed state: every connection fully drawn, every node
      // already at full brightness — no rAF loop.
      EDGES.forEach((_, i) => {
        const line = lineRefs.current[i]
        if (!line) return
        const len = lineLengths[i]
        line.setAttribute('stroke-dasharray', `${len} ${len}`)
        line.setAttribute('stroke-dashoffset', '0')
      })
      NODES.forEach((_, i) => {
        const node = nodeRefs.current[i]
        const halo = haloRefs.current[i]
        if (node) node.setAttribute('fill', CYAN)
        if (halo) { halo.setAttribute('opacity', '0.35'); halo.setAttribute('r', String(NODES[i].r * 2.8)) }
      })
      return
    }

    let raf = 0
    const tick = (now: number) => {
      if (startRef.current == null) startRef.current = now
      const elapsedSec = (now - startRef.current) / 1000
      const cycleFrac = (elapsedSec % LOOP_SECONDS) / LOOP_SECONDS
      // Draw phase runs 0..(1-HOLD_FRACTION) of the cycle mapped to 0..1 of
      // the edges' own rangeStart/rangeEnd windows; the remaining fraction
      // is a hold at fully-connected before the loop wraps.
      const drawFrac = Math.min(1, cycleFrac / (1 - HOLD_FRACTION))

      EDGES.forEach((e, i) => {
        const line = lineRefs.current[i]
        if (!line) return
        const local = Math.min(1, Math.max(0, (drawFrac - e.rangeStart) / (e.rangeEnd - e.rangeStart)))
        const eased = easeInOutCubic(local)
        const len = lineLengths[i]
        line.setAttribute('stroke-dasharray', `${len} ${len}`)
        line.setAttribute('stroke-dashoffset', String(len * (1 - eased)))
        line.setAttribute('opacity', eased > 0.001 ? '0.95' : '0')
      })

      NODES.forEach((n, i) => {
        const incident = incidentByNode[i]
        let completed = 0
        for (const e of incident) completed += smoothstep(e.rangeEnd - 0.03, e.rangeEnd, drawFrac)
        const target = Math.min(1, Math.max(0, completed / incident.length))
        litAmounts.current[i] += (target - litAmounts.current[i]) * 0.15
        const lit = litAmounts.current[i]

        const node = nodeRefs.current[i]
        const halo = haloRefs.current[i]
        const shimmer = 1 + Math.sin(elapsedSec * 1.6 + n.id) * 0.06
        if (node) {
          node.setAttribute('fill', lerpColor(NODE_DIM, CYAN, lit))
          node.setAttribute('r', String(n.r * (1 + lit * 0.22 * shimmer)))
        }
        if (halo) {
          halo.setAttribute('opacity', String(lit * 0.4))
          halo.setAttribute('r', String(n.r * (1.8 + lit * 1.4)))
        }
      })

      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reducedMotion, lineLengths, incidentByNode])

  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-full" role="img" aria-label="Animated network of glowing points connecting into a constellation">
      <defs>
        <filter id="tutorGlow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* faint full topology, always visible at low opacity so the eventual
          shape reads even before a given connection has drawn in */}
      {EDGES.map((e) => (
        <line key={`ghost-${e.id}`} x1={NODES[e.a].x} y1={NODES[e.a].y} x2={NODES[e.b].x} y2={NODES[e.b].y} stroke={e.color} strokeWidth={1} opacity={0.08} />
      ))}

      {/* the connections themselves — drawn in via stroke-dashoffset */}
      {EDGES.map((e, i) => (
        <line
          key={e.id}
          ref={(el) => { lineRefs.current[i] = el }}
          x1={NODES[e.a].x}
          y1={NODES[e.a].y}
          x2={NODES[e.b].x}
          y2={NODES[e.b].y}
          stroke={e.color}
          strokeWidth={2.5}
          strokeLinecap="round"
          filter="url(#tutorGlow)"
          opacity={0}
        />
      ))}

      {/* soft halo behind each node, ramping in as it brightens */}
      {NODES.map((n, i) => (
        <circle key={`halo-${n.id}`} ref={(el) => { haloRefs.current[i] = el }} cx={n.x} cy={n.y} r={n.r * 1.8} fill={CYAN} opacity={0} />
      ))}

      {/* node points — dim at rest, stepping up in brightness as their
          incident connections complete */}
      {NODES.map((n, i) => (
        <circle key={n.id} ref={(el) => { nodeRefs.current[i] = el }} cx={n.x} cy={n.y} r={n.r} fill={NODE_DIM} filter="url(#tutorGlow)" />
      ))}
    </svg>
  )
}

function DynamicVisual({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div
      className="relative w-full h-full min-h-[50vh] flex items-center justify-center p-6"
      style={{ background: `radial-gradient(ellipse at 50% 45%, ${CYAN}1a, transparent 62%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    >
      <div className="w-full max-w-xl">
        <ConstellationIllustration reducedMotion={reducedMotion} />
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
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6 text-center md:text-left">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed text-center md:text-left">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center md:justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CYAN }}
          className="inline-flex items-center justify-center gap-2 text-[#0A0D13] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Programs
        </a>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = usePrefersReducedMotion()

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

      {/* Hero — H2 SplitScreen. A looping SVG "The Connection" run through the
          same dim-nodes-wiring-into-a-constellation concept as Cinematic,
          told via stroke-dashoffset line-draws sampled with rAF rather than
          WebGL cylinder tubes — each connection grows in on its own staggered
          window, then holds fully-connected before the loop resets. */}
      <SplitScreen palette={palette} copy={<HeroCopy data={data} />} visual={<DynamicVisual reducedMotion={reducedMotion} />} />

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
