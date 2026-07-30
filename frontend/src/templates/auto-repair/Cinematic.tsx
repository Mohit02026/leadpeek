import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Wrench, Gauge, Battery, Car, Settings } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#0F1115'
const CHARCOAL_DEEP = '#08090B'
const METAL = '#2A2E35'
const METAL_DARK = '#1B1E23'
const RED = '#DC2626'
const RED_GLOW = '#F87171'
const STEEL = '#94A3B8'
const TEXT = '#F1F5F9'
const TEXT_MUTED = 'rgba(241,245,249,0.7)'

const palette: SectionPalette = {
  accent: RED,
  accent2: STEEL,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(241,245,249,0.04)',
  surfaceBorder: 'rgba(241,245,249,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years in Business', target: 19, suffix: '+' },
  { label: 'Vehicles Serviced', target: 32000, suffix: '+' },
  { label: 'ASE-Certified Techs', target: 9 },
  { label: '5-Star Reviews', target: 780, suffix: '+' },
]

const serviceIcons = [Wrench, Gauge, Battery, Car, Settings]

// ─── "The Rebuild" — scattered, exploded engine components (block, oil pan,
// cylinder head, pulley, piston, 4 bolts) float apart at rest. As the user
// scrolls, each part flies inward along its own staggered progress window and
// locks into its correct assembled position, flashing a brief spark-glow burst
// on arrival. Deliberately an "assembly from separate distinct parts"
// mechanic — different from Real Estate Agent's wireframe-to-solid
// materialization (same object, different state) and Financial Advisor's
// organic tree growth. Every part is built from an appropriately distinct
// primitive (never one lathe/revolve for the whole engine), and every
// scattered rest position/rotation/size is hand-varied — never identical
// copies in a neat pattern. ───────────────────────────────────────────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

interface PartCfg {
  scatterPos: [number, number, number]
  scatterRot: [number, number, number]
  rangeStart: number
  rangeEnd: number
}

/** Drives a group's transform each frame — lerps from its scattered rest
 * position/rotation to the assembled origin (0,0,0)/(0,0,0), since every
 * part's true assembled offset is already baked into its own local mesh
 * geometry below. */
function usePartMotion(ref: React.RefObject<THREE.Group>, cfg: PartCfg, progressRef: React.MutableRefObject<number>) {
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const p = progressRef.current
    const local = THREE.MathUtils.clamp((p - cfg.rangeStart) / (cfg.rangeEnd - cfg.rangeStart), 0, 1)
    const eased = easeInOutCubic(local)
    g.position.set(
      THREE.MathUtils.lerp(cfg.scatterPos[0], 0, eased),
      THREE.MathUtils.lerp(cfg.scatterPos[1], 0, eased),
      THREE.MathUtils.lerp(cfg.scatterPos[2], 0, eased)
    )
    g.rotation.set(
      THREE.MathUtils.lerp(cfg.scatterRot[0], 0, eased),
      THREE.MathUtils.lerp(cfg.scatterRot[1], 0, eased),
      THREE.MathUtils.lerp(cfg.scatterRot[2], 0, eased)
    )
  })
}

/** A brief additive spark burst at a part's lock point — purely a function of
 * scroll progress (scrubs cleanly both directions), not a one-shot timer. */
function LockSpark({ position, rangeEnd, progressRef, color = RED_GLOW }: {
  position: [number, number, number]
  rangeEnd: number
  progressRef: React.MutableRefObject<number>
  color?: string
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, toneMapped: false }),
    [color]
  )
  useFrame(() => {
    const p = progressRef.current
    const grow = smoothstep(rangeEnd - 0.05, rangeEnd, p)
    const fade = 1 - smoothstep(rangeEnd, rangeEnd + 0.12, p)
    const v = grow * fade
    material.opacity = v * 0.95
    meshRef.current?.scale.setScalar(0.06 + v * 0.5)
  })
  return (
    <mesh ref={meshRef} position={position} material={material}>
      <icosahedronGeometry args={[1, 0]} />
    </mesh>
  )
}

const metalMat = { color: METAL, roughness: 0.42, metalness: 0.75 } as const
const metalDarkMat = { color: METAL_DARK, roughness: 0.5, metalness: 0.6 } as const
const steelMat = { color: STEEL, roughness: 0.3, metalness: 0.85 } as const

function EngineBlockPart({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null)
  const cfg: PartCfg = { scatterPos: [-3.4, 1.6, -2.2], scatterRot: [0.35, 1.1, -0.2], rangeStart: 0, rangeEnd: 0.24 }
  usePartMotion(ref, cfg, progressRef)
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1.6, 1.2, 1.3)), [])
  return (
    <group ref={ref}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.6, 1.2, 1.3]} />
        <meshPhysicalMaterial {...metalMat} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={STEEL} transparent opacity={0.3} />
      </lineSegments>
      <LockSpark position={[0, 0, 0]} rangeEnd={cfg.rangeEnd} progressRef={progressRef} />
    </group>
  )
}

function CylinderHeadPart({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null)
  const cfg: PartCfg = { scatterPos: [3.1, 2.4, 1.6], scatterRot: [-0.4, -0.9, 0.3], rangeStart: 0.14, rangeEnd: 0.4 }
  usePartMotion(ref, cfg, progressRef)
  const bumps: Array<[number, number]> = [
    [0.5, 0.38],
    [-0.5, 0.38],
    [0.5, -0.38],
    [-0.5, -0.38],
  ]
  return (
    <group ref={ref}>
      <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.5, 1.2]} />
        <meshPhysicalMaterial {...metalDarkMat} />
      </mesh>
      {bumps.map(([x, z], i) => (
        <mesh key={i} position={[x, 1.13, z]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.06, 12]} />
          <meshPhysicalMaterial {...steelMat} />
        </mesh>
      ))}
      <LockSpark position={[0, 0.85, 0]} rangeEnd={cfg.rangeEnd} progressRef={progressRef} />
    </group>
  )
}

function OilPanPart({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null)
  const cfg: PartCfg = { scatterPos: [-2.6, -2.8, 1.9], scatterRot: [0.5, 0.6, -0.35], rangeStart: 0.06, rangeEnd: 0.32 }
  usePartMotion(ref, cfg, progressRef)
  return (
    <group ref={ref}>
      <mesh position={[0, -0.66, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.7, 0.12, 1.35]} />
        <meshPhysicalMaterial {...metalMat} />
      </mesh>
      <mesh position={[0, -0.97, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.1, 0.5, 0.9]} />
        <meshPhysicalMaterial {...metalDarkMat} />
      </mesh>
      <LockSpark position={[0, -0.8, 0]} rangeEnd={cfg.rangeEnd} progressRef={progressRef} />
    </group>
  )
}

function PulleyPart({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null)
  const cfg: PartCfg = { scatterPos: [2.7, -1.3, -2.6], scatterRot: [1.0, -0.5, 0.2], rangeStart: 0.3, rangeEnd: 0.56 }
  usePartMotion(ref, cfg, progressRef)
  const pos: [number, number, number] = [-0.45, 0.05, 0.72]
  return (
    <group ref={ref}>
      <mesh position={pos} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <torusGeometry args={[0.3, 0.06, 12, 32]} />
        <meshPhysicalMaterial {...steelMat} />
      </mesh>
      <mesh position={pos} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.1, 16]} />
        <meshPhysicalMaterial {...metalDarkMat} />
      </mesh>
      <LockSpark position={pos} rangeEnd={cfg.rangeEnd} progressRef={progressRef} color={STEEL} />
    </group>
  )
}

function PistonPart({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null)
  const cfg: PartCfg = { scatterPos: [-2.0, 3.2, 2.4], scatterRot: [-0.6, 0.8, 0.4], rangeStart: 0.44, rangeEnd: 0.7 }
  usePartMotion(ref, cfg, progressRef)
  const pos: [number, number, number] = [0.5, 1.55, 0.25]
  return (
    <group ref={ref} rotation={[0, 0, 0.15]}>
      <mesh position={pos} castShadow receiveShadow>
        <cylinderGeometry args={[0.19, 0.19, 0.5, 20]} />
        <meshPhysicalMaterial {...steelMat} />
      </mesh>
      <mesh position={[pos[0], pos[1] + 0.29, pos[2]]} scale={[1, 0.55, 1]} castShadow>
        <sphereGeometry args={[0.2, 20, 16]} />
        <meshPhysicalMaterial color={STEEL} roughness={0.2} metalness={0.9} />
      </mesh>
      <LockSpark position={pos} rangeEnd={cfg.rangeEnd} progressRef={progressRef} />
    </group>
  )
}

const BOLT_CFGS: PartCfg[] = [
  { scatterPos: [3.6, 0.4, 2.2], scatterRot: [0.9, 0.3, -0.6], rangeStart: 0.58, rangeEnd: 0.7 },
  { scatterPos: [-3.8, -0.6, -1.6], scatterRot: [-0.7, 1.2, 0.4], rangeStart: 0.63, rangeEnd: 0.75 },
  { scatterPos: [1.4, -3.0, 2.8], scatterRot: [0.4, -1.0, 0.8], rangeStart: 0.68, rangeEnd: 0.8 },
  { scatterPos: [-1.2, 2.9, -2.9], scatterRot: [-0.3, 0.7, -0.9], rangeStart: 0.73, rangeEnd: 0.85 },
]
const BOLT_POSITIONS: Array<[number, number, number]> = [
  [0.62, 0.69, 0.46],
  [-0.62, 0.69, 0.46],
  [0.62, 0.69, -0.46],
  [-0.62, 0.69, -0.46],
]

function BoltPart({ progressRef, index }: { progressRef: React.MutableRefObject<number>; index: number }) {
  const ref = useRef<THREE.Group>(null)
  const cfg = BOLT_CFGS[index]
  usePartMotion(ref, cfg, progressRef)
  const pos = BOLT_POSITIONS[index]
  return (
    <group ref={ref}>
      <mesh position={pos} castShadow>
        <cylinderGeometry args={[0.065, 0.065, 0.09, 6]} />
        <meshPhysicalMaterial {...steelMat} />
      </mesh>
      <mesh position={[pos[0], pos[1] - 0.08, pos[2]]} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 0.09, 8]} />
        <meshPhysicalMaterial {...steelMat} />
      </mesh>
      <LockSpark position={pos} rangeEnd={cfg.rangeEnd} progressRef={progressRef} />
    </group>
  )
}

/** Subtle ambient red ignition-glow that ramps in once the whole engine is
 * assembled — a finishing beat, not a per-part lock effect. */
function IgnitionGlow({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const light = useRef<THREE.PointLight>(null)
  useFrame(() => {
    const p = progressRef.current
    const v = smoothstep(0.86, 1, p)
    if (light.current) light.current.intensity = v * 1.4
  })
  return <pointLight ref={light} position={[0, 0.2, 1]} color={RED} intensity={0} distance={4} />
}

function RebuildScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  return (
    <group position={[0, -0.2, 0]}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.2} color={TEXT} castShadow />
      <directionalLight position={[-4, 1, 2]} intensity={0.4} color={STEEL} />
      <directionalLight position={[4, -1, 3]} intensity={0.45} color={RED} />
      <StudioEnvironment tint={RED} wallColor={CHARCOAL_DEEP} />
      <EngineBlockPart progressRef={progressRef} />
      <CylinderHeadPart progressRef={progressRef} />
      <OilPanPart progressRef={progressRef} />
      <PulleyPart progressRef={progressRef} />
      <PistonPart progressRef={progressRef} />
      {[0, 1, 2, 3].map((i) => (
        <BoltPart key={i} progressRef={progressRef} index={i} />
      ))}
      <IgnitionGlow progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — left-aligned to sit beside the SplitScreen visual ──────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${RED}55`, background: 'rgba(8,9,11,0.55)', color: RED_GLOW, backdropFilter: 'blur(4px)' }}
      >
        <Wrench size={13} />
        {data.tagline}
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: TEXT, textShadow: '0 2px 24px rgba(8,9,11,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(8,9,11,0.9)' }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: RED }}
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
        ASE-Certified Technicians · Honest, Upfront Pricing · Free Diagnostic Check
      </p>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(ellipse 70% 60% at 50% 55%, rgba(220,38,38,0.14) 0%, transparent 65%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)`,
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
          <Canvas camera={{ position: [0, 0.6, 9.4], fov: 46 }} dpr={[1, 1.75]} shadows>
            <RebuildScene progressRef={progressRef} />
          </Canvas>
        </PerfShell>
      }
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(15,17,21,0.85)', borderColor: 'rgba(241,245,249,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. WebGL scroll-driven "Rebuild": scattered engine
          parts (block, head, oil pan, pulley, piston, 4 bolts) each fly along
          their own staggered progress window into their assembled position,
          flashing a brief spark-glow burst on lock, pinned across a tall
          scroll section. Under reduced motion PerfShell never mounts the
          Canvas, so the tall pin section is skipped entirely. */}
      {reducedMotion ? (
        heroSplit('100vh')
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '280vh' }}>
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
        title="Precision Repairs, Built to Last"
        subtitle={`ASE-certified auto repair for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="How We Get You Back on the Road" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Drivers Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        palette={palette}
        headline="Ready for Honest, Reliable Repairs?"
        subline={`Serving ${data.city}, ${data.state} — free diagnostic, same-day service available`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(241,245,249,0.4)', borderTop: '1px solid rgba(241,245,249,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
