import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { Phone, Scissors, Droplets, PawPrint, Sparkles, HeartHandshake, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Sora Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#1D1712'
const BASE_DEEP = '#120D09'
const TEAL = '#4FB0A5'
const CREAM = '#F2E8D8'
const PAD_COLOR = '#2A1F16' // slightly lighter than page bg so the paw silhouette reads against it
const FUR_MATTED = '#332619' // dull, flat/matted fur tone — close to the pad so it barely reads until fluffed
const FUR_FLUFFED = '#E7D8B8' // warm cream-lit "just bathed" sheen

const palette: SectionPalette = {
  accent: TEAL,
  accent2: CREAM,
  text: CREAM,
  textMuted: `${CREAM}b3`,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const serviceIcons = [Scissors, Droplets, PawPrint, Sparkles, HeartHandshake]

const trustStats: TrustStatDef[] = [
  { label: 'Certified Groomers', target: 7, suffix: '+' },
  { label: 'Dogs Groomed', target: 9200, suffix: '+' },
  { label: 'Breeds Styled', target: 140, suffix: '+' },
  { label: '5-Star Reviews', target: 640, suffix: '+' },
]

// ─── "The Bath" — an abstract paw-print silhouette (never a literal dog/face)
// built from five overlapping rounded pad shapes (flat ellipse profiles,
// extruded — no LatheGeometry/revolve anywhere, per the "not rotationally
// symmetric" rule). Individually-varied soap bubbles sit across the pad
// surfaces; scrolling pops them ONE AT A TIME in a staggered sequence — each
// bubble is a discrete event (swell briefly, then burst into a small handful
// of outward-flying, fading particles), never a uniform opacity fade (that
// mechanic belongs to Car Detailing's grime shell). Underneath, instanced
// short fur-strand fuzz starts flat/matted and fluffs up in length + outward
// angle (and gains a warm sheen) as the bubble nearest each strand pops —
// density/angle fluffing, never strand-straightening (that belongs to Hair
// Salon). ───────────────────────────────────────────────────────────────────

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3)
}
function easeInCubic(t: number) {
  return t * t * t
}
function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── Paw-print pad layout — five hand-authored, slightly irregular ellipses
// (one large main pad, four toe pads of varying size/offset) rather than a
// single repeating formula, so the print reads as a real paw, not a diagram.
// This is a Three.js (Y-up) scene: "higher" toe pads use LARGER y values. ───

interface PadDef { id: number; cx: number; cy: number; rx: number; ry: number }

const PADS: PadDef[] = [
  { id: 0, cx: 0, cy: -0.62, rx: 0.94, ry: 0.7 }, // main pad
  { id: 1, cx: -0.98, cy: 0.4, rx: 0.32, ry: 0.36 }, // far-left toe
  { id: 2, cx: -0.42, cy: 0.86, rx: 0.4, ry: 0.45 }, // inner-left toe
  { id: 3, cx: 0.38, cy: 0.88, rx: 0.38, ry: 0.43 }, // inner-right toe
  { id: 4, cx: 0.97, cy: 0.36, rx: 0.31, ry: 0.35 }, // far-right toe
]

const PAD_DEPTH = 0.32
const UP = new THREE.Vector3(0, 1, 0)

// ─── Bubbles — each gets its own randomized position on a pad surface, size,
// and pop-start time (evenly spread across the scroll range, then shuffled +
// jittered so no two adjacent pads pop in lockstep). ─────────────────────────

const POP_WINDOW = 0.07
const PARTICLES_PER_BUBBLE = 5

interface BurstDir { dx: number; dy: number; dz: number; maxDist: number; size: number }

interface BubbleDef {
  id: number
  padIndex: number
  x: number
  y: number
  z: number
  radius: number
  start: number
  shimmerPhase: number
  burstDirs: BurstDir[]
}

/** Evenly spans `count` start times across [0, 1-window], then shuffles the
 * order and adds a small jitter — staggered-but-irregular, never a uniform
 * simultaneous pop and never a perfectly metronomic one either. */
function assignStaggeredStarts(count: number, window: number): number[] {
  const span = 1 - window
  const slots = Array.from({ length: count }, (_, i) => (i / count) * span)
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[slots[i], slots[j]] = [slots[j], slots[i]]
  }
  const jitterRange = (span / count) * 0.6
  return slots.map((s) => THREE.MathUtils.clamp(s + (Math.random() - 0.5) * jitterRange, 0, span))
}

function buildBubbles(): BubbleDef[] {
  const partial: Omit<BubbleDef, 'start'>[] = []
  let id = 0
  PADS.forEach((p, padIndex) => {
    const count = padIndex === 0 ? 10 : 4
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const radial = Math.sqrt(Math.random()) * 0.78
      const lx = Math.cos(angle) * radial * p.rx
      const ly = Math.sin(angle) * radial * p.ry
      const radius = 0.09 + Math.random() * 0.13
      const burstDirs: BurstDir[] = Array.from({ length: PARTICLES_PER_BUBBLE }, () => {
        const bAngle = Math.random() * Math.PI * 2
        const bTilt = 0.3 + Math.random() * 0.6
        return {
          dx: Math.cos(bAngle) * (1 - bTilt),
          dy: Math.sin(bAngle) * (1 - bTilt),
          dz: bTilt,
          maxDist: 0.3 + Math.random() * 0.4,
          size: 0.02 + Math.random() * 0.03,
        }
      })
      partial.push({
        id: id++,
        padIndex,
        x: p.cx + lx,
        y: p.cy + ly,
        z: PAD_DEPTH + 0.015 + radius * 0.55,
        radius,
        shimmerPhase: Math.random() * Math.PI * 2,
        burstDirs,
      })
    }
  })
  const starts = assignStaggeredStarts(partial.length, POP_WINDOW)
  return partial.map((b, i) => ({ ...b, start: starts[i] }))
}

/** A single soap bubble: idle shimmer, then (at its own randomized start)
 * swells briefly before collapsing to nothing — the discrete "pop" event.
 * Outward burst particles are handled separately in `BubbleBurstParticles`
 * so this stays a plain mesh (bubble count is moderate, unlike the fuzz). */
function Bubble({ def, progressRef }: { def: BubbleDef; progressRef: React.MutableRefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: TEAL,
        transparent: true,
        roughness: 0.05,
        metalness: 0,
        transmission: 0.65,
        thickness: 0.3,
        iridescence: 0.7,
        iridescenceIOR: 1.25,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  useFrame((state) => {
    const p = progressRef.current
    const local = THREE.MathUtils.clamp((p - def.start) / POP_WINDOW, 0, 1)
    const growT = THREE.MathUtils.clamp(local / 0.35, 0, 1)
    const burstT = THREE.MathUtils.clamp((local - 0.35) / 0.65, 0, 1)
    const shimmer = 1 + Math.sin(state.clock.elapsedTime * 1.6 + def.shimmerPhase) * 0.025

    let scale: number
    let opacity: number
    if (local <= 0) {
      scale = shimmer
      opacity = 0.82
    } else if (burstT <= 0) {
      scale = THREE.MathUtils.lerp(1, 1.3, easeOutCubic(growT)) * shimmer
      opacity = 0.82
    } else {
      scale = THREE.MathUtils.lerp(1.3, 0, easeInCubic(burstT))
      opacity = THREE.MathUtils.lerp(0.82, 0, burstT)
    }

    if (mesh.current) mesh.current.scale.setScalar(Math.max(scale, 0.0001) * def.radius)
    material.opacity = opacity
  })

  return (
    <mesh ref={mesh} material={material} position={[def.x, def.y, def.z]}>
      <sphereGeometry args={[1, 16, 12]} />
    </mesh>
  )
}

/** All burst particles across every bubble, in one InstancedMesh. Each
 * particle's own direction/distance/size was fixed at build time (varied per
 * particle, per rule); it only "activates" once its parent bubble crosses
 * into its burst phase, flying outward and shrinking-to-fade in lockstep
 * with that bubble's own scroll-scrubbed progress (fully reversible on
 * scroll-up, like every other scrubbed transform in this scene). */
function BubbleBurstParticles({ bubbles, progressRef }: { bubbles: BubbleDef[]; progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const count = bubbles.length * PARTICLES_PER_BUBBLE

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const p = progressRef.current
    let idx = 0
    for (const b of bubbles) {
      const local = THREE.MathUtils.clamp((p - b.start) / POP_WINDOW, 0, 1)
      const burstT = THREE.MathUtils.clamp((local - 0.35) / 0.65, 0, 1)
      const active = local > 0.35
      for (const dir of b.burstDirs) {
        if (active) {
          const dist = burstT * dir.maxDist
          dummy.position.set(b.x + dir.dx * dist, b.y + dir.dy * dist, b.z + dir.dz * dist)
          dummy.scale.setScalar(Math.max(dir.size * (1 - burstT), 0.0001))
        } else {
          dummy.position.set(b.x, b.y, -999)
          dummy.scale.setScalar(0.0001)
        }
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        mesh.setMatrixAt(idx, dummy.matrix)
        idx++
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshBasicMaterial color={CREAM} transparent opacity={0.85} toneMapped={false} />
    </instancedMesh>
  )
}

// ─── Fur fuzz — instanced short tapered cones scattered across the same pad
// surfaces. Each instance is independently randomized in length, thickness,
// and matted/fluffed angle (never a repeating formula); its own reveal timing
// is tied to whichever bubble sits nearest it on the SAME pad, so fluffing
// cascades across the paw in the same order bubbles pop, spot by spot. ─────

const FUR_COUNT_MAIN = 90
const FUR_COUNT_TOE = 35
const REVEAL_WINDOW = 0.32

interface FuzzDef {
  x: number
  y: number
  z: number
  lengthMatted: number
  lengthFluffed: number
  thickness: number
  angleMatted: number
  angleFluffed: number
  azimuth: number
  revealStart: number
  colorJitter: number
}

function buildFuzz(bubbles: BubbleDef[]): FuzzDef[] {
  const defs: FuzzDef[] = []
  PADS.forEach((p, padIndex) => {
    const count = padIndex === 0 ? FUR_COUNT_MAIN : FUR_COUNT_TOE
    const padBubbles = bubbles.filter((b) => b.padIndex === padIndex)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const radial = Math.sqrt(Math.random()) * 0.88
      const x = p.cx + Math.cos(angle) * radial * p.rx
      const y = p.cy + Math.sin(angle) * radial * p.ry

      let nearest: BubbleDef | null = null
      let bestDist = Infinity
      for (const b of padBubbles) {
        const dx = b.x - x
        const dy = b.y - y
        const dist = dx * dx + dy * dy
        if (dist < bestDist) {
          bestDist = dist
          nearest = b
        }
      }
      // Fuzz starts fluffing once its nearest overlying bubble begins its own
      // burst (not the moment it starts swelling), plus a small independent
      // lag so the fluff-up doesn't read as perfectly synced to the pop.
      const baseStart = nearest ? nearest.start + POP_WINDOW * 0.35 : Math.random() * 0.6
      defs.push({
        x,
        y,
        z: PAD_DEPTH + 0.004,
        lengthMatted: 0.035 + Math.random() * 0.025,
        lengthFluffed: 0.2 + Math.random() * 0.16,
        thickness: 0.009 + Math.random() * 0.013,
        angleMatted: THREE.MathUtils.degToRad(3 + Math.random() * 7),
        angleFluffed: THREE.MathUtils.degToRad(32 + Math.random() * 34),
        azimuth: Math.random() * Math.PI * 2,
        revealStart: THREE.MathUtils.clamp(baseStart + Math.random() * 0.08, 0, 1 - REVEAL_WINDOW),
        colorJitter: (Math.random() - 0.5) * 2,
      })
    }
  })
  return defs
}

/** Instanced fur strands: per-instance length/angle/thickness vary via the
 * instance matrix, and per-instance color lerps matted→fluffed via
 * `setColorAt` (so the "gains sheen" cue is genuinely local, not just a
 * single shared-material tint). The shared material's roughness/metalness
 * also lerps with the pad's *average* reveal, for an ambient sheen boost on
 * top of the per-instance color shift. */
function FurFuzz({ defs, progressRef }: { defs: FuzzDef[]; progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const mattedColor = useMemo(() => new THREE.Color(FUR_MATTED), [])
  const fluffedColor = useMemo(() => new THREE.Color(FUR_FLUFFED), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])
  const azimuthScratch = useMemo(() => new THREE.Vector3(), [])
  const dirScratch = useMemo(() => new THREE.Vector3(), [])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: FUR_MATTED, roughness: 0.92, metalness: 0.05 }), [])
  useEffect(() => () => material.dispose(), [material])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const p = progressRef.current
    let totalReveal = 0

    defs.forEach((f, i) => {
      const local = THREE.MathUtils.clamp((p - f.revealStart) / REVEAL_WINDOW, 0, 1)
      const eased = easeInOutCubic(local)
      totalReveal += eased

      const length = THREE.MathUtils.lerp(f.lengthMatted, f.lengthFluffed, eased)
      const angle = THREE.MathUtils.lerp(f.angleMatted, f.angleFluffed, eased)

      // dir = a vector tilting from "flat along the pad surface" (azimuth
      // direction, angle≈0) toward "standing up off the surface" (+Z, larger
      // angle) — never a pure normal-vector rotation, which would read as
      // strands rotating in place rather than lifting off a flat surface.
      azimuthScratch.set(Math.cos(f.azimuth), Math.sin(f.azimuth), 0).multiplyScalar(Math.cos(angle))
      dirScratch.set(0, 0, Math.sin(angle)).add(azimuthScratch).normalize()

      const halfLen = length * 0.5
      dummy.position.set(f.x + dirScratch.x * halfLen, f.y + dirScratch.y * halfLen, f.z + dirScratch.z * halfLen)
      dummy.scale.set(f.thickness, length, f.thickness)
      dummy.quaternion.setFromUnitVectors(UP, dirScratch)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)

      scratchColor.copy(mattedColor).lerp(fluffedColor, eased)
      const jitterAmt = 0.06 * eased
      scratchColor.r = THREE.MathUtils.clamp(scratchColor.r + f.colorJitter * jitterAmt, 0, 1)
      scratchColor.g = THREE.MathUtils.clamp(scratchColor.g + f.colorJitter * jitterAmt, 0, 1)
      scratchColor.b = THREE.MathUtils.clamp(scratchColor.b + f.colorJitter * jitterAmt, 0, 1)
      mesh.setColorAt(i, scratchColor)
    })

    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

    const avgReveal = totalReveal / defs.length
    material.roughness = THREE.MathUtils.lerp(0.92, 0.24, avgReveal)
    material.metalness = THREE.MathUtils.lerp(0.05, 0.18, avgReveal)
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, defs.length]} material={material} castShadow>
      <coneGeometry args={[1, 1, 6]} />
    </instancedMesh>
  )
}

/** The five pad shapes — flat ellipse profiles (THREE.Shape.absellipse),
 * extruded to a shallow depth. Never LatheGeometry: a paw pad isn't
 * rotationally symmetric, so a couple of overlapping extruded ellipses is
 * the correct primitive here, not a revolve. */
function usePadGeometries(): THREE.ExtrudeGeometry[] {
  return useMemo(() => {
    return PADS.map((p) => {
      const shape = new THREE.Shape()
      shape.absellipse(0, 0, p.rx, p.ry, 0, Math.PI * 2, false, 0)
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: PAD_DEPTH,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.045,
        bevelSegments: 4,
        steps: 1,
      })
      geo.computeVertexNormals()
      return geo
    })
  }, [])
}

function PawGroup({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  const { pointer } = useThree()
  const padGeometries = usePadGeometries()
  useEffect(() => () => padGeometries.forEach((g) => g.dispose()), [padGeometries])

  const padMaterial = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: PAD_COLOR, roughness: 0.82, clearcoat: 0.08, clearcoatRoughness: 0.5, metalness: 0.02 }),
    []
  )
  useEffect(() => () => padMaterial.dispose(), [padMaterial])

  const bubbles = useMemo(buildBubbles, [])
  const fuzzDefs = useMemo(() => buildFuzz(bubbles), [bubbles])

  useFrame((_, delta) => {
    if (!group.current) return
    const targetY = 0.15 + THREE.MathUtils.clamp(pointer.x * 0.12, -0.14, 0.14)
    const targetX = THREE.MathUtils.clamp(-pointer.y * 0.06, -0.1, 0.1)
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, targetY, 4, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, targetX, 4, delta)
  })

  return (
    <group ref={group}>
      {PADS.map((p, i) => (
        <mesh key={p.id} geometry={padGeometries[i]} material={padMaterial} position={[p.cx, p.cy, 0]} castShadow receiveShadow />
      ))}
      <FurFuzz defs={fuzzDefs} progressRef={progressRef} />
      {bubbles.map((b) => (
        <Bubble key={b.id} def={b} progressRef={progressRef} />
      ))}
      <BubbleBurstParticles bubbles={bubbles} progressRef={progressRef} />
    </group>
  )
}

function GroomingScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  return (
    <group position={[0, -0.1, 0]}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 4]} intensity={1.2} color={CREAM} castShadow />
      <directionalLight position={[-4, 1, 3]} intensity={0.45} color={TEAL} />
      <StudioEnvironment tint={TEAL} wallColor={BASE_DEEP} />
      <PawGroup progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — left-aligned to match AsymmetricAnchored's bottom-left copy
// block; DOM sibling placed after the Canvas inside the shared hero wrapper.

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${TEAL}66`, background: `${TEAL}1a`, color: CREAM }}
      >
        <BadgeCheck size={13} />
        Certified Groomers · Calm With Anxious Pets
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CREAM}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: TEAL }}
          className="inline-flex items-center justify-center gap-2 text-[#1D1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CREAM}40`, color: CREAM }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${TEAL}1f, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CREAM}14, transparent 60%), ${BASE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#dog-groomer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: BASE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TEAL, color: '#1D1712' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored: WebGL paw-print-and-bubbles scene,
          scroll-pinned via the shared useScrollProgress hook (bubbles pop
          one at a time, fur fluffs up underneath, while the hero itself
          stays visually fixed in the viewport for the animation's payoff). */}
      <div id="dog-groomer-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.1, 6.2], fov: 40 }} dpr={[1, 1.75]} shadows>
                <GroomingScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={trustStats} palette={palette} />

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Grooming Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Your Dog's Groom, Step by Step" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Pet Parents Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Grooming Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready for a Fresh, Fluffy Coat?"
        subline={`Certified groomers serving ${data.city}, ${data.state} — gentle handling, breed-specific styling`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CREAM}66`, borderTop: `1px solid ${CREAM}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
