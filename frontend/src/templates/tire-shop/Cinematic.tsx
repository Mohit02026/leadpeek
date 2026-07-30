import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Gauge, CircleDot, RotateCw, ShieldCheck, Wrench } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#141619'
const CHARCOAL_DEEP = '#0A0B0D'
const RACING_RED = '#C81D30'
const RACING_RED_GLOW = '#E8425A'
const WARNING_YELLOW = '#F2B705'
const STEEL = '#9AA1AC'
const TEXT = '#EDEFF2'
const TEXT_MUTED = 'rgba(237,239,242,0.7)'

const palette: SectionPalette = {
  accent: RACING_RED,
  accent2: WARNING_YELLOW,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(237,239,242,0.04)',
  surfaceBorder: 'rgba(237,239,242,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years in Business', target: 16, suffix: '+' },
  { label: 'Tires Installed', target: 52000, suffix: '+' },
  { label: 'Major Brands Stocked', target: 14, suffix: '+' },
  { label: '5-Star Reviews', target: 640, suffix: '+' },
]

const serviceIcons = [CircleDot, Gauge, RotateCw, ShieldCheck, Wrench]

// ─── "The Grip Test" — a tire spins in place while a contact patch beneath it
// rolls through dry → wet → snow conditions in sequence, scroll-scrubbed.
// The carcass is a genuinely rotationally-symmetric part (a lathe/torus is the
// CORRECT primitive for a tire body, unlike an organic shape), but the tread
// is never part of that revolved profile — it's built as discrete instanced
// blocks placed at evenly-spaced angles around the circumference, because a
// tread pattern is a repeating manufactured unit (uniform spacing here is the
// mechanically correct choice, not a shortcut). Water droplets and snow
// particles, by contrast, are NOT manufactured/uniform objects, so every
// instance gets independently randomized size/position/timing/drift.
// ───────────────────────────────────────────────────────────────────────────

const TIRE_MAJOR = 1.5
const TIRE_TUBE = 0.5
const TREAD_COUNT = 48
const TREAD_RADIUS = TIRE_MAJOR + TIRE_TUBE * 0.82
const TREAD_ARC = (Math.PI * 2 * TREAD_RADIUS) / TREAD_COUNT
const TREAD_W = TREAD_ARC * 0.6 // tangential width, gaps between blocks read as grooves
const TREAD_H = TIRE_TUBE * 0.36 // radial thickness, sticks out from the carcass
const TREAD_DEPTH = 0.66 // axial depth, matches tire width along the wheel's own Z axle
const TIRE_OUTER_R = TREAD_RADIUS + TREAD_H / 2
const GROUND_Y = -TIRE_OUTER_R - 0.01
const TOTAL_SPINS = 5.5 // full rotations across the whole scroll range

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Blends the three road conditions from a single 0-1 scroll progress value.
 * Overlapping crossfade bands so dry→wet→snow never hard-cuts. */
function conditionWeights(p: number) {
  const dry = 1 - smoothstep(0.24, 0.36, p)
  const wet = smoothstep(0.24, 0.36, p) * (1 - smoothstep(0.62, 0.74, p))
  const snow = smoothstep(0.62, 0.74, p)
  return { dry, wet, snow }
}

function tireAngle(p: number) {
  return p * TOTAL_SPINS * Math.PI * 2
}

/** How close the nearest tread block is to the ground-contact point right
 * now, as a 0-1 "flash" value — periodic in rotation angle, so it scrubs
 * cleanly forward and backward with scroll rather than a one-shot timer. */
function contactFlash(angle: number) {
  const step = (Math.PI * 2) / TREAD_COUNT
  let local = angle % step
  if (local < 0) local += step
  const dist = Math.min(local, step - local) / (step / 2) // 0 at a block, 1 between blocks
  return 1 - smoothstep(0.0, 0.55, dist)
}

// ─── Tire assembly: carcass (torus, legitimately revolved), rim, spokes, and
// instanced tread blocks — all children of one group so a single rotation
// spins the whole wheel together. ───────────────────────────────────────────

function TireAssembly() {
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const treadMatrices = useMemo(() => {
    const matrices: THREE.Matrix4[] = []
    for (let i = 0; i < TREAD_COUNT; i++) {
      const theta = (i / TREAD_COUNT) * Math.PI * 2
      dummy.position.set(Math.cos(theta) * TREAD_RADIUS, Math.sin(theta) * TREAD_RADIUS, 0)
      dummy.rotation.set(0, 0, theta - Math.PI / 2)
      dummy.updateMatrix()
      matrices.push(dummy.matrix.clone())
    }
    return matrices
  }, [dummy])

  const treadMeshRef = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const mesh = treadMeshRef.current
    if (!mesh) return
    treadMatrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
  }, [treadMatrices])

  // Six evenly-spaced spokes — a real wheel's spokes ARE a uniform
  // manufactured pattern, same justification as the tread blocks.
  const spokeCount = 6
  const spokes = useMemo(() => Array.from({ length: spokeCount }, (_, i) => (i / spokeCount) * Math.PI * 2), [])

  // A single tread-wear indicator bar sitting in one groove gap — real tires
  // have one or a few of these, never a repeated ring of them, so it stays
  // a lone, non-uniform accent rather than another instanced pattern.
  const wearBarTheta = Math.PI * 0.5 + (Math.PI * 2) / TREAD_COUNT / 2

  return (
    <group>
      {/* Carcass — genuinely rotationally symmetric, a torus is correct here */}
      <mesh castShadow receiveShadow scale={[1, 1, 0.86]}>
        <torusGeometry args={[TIRE_MAJOR, TIRE_TUBE, 28, 64]} />
        <meshPhysicalMaterial color={CHARCOAL_DEEP} roughness={0.75} metalness={0.05} clearcoat={0.15} clearcoatRoughness={0.6} />
      </mesh>

      {/* Dark tread-base band — the groove color that shows through the gaps
          between instanced blocks */}
      <mesh rotation={[0, 0, 0]}>
        <torusGeometry args={[TREAD_RADIUS - TREAD_H * 0.1, TIRE_TUBE * 0.24, 16, 64]} />
        <meshPhysicalMaterial color="#050506" roughness={0.9} metalness={0} />
      </mesh>

      {/* Instanced tread blocks — discrete units around the circumference,
          never part of the carcass's revolved profile */}
      <instancedMesh ref={treadMeshRef} args={[undefined, undefined, TREAD_COUNT]} castShadow receiveShadow>
        <boxGeometry args={[TREAD_W, TREAD_H, TREAD_DEPTH]} />
        <meshPhysicalMaterial color="#101113" roughness={0.85} metalness={0.02} />
      </instancedMesh>

      {/* Lone wear-indicator bar — a single non-repeated accent, not another
          uniform instanced ring */}
      <mesh
        position={[Math.cos(wearBarTheta) * (TREAD_RADIUS - TREAD_H * 0.3), Math.sin(wearBarTheta) * (TREAD_RADIUS - TREAD_H * 0.3), 0]}
        rotation={[0, 0, wearBarTheta - Math.PI / 2]}
      >
        <boxGeometry args={[TREAD_W * 0.5, TREAD_H * 0.5, TREAD_DEPTH * 0.94]} />
        <meshBasicMaterial color={WARNING_YELLOW} toneMapped={false} />
      </mesh>

      {/* Rim */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[TIRE_MAJOR - TIRE_TUBE * 0.85, TIRE_MAJOR - TIRE_TUBE * 0.85, TREAD_DEPTH * 0.5, 32]} />
        <meshPhysicalMaterial color={RACING_RED} roughness={0.28} metalness={0.85} clearcoat={0.5} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[TIRE_MAJOR * 0.14, TIRE_MAJOR * 0.14, TREAD_DEPTH * 0.56, 24]} />
        <meshPhysicalMaterial color={STEEL} roughness={0.2} metalness={0.9} />
      </mesh>
      {spokes.map((theta, i) => (
        <mesh key={i} position={[Math.cos(theta) * (TIRE_MAJOR - TIRE_TUBE * 1.5) * 0.5, Math.sin(theta) * (TIRE_MAJOR - TIRE_TUBE * 1.5) * 0.5, 0]} rotation={[0, 0, theta]}>
          <boxGeometry args={[TIRE_MAJOR - TIRE_TUBE * 1.5, TIRE_MAJOR * 0.09, TREAD_DEPTH * 0.4]} />
          <meshPhysicalMaterial color={STEEL} roughness={0.3} metalness={0.85} />
        </mesh>
      ))}
    </group>
  )
}

/** Spins the whole tire assembly — rotation about the wheel's own axle (the
 * Z axis, which points at the camera since the default torus already lies in
 * the XY plane), purely a function of scroll progress so it scrubs cleanly
 * in both directions. */
function SpinningTire({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!group.current) return
    group.current.rotation.z = tireAngle(progressRef.current)
  })
  return (
    <group ref={group}>
      <TireAssembly />
    </group>
  )
}

/** Road surface — color/roughness/metalness lerp continuously between dry
 * asphalt, wet asphalt (darker, subtle sheen), and packed snow. */
function RoadSurface({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#2b2b2e', roughness: 0.9, metalness: 0.04 }),
    []
  )
  const dryColor = useMemo(() => new THREE.Color('#2b2b2e'), [])
  const wetColor = useMemo(() => new THREE.Color('#15171b'), [])
  const snowColor = useMemo(() => new THREE.Color('#e7e9ee'), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const { dry, wet, snow } = conditionWeights(progressRef.current)
    scratch.set(0, 0, 0)
    scratch.r = dryColor.r * dry + wetColor.r * wet + snowColor.r * snow
    scratch.g = dryColor.g * dry + wetColor.g * wet + snowColor.g * snow
    scratch.b = dryColor.b * dry + wetColor.b * wet + snowColor.b * snow
    material.color.copy(scratch)
    material.roughness = THREE.MathUtils.lerp(0.9, 0.28, wet) - snow * 0.05
    material.metalness = THREE.MathUtils.lerp(0.04, 0.22, wet)
    material.clearcoat = wet * 0.6
  })

  return (
    <mesh ref={meshRef} material={material} rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y, 0]} receiveShadow>
      <planeGeometry args={[16, 7]} />
    </mesh>
  )
}

/** The glowing contact patch — flashes each time a tread block rolls under
 * it, and shifts color/intensity from a calm dry glow to an urgent snow-red
 * warning as grip conditions worsen. Both an emissive decal and a matching
 * point light so it actually lights the road surface. */
function ContactPatch({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: WARNING_YELLOW, transparent: true, opacity: 0, toneMapped: false }),
    []
  )
  const yellow = useMemo(() => new THREE.Color(WARNING_YELLOW), [])
  const red = useMemo(() => new THREE.Color(RACING_RED_GLOW), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const p = progressRef.current
    const { dry, wet, snow } = conditionWeights(p)
    const flash = contactFlash(tireAngle(p))
    const baseIntensity = dry * 0.35 + wet * 0.7 + snow * 1
    const colorMix = wet * 0.5 + snow // 0 = dry/yellow, ~1.5 = deep red under snow
    scratch.copy(yellow).lerp(red, THREE.MathUtils.clamp(colorMix, 0, 1))
    material.color.copy(scratch)
    material.opacity = baseIntensity * (0.45 + flash * 0.55)
    if (lightRef.current) {
      lightRef.current.color.copy(scratch)
      lightRef.current.intensity = baseIntensity * (0.6 + flash * 1.2)
    }
    meshRef.current?.scale.setScalar(1 + flash * 0.15)
  })

  return (
    <group position={[0, GROUND_Y + 0.01, 0]}>
      <mesh ref={meshRef} material={material} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.62, 32]} />
      </mesh>
      <pointLight ref={lightRef} position={[0, 0.4, 0]} distance={3.2} />
    </group>
  )
}

interface DropletCfg {
  x: number; z: number; speed: number; phase: number; size: number; channelDir: number; channelMag: number
}

/** Water droplets — visible only while the wet weight is non-zero. Every
 * instance gets an independently randomized fall speed, start phase, lateral
 * position, size, and sideways "channel" kick as it nears the contact patch
 * (standing in for the groove pattern deflecting the water sideways) — never
 * a uniform line of identical copies, since real splashing water isn't one. */
function WaterDroplets({ progressRef, count = 46 }: { progressRef: React.MutableRefObject<number>; count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const cfgs = useMemo<DropletCfg[]>(() => {
    return Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * 3.4,
      z: (Math.random() - 0.5) * 1.1,
      speed: 1.4 + Math.random() * 1.8,
      phase: Math.random() * 10,
      size: 0.02 + Math.random() * 0.035,
      channelDir: Math.random() < 0.5 ? -1 : 1,
      channelMag: 0.25 + Math.random() * 0.55,
    }))
  }, [count])

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const { wet } = conditionWeights(progressRef.current)
    const t = clock.elapsedTime
    cfgs.forEach((c, i) => {
      const fallSpan = 2.6
      const yTop = 2.2
      const localT = ((t * c.speed + c.phase) % fallSpan) / fallSpan
      const y = yTop - localT * (yTop - GROUND_Y)
      const nearGround = smoothstep(0.55, 1, localT)
      const x = c.x + nearGround * c.channelDir * c.channelMag
      dummy.position.set(x, Math.max(y, GROUND_Y), c.z)
      const scale = wet * c.size * (1 - nearGround * 0.3)
      dummy.scale.setScalar(Math.max(scale, 0.0001))
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshPhysicalMaterial color="#bcd6e8" roughness={0.15} metalness={0} transparent opacity={0.85} />
    </instancedMesh>
  )
}

interface FlakeCfg {
  x: number; z: number; fallSpeed: number; phase: number; size: number; swayAmp: number; swayFreq: number
}

/** Snowflakes — visible only while the snow weight is non-zero. Slower,
 * larger, and swaying laterally (each with its own amplitude/frequency)
 * compared to the droplets, since snow drifts rather than falls straight —
 * again every instance independently randomized, never a uniform grid. */
function SnowParticles({ progressRef, count = 54 }: { progressRef: React.MutableRefObject<number>; count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const cfgs = useMemo<FlakeCfg[]>(() => {
    return Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * 4.2,
      z: (Math.random() - 0.5) * 1.3,
      fallSpeed: 0.35 + Math.random() * 0.5,
      phase: Math.random() * 20,
      size: 0.03 + Math.random() * 0.05,
      swayAmp: 0.15 + Math.random() * 0.35,
      swayFreq: 0.4 + Math.random() * 0.8,
    }))
  }, [count])

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const { snow } = conditionWeights(progressRef.current)
    const t = clock.elapsedTime
    cfgs.forEach((c, i) => {
      const fallSpan = 5.5
      const yTop = 2.6
      const localT = ((t * c.fallSpeed + c.phase) % fallSpan) / fallSpan
      const y = yTop - localT * (yTop - GROUND_Y)
      const sway = Math.sin(t * c.swayFreq + c.phase) * c.swayAmp
      dummy.position.set(c.x + sway, Math.max(y, GROUND_Y), c.z)
      dummy.scale.setScalar(snow * c.size)
      dummy.rotation.set(0, 0, t * 0.6 + c.phase)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.92} toneMapped={false} />
    </instancedMesh>
  )
}

function GripScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  return (
    <group position={[0, 0.3, 0]}>
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.35} color={STEEL} />
      <StudioEnvironment tint={RACING_RED} wallColor={CHARCOAL_DEEP} />
      <SpinningTire progressRef={progressRef} />
      <RoadSurface progressRef={progressRef} />
      <ContactPatch progressRef={progressRef} />
      <WaterDroplets progressRef={progressRef} />
      <SnowParticles progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — left column of the H2 SplitScreen split ───────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${WARNING_YELLOW}55`, background: 'rgba(10,11,13,0.5)', color: WARNING_YELLOW }}
      >
        <Gauge size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: RACING_RED }}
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
      <p style={{ color: TEXT_MUTED, fontFamily: SANS }} className="mt-6 text-xs uppercase tracking-wider">
        Major Tire Brands · Free Alignment Check · Road-Hazard Warranty
      </p>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(ellipse 70% 60% at 50% 60%, rgba(200,29,48,0.14) 0%, transparent 65%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)`,
      }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const progressRef = useRef(0)
  const sectionRef = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (!sectionRef.current || reducedMotion) return
    const el = sectionRef.current
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.6,
      onUpdate: (self) => { progressRef.current = self.progress },
    })
    return () => trigger.kill()
  }, [reducedMotion])

  const heroSplit = (minH: string) => (
    <SplitScreen
      palette={palette}
      minHeight={minH}
      visualSide="right"
      copy={<HeroCopy data={data} />}
      visual={
        <PerfShell minHeight="100%" placeholder={<CinematicVisualPlaceholder />}>
          <Canvas camera={{ position: [0, 0.5, 7.6], fov: 42 }} dpr={[1, 1.75]} shadows>
            <GripScene progressRef={progressRef} />
          </Canvas>
        </PerfShell>
      }
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(20,22,25,0.85)', borderColor: 'rgba(237,239,242,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RACING_RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. WebGL scroll-driven "Grip Test": the tire
          spins in place while its contact patch and the road surface roll
          through dry → wet → snow conditions, with water/snow deflected by
          the tread grooves. Pinned across a tall scroll section so the whole
          sequence scrubs with the page. */}
      {reducedMotion ? (
        heroSplit('100vh')
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '320vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">{heroSplit('100%')}</div>
        </section>
      )}

      {/* Trust — TR1 CounterStrip */}
      <CounterStrip stats={trustStats} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="Tires, Alignment & Wheel Care"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="How We Get You Rolling" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Drivers Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Tire & Alignment Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Grip You Can Trust, Year-Round."
        subline={`Major tire brands, free alignment checks, and road-hazard warranty coverage for ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(237,239,242,0.4)', borderTop: '1px solid rgba(237,239,242,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
