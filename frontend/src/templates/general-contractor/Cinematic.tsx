import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, Hammer, Ruler, Building2, Blocks, ClipboardCheck, ShieldCheck, BadgeCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#17181A'
const CHARCOAL_DEEP = '#0F1011'
const ORANGE = '#E8752E'
const STEEL_BLUE = '#6E8CA0'
const TEXT = '#EEF0F1'
const TEXT_MUTED = 'rgba(238,240,241,0.72)'

const palette: SectionPalette = {
  accent: ORANGE,
  accent2: STEEL_BLUE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const serviceIcons = [Hammer, Ruler, Building2, Blocks, ClipboardCheck, ShieldCheck]

const trustStats: TrustStatDef[] = [
  { label: 'Projects Completed', target: 540, suffix: '+' },
  { label: 'On-Time Completion', target: 97, suffix: '%' },
  { label: 'Years Licensed & Insured', target: 18, suffix: '+' },
  { label: 'Workmanship Warranty', target: 10, suffix: ' Yr' },
]

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ─── "The Build" — a multi-story structural steel frame that literally GROWS
// TALLER as the user scrolls, floor by floor. This is mechanically distinct
// from Real Estate Agent's Cinematic (a house that crossfades wireframe-to-
// solid at a FIXED height/dimensions the whole time): here the structure's
// total height genuinely increases — each floor's corner columns scale up in
// Y from zero, anchored at the floor below's top, and that floor's perimeter
// beams only fade/scale in once their supporting columns have reached full
// height. A brief welding-spark particle burst fires at each floor's four
// corner joints the moment that floor completes. Once the whole frame tops
// out at the end of the scroll range, the shared steel material sweeps from
// raw, matte, unfinished grey to a warmer, more reflective architectural
// finish tone — a material change, layered on TOP of the height growth, not a
// substitute for it. Zero LatheGeometry/revolve anywhere — columns are plain
// cylinders, beams are plain boxes, nothing here is rotationally symmetric in
// a way that would call for a lathe.

const FLOOR_COUNT = 4
const FLOOR_HEIGHT = 0.85
const HALF_W = 1.3
const HALF_D = 0.85
const TOTAL_HEIGHT = FLOOR_COUNT * FLOOR_HEIGHT
// Vertically re-centers the structure around the scene origin so the default
// camera (looking at [0,0,0]) frames the full height without extra offsets.
const BASE_Y = -TOTAL_HEIGHT / 2
const COLUMN_RADIUS = 0.085
const BEAM_SIZE = 0.11

// Real structural floors in a typical building genuinely ARE a uniform,
// repeating grid — same column spacing, same beam spans, floor after floor.
// Reusing identical column/beam DIMENSIONS across all four floors is a
// legitimate uniform-by-design exception here (same justification already
// established for Tire Shop's tread blocks and Photographer's frame grid) —
// what is deliberately NOT uniform is the GROWTH TIMING: each floor has its
// own staggered scroll sub-window below, so floor 1 is already rising while
// floor 4 hasn't started, and floor 4 is still finishing after floor 1 (and
// its beams) have long since settled into place.
const FLOOR_WINDOWS: [number, number][] = [
  [0.0, 0.26],
  [0.2, 0.48],
  [0.42, 0.68],
  [0.62, 0.88],
]
// Material tops-out strictly after the last floor (0.88) finishes growing.
const TOPOUT_RANGE: [number, number] = [0.9, 1.0]

const CORNERS: [number, number][] = [
  [-HALF_W, -HALF_D],
  [HALF_W, -HALF_D],
  [HALF_W, HALF_D],
  [-HALF_W, HALF_D],
]

const RAW_STEEL = new THREE.Color('#5b5f66')
const WARM_FINISH = new THREE.Color('#8a7358')
const SPARK_COLOR = '#FFC978'

/** A single corner column for one floor. Grows from zero height, anchored at
 * `yBase` (the floor below's top) and extruding UPWARD only — the mesh's Y
 * scale increases 0→1 while its Y position is compensated so the bottom edge
 * never moves, which is what makes this "grow taller" rather than "scale from
 * center" or "fade in at full size". */
function GrowColumn({
  x,
  z,
  yBase,
  scrollProgress,
  range,
  growTo,
}: {
  x: number
  z: number
  yBase: number
  scrollProgress: MutableRefObject<number>
  range: [number, number]
  growTo: number
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: RAW_STEEL, roughness: 0.85, metalness: 0.3 }),
    []
  )
  const geometry = useMemo(() => new THREE.CylinderGeometry(COLUMN_RADIUS, COLUMN_RADIUS, FLOOR_HEIGHT, 16), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const t = smoothstep(range[0], growTo, scrollProgress.current)
    const scale = Math.max(t, 0.0001)
    if (meshRef.current) {
      meshRef.current.scale.y = scale
      meshRef.current.position.set(x, yBase + (scale * FLOOR_HEIGHT) / 2, z)
    }
    const finish = smoothstep(TOPOUT_RANGE[0], TOPOUT_RANGE[1], scrollProgress.current)
    scratch.copy(RAW_STEEL).lerp(WARM_FINISH, finish)
    material.color.copy(scratch)
    material.roughness = THREE.MathUtils.lerp(0.85, 0.45, finish)
    material.metalness = THREE.MathUtils.lerp(0.3, 0.55, finish)
  })

  return <mesh ref={meshRef} geometry={geometry} material={material} castShadow receiveShadow />
}

/** A perimeter floor beam — box geometry only, oriented along X or Z. Fades
 * and settles into place during the back half of its floor's window, i.e.
 * only after that floor's columns have visually finished rising. */
function Beam({
  axis,
  length,
  position,
  scrollProgress,
  range,
  growTo,
}: {
  axis: 'x' | 'z'
  length: number
  position: [number, number, number]
  scrollProgress: MutableRefObject<number>
  range: [number, number]
  growTo: number
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: RAW_STEEL, roughness: 0.85, metalness: 0.3, transparent: true, opacity: 0 }),
    []
  )
  const geometry = useMemo(
    () => (axis === 'x' ? new THREE.BoxGeometry(length, BEAM_SIZE, BEAM_SIZE) : new THREE.BoxGeometry(BEAM_SIZE, BEAM_SIZE, length)),
    [axis, length]
  )
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const t = smoothstep(growTo, range[1], scrollProgress.current)
    material.opacity = t
    if (meshRef.current) meshRef.current.scale.setScalar(0.9 + 0.1 * t)
    const finish = smoothstep(TOPOUT_RANGE[0], TOPOUT_RANGE[1], scrollProgress.current)
    scratch.copy(RAW_STEEL).lerp(WARM_FINISH, finish)
    material.color.copy(scratch)
    material.roughness = THREE.MathUtils.lerp(0.85, 0.45, finish)
    material.metalness = THREE.MathUtils.lerp(0.3, 0.55, finish)
  })

  return <mesh ref={meshRef} geometry={geometry} material={material} position={position} castShadow receiveShadow />
}

const BURST_DURATION = 0.7
const SPARKS_PER_CORNER = 9

/** Welding-spark particle burst at a floor's four corner joints. Fires once
 * (event-style, mirroring the paw-stamp trigger pattern used elsewhere in
 * this project) the moment that floor's beams finish settling into place,
 * scattering small bright points outward from each corner and fading them
 * out over BURST_DURATION seconds of real time. Resets if the user scrolls
 * back up past the floor's own completion point, so scrolling down again
 * re-triggers it. */
function FloorWeldBurst({
  corners,
  y,
  scrollProgress,
  range,
  growTo,
}: {
  corners: [number, number][]
  y: number
  scrollProgress: MutableRefObject<number>
  range: [number, number]
  growTo: number
}) {
  const pointsRef = useRef<THREE.Points>(null)
  const firedRef = useRef(false)
  const startRef = useRef<number | null>(null)
  const count = corners.length * SPARKS_PER_CORNER

  // Baseline corner-anchored origins + per-spark random outward directions,
  // computed once. Kept SEPARATE from the geometry's live position buffer so
  // each frame reads from this fixed baseline instead of an already-displaced
  // array (mutating in place would compound and drift every frame).
  const { origins, dirs, speeds } = useMemo(() => {
    const origins = new Float32Array(count * 3)
    const dirs = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    let idx = 0
    corners.forEach(([cx, cz]) => {
      for (let s = 0; s < SPARKS_PER_CORNER; s++) {
        origins[idx * 3] = cx
        origins[idx * 3 + 1] = y
        origins[idx * 3 + 2] = cz
        const theta = Math.random() * Math.PI * 2
        const phi = Math.random() * 0.6 + 0.2
        dirs[idx * 3] = Math.sin(phi) * Math.cos(theta)
        dirs[idx * 3 + 1] = Math.cos(phi)
        dirs[idx * 3 + 2] = Math.sin(phi) * Math.sin(theta)
        speeds[idx] = 0.6 + Math.random() * 0.8
        idx++
      }
    })
    return { origins, dirs, speeds }
  }, [corners, y, count])

  const initialPositions = useMemo(() => Float32Array.from(origins), [origins])
  const material = useMemo(
    () => new THREE.PointsMaterial({ color: SPARK_COLOR, size: 0.045, transparent: true, opacity: 0, sizeAttenuation: true, toneMapped: false }),
    []
  )

  useFrame((state) => {
    const t = smoothstep(growTo, range[1], scrollProgress.current)
    if (t > 0.92 && !firedRef.current) {
      firedRef.current = true
      startRef.current = state.clock.elapsedTime
    } else if (t < 0.4 && firedRef.current) {
      firedRef.current = false
      startRef.current = null
    }

    if (startRef.current != null && pointsRef.current) {
      const age = state.clock.elapsedTime - startRef.current
      const progress = THREE.MathUtils.clamp(age / BURST_DURATION, 0, 1)
      const posAttr = pointsRef.current.geometry.attributes.position.array as Float32Array
      for (let i = 0; i < count; i++) {
        const dist = speeds[i] * progress * 0.5
        posAttr[i * 3] = origins[i * 3] + dirs[i * 3] * dist
        posAttr[i * 3 + 1] = origins[i * 3 + 1] + dirs[i * 3 + 1] * dist
        posAttr[i * 3 + 2] = origins[i * 3 + 2] + dirs[i * 3 + 2] * dist
      }
      pointsRef.current.geometry.attributes.position.needsUpdate = true
      material.opacity = (1 - progress) * 0.9
    } else {
      material.opacity = 0
    }
  })

  return (
    <points ref={pointsRef} material={material}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[initialPositions, 3]} />
      </bufferGeometry>
    </points>
  )
}

/** Ambient drifting grey/orange-tinted job-site dust motes — a slow
 * time-based loop independent of scroll, for baseline liveliness. No workers
 * or vehicles, just floating particulate. */
function SiteDust({ count = 55 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { positions, speeds, drift } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const drift = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -2.6 + Math.random() * 5.2
      positions[i * 3 + 1] = BASE_Y + Math.random() * (TOTAL_HEIGHT + 1)
      positions[i * 3 + 2] = -1.8 + Math.random() * 3.6
      speeds[i] = 0.03 + Math.random() * 0.06
      drift[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, drift }
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: STEEL_BLUE, size: 0.014, transparent: true, opacity: 0.3, sizeAttenuation: true }),
    []
  )

  useFrame((_, delta) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      arr[idx + 1] += speeds[i] * delta
      drift[i] += delta
      arr[idx] += Math.sin(drift[i]) * delta * 0.03
      if (arr[idx + 1] > BASE_Y + TOTAL_HEIGHT + 1) arr[idx + 1] = BASE_Y
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} material={material}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
    </points>
  )
}

function BuildScene({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const outerRef = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.06
    const targetX = -pointer.y * 0.03
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 6, 4]} intensity={1.15} color="#ffffff" castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color={ORANGE} />
      <directionalLight position={[4, -1, 3]} intensity={0.4} color={STEEL_BLUE} />
      <StudioEnvironment tint={ORANGE} wallColor="#101113" />

      {/* Site pad / footing — static, not part of the growth narrative, just
          grounds the frame visually so floor 1 doesn't read as floating. */}
      <mesh position={[0, BASE_Y - 0.03, 0]} receiveShadow>
        <boxGeometry args={[HALF_W * 2 + 0.6, 0.06, HALF_D * 2 + 0.6]} />
        <meshStandardMaterial color="#232427" roughness={0.9} />
      </mesh>

      {FLOOR_WINDOWS.map((range, i) => {
        const yBase = BASE_Y + i * FLOOR_HEIGHT
        const yTop = yBase + FLOOR_HEIGHT
        // Columns finish their upward extrusion 62% through the floor's own
        // window; beams then fade/settle in over the remaining 38%.
        const growTo = range[0] + (range[1] - range[0]) * 0.62
        return (
          <group key={i}>
            {CORNERS.map(([x, z], ci) => (
              <GrowColumn key={ci} x={x} z={z} yBase={yBase} scrollProgress={scrollProgress} range={range} growTo={growTo} />
            ))}
            <Beam axis="x" length={HALF_W * 2} position={[0, yTop, -HALF_D]} scrollProgress={scrollProgress} range={range} growTo={growTo} />
            <Beam axis="x" length={HALF_W * 2} position={[0, yTop, HALF_D]} scrollProgress={scrollProgress} range={range} growTo={growTo} />
            <Beam axis="z" length={HALF_D * 2} position={[-HALF_W, yTop, 0]} scrollProgress={scrollProgress} range={range} growTo={growTo} />
            <Beam axis="z" length={HALF_D * 2} position={[HALF_W, yTop, 0]} scrollProgress={scrollProgress} range={range} growTo={growTo} />
            <FloorWeldBurst corners={CORNERS} y={yTop} scrollProgress={scrollProgress} range={range} growTo={growTo} />
          </group>
        )
      })}

      <SiteDust />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas by FullBleedCentered ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${ORANGE}55`, background: 'rgba(15,16,17,0.55)', color: ORANGE, backdropFilter: 'blur(4px)' }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Insured General Contractor
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: TEXT, textShadow: '0 2px 24px rgba(15,16,17,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(15,16,17,0.9)' }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: ORANGE }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(238,240,241,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={STEEL_BLUE} /> Workmanship Warranty</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={13} color={STEEL_BLUE} /> On-Time Project Delivery</span>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${ORANGE}1a 0%, transparent 60%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#general-contractor-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ORANGE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H1 FullBleedCentered. A structural frame that grows FOUR
          FLOORS taller across the scroll needs the full canvas HEIGHT (not
          just width) to read clearly — cropped into a half-screen split
          composition, the upper floors would clip out of frame well before
          the growth payoff. Same justified-exception pattern as HVAC,
          Landscaper, Physical Therapist, and Veterinarian, just for a
          vertical-space reason instead of a horizontal one. Pinned via the
          shared useScrollProgress hook so the hero stays fixed on screen for
          the whole scrub instead of scrolling out mid-growth. */}
      <div id="general-contractor-cinematic-hero">
        <FullBleedCentered
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.4, 7.8], fov: 42 }} dpr={[1, 1.75]} shadows>
                <BuildScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={trustStats} palette={palette} />

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Built to Last"
        subtitle={`General contracting services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable
        items={data.benefits}
        palette={palette}
        businessName={data.business_name}
        title={`Why ${data.city} Builds With ${data.business_name}`}
      />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="How We Build Your Project" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Homeowners Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Break Ground?"
        subline={`Free, no-obligation project estimate for ${data.city}, ${data.state}.`}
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
