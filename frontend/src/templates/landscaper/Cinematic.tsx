import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, Sprout, Droplets, ShieldCheck, CheckCircle2, Leaf, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import type { SectionPalette } from '../shared/sections/types'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BoldTypography from '../shared/sections/cta/BoldTypography'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SOIL = '#3D2817'
const GRASS = '#3A7D44'
const IRRIGATION = '#4A90D9'
const CREAM = '#F5F0E6'

const palette: SectionPalette = {
  accent: GRASS,
  accent2: IRRIGATION,
  text: SOIL,
  textMuted: `${SOIL}99`,
  surface: `${SOIL}08`,
  surfaceBorder: `${SOIL}14`,
  pageBg: CREAM,
  displayFont: SERIF,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sprout, Droplets, ShieldCheck, CheckCircle2, Leaf, Sparkles]

// ─── Terrain — mottled dirt plane with per-vertex color jitter ───────────────

const TERRAIN_SIZE = 16
const TERRAIN_SEGMENTS = 48

function Terrain() {
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS)
    geo.rotateX(-Math.PI / 2)
    const count = geo.attributes.position.count
    const colors = new Float32Array(count * 3)
    const base = new THREE.Color(SOIL)
    const tan = new THREE.Color('#5A3D24')
    const dark = new THREE.Color('#2A1B10')
    for (let i = 0; i < count; i++) {
      const t = Math.random()
      const c = base.clone()
      if (t < 0.3) c.lerp(tan, Math.random() * 0.6)
      else if (t > 0.75) c.lerp(dark, Math.random() * 0.5)
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
      // slight height jitter for a non-flat dirt look
      const posAttr = geo.attributes.position
      posAttr.setY(i, (Math.random() - 0.5) * 0.04)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    return geo
  }, [])

  return (
    <mesh geometry={geometry} receiveShadow>
      <meshPhysicalMaterial vertexColors roughness={0.9} metalness={0} />
    </mesh>
  )
}

// ─── Sprinkler prop — base + rotating head spraying water particles ──────────

const SPRINKLER_POS = new THREE.Vector3(0, 0, 0)
const MAX_DROPLETS = 200

interface Droplet {
  active: boolean
  position: THREE.Vector3
  velocity: THREE.Vector3
  life: number
  maxLife: number
}

function Sprinkler({ headRef }: { headRef: React.MutableRefObject<THREE.Group | null> }) {
  return (
    <group position={SPRINKLER_POS.toArray()}>
      <mesh position={[0, 0.15, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 0.3, 10]} />
        <meshPhysicalMaterial color="#5a5a52" roughness={0.5} metalness={0.4} />
      </mesh>
      <group ref={headRef} position={[0, 0.32, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.14, 0.06, 0.06]} />
          <meshPhysicalMaterial color="#7a7a70" roughness={0.4} metalness={0.5} />
        </mesh>
      </group>
    </group>
  )
}

function WaterParticles({
  dropletsRef,
  headRef,
}: {
  dropletsRef: React.MutableRefObject<Droplet[]>
  headRef: React.MutableRefObject<THREE.Group | null>
}) {
  const pointsRef = useRef<THREE.Points>(null)
  const spawnTimerRef = useRef(0)
  const rotationRef = useRef(0)

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(MAX_DROPLETS * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: new THREE.Color(IRRIGATION), size: 0.045, transparent: true, opacity: 0.75, sizeAttenuation: true, depthWrite: false }),
    []
  )

  function spawnDroplet(angle: number) {
    const free = dropletsRef.current.find((d) => !d.active)
    if (!free) return
    const speed = 1.4 + Math.random() * 0.4
    free.active = true
    free.position.set(0, 0.34, 0)
    free.velocity.set(Math.cos(angle) * speed, 1.6 + Math.random() * 0.3, Math.sin(angle) * speed)
    free.life = 0
    free.maxLife = 1.1 + Math.random() * 0.3
  }

  useFrame((_, delta) => {
    rotationRef.current += delta * 0.6
    if (headRef.current) headRef.current.rotation.y = rotationRef.current

    spawnTimerRef.current += delta
    if (spawnTimerRef.current > 0.02) {
      spawnTimerRef.current = 0
      spawnDroplet(rotationRef.current + (Math.random() - 0.5) * 0.3)
    }

    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute
    const drops = dropletsRef.current
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i]
      if (!d.active) {
        posAttr.setXYZ(i, 0, -999, 0)
        continue
      }
      d.velocity.y -= delta * 2.4 // gravity
      d.position.addScaledVector(d.velocity, delta)
      d.life += delta
      if (d.life >= d.maxLife || d.position.y < 0) {
        d.active = false
        posAttr.setXYZ(i, 0, -999, 0)
        continue
      }
      posAttr.setXYZ(i, d.position.x, d.position.y, d.position.z)
    }
    posAttr.needsUpdate = true
  })

  return <points ref={pointsRef} geometry={geometry} material={material} />
}

// ─── Grass — instanced blades, growing outward from recently watered points ──

const GRASS_COUNT = 900
const GRASS_FIELD_RADIUS = 6.5
const MAX_WET_POINTS = 40
const WET_RADIUS = 1.6
const WET_LIFETIME = 6 // seconds a wet point keeps influencing growth
const FULL_HEIGHT_SCALE = 1

interface WetPoint {
  position: THREE.Vector2
  timestamp: number
}

function GrassField({
  dropletsRef,
  clockRef,
  onMature,
}: {
  dropletsRef: React.MutableRefObject<Droplet[]>
  clockRef: React.MutableRefObject<number>
  onMature: (x: number, z: number) => void
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const scalesRef = useRef<Float32Array>(new Float32Array(GRASS_COUNT))
  const maturedRef = useRef<Uint8Array>(new Uint8Array(GRASS_COUNT))
  const wetPointsRef = useRef<WetPoint[]>([])
  const wetWriteIndexRef = useRef(0)

  const { positions, baseHeights } = useMemo(() => {
    const positions: [number, number][] = []
    const baseHeights: number[] = []
    for (let i = 0; i < GRASS_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * GRASS_FIELD_RADIUS
      positions.push([Math.cos(angle) * r, Math.sin(angle) * r])
      baseHeights.push(0.35 + Math.random() * 0.35)
    }
    return { positions, baseHeights }
  }, [])

  const geometry = useMemo(() => {
    // narrow tapered cone approximates a blade of grass
    return new THREE.ConeGeometry(0.03, 1, 4)
  }, [])

  function addWetPoint(x: number, z: number, time: number) {
    const arr = wetPointsRef.current
    const idx = wetWriteIndexRef.current % MAX_WET_POINTS
    arr[idx] = { position: new THREE.Vector2(x, z), timestamp: time }
    wetWriteIndexRef.current += 1
  }

  useFrame(() => {
    const now = clockRef.current

    // register newly landed droplets as wet points
    for (const d of dropletsRef.current) {
      if (d.active && d.position.y < 0.15 && d.life > 0.3) {
        addWetPoint(d.position.x, d.position.z, now)
        d.active = false
      }
    }

    const wetPoints = wetPointsRef.current.filter((wp) => now - wp.timestamp < WET_LIFETIME)
    wetPointsRef.current = wetPoints

    if (!meshRef.current) return
    const scales = scalesRef.current
    const matured = maturedRef.current

    for (let i = 0; i < GRASS_COUNT; i++) {
      const [x, z] = positions[i]
      let target = 0
      for (const wp of wetPoints) {
        const dist = wp.position.distanceTo(new THREE.Vector2(x, z))
        if (dist < WET_RADIUS) {
          const age = now - wp.timestamp
          const recency = Math.max(0, 1 - age / WET_LIFETIME)
          const proximity = Math.max(0, 1 - dist / WET_RADIUS)
          target = Math.max(target, recency * proximity)
        }
      }
      scales[i] += (target * FULL_HEIGHT_SCALE - scales[i]) * 0.04
      if (scales[i] < 0.001) scales[i] = 0

      if (scales[i] > 0.001) {
        dummy.position.set(x, (scales[i] * baseHeights[i]) / 2, z)
        dummy.scale.set(1, scales[i] * baseHeights[i], 1)
        dummy.rotation.y = i * 0.618
        dummy.updateMatrix()
        meshRef.current.setMatrixAt(i, dummy.matrix)
      } else {
        dummy.position.set(x, -1, z)
        dummy.scale.set(0.0001, 0.0001, 0.0001)
        dummy.updateMatrix()
        meshRef.current.setMatrixAt(i, dummy.matrix)
      }

      if (scales[i] > 0.85 && !matured[i]) {
        matured[i] = 1
        onMature(x, z)
      }
    }
    meshRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[geometry, undefined, GRASS_COUNT]} castShadow>
      <meshPhysicalMaterial color={GRASS} roughness={0.75} metalness={0} />
    </instancedMesh>
  )
}

// ─── Flowers — quick scale-in blooms spawned once a patch of grass matures ───

interface Bloom {
  id: number
  x: number
  z: number
  color: string
  bornAt: number
}

const FLOWER_COLORS = ['#E8B4D8', '#F2C14E', '#E85D4E']

function Flowers({ blooms, clockRef }: { blooms: Bloom[]; clockRef: React.MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!groupRef.current) return
    const now = clockRef.current
    groupRef.current.children.forEach((child, i) => {
      const bloom = blooms[i]
      if (!bloom) return
      const age = now - bloom.bornAt
      const s = Math.min(1, age / 0.6)
      const eased = 1 - Math.pow(1 - s, 3)
      child.scale.setScalar(eased)
    })
  })

  return (
    <group ref={groupRef}>
      {blooms.map((b) => (
        <group key={b.id} position={[b.x, 0, b.z]}>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.24, 5]} />
            <meshPhysicalMaterial color={GRASS} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshPhysicalMaterial color={b.color} roughness={0.5} emissive={b.color} emissiveIntensity={0.15} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ─── Hedges — rounded staging shapes in the background ───────────────────────

function Hedges() {
  const hedgeSpecs: Array<[number, number, number, number]> = [
    [-4.6, 0, -5.2, 0.9],
    [-2.2, 0, -6, 0.7],
    [4.8, 0, -4.6, 1.05],
  ]
  return (
    <group>
      {hedgeSpecs.map(([x, y, z, scale], i) => (
        <mesh key={i} position={[x, y + scale * 0.55, z]} scale={scale} castShadow receiveShadow>
          <sphereGeometry args={[0.7, 12, 10]} />
          <meshPhysicalMaterial color="#2E5E33" roughness={0.85} metalness={0} />
        </mesh>
      ))}
    </group>
  )
}

// ─── Scene root — cursor-driven parallax tilt ────────────────────────────────

function GrowingYardScene() {
  const { pointer } = useThree()
  const groupRef = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group | null>(null)
  const clockRef = useRef(0)
  const [blooms, setBlooms] = useState<Bloom[]>([])
  const bloomIdRef = useRef(0)
  const bloomedPositionsRef = useRef<Set<string>>(new Set())

  const dropletsRef = useRef<Droplet[]>(
    Array.from({ length: MAX_DROPLETS }, () => ({
      active: false,
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
    }))
  )

  function handleMature(x: number, z: number) {
    const key = `${x.toFixed(2)}_${z.toFixed(2)}`
    if (bloomedPositionsRef.current.has(key)) return
    if (Math.random() > 0.35) return // only some mature patches bloom
    bloomedPositionsRef.current.add(key)
    setBlooms((prev) => {
      if (prev.length > 60) return prev // cap flower count for perf
      return [
        ...prev,
        {
          id: bloomIdRef.current++,
          x,
          z,
          color: FLOWER_COLORS[Math.floor(Math.random() * FLOWER_COLORS.length)],
          bornAt: clockRef.current,
        },
      ]
    })
  }

  useFrame((_, delta) => {
    clockRef.current += delta
    if (groupRef.current) {
      const targetRotY = pointer.x * 0.12
      const targetRotX = pointer.y * -0.06
      groupRef.current.rotation.y += (targetRotY - groupRef.current.rotation.y) * 0.05
      groupRef.current.rotation.x += (targetRotX - groupRef.current.rotation.x) * 0.05
    }
  })

  return (
    <group ref={groupRef}>
      <ambientLight intensity={0.65} />
      <directionalLight position={[4, 6, 3]} intensity={1.15} color={CREAM} castShadow />
      <StudioEnvironment tint={GRASS} wallColor="#2a1f14" />
      <Terrain />
      <Sprinkler headRef={headRef} />
      <WaterParticles dropletsRef={dropletsRef} headRef={headRef} />
      <GrassField dropletsRef={dropletsRef} clockRef={clockRef} onMature={handleMature} />
      <Flowers blooms={blooms} clockRef={clockRef} />
      <Hedges />
    </group>
  )
}

function CinematicHeroPlaceholder({ data }: { data: PageData }) {
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden"
      style={{ background: `linear-gradient(160deg, ${SOIL}, ${GRASS}44 70%, ${GRASS}22)` }}
    >
      <HeroCopy data={data} />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-3xl mx-auto px-6 text-center" style={{ color: CREAM }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${GRASS}66`, background: `${GRASS}22`, color: CREAM }}
      >
        <Sprout size={13} color={GRASS} />
        {data.tagline}
        <Droplets size={13} color={IRRIGATION} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CREAM}b3` }} className="text-lg max-w-xl mx-auto mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GRASS }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CREAM}40`, color: CREAM }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CREAM, color: SOIL }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}cc`, borderColor: `${SOIL}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: SOIL }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GRASS }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL growing lawn: sprinkler waters, grass spreads and blooms */}
      <PerfShell placeholder={<CinematicHeroPlaceholder data={data} />} minHeight="100vh">
        <div className="relative w-full h-full">
          <Canvas camera={{ position: [0, 3.4, 8.5], fov: 45 }} dpr={[1, 1.75]} shadows>
            <GrowingYardScene />
          </Canvas>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="pointer-events-auto">
              <HeroCopy data={data} />
            </div>
          </div>
        </div>
      </PerfShell>

      {/* Trust strip — TR1 CounterStrip (same stats this type has always shown) */}
      <CounterStrip
        palette={palette}
        stats={[
          { label: 'Years Experience', target: 14, suffix: '+' },
          { label: 'Yards Transformed', target: 2400, suffix: '+' },
          { label: '5-Star Reviews', target: 510, suffix: '+' },
          { label: 'Satisfaction Guarantee', target: 100, suffix: '%' },
        ]}
      />

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        id="services"
        items={data.services}
        palette={palette}
        icons={SERVICE_ICONS}
        title="Grown With Care"
        subtitle={`Landscaping services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Customers Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        palette={palette}
        headline="Ready for a Yard You'll Love?"
        subline={`Serving ${data.city}, ${data.state} — free estimate, call now`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${SOIL}80`, borderTop: `1px solid ${SOIL}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
