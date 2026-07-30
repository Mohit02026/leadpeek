import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { Phone, Sparkles, Droplets, ShieldCheck, Car, Truck, Gem, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Manrope Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INK = '#0B0C10'
const GLOSS = '#17191E' // gloss-black paint base, only ever used on 3D car materials, not page chrome
const CHROME = '#D7DBE2'
const BLUE = '#2F6FFF'
const TEXT = '#ECEEF2'
const GRIME = '#6B6047' // dusty road-film tone, deliberately outside the shared palette

const palette: SectionPalette = {
  accent: BLUE,
  accent2: CHROME,
  text: TEXT,
  textMuted: `${TEXT}b3`,
  surface: `${CHROME}0d`,
  surfaceBorder: `${CHROME}1a`,
  pageBg: INK,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Mobile Detailing Available', icon: Truck },
  { label: 'Ceramic Coating Options', icon: Gem },
  { label: 'Satisfaction Guaranteed', icon: BadgeCheck },
]

const serviceIcons = [Sparkles, Droplets, ShieldCheck, Car, Truck]

// ─── "The Shine" — dusty car body glosses to a showroom finish on scroll ────
// Revision note: the original hand-built box/RoundedBox car body read as an
// "artifact" rather than a real car — hand-modeling a convincing vehicle from
// primitives doesn't work the way it does for simpler concepts (a scale, a
// gavel). Replaced the geometry with a real CC0-licensed low-poly car mesh
// (Kenney "Car Kit", public domain, commercial use allowed, no attribution
// required — `frontend/public/models/car-detailing/sedan.glb`), loaded via
// drei's `useGLTF` and reskinned entirely with our own materials: the
// asset's flat baked textures are discarded outright (never referenced) in
// favor of a solid gloss-black `MeshPhysicalMaterial` on the body — which
// also means the glass regions render as dark tinted glass rather than a
// separate material, a deliberate "blacked-out" look rather than a defect.
// As the user scrolls: (1) a grime shell — a slightly-inflated clone of the
// exact same body mesh/geometry, not a hand-modeled overlay — fades out,
// (2) water-bead droplets form across the roof/hood/trunk area (measured
// from the asset's own geometry bounds) and roll off toward the front or
// back depending which half they're on, then (3) a traveling electric-blue
// specular sweep locks in a glossy clearcoat via a roughness/clearcoat lerp.
// Still a material + overlay transformation, never a per-vertex geometry
// displacement (see Auto Body Shop's dent-healing) and there is no
// roller/brush prop of any kind (see Painter's roller-sweep concept).

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ─── Real car mesh — measured bounds + reskinned materials ───────────────────

const CAR_MODEL_URL = '/models/car-detailing/sedan.glb'
useGLTF.preload(CAR_MODEL_URL)

// Measured directly from the sedan.glb asset (glTF accessor min/max + node
// translations, inspected via the raw file — not guessed). In this asset Z is
// the front(+)/back(-) axis, X is left/right, Y is up. CAR_SCALE brings its
// compact game-asset proportions up to roughly the on-screen size the scene
// was originally framed for.
const CAR_SCALE = 1.8
const CAR_BOUNDS = {
  xMin: -0.75 * CAR_SCALE, xMax: 0.75 * CAR_SCALE,
  yMin: 0.15 * CAR_SCALE, yMax: 1.3 * CAR_SCALE,
  zMin: -1.3 * CAR_SCALE, zMax: 1.25 * CAR_SCALE,
}

// ─── Water-bead droplets — vary in size, position, timing and roll direction
// so the surface never reads as N identical copies in a uniform line ───────

interface DropletDef { x: number; z: number; y: number; r: number; delay: number; travel: number; dirX: number; dirZ: number }

// Scattered across the roof/hood/trunk area (derived from the asset's own
// measured bounds); front-half droplets roll further toward the front (+Z,
// the asset's own convention — confirmed from its wheel node translations,
// not assumed), rear-half toward the back, roof-center droplets pick a
// random direction — never a single uniform flow axis for the whole car.
function buildCarDroplets(count: number): DropletDef[] {
  const spanX = (CAR_BOUNDS.xMax - CAR_BOUNDS.xMin) * 0.6
  const spanZ = (CAR_BOUNDS.zMax - CAR_BOUNDS.zMin) * 0.72
  const drops: DropletDef[] = []
  for (let i = 0; i < count; i++) {
    const z = (Math.random() - 0.5) * spanZ
    const x = (Math.random() - 0.5) * spanX
    const r = 0.03 + Math.random() * 0.036
    const rollSign = z > 0.15 * CAR_SCALE ? 1 : z < -0.15 * CAR_SCALE ? -1 : (Math.random() < 0.5 ? -1 : 1)
    drops.push({
      x, z,
      y: CAR_BOUNDS.yMax + 0.01,
      r,
      delay: Math.random() * 0.55,
      travel: 0.18 + r * 2.6,
      dirX: (Math.random() - 0.5) * 0.35,
      dirZ: rollSign,
    })
  }
  return drops
}

/** A single bead: forms, holds, then rolls off toward the front or back while
 * fading and flattening away — a scroll-scrubbed procedural transform, not a
 * physics sim, but genuinely per-droplet in size/timing/path. */
function Droplet({ def, scrollProgress }: { def: DropletDef; scrollProgress: React.MutableRefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#EAF4FF', transparent: true, opacity: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, metalness: 0 }),
    []
  )

  useFrame(() => {
    const p = scrollProgress.current
    const windowP = THREE.MathUtils.clamp((p - 0.2) / 0.4, 0, 1)
    const phase = THREE.MathUtils.clamp((windowP - def.delay * 0.5) / 0.5, 0, 1)
    const appear = smoothstep(0, 0.22, phase)
    const roll = smoothstep(0.55, 1, phase)
    const scale = appear * (1 - 0.85 * roll)
    material.opacity = appear * (1 - roll) * 0.85
    if (mesh.current) {
      mesh.current.scale.set(Math.max(scale, 0.0001), Math.max(scale * 0.55, 0.0001), Math.max(scale, 0.0001))
      mesh.current.position.set(def.x + def.dirX * def.travel * roll, def.y - 0.01 * roll, def.z + def.dirZ * def.travel * roll)
    }
  })

  return (
    <mesh ref={mesh} material={material} position={[def.x, def.y, def.z]}>
      <sphereGeometry args={[def.r, 10, 8]} />
    </mesh>
  )
}

/** Loads the real sedan mesh and reskins it: the asset's own flat baked
 * textures are discarded entirely (never assigned as a `map`) in favor of a
 * solid gloss-black `MeshPhysicalMaterial` for the body — windows render as
 * dark tinted glass rather than a separate material, a deliberate
 * "blacked-out" look, not a limitation we're working around. The grime shell
 * is a slightly-inflated clone of the exact same body mesh/geometry (never a
 * hand-modeled overlay), so it hugs the real car's curves. Wheels get a
 * simple dark rubber material. */
function ReskinnedSedan({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const { scene } = useGLTF(CAR_MODEL_URL)
  const cloned = useMemo(() => scene.clone(true), [scene])
  const bodyMaterial = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: GLOSS, roughness: 0.74, clearcoat: 0.04, clearcoatRoughness: 0.6, metalness: 0.3 }),
    []
  )
  const grimeMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: GRIME, roughness: 1, transparent: true, opacity: 0.85, depthWrite: false }),
    []
  )
  const wheelMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0B0B0D', roughness: 0.8, metalness: 0.1 }),
    []
  )

  useEffect(() => {
    // Collect first (traverse is read-only here), then mutate — inserting
    // the grime-shell clone into the graph while `traverse` is still walking
    // it would visit the new node in the same pass.
    const meshes: THREE.Mesh[] = []
    cloned.traverse((child) => { if (child instanceof THREE.Mesh) meshes.push(child) })
    for (const m of meshes) {
      m.castShadow = true
      m.receiveShadow = true
      if (m.name === 'body') {
        m.material = bodyMaterial
        const grimeShell = m.clone()
        grimeShell.material = grimeMaterial
        grimeShell.scale.multiplyScalar(1.015)
        grimeShell.castShadow = false
        grimeShell.receiveShadow = false
        m.parent?.add(grimeShell)
      } else {
        m.material = wheelMaterial
      }
    }
  }, [cloned, bodyMaterial, grimeMaterial, wheelMaterial])

  useFrame(() => {
    const p = scrollProgress.current
    const glossT = smoothstep(0.55, 0.95, p)
    bodyMaterial.roughness = THREE.MathUtils.lerp(0.74, 0.06, glossT)
    bodyMaterial.clearcoat = THREE.MathUtils.lerp(0.04, 1, glossT)
    bodyMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.6, 0.03, glossT)
    grimeMaterial.opacity = (1 - smoothstep(0, 0.34, p)) * 0.85
  })

  return <primitive object={cloned} scale={CAR_SCALE} />
}

/** Electric-blue LED accent strips front and rear — the one deliberate accent
 * hit that never dulls with the rest of the paint. Repositioned to the
 * asset's front(+Z)/back(-Z) axis, not copied from the old hand-built car's
 * X-axis layout. */
function LightStrips() {
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: BLUE, emissive: new THREE.Color(BLUE), emissiveIntensity: 1.4, roughness: 0.3 }),
    []
  )
  const y = CAR_BOUNDS.yMin + 0.22
  return (
    <>
      {[1, -1].map((s) => (
        <mesh key={`f${s}`} position={[0.55 * s, y, CAR_BOUNDS.zMax + 0.02]} material={material}>
          <boxGeometry args={[0.32, 0.05, 0.04]} />
        </mesh>
      ))}
      {[1, -1].map((s) => (
        <mesh key={`r${s}`} position={[0.5 * s, y, CAR_BOUNDS.zMin - 0.02]} material={material}>
          <boxGeometry args={[0.3, 0.05, 0.04]} />
        </mesh>
      ))}
    </>
  )
}

function Ground() {
  return (
    <mesh position={[0, -0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[4.4, 48]} />
      <meshStandardMaterial color="#0B0C10" roughness={0.9} metalness={0} />
    </mesh>
  )
}

/** Whole car assembly, base-rotated to a 3/4 showroom angle plus gentle
 * pointer-driven parallax on top — independent of the scroll-driven shine. */
function CarGroup({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  const { pointer } = useThree()
  const droplets = useMemo(() => buildCarDroplets(24), [])

  useFrame((_, delta) => {
    if (!group.current) return
    const targetRotY = 0.55 + THREE.MathUtils.clamp(pointer.x * 0.1, -0.12, 0.12)
    const targetRotX = THREE.MathUtils.clamp(-pointer.y * 0.05, -0.08, 0.08)
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, targetRotY, 4, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, targetRotX, 4, delta)
  })

  return (
    <group ref={group}>
      <Suspense fallback={null}>
        <ReskinnedSedan scrollProgress={scrollProgress} />
      </Suspense>
      <LightStrips />
      {droplets.map((d, i) => <Droplet key={i} def={d} scrollProgress={scrollProgress} />)}
    </group>
  )
}

/** Traveling electric-blue specular sweep — locks in the glossy finish once
 * the body has reached its showroom-clean state. No roller/brush prop; this
 * is a light sweep + material lerp only. Now travels the car's length (Z),
 * matching the real asset's front/back axis instead of the old hand-built
 * car's side-to-side (X) sweep. */
function WaxSheenSweep({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }),
    []
  )
  const travelMin = CAR_BOUNDS.zMin - 0.6
  const travelMax = CAR_BOUNDS.zMax + 0.6

  useFrame(() => {
    const p = scrollProgress.current
    const travel = smoothstep(0.55, 1, p)
    const gate = smoothstep(0.5, 0.62, p)
    const envelope = Math.sin(Math.PI * THREE.MathUtils.clamp(travel, 0, 1))
    material.opacity = envelope * gate * 0.85
    if (mesh.current) {
      mesh.current.position.z = THREE.MathUtils.lerp(travelMin, travelMax, travel)
    }
  })

  return (
    <mesh ref={mesh} material={material} position={[0, (CAR_BOUNDS.yMin + CAR_BOUNDS.yMax) / 2, travelMin]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[0.3, CAR_BOUNDS.yMax - CAR_BOUNDS.yMin + 0.7]} />
    </mesh>
  )
}

/** Ambient chrome-tinted dust motes drifting near the car, more visible while
 * grimy and thinning out as the shine locks in — a time-based loop layered on
 * top of, not driving, the scroll-scrubbed body transformation. Bounds now
 * derived from the real asset's measured extents. */
function DustMotes({ scrollProgress, count = 70 }: { scrollProgress: React.MutableRefObject<number>; count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const yTop = CAR_BOUNDS.yMax + 0.7
  const { positions, speeds, drift } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const drift = new Float32Array(count)
    const xSpan = CAR_BOUNDS.xMax - CAR_BOUNDS.xMin + 1.4
    const zSpan = CAR_BOUNDS.zMax - CAR_BOUNDS.zMin + 1.4
    for (let i = 0; i < count; i++) {
      positions[i * 3] = CAR_BOUNDS.xMin - 0.7 + Math.random() * xSpan
      positions[i * 3 + 1] = Math.random() * yTop
      positions[i * 3 + 2] = CAR_BOUNDS.zMin - 0.7 + Math.random() * zSpan
      speeds[i] = 0.04 + Math.random() * 0.09
      drift[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, drift }
  }, [count, yTop])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: GRIME, size: 0.014, transparent: true, opacity: 0.4, sizeAttenuation: true }),
    []
  )

  useFrame((_, delta) => {
    if (!ref.current) return
    const grimeT = 1 - smoothstep(0, 0.34, scrollProgress.current)
    material.opacity = 0.4 * grimeT
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      arr[idx + 1] += speeds[i] * delta
      drift[i] += delta
      arr[idx] += Math.sin(drift[i]) * delta * 0.05
      if (arr[idx + 1] > yTop) arr[idx + 1] = 0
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

function DetailingScene({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3.5, 6, 4]} intensity={1.3} color={CHROME} castShadow />
      <StudioEnvironment tint={BLUE} wallColor="#0d0e13" />
      <CarGroup scrollProgress={scrollProgress} />
      <WaxSheenSweep scrollProgress={scrollProgress} />
      <DustMotes scrollProgress={scrollProgress} />
      <Ground />
    </>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BLUE}66`, background: `${BLUE}1a`, color: TEXT }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${TEXT}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BLUE }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}40`, color: TEXT }}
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${BLUE}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHROME}14, transparent 60%), ${INK}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#car-detailing-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: INK, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INK}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BLUE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL dusty-car-glosses-to-showroom scene, asymmetric-anchored composition */}
      <div id="car-detailing-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 1.1, 6.4], fov: 40 }} dpr={[1, 1.75]} shadows>
                <DetailingScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Trust — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Detailing Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="How We Get You Showroom-Ready" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Our Customers Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Detailing Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Book Your Shine."
        subline={`Mobile detailing and ceramic coating for ${data.city}, ${data.state} — satisfaction guaranteed.`}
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
