import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { Phone, Hammer, Ruler, Home, Building2, ShieldCheck, PencilRuler, Wallet } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SLATE = '#16191C'
const TEAL = '#4FA893'
const CREAM = '#EDE3D3'
const WORN = '#57544C' // dull, desaturated pre-renovation tone — deliberately outside the shared palette, same convention as other templates' "before" colors

const palette: SectionPalette = {
  accent: TEAL,
  accent2: CREAM,
  text: CREAM,
  textMuted: `${CREAM}b3`,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}1a`,
  pageBg: SLATE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed & Insured', icon: ShieldCheck },
  { label: 'Design-Build Service', icon: PencilRuler },
  { label: 'Financing Available', icon: Wallet },
]

const serviceIcons = [Hammer, Ruler, Home, Building2, ShieldCheck]

// ─── "The Remodel" — a worn room corner is renovated by a traveling wipe-plane
// as the user scrolls ─────────────────────────────────────────────────────────
// A floor plane + two wall planes meet at a corner (the inside of a room,
// viewed from outside looking in — a cutaway). Every surface starts "worn":
// dull/desaturated color, high roughness, and a procedural crack network
// (canvas-generated texture) overlaid on top. A single thin, bright
// diagonal wipe-plane travels once across the whole scene as the user
// scrolls, from the open front corner toward the deep back corner. THE
// INSTANT the wipe's position (projected onto its own travel axis) passes a
// given surface's position on that same axis, that surface's material swaps
// — discretely, gated by the wipe's own position, not by overall scroll
// progress on its own — from worn to a clean, saturated brand-accent color
// with low roughness, and its crack overlay fades to nothing. Shortly after
// each wall renovates, a couple of small fixture accents (a floating shelf,
// recessed-light discs) fade/scale in on it.
//
// Deliberately distinct from both existing "dull-to-glossy" precedents:
// Auto Body Shop's DentedPanel does a real per-vertex geometry lerp (a dent
// heals back to its correct curvature) — there is NO geometry displacement
// anywhere here, every surface stays a flat plane; only material properties
// change. Car Detailing's grime shell is a continuous, whole-body opacity
// fade driven directly by overall scroll progress — here each surface swaps
// as a discrete step, gated by comparing the wipe-plane's own position
// against that surface's fixed position along the wipe's travel axis, never
// a single continuous fade applied uniformly to the whole scene.

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ─── Room geometry ────────────────────────────────────────────────────────
// Floor spans x [-W/2, W/2], z [-D, 0]. Back wall sits at z=-D. Side wall
// sits at x=-W/2. Together they form the inside corner at (x=-W/2, z=-D),
// with the open (missing-wall) edge toward the viewer at z=0 / x=W/2.

const ROOM_W = 6.2
const ROOM_D = 5.0
const ROOM_H = 3.2

// The wipe travels along the diagonal from the open front-right corner to
// the deep back-left corner — a fixed line in x/z space, independent of any
// single surface.
const CORNER_A = { x: ROOM_W / 2, z: 0 }
const CORNER_B = { x: -ROOM_W / 2, z: -ROOM_D }
const TRAVEL_DX = CORNER_B.x - CORNER_A.x
const TRAVEL_DZ = CORNER_B.z - CORNER_A.z
// Rotates a plane's default +Z normal to face along the travel direction so
// the wipe reads as a thin cross-section sweeping perpendicular to its path.
const WIPE_ROTATION_Y = Math.atan2(TRAVEL_DX, TRAVEL_DZ)

function wipePositionAt(t: number) {
  return { x: CORNER_A.x + TRAVEL_DX * t, z: CORNER_A.z + TRAVEL_DZ * t }
}

// A single linear scalar field over x/z, used both to place the wipe (via
// wipePositionAt, t -> x/z) and to give every surface a fixed "position along
// the wipe's travel axis" to compare against (via travelT, x/z -> t). 0 sits
// at the open front-right corner, 1 at the deep back-left corner.
function travelT(x: number, z: number) {
  const nx = (ROOM_W / 2 - x) / ROOM_W
  const nz = -z / ROOM_D
  return 0.5 * nx + 0.5 * nz
}

// Each surface's trigger is its own centroid's position on that same axis —
// the floor (centered mid-depth) crosses first, then both walls (centered at
// the deep end) cross together shortly after, as the wipe reaches the back
// corner.
const FLOOR_TRIGGER = travelT(0, -ROOM_D / 2)
const WALL_BACK_TRIGGER = travelT(0, -ROOM_D)
const WALL_SIDE_TRIGGER = travelT(-ROOM_W / 2, -ROOM_D / 2)

// Tiny smoothing window around each trigger — purely to avoid a literal
// single-frame material pop (which can read as a rendering glitch), not a
// scroll-driven fade. The swap still reads as instant/discrete at normal
// scroll speed.
const SWAP_EPS = 0.015
const FIXTURE_LAG = 0.08 // fixtures ease in just after their surface swaps, never before

// ─── Procedural crack network — a canvas-generated texture, never a
// per-vertex displacement or normal map ───────────────────────────────────

function generateCrackTexture(seed: number): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, size, size)
  ctx.strokeStyle = 'rgba(12,11,9,0.85)'
  ctx.lineCap = 'round'

  let s = seed
  const rand = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }

  function branch(x: number, y: number, angle: number, length: number, depth: number) {
    if (depth <= 0 || length < 6) return
    const segments = 3 + Math.floor(rand() * 3)
    let cx = x
    let cy = y
    let a = angle
    ctx.lineWidth = 0.5 + depth * 0.55
    for (let i = 0; i < segments; i++) {
      a += (rand() - 0.5) * 0.7
      const segLen = length / segments
      const nx = cx + Math.cos(a) * segLen
      const ny = cy + Math.sin(a) * segLen
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(nx, ny)
      ctx.stroke()
      if (rand() < 0.32 && depth > 1) {
        branch(cx, cy, a + (rand() - 0.5) * 1.4, length * 0.5, depth - 1)
      }
      cx = nx
      cy = ny
    }
  }

  const originCount = 2 + Math.floor(rand() * 2)
  for (let i = 0; i < originCount; i++) {
    branch(rand() * size, rand() * size, rand() * Math.PI * 2, size * (0.32 + rand() * 0.24), 3)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

type ScrollRef = React.MutableRefObject<number>

interface RoomSurfaceProps {
  scrollProgress: ScrollRef
  geometryArgs: [number, number]
  position: [number, number, number]
  rotation: [number, number, number]
  triggerT: number
  wornColor: string
  cleanColor: string
  wornRoughness: number
  cleanRoughness: number
  crackSeed: number
}

/** One flat, geometrically static surface. Only material.color / roughness
 * and the crack overlay's opacity change — never the geometry itself. */
function RoomSurface({
  scrollProgress, geometryArgs, position, rotation, triggerT,
  wornColor, cleanColor, wornRoughness, cleanRoughness, crackSeed,
}: RoomSurfaceProps) {
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: wornColor, roughness: wornRoughness, metalness: 0.04, side: THREE.DoubleSide }),
    [wornColor, wornRoughness]
  )
  const crackMaterial = useMemo(() => {
    const tex = generateCrackTexture(crackSeed)
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide })
  }, [crackSeed])
  const wornC = useMemo(() => new THREE.Color(wornColor), [wornColor])
  const cleanC = useMemo(() => new THREE.Color(cleanColor), [cleanColor])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const wipeT = smoothstep(0.05, 0.95, scrollProgress.current)
    const factor = smoothstep(triggerT - SWAP_EPS, triggerT + SWAP_EPS, wipeT)
    material.color.copy(scratch.copy(wornC).lerp(cleanC, factor))
    material.roughness = THREE.MathUtils.lerp(wornRoughness, cleanRoughness, factor)
    crackMaterial.opacity = 1 - factor
  })

  return (
    <group position={position} rotation={rotation}>
      <mesh material={material}>
        <planeGeometry args={geometryArgs} />
      </mesh>
      {/* crack overlay — a hair in front along the surface's own normal to avoid z-fighting; fades to nothing once renovated */}
      <mesh material={crackMaterial} position={[0, 0, 0.004]}>
        <planeGeometry args={geometryArgs} />
      </mesh>
    </group>
  )
}

interface FixtureProps {
  scrollProgress: ScrollRef
  triggerT: number
  position: [number, number, number]
  rotation: [number, number, number]
}

/** Recessed-light disc — a flat circle, no lathe/revolve geometry. */
function RecessedLightDisc({ scrollProgress, triggerT, position, rotation }: FixtureProps) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.3, transparent: true, opacity: 0, emissive: new THREE.Color(CREAM), emissiveIntensity: 0.35 }),
    []
  )
  useFrame(() => {
    const wipeT = smoothstep(0.05, 0.95, scrollProgress.current)
    const factor = smoothstep(triggerT, triggerT + FIXTURE_LAG, wipeT)
    material.opacity = factor
    if (mesh.current) mesh.current.scale.setScalar(Math.max(0.001, factor))
  })
  return (
    <mesh ref={mesh} material={material} position={position} rotation={rotation}>
      <circleGeometry args={[0.14, 24]} />
    </mesh>
  )
}

/** Floating shelf accent — a simple box primitive, no per-vertex work. */
function FloatingShelfAccent({ scrollProgress, triggerT, position, rotation }: FixtureProps) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: TEAL, roughness: 0.35, transparent: true, opacity: 0 }),
    []
  )
  useFrame(() => {
    const wipeT = smoothstep(0.05, 0.95, scrollProgress.current)
    const factor = smoothstep(triggerT, triggerT + FIXTURE_LAG, wipeT)
    material.opacity = factor
    if (mesh.current) mesh.current.scale.setScalar(Math.max(0.001, factor))
  })
  return (
    <mesh ref={mesh} material={material} position={position} rotation={rotation}>
      <boxGeometry args={[0.55, 0.06, 0.16]} />
    </mesh>
  )
}

/** The wipe-plane itself — a thin bright cross-section, always perpendicular
 * to its own travel direction, sweeping from the open corner to the deep one. */
function WipePlane({ scrollProgress }: { scrollProgress: ScrollRef }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: CREAM, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }),
    []
  )

  useFrame(() => {
    const wipeT = smoothstep(0.05, 0.95, scrollProgress.current)
    const { x, z } = wipePositionAt(wipeT)
    if (mesh.current) {
      mesh.current.position.set(x, ROOM_H / 2, z)
      mesh.current.visible = wipeT > 0.001 && wipeT < 0.999
    }
    material.opacity = 0.5 + 0.4 * Math.sin(wipeT * Math.PI)
  })

  return (
    <mesh ref={mesh} material={material} rotation={[0, WIPE_ROTATION_Y, 0]}>
      <planeGeometry args={[0.18, ROOM_H + 0.6]} />
    </mesh>
  )
}

/** Ambient drifting dust motes — a slow, time-based loop independent of
 * scroll, purely for baseline liveliness in the studio-lit cutaway. */
function DustMotes({ count = 60 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { positions, speeds, drift } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const drift = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -ROOM_W / 2 + Math.random() * ROOM_W
      positions[i * 3 + 1] = Math.random() * ROOM_H
      positions[i * 3 + 2] = -ROOM_D + Math.random() * ROOM_D
      speeds[i] = 0.04 + Math.random() * 0.08
      drift[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, drift }
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: CREAM, size: 0.014, transparent: true, opacity: 0.32, sizeAttenuation: true }),
    []
  )

  useFrame((_, delta) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      arr[idx + 1] += speeds[i] * delta
      drift[i] += delta
      arr[idx] += Math.sin(drift[i]) * delta * 0.04
      if (arr[idx + 1] > ROOM_H) arr[idx + 1] = 0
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

function RemodelScene({ scrollProgress }: { scrollProgress: ScrollRef }) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3.5, 6, 4]} intensity={1.2} color={CREAM} castShadow />
      <StudioEnvironment tint={TEAL} wallColor="#101315" />

      <RoomSurface
        scrollProgress={scrollProgress}
        geometryArgs={[ROOM_W, ROOM_D]}
        position={[0, 0, -ROOM_D / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        triggerT={FLOOR_TRIGGER}
        wornColor={WORN}
        cleanColor={CREAM}
        wornRoughness={0.92}
        cleanRoughness={0.28}
        crackSeed={11}
      />
      <RoomSurface
        scrollProgress={scrollProgress}
        geometryArgs={[ROOM_W, ROOM_H]}
        position={[0, ROOM_H / 2, -ROOM_D]}
        rotation={[0, 0, 0]}
        triggerT={WALL_BACK_TRIGGER}
        wornColor={WORN}
        cleanColor={TEAL}
        wornRoughness={0.88}
        cleanRoughness={0.32}
        crackSeed={23}
      />
      <RoomSurface
        scrollProgress={scrollProgress}
        geometryArgs={[ROOM_D, ROOM_H]}
        position={[-ROOM_W / 2, ROOM_H / 2, -ROOM_D / 2]}
        rotation={[0, Math.PI / 2, 0]}
        triggerT={WALL_SIDE_TRIGGER}
        wornColor={WORN}
        cleanColor={TEAL}
        wornRoughness={0.88}
        cleanRoughness={0.32}
        crackSeed={37}
      />

      <WipePlane scrollProgress={scrollProgress} />

      <FloatingShelfAccent scrollProgress={scrollProgress} triggerT={WALL_BACK_TRIGGER} position={[0.6, 1.55, -ROOM_D + 0.09]} rotation={[0, 0, 0]} />
      <RecessedLightDisc scrollProgress={scrollProgress} triggerT={WALL_BACK_TRIGGER} position={[-1.1, 2.35, -ROOM_D + 0.09]} rotation={[0, 0, 0]} />
      <RecessedLightDisc scrollProgress={scrollProgress} triggerT={WALL_SIDE_TRIGGER} position={[-ROOM_W / 2 + 0.09, 2.1, -1.6]} rotation={[0, Math.PI / 2, 0]} />

      <DustMotes />
    </>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${TEAL}66`, background: `${TEAL}1a`, color: CREAM }}
      >
        <Hammer size={13} />
        {data.tagline}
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${TEAL}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CREAM}14, transparent 60%), ${SLATE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#remodeler-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: SLATE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${SLATE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TEAL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL worn-room-corner-renovated-by-wipe-plane scene, asymmetric-anchored composition */}
      <div id="remodeler-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas
                camera={{ position: [4.6, 2.6, 4.4], fov: 40 }}
                dpr={[1, 1.75]}
                shadows
                onCreated={({ camera }) => camera.lookAt(0, ROOM_H * 0.45, -ROOM_D * 0.55)}
              >
                <RemodelScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Trust — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Remodeling Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="Our Remodeling Process" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Remodeling Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Let's Reimagine Your Space."
        subline={`Design-build remodeling for ${data.city}, ${data.state} — licensed, insured, and financing available.`}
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
