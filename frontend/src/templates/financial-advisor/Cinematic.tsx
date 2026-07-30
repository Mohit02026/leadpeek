import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Coins, Award, Users, Landmark, ShieldCheck, PiggyBank, TrendingUp, Sprout } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import GridCards from '../shared/sections/testimonials/GridCards'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const EMERALD = '#064E3B'
const EMERALD_LIGHT = '#0B7A57'
const MINT = '#6EE7B7'
const GOLD = '#D4AF37'
const SOIL = '#140F0A'
const BARK = '#152219'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: MINT,
  accent2: EMERALD,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: '22+ Years Guiding Clients', icon: Award },
  { label: '1,900+ Clients Served', icon: Users },
  { label: '$180M+ Client Assets Guided', icon: Landmark },
  { label: 'Fiduciary, Licensed Advisor', icon: ShieldCheck },
]

const serviceIcons = [PiggyBank, TrendingUp, Landmark, ShieldCheck, Sprout]

// ─── "The Growth" — a small pile of coins at the base of the scene. As the
// user scrolls, root-like tendrils grow downward/outward from the coins into
// the soil while a tapered trunk rises upward from the same point, branching
// at varied heights/angles/lengths and unfurling individual leaves —
// investment growth visualized as organic growth from a financial seed.
// Every repeated element (coins, root segments, branches, leaves) is built
// from randomized, non-identical configs; roots/trunk/branches are chains of
// tapered cylinder segments oriented along a procedurally-perturbed random
// walk (never a single lathe/revolve), each segment growing in place via a
// y-only scale anchored at its own base so the chain visibly lengthens
// outward rather than just fading in. ───────────────────────────────────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function lerpHex(a: string, b: string, t: number): string {
  const c = new THREE.Color(a).lerp(new THREE.Color(b), t)
  return `#${c.getHexString()}`
}

function segmentQuaternion(dir: THREE.Vector3): THREE.Quaternion {
  const up = new THREE.Vector3(0, 1, 0)
  const d = dir.clone().normalize()
  const q = new THREE.Quaternion()
  if (d.y < -0.9999) q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
  else if (d.y < 0.9999) q.setFromUnitVectors(up, d)
  return q
}

interface ChainSegment {
  start: THREE.Vector3
  dir: THREE.Vector3
  length: number
  radiusTop: number
  radiusBottom: number
}

// Builds a chain of connected segments following a procedurally-perturbed
// random walk from `origin` in roughly `initialDir` — used for roots,
// trunk, and branches alike so no two ever come out identical.
function buildChain(
  origin: THREE.Vector3,
  initialDir: THREE.Vector3,
  segCount: number,
  segLenBase: number,
  lenJitter: number,
  spreadJitter: number,
  radiusStart: number,
  radiusEnd: number
): ChainSegment[] {
  const segs: ChainSegment[] = []
  let current = origin.clone()
  let dir = initialDir.clone().normalize()
  for (let i = 0; i < segCount; i++) {
    const jitterVec = new THREE.Vector3(
      (Math.random() - 0.5),
      (Math.random() - 0.5) * 0.6,
      (Math.random() - 0.5)
    ).multiplyScalar(spreadJitter)
    dir = dir.clone().add(jitterVec).normalize()
    const length = segLenBase * (1 + (Math.random() - 0.5) * lenJitter)
    const radiusBottom = THREE.MathUtils.lerp(radiusStart, radiusEnd, i / segCount)
    const radiusTop = THREE.MathUtils.lerp(radiusStart, radiusEnd, (i + 1) / segCount)
    segs.push({ start: current.clone(), dir: dir.clone(), length, radiusTop, radiusBottom })
    current = current.clone().addScaledVector(dir, length)
  }
  return segs
}

function pointAtChainFraction(chain: ChainSegment[], frac: number): THREE.Vector3 {
  const totalLen = chain.reduce((s, seg) => s + seg.length, 0)
  const target = totalLen * THREE.MathUtils.clamp(frac, 0, 1)
  let acc = 0
  for (const seg of chain) {
    if (target <= acc + seg.length) {
      const localT = seg.length > 0 ? (target - acc) / seg.length : 0
      return seg.start.clone().addScaledVector(seg.dir, THREE.MathUtils.clamp(localT, 0, 1) * seg.length)
    }
    acc += seg.length
  }
  const last = chain[chain.length - 1]
  return last.start.clone().addScaledVector(last.dir, last.length)
}

// ─── A single growing segment — scales in along its own length (y-only),
// anchored at its fixed start point, driven by a shared scroll progress ref
// mapped into [rangeStart, rangeEnd] and staggered within that window. ─────

function GrowthSegmentMesh({
  seg,
  color,
  stagger,
  progressRef,
  rangeStart,
  rangeEnd,
  window = 0.6,
  roughness = 0.8,
  metalness = 0.05,
}: {
  seg: ChainSegment
  color: string
  stagger: number
  progressRef: React.MutableRefObject<number>
  rangeStart: number
  rangeEnd: number
  window?: number
  roughness?: number
  metalness?: number
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => {
    const geo = new THREE.CylinderGeometry(seg.radiusTop, seg.radiusBottom, seg.length, 6, 1)
    geo.translate(0, seg.length / 2, 0)
    return geo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seg])
  const quaternion = useMemo(() => segmentQuaternion(seg.dir), [seg])

  useEffect(() => {
    meshRef.current?.quaternion.copy(quaternion)
  }, [quaternion])

  useFrame(() => {
    const m = meshRef.current
    if (!m) return
    const category = THREE.MathUtils.clamp((progressRef.current - rangeStart) / (rangeEnd - rangeStart), 0, 1)
    const local = THREE.MathUtils.clamp((category - stagger * (1 - window)) / window, 0, 1)
    const eased = easeInOutCubic(local)
    m.scale.set(1, Math.max(eased, 0.001), 1)
  })

  return (
    <mesh ref={meshRef} geometry={geometry} position={[seg.start.x, seg.start.y, seg.start.z]} castShadow receiveShadow>
      <meshPhysicalMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  )
}

// ─── Leaves — flattened, non-uniform, unfurling scale + tilt at fixed points
// along each branch. ─────────────────────────────────────────────────────────

interface LeafCfg {
  position: THREE.Vector3
  rotY: number
  tiltFinal: number
  scaleBase: [number, number, number]
  stagger: number
  color: string
}

function LeafMesh({
  cfg,
  progressRef,
  rangeStart,
  rangeEnd,
}: {
  cfg: LeafCfg
  progressRef: React.MutableRefObject<number>
  rangeStart: number
  rangeEnd: number
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = meshRef.current
    if (!m) return
    const category = THREE.MathUtils.clamp((progressRef.current - rangeStart) / (rangeEnd - rangeStart), 0, 1)
    const local = THREE.MathUtils.clamp((category - cfg.stagger * 0.5) / 0.5, 0, 1)
    const eased = easeInOutCubic(local)
    m.scale.set(cfg.scaleBase[0] * eased, cfg.scaleBase[1] * eased, cfg.scaleBase[2] * eased)
    m.rotation.x = THREE.MathUtils.lerp(-1.15, cfg.tiltFinal, eased)
  })
  return (
    <mesh ref={meshRef} position={cfg.position.toArray()} rotation={[0, cfg.rotY, 0]}>
      <icosahedronGeometry args={[0.16, 0]} />
      <meshPhysicalMaterial color={cfg.color} roughness={0.55} metalness={0} />
    </mesh>
  )
}

// ─── Coin pile — individual coins, each with its own radius/tilt/position so
// the pile never reads as identical stamped copies. ─────────────────────────

interface CoinCfg {
  position: [number, number, number]
  rotation: [number, number, number]
  radius: number
  color: string
}

function useCoinConfigs(count: number): CoinCfg[] {
  return useMemo(() => {
    const arr: CoinCfg[] = []
    for (let i = 0; i < count; i++) {
      const layer = Math.floor(i / 5)
      const layerRadius = Math.max(0.16, 0.5 - layer * 0.13)
      const angle = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * layerRadius
      const mint = Math.random() < 0.28
      arr.push({
        position: [Math.cos(angle) * r, -0.06 + layer * 0.05 + Math.random() * 0.015, Math.sin(angle) * r],
        rotation: [(Math.random() - 0.5) * 0.55, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.55],
        radius: 0.24 + Math.random() * 0.09,
        color: mint ? lerpHex('#BFE8D4', MINT, Math.random() * 0.4) : lerpHex(GOLD, '#F2D97A', Math.random() * 0.5),
      })
    }
    return arr
  }, [count])
}

function CoinMesh({ cfg, index }: { cfg: CoinCfg; index: number }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    const mat = ref.current?.material as THREE.MeshStandardMaterial | undefined
    if (!mat) return
    mat.emissiveIntensity = 0.35 + Math.sin(state.clock.elapsedTime * 1.3 + index * 1.7) * 0.2
  })
  return (
    <mesh ref={ref} position={cfg.position} rotation={cfg.rotation} castShadow receiveShadow>
      <cylinderGeometry args={[cfg.radius, cfg.radius, cfg.radius * 0.16, 28]} />
      <meshStandardMaterial color={cfg.color} emissive={cfg.color} emissiveIntensity={0.35} metalness={0.78} roughness={0.26} toneMapped={false} />
    </mesh>
  )
}

function SoilGround() {
  return (
    <mesh position={[0, -1.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[3.6, 48]} />
      <meshPhysicalMaterial color={SOIL} roughness={0.95} metalness={0} />
    </mesh>
  )
}

function SeedGlowRing() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    const mat = ref.current?.material as THREE.MeshStandardMaterial | undefined
    if (!mat) return
    mat.emissiveIntensity = 0.6 + Math.sin(state.clock.elapsedTime * 1.1) * 0.35
  })
  return (
    <mesh ref={ref} position={[0, -0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.62, 0.02, 12, 64]} />
      <meshStandardMaterial color={MINT} emissive={MINT} emissiveIntensity={0.6} toneMapped={false} metalness={0.4} roughness={0.4} transparent opacity={0.75} />
    </mesh>
  )
}

// ─── Progress ranges along the scroll timeline for each growth category ────

const ROOT_RANGE: [number, number] = [0, 0.34]
const TRUNK_RANGE: [number, number] = [0.05, 0.5]
const BRANCH_RANGE: [number, number] = [0.42, 0.78]
const LEAF_RANGE: [number, number] = [0.66, 1]

const ROOT_COUNT = 6
const ROOT_SEGMENTS = 4
const BRANCH_COUNT = 7
const BRANCH_SEGMENTS = 2
const LEAVES_PER_BRANCH = 4

function GrowthRig({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const coinConfigs = useCoinConfigs(14)

  const rootChains = useMemo(() => {
    const chains: ChainSegment[][] = []
    for (let i = 0; i < ROOT_COUNT; i++) {
      const angle = (i / ROOT_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.4
      const origin = new THREE.Vector3(Math.cos(angle) * 0.18, -0.08, Math.sin(angle) * 0.18)
      const dir = new THREE.Vector3(Math.cos(angle) * 0.7, -1.5, Math.sin(angle) * 0.7)
      chains.push(buildChain(origin, dir, ROOT_SEGMENTS, 0.2 + Math.random() * 0.05, 0.3, 0.22, 0.05, 0.008))
    }
    return chains
  }, [])

  const trunkChain = useMemo(
    () => buildChain(new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0, 1, 0), 3, 0.82, 0.1, 0.045, 0.22, 0.085),
    []
  )

  const branchChains = useMemo(() => {
    const chains: ChainSegment[][] = []
    const heightFracs = [0.42, 0.5, 0.58, 0.68, 0.76, 0.85, 0.94]
    for (let i = 0; i < BRANCH_COUNT; i++) {
      const frac = THREE.MathUtils.clamp(heightFracs[i] + (Math.random() - 0.5) * 0.03, 0.35, 0.97)
      const origin = pointAtChainFraction(trunkChain, frac)
      const yaw = (i / BRANCH_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.5
      const pitch = THREE.MathUtils.degToRad(26 + Math.random() * 26)
      const dir = new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch))
      const length = 0.55 + Math.random() * 0.5
      chains.push(buildChain(origin, dir, BRANCH_SEGMENTS, length / BRANCH_SEGMENTS, 0.2, 0.26, 0.065, 0.016))
    }
    return chains
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trunkChain])

  const leafConfigs = useMemo(() => {
    const leaves: LeafCfg[] = []
    const worldUp = new THREE.Vector3(0, 1, 0)
    branchChains.forEach((chain, bIdx) => {
      const lastDir = chain[chain.length - 1].dir
      const perp = new THREE.Vector3().crossVectors(lastDir, worldUp).normalize()
      if (perp.lengthSq() < 0.0001) perp.set(1, 0, 0)
      for (let l = 0; l < LEAVES_PER_BRANCH; l++) {
        const frac = 0.45 + (l / (LEAVES_PER_BRANCH - 1)) * 0.6
        const base = pointAtChainFraction(chain, frac)
        const jitter = perp.clone().multiplyScalar((Math.random() - 0.5) * 0.22)
        const position = base.clone().add(jitter).add(new THREE.Vector3(0, (Math.random() - 0.5) * 0.08, 0))
        const flat = 0.85 + Math.random() * 0.4
        leaves.push({
          position,
          rotY: Math.random() * Math.PI * 2,
          tiltFinal: (Math.random() - 0.5) * 0.6,
          scaleBase: [1.15 * flat, 0.34 * flat, 0.85 * flat],
          stagger: THREE.MathUtils.clamp((bIdx + l / LEAVES_PER_BRANCH) / BRANCH_COUNT + Math.random() * 0.05, 0, 1),
          color: lerpHex(EMERALD, MINT, 0.15 + Math.random() * 0.7),
        })
      }
    })
    return leaves
  }, [branchChains])

  return (
    <group>
      <SoilGround />
      <SeedGlowRing />

      {coinConfigs.map((cfg, i) => (
        <CoinMesh key={i} cfg={cfg} index={i} />
      ))}

      {rootChains.map((chain, ci) =>
        chain.map((seg, si) => (
          <GrowthSegmentMesh
            key={`root-${ci}-${si}`}
            seg={seg}
            color={BARK}
            stagger={(ci + si / ROOT_SEGMENTS) / ROOT_COUNT}
            progressRef={progressRef}
            rangeStart={ROOT_RANGE[0]}
            rangeEnd={ROOT_RANGE[1]}
          />
        ))
      )}

      {trunkChain.map((seg, si) => (
        <GrowthSegmentMesh
          key={`trunk-${si}`}
          seg={seg}
          color={BARK}
          stagger={si / trunkChain.length}
          progressRef={progressRef}
          rangeStart={TRUNK_RANGE[0]}
          rangeEnd={TRUNK_RANGE[1]}
          roughness={0.7}
        />
      ))}

      {branchChains.map((chain, bi) =>
        chain.map((seg, si) => (
          <GrowthSegmentMesh
            key={`branch-${bi}-${si}`}
            seg={seg}
            color={lerpHex(BARK, EMERALD_LIGHT, 0.25)}
            stagger={(bi + si / BRANCH_SEGMENTS) / BRANCH_COUNT}
            progressRef={progressRef}
            rangeStart={BRANCH_RANGE[0]}
            rangeEnd={BRANCH_RANGE[1]}
            roughness={0.65}
          />
        ))
      )}

      {leafConfigs.map((cfg, i) => (
        <LeafMesh key={i} cfg={cfg} progressRef={progressRef} rangeStart={LEAF_RANGE[0]} rangeEnd={LEAF_RANGE[1]} />
      ))}
    </group>
  )
}

function GrowthScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.1
    const targetX = -pointer.y * 0.05
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef} position={[0, -0.7, 0]}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} color={TEXT} castShadow />
      <directionalLight position={[-4, 1, 2]} intensity={0.5} color={MINT} />
      <directionalLight position={[4, -1, 3]} intensity={0.5} color={GOLD} />
      <StudioEnvironment tint={MINT} wallColor={NAVY_DEEP} />
      <GrowthRig progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — left-aligned to sit beside the SplitScreen visual ──────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${MINT}55`, background: 'rgba(5,8,16,0.55)', color: MINT, backdropFilter: 'blur(4px)' }}
      >
        <Coins size={13} />
        {data.tagline}
      </div>
      <h1
        style={{ fontFamily: SERIF, color: TEXT, textShadow: '0 2px 24px rgba(5,8,16,0.9)' }}
        className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(5,8,16,0.9)' }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: EMERALD }}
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
        Fiduciary Standard · Licensed Advisor · Free Consultation
      </p>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(ellipse 70% 60% at 50% 55%, rgba(110,231,183,0.12) 0%, transparent 65%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)`,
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
          <Canvas camera={{ position: [0, 0.5, 9.2], fov: 46 }} dpr={[1, 1.75]} shadows>
            <GrowthScene progressRef={progressRef} />
          </Canvas>
        </PerfShell>
      }
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,15,30,0.85)', borderColor: 'rgba(236,238,243,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: EMERALD }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. WebGL scroll-driven "Growth": root tendrils
          push down/outward from a coin pile while a tapered trunk rises and
          branches at varied heights unfurl leaves, pinned across a tall
          scroll section. Under reduced motion PerfShell never mounts the
          Canvas, so the tall pin section is skipped entirely. */}
      {reducedMotion ? (
        heroSplit('100vh')
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '280vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">{heroSplit('100%')}</div>
        </section>
      )}

      {/* Trust — TR2 BadgeRow (standalone, distinct from the Benefits comparison table below) */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="Planning, Rooted in Care"
        subtitle={`Financial advisory services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="How We Work Together" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        palette={palette}
        headline="Ready to Grow Your Financial Future?"
        subline={`Serving ${data.city}, ${data.state} — free consultation, no obligation`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
