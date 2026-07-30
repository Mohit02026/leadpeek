import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Paintbrush, ShieldCheck, Star, CheckCircle2, Palette, SprayCan } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CREAM = '#F5F1EA'
const INK = '#1A1A1A'
const GREEN = '#2D6A4F'

const PRIMER = '#F5F1EA'
const ACCENT = '#2D6A4F'

const palette: SectionPalette = {
  accent: GREEN,
  text: INK,
  textMuted: `${INK}cc`,
  surface: `${INK}05`,
  surfaceBorder: `${INK}14`,
  pageBg: CREAM,
  displayFont: SERIF,
  bodyFont: SANS,
}


// TR2 BadgeRow — standalone trust section, labels reused from the counter
// strip that used to sit here.
const trustBadges: TrustBadgeDef[] = [
  { label: '16+ Years Experience', icon: Paintbrush },
  { label: '340+ 5-Star Reviews', icon: Star },
  { label: '1,200+ Projects Completed', icon: CheckCircle2 },
  { label: '100% Satisfaction Guarantee', icon: ShieldCheck },
]

const serviceIcons = [Paintbrush, SprayCan, ShieldCheck, CheckCircle2]

// ─── Wall segments — a row of thin adjacent planes, each tracking its own color ─

const SEGMENT_COUNT = 14
const WALL_WIDTH = 7.4
const WALL_HEIGHT = 4.2
const SEGMENT_WIDTH = WALL_WIDTH / SEGMENT_COUNT

interface SegmentState {
  color: THREE.Color
  paintedAt: number // seconds since scene start when last painted; -Infinity if never
}

function PaintedWall({
  segmentStatesRef,
  meshRefs,
  clockRef,
}: {
  segmentStatesRef: React.MutableRefObject<SegmentState[]>
  meshRefs: React.MutableRefObject<(THREE.Mesh | null)[]>
  clockRef: React.MutableRefObject<number>
}) {
  useFrame(() => {
    const now = clockRef.current
    const states = segmentStatesRef.current
    for (let i = 0; i < states.length; i++) {
      const mesh = meshRefs.current[i]
      if (!mesh) continue
      const mat = mesh.material as THREE.MeshPhysicalMaterial
      mat.color.copy(states[i].color)
      // freshly painted segments read glossier (wet look), drying back to matte over ~2s
      const age = now - states[i].paintedAt
      if (age >= 0 && age < 2) {
        const wetness = 1 - age / 2
        mat.roughness = 0.85 - wetness * 0.55
      } else if (mat.roughness !== 0.85) {
        mat.roughness = 0.85
      }
    }
  })

  return (
    <group>
      {Array.from({ length: SEGMENT_COUNT }).map((_, i) => {
        const x = -WALL_WIDTH / 2 + SEGMENT_WIDTH * i + SEGMENT_WIDTH / 2
        return (
          <mesh
            key={i}
            ref={(el) => { meshRefs.current[i] = el }}
            position={[x, 0.4, -1.2]}
            receiveShadow
          >
            <planeGeometry args={[SEGMENT_WIDTH * 1.01, WALL_HEIGHT]} />
            <meshPhysicalMaterial color={PRIMER} roughness={0.85} metalness={0.02} />
          </mesh>
        )
      })}
      {/* baseboard trim */}
      <mesh position={[0, -1.55, -1.1]} castShadow receiveShadow>
        <boxGeometry args={[WALL_WIDTH, 0.3, 0.12]} />
        <meshPhysicalMaterial color="#F7F7F4" roughness={0.3} metalness={0} clearcoat={0.4} />
      </mesh>
      {/* floor hint */}
      <mesh position={[0, -1.75, 0.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[WALL_WIDTH, 3]} />
        <meshPhysicalMaterial color="#C9BFA8" roughness={0.6} metalness={0.05} />
      </mesh>
    </group>
  )
}

// ─── Paint roller — cylinder nap + angled handle ─────────────────────────────

function PaintRoller({ groupRef }: { groupRef: React.MutableRefObject<THREE.Group | null> }) {
  return (
    <group ref={groupRef}>
      {/* roller nap */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.75, 20]} />
        <meshPhysicalMaterial color={ACCENT} roughness={0.9} metalness={0} />
      </mesh>
      {/* roller core caps */}
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0.375, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.06, 12]} />
        <meshPhysicalMaterial color="#8a8a8a" roughness={0.4} metalness={0.6} />
      </mesh>
      {/* handle frame (cage) angled back toward viewer */}
      <mesh position={[0, 0.35, 0.25]} rotation={[0.6, 0, 0]}>
        <boxGeometry args={[0.04, 0.7, 0.04]} />
        <meshPhysicalMaterial color="#4a4a4a" roughness={0.5} metalness={0.4} />
      </mesh>
      {/* handle grip */}
      <mesh position={[0, 0.75, 0.55]} rotation={[0.6, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.045, 0.5, 10]} />
        <meshPhysicalMaterial color="#2a2a2a" roughness={0.7} metalness={0.1} />
      </mesh>
    </group>
  )
}

// ─── Paint drip particles — brief gravity-fed points near the roller ─────────

const MAX_DRIPS = 24

interface Drip {
  active: boolean
  position: THREE.Vector3
  velocityY: number
  life: number
  maxLife: number
}

function DripParticles({
  dripsRef,
  pointsRef,
}: {
  dripsRef: React.MutableRefObject<Drip[]>
  pointsRef: React.MutableRefObject<THREE.Points | null>
}) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(MAX_DRIPS * 3)
    const opacities = new Float32Array(MAX_DRIPS)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1))
    return geo
  }, [])

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: new THREE.Color(ACCENT),
        size: 0.05,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    []
  )

  useFrame((_, delta) => {
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute
    const drips = dripsRef.current
    for (let i = 0; i < drips.length; i++) {
      const d = drips[i]
      if (!d.active) {
        posAttr.setXYZ(i, 0, -999, 0)
        continue
      }
      d.velocityY -= delta * 1.4 // gravity
      d.position.y += d.velocityY * delta
      d.life += delta
      if (d.life >= d.maxLife) {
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

// ─── Static props: paint can + roller tray ───────────────────────────────────

function PaintProps() {
  return (
    <group position={[0, -1.55, 0.9]}>
      {/* paint can */}
      <group position={[-2.4, 0.28, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.28, 0.26, 0.42, 24]} />
          <meshPhysicalMaterial color="#e8e6df" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.29, 0.29, 0.05, 24]} />
          <meshPhysicalMaterial color={ACCENT} roughness={0.3} metalness={0.2} />
        </mesh>
        {/* label */}
        <mesh position={[0, 0, 0.27]}>
          <planeGeometry args={[0.36, 0.24]} />
          <meshPhysicalMaterial color={ACCENT} roughness={0.6} />
        </mesh>
      </group>
      {/* roller tray — shallow angled box with pooled paint */}
      <group position={[2.1, 0.06, 0.3]} rotation={[0, -0.25, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.9, 0.1, 1.3]} />
          <meshPhysicalMaterial color="#d8d5cc" roughness={0.5} metalness={0.1} />
        </mesh>
        {/* pooled paint at the deep end */}
        <mesh position={[0, 0.04, 0.45]}>
          <boxGeometry args={[0.8, 0.04, 0.35]} />
          <meshPhysicalMaterial color={ACCENT} roughness={0.15} metalness={0} clearcoat={0.6} />
        </mesh>
      </group>
    </group>
  )
}

// ─── Main scripted scene: serpentine roller sweep with cursor bias ──────────

const ROW_Y_POSITIONS = [1.35, 0.35, -0.65] // paints top row, middle row, bottom row
const SWEEP_HALF_WIDTH = WALL_WIDTH / 2 - SEGMENT_WIDTH / 2
const ROW_DURATION = 4.2 // seconds per horizontal pass
const RELOAD_DIP_DURATION = 0.6

function RollerSweepScene() {
  const { pointer } = useThree()
  const rollerGroupRef = useRef<THREE.Group | null>(null)
  const meshRefs = useRef<(THREE.Mesh | null)[]>([])
  const pointsRef = useRef<THREE.Points | null>(null)
  const clockRef = useRef(0)

  const segmentStatesRef = useRef<SegmentState[]>(
    Array.from({ length: SEGMENT_COUNT }, () => ({
      color: new THREE.Color(PRIMER),
      paintedAt: -Infinity,
    }))
  )

  const dripsRef = useRef<Drip[]>(
    Array.from({ length: MAX_DRIPS }, () => ({
      active: false,
      position: new THREE.Vector3(),
      velocityY: 0,
      life: 0,
      maxLife: 1,
    }))
  )
  const dripSpawnTimerRef = useRef(0)

  // scripted motion state
  const rowIndexRef = useRef(0)
  const rowTimerRef = useRef(0)
  const dippingRef = useRef(false)
  const dipTimerRef = useRef(0)
  const currentXRef = useRef(-SWEEP_HALF_WIDTH)
  const currentYRef = useRef(ROW_Y_POSITIONS[0])
  const targetGreen = useMemo(() => new THREE.Color(ACCENT), [])

  function spawnDrip(x: number, y: number, z: number) {
    const drips = dripsRef.current
    const free = drips.find((d) => !d.active)
    if (!free) return
    free.active = true
    free.position.set(x, y, z)
    free.velocityY = -0.1
    free.life = 0
    free.maxLife = 0.6 + Math.random() * 0.4
  }

  useFrame((_, delta) => {
    clockRef.current += delta

    // ── scripted serpentine path: horizontal sine/triangle sweep per row, occasional reload dip ──
    if (dippingRef.current) {
      dipTimerRef.current += delta
      // dip the roller down briefly to simulate reloading paint
      const t = dipTimerRef.current / RELOAD_DIP_DURATION
      currentYRef.current = ROW_Y_POSITIONS[rowIndexRef.current] - Math.sin(Math.min(t, 1) * Math.PI) * 0.5
      if (t >= 1) {
        dippingRef.current = false
        dipTimerRef.current = 0
      }
    } else {
      rowTimerRef.current += delta
      const rowT = (rowTimerRef.current % ROW_DURATION) / ROW_DURATION
      // triangle wave back-and-forth across the row
      const tri = rowT < 0.5 ? rowT * 2 : 2 - rowT * 2
      const scriptedX = -SWEEP_HALF_WIDTH + tri * SWEEP_HALF_WIDTH * 2
      currentXRef.current = scriptedX + pointer.x * 0.3
      currentXRef.current = THREE.MathUtils.clamp(currentXRef.current, -SWEEP_HALF_WIDTH - 0.4, SWEEP_HALF_WIDTH + 0.4)
      currentYRef.current = ROW_Y_POSITIONS[rowIndexRef.current]

      if (rowTimerRef.current >= ROW_DURATION) {
        rowTimerRef.current = 0
        rowIndexRef.current = (rowIndexRef.current + 1) % ROW_Y_POSITIONS.length
        dippingRef.current = true
      }
    }

    // position the roller mesh
    if (rollerGroupRef.current) {
      rollerGroupRef.current.position.set(currentXRef.current, currentYRef.current, -0.75)
    }

    // ── paint segments the roller currently passes over ──
    const states = segmentStatesRef.current
    for (let i = 0; i < states.length; i++) {
      const segX = -WALL_WIDTH / 2 + SEGMENT_WIDTH * i + SEGMENT_WIDTH / 2
      const withinX = Math.abs(segX - currentXRef.current) < SEGMENT_WIDTH * 1.1
      const withinY = !dippingRef.current // only paint while actively sweeping, not mid-dip
      if (withinX && withinY) {
        states[i].color.lerp(targetGreen, Math.min(delta * 4, 1))
        states[i].paintedAt = clockRef.current
      }
    }

    // ── occasional drip spawn near roller ──
    dripSpawnTimerRef.current += delta
    if (dripSpawnTimerRef.current > 0.35 && !dippingRef.current) {
      dripSpawnTimerRef.current = 0
      if (Math.random() < 0.6) {
        spawnDrip(
          currentXRef.current + (Math.random() - 0.5) * 0.3,
          currentYRef.current - 0.3,
          -0.7
        )
      }
    }
  })

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 4, 3]} intensity={1.2} color={CREAM} />
      <StudioEnvironment tint={GREEN} wallColor="#e8e4da" />
      <PaintedWall segmentStatesRef={segmentStatesRef} meshRefs={meshRefs} clockRef={clockRef} />
      <PaintRoller groupRef={rollerGroupRef} />
      <DripParticles dripsRef={dripsRef} pointsRef={pointsRef} />
      <PaintProps />
    </>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `linear-gradient(135deg, ${CREAM}, #e8e0d0)` }}
    />
  )
}

// H2 SplitScreen reads best with left/center-neutral copy — no more
// text-center/mx-auto here, the wrapper's own column handles positioning.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="max-w-lg" style={{ color: INK }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${GREEN}55`, background: `${GREEN}14`, color: GREEN }}
      >
        <Palette size={13} />
        {data.tagline}
        <Paintbrush size={13} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${INK}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GREEN }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${INK}30`, color: INK }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-black/5 transition-colors"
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
    <div style={{ fontFamily: SANS, background: CREAM, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}cc`, borderColor: `${INK}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GREEN }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL roller sweep across a segmented wall, split-screen composition */}
      <SplitScreen
        palette={palette}
        visualSide="right"
        visual={
          <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
            <Canvas camera={{ position: [0, 0.4, 5], fov: 45 }} dpr={[1, 1.75]}>
              <RollerSweepScene />
            </Canvas>
          </PerfShell>
        }
        copy={<HeroCopy data={data} />}
      />

      {/* Trust — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="Color, Done Right"
        subtitle={`Painting services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Transform Your Space?"
        subline={`Serving ${data.city}, ${data.state} — free color consultation, call now`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${INK}66`, borderTop: `1px solid ${INK}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
