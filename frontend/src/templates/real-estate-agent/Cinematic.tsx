import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Home, Search, KeyRound, FileCheck, Handshake, BadgeCheck, MapPin, Calculator } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import Accordion from '../shared/sections/faq/Accordion'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

// Fonts reused verbatim from lawyer/Cinematic.tsx for cross-project consistency.
const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const AMBER = '#B45309'
const GOLD = '#FCD34D'
const IVORY = '#F3EFE6'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: GOLD,
  text: IVORY,
  textMuted: `${IVORY}b3`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

// TR3 Integrated — no separate trust-stat section; folded directly into HeroCopy.
const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Realtor', icon: BadgeCheck },
  { label: 'Local Market Expert', icon: MapPin },
  { label: 'Free Home Valuation', icon: Calculator },
]

const serviceIcons = [Home, Search, KeyRound, FileCheck, Handshake]

// ─── "The Blueprint" — a house materializes from wireframe to fully-real ────
// A house built from distinct, non-lathed primitives (wall boxes, an
// extruded-triangle gable roof, a porch block + lean-to roof, a chimney box,
// plane windows/door) starts life as pure glowing edge-line geometry — a
// blueprint hologram — and as the user scrolls, each part crossfades from its
// line-only representation into a fully-shaded solid: walls take on real
// stucco color, the roof gains a dark shingle tone, windows light up with a
// warm interior glow, and simple landscaping (two tree species + hedges, each
// sized/placed irregularly — never a uniform row) grows in around the lot.
// Deliberately an architectural materialization metaphor, distinct from
// Optometrist's depth-of-field blur-to-sharp and Dentist's clip-plane
// whitening sweep.

const HOUSE_W = 2.6
const HOUSE_H = 1.4
const HOUSE_D = 2.0
const HOUSE_X = 0.3

const PORCH_W = 1.0
const PORCH_H = 1.0
const PORCH_D = 1.6
const PORCH_X = -1.55
const PORCH_Z = 0.1

const ROOF_OVERHANG = 0.3
const ROOF_BASE_W = HOUSE_W + ROOF_OVERHANG * 2
const ROOF_APEX_H = 0.85
const ROOF_DEPTH = HOUSE_D + ROOF_OVERHANG * 2

const PORCH_ROOF_W = PORCH_W + 0.3
const PORCH_ROOF_D = PORCH_D + 0.3

const CHIMNEY_X = HOUSE_X + 0.85
const CHIMNEY_Z = -0.35
const CHIMNEY_H = 0.9

interface WindowDef {
  position: [number, number, number]
  rotation?: [number, number, number]
  width: number
  height: number
}

// Sizes/offsets deliberately irregular — never an identical row of copies.
const windowDefs: WindowDef[] = [
  { position: [HOUSE_X - 0.75, 0.85, HOUSE_D / 2 + 0.011], width: 0.4, height: 0.5 },
  { position: [HOUSE_X + 0.08, 0.9, HOUSE_D / 2 + 0.011], width: 0.36, height: 0.46 },
  { position: [HOUSE_X + 0.88, 0.82, HOUSE_D / 2 + 0.011], width: 0.42, height: 0.48 },
  { position: [HOUSE_X + HOUSE_W / 2 + 0.011, 0.85, -0.3], rotation: [0, Math.PI / 2, 0], width: 0.4, height: 0.46 },
  { position: [PORCH_X + 0.15, 0.55, PORCH_Z + PORCH_D / 2 + 0.011], width: 0.34, height: 0.42 },
]

/** Shared scroll-progress ref, driven by GSAP ScrollTrigger, read inside useFrame. */
function useScrollProgress(triggerSelector: string) {
  const progress = useRef(0)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (reducedMotion) return
    const el = document.querySelector(triggerSelector)
    if (!el) return
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom top',
      scrub: 0.5,
      onUpdate: (self) => { progress.current = self.progress },
    })
    return () => trigger.kill()
  }, [triggerSelector, reducedMotion])

  return progress
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Gable roof — a triangular cross-section extruded along depth, not a lathe
 * (a house roof is not rotationally symmetric). */
function buildGableRoofGeometry(baseWidth: number, apexHeight: number, depth: number): THREE.BufferGeometry {
  const half = baseWidth / 2
  const shape = new THREE.Shape()
  shape.moveTo(-half, 0)
  shape.lineTo(half, 0)
  shape.lineTo(0, apexHeight)
  shape.lineTo(-half, 0)
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 })
  geo.translate(0, 0, -depth / 2)
  geo.computeVertexNormals()
  return geo
}

/** A structural part rendered as a crossfading pair: glowing blueprint edge
 * lines (from the SAME geometry via EdgesGeometry, per the shared-technique
 * allowance) fade out as the fully-shaded solid mesh fades in. */
function BlueprintPart({
  geometry,
  position,
  rotation,
  scrollProgress,
  range,
  solidColor,
  roughness = 0.7,
  metalness = 0.05,
}: {
  geometry: THREE.BufferGeometry
  position: [number, number, number]
  rotation?: [number, number, number]
  scrollProgress: React.MutableRefObject<number>
  range: [number, number]
  solidColor: string
  roughness?: number
  metalness?: number
}) {
  const edgesGeo = useMemo(() => new THREE.EdgesGeometry(geometry, 20), [geometry])
  const solidMaterial = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: solidColor, roughness, metalness, transparent: true, opacity: 0 }),
    [solidColor, roughness, metalness]
  )
  const lineMaterial = useMemo(
    () => new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 1, toneMapped: false }),
    []
  )

  useFrame(() => {
    const t = smoothstep(range[0], range[1], scrollProgress.current)
    solidMaterial.opacity = t
    lineMaterial.opacity = 1 - t
  })

  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={geometry} material={solidMaterial} castShadow receiveShadow />
      <lineSegments geometry={edgesGeo} material={lineMaterial} />
    </group>
  )
}

/** Windows solidify with the walls, then separately light up with a warm
 * interior glow later in the scroll — the frame stays visible throughout as
 * mullion trim. */
function WindowPane({
  position,
  rotation,
  width,
  height,
  scrollProgress,
}: {
  position: [number, number, number]
  rotation?: [number, number, number]
  width: number
  height: number
  scrollProgress: React.MutableRefObject<number>
}) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(width, height), [width, height])
  const frameGeo = useMemo(() => new THREE.EdgesGeometry(geometry), [geometry])
  const paneMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#1a2436', emissive: GOLD, emissiveIntensity: 0, roughness: 0.25, metalness: 0.1,
      transparent: true, opacity: 0, side: THREE.DoubleSide,
    }),
    []
  )
  const frameMaterial = useMemo(
    () => new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 1, toneMapped: false }),
    []
  )

  useFrame(() => {
    const p = scrollProgress.current
    const solid = smoothstep(0.08, 0.4, p)
    const glow = smoothstep(0.55, 0.8, p)
    paneMaterial.opacity = 0.12 + solid * 0.68
    paneMaterial.emissiveIntensity = glow * 1.6
    frameMaterial.opacity = 1 - solid * 0.45
  })

  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={geometry} material={paneMaterial} />
      <lineSegments geometry={frameGeo} material={frameMaterial} />
    </group>
  )
}

/** Generic scale-in wrapper for landscaping elements — each instance gets its
 * own range so growth is staggered, not synchronized. */
function GrowIn({
  position,
  finalScale,
  scrollProgress,
  range,
  children,
}: {
  position: [number, number, number]
  finalScale: number
  scrollProgress: React.MutableRefObject<number>
  range: [number, number]
  children: React.ReactNode
}) {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    const t = smoothstep(range[0], range[1], scrollProgress.current)
    group.current?.scale.setScalar(Math.max(0.001, t) * finalScale)
  })
  return (
    <group ref={group} position={position} scale={0.001}>
      {children}
    </group>
  )
}

function PineTree() {
  return (
    <>
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 0.36, 8]} />
        <meshStandardMaterial color="#4a3420" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.5, 0]} castShadow>
        <coneGeometry args={[0.28, 0.5, 8]} />
        <meshStandardMaterial color="#2f5233" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.74, 0]} castShadow>
        <coneGeometry args={[0.2, 0.4, 8]} />
        <meshStandardMaterial color="#356439" roughness={0.75} />
      </mesh>
    </>
  )
}

function RoundTree() {
  return (
    <>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.08, 0.44, 8]} />
        <meshStandardMaterial color="#4a3420" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <icosahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial color="#3c6b3f" roughness={0.8} />
      </mesh>
    </>
  )
}

function Hedge() {
  return (
    <mesh scale={[1, 0.6, 1]} position={[0, 0.18, 0]} castShadow>
      <sphereGeometry args={[0.3, 12, 12]} />
      <meshStandardMaterial color="#3c6b3f" roughness={0.85} />
    </mesh>
  )
}

/** Blueprint reference grid fades out as the ground materializes into a solid
 * grass lawn — the same crossfade logic used for the house itself. */
function BlueprintGround({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const grid = useMemo(() => {
    const g = new THREE.GridHelper(9, 18, GOLD, GOLD)
    const mat = g.material as THREE.LineBasicMaterial
    mat.transparent = true
    mat.opacity = 0.35
    return g
  }, [])
  const groundMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#3f6b40', roughness: 0.9, transparent: true, opacity: 0 }),
    []
  )
  const groundRef = useRef<THREE.Mesh>(null)

  useFrame(() => {
    const p = scrollProgress.current
    const gridFade = 1 - smoothstep(0.05, 0.5, p)
    const mat = grid.material as THREE.LineBasicMaterial
    mat.opacity = 0.35 * gridFade
    const growth = smoothstep(0.55, 0.9, p)
    groundMaterial.opacity = growth * 0.95
    groundRef.current?.scale.setScalar(0.4 + growth * 0.6)
  })

  return (
    <>
      <primitive object={grid} position={[0, 0.002, 0]} />
      <mesh ref={groundRef} rotation={[-Math.PI / 2, 0, 0]} material={groundMaterial} receiveShadow>
        <circleGeometry args={[4.2, 48]} />
      </mesh>
    </>
  )
}

/** Ambient drifting gold dust motes — a slow time-based loop independent of
 * scroll, for baseline liveliness in the studio-lit scene. */
function DustMotes({ count = 70 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { positions, speeds, drift } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const drift = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -3 + Math.random() * 6
      positions[i * 3 + 1] = Math.random() * 2.6
      positions[i * 3 + 2] = -2 + Math.random() * 4
      speeds[i] = 0.04 + Math.random() * 0.08
      drift[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, drift }
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: GOLD, size: 0.016, transparent: true, opacity: 0.45, sizeAttenuation: true }),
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
      if (arr[idx + 1] > 2.6) arr[idx + 1] = 0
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

function BlueprintScene({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const houseGeo = useMemo(() => new THREE.BoxGeometry(HOUSE_W, HOUSE_H, HOUSE_D), [])
  const porchGeo = useMemo(() => new THREE.BoxGeometry(PORCH_W, PORCH_H, PORCH_D), [])
  const roofGeo = useMemo(() => buildGableRoofGeometry(ROOF_BASE_W, ROOF_APEX_H, ROOF_DEPTH), [])
  const porchRoofGeo = useMemo(() => new THREE.BoxGeometry(PORCH_ROOF_W, 0.1, PORCH_ROOF_D), [])
  const chimneyGeo = useMemo(() => new THREE.BoxGeometry(0.2, CHIMNEY_H, 0.2), [])
  const doorGeo = useMemo(() => new THREE.PlaneGeometry(0.46, 0.85), [])

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 6, 3]} intensity={1.2} color={IVORY} castShadow />
      <StudioEnvironment tint={AMBER} wallColor="#0b0f1a" />

      <BlueprintGround scrollProgress={scrollProgress} />

      {/* walls + door solidify first */}
      <BlueprintPart geometry={houseGeo} position={[HOUSE_X, HOUSE_H / 2, 0]} scrollProgress={scrollProgress} range={[0.05, 0.35]} solidColor="#C99464" />
      <BlueprintPart geometry={porchGeo} position={[PORCH_X, PORCH_H / 2, PORCH_Z]} scrollProgress={scrollProgress} range={[0.05, 0.35]} solidColor="#C2895D" />
      <BlueprintPart geometry={doorGeo} position={[PORCH_X - 0.25, 0.42, PORCH_Z + PORCH_D / 2 + 0.011]} scrollProgress={scrollProgress} range={[0.08, 0.38]} solidColor="#3b2a1a" roughness={0.6} />

      {/* roof takes on texture/tone next */}
      <BlueprintPart geometry={roofGeo} position={[HOUSE_X, HOUSE_H, 0]} scrollProgress={scrollProgress} range={[0.3, 0.55]} solidColor="#2b241f" roughness={0.55} />
      <BlueprintPart geometry={porchRoofGeo} position={[PORCH_X, PORCH_H + 0.06, PORCH_Z]} rotation={[-0.12, 0, 0]} scrollProgress={scrollProgress} range={[0.32, 0.57]} solidColor="#2b241f" roughness={0.55} />
      <BlueprintPart geometry={chimneyGeo} position={[CHIMNEY_X, HOUSE_H + CHIMNEY_H / 2 - 0.1, CHIMNEY_Z]} scrollProgress={scrollProgress} range={[0.45, 0.62]} solidColor="#7c3f2e" roughness={0.65} />

      {/* windows solidify with walls, then glow warm later */}
      {windowDefs.map((w, i) => (
        <WindowPane key={i} position={w.position} rotation={w.rotation} width={w.width} height={w.height} scrollProgress={scrollProgress} />
      ))}

      {/* landscaping — irregular species/sizes/positions, staggered growth */}
      <GrowIn position={[-2.6, 0, 1.3]} finalScale={1.0} scrollProgress={scrollProgress} range={[0.66, 0.88]}><PineTree /></GrowIn>
      <GrowIn position={[2.25, 0, 1.55]} finalScale={0.85} scrollProgress={scrollProgress} range={[0.7, 0.92]}><RoundTree /></GrowIn>
      <GrowIn position={[1.85, 0, -1.7]} finalScale={1.15} scrollProgress={scrollProgress} range={[0.64, 0.86]}><PineTree /></GrowIn>
      <GrowIn position={[-0.5, 0, 1.55]} finalScale={0.65} scrollProgress={scrollProgress} range={[0.72, 0.94]}><Hedge /></GrowIn>
      <GrowIn position={[0.95, 0, 1.6]} finalScale={0.5} scrollProgress={scrollProgress} range={[0.75, 0.97]}><Hedge /></GrowIn>
      <GrowIn position={[-1.95, 0, 0.95]} finalScale={0.42} scrollProgress={scrollProgress} range={[0.68, 0.9]}><Hedge /></GrowIn>

      <DustMotes />
    </>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: IVORY }}>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${AMBER}66`, background: `${AMBER}1a`, color: GOLD }}
      >
        <Home size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${IVORY}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${IVORY}40`, color: IVORY }}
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${AMBER}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${GOLD}1c, transparent 60%), ${NAVY}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#real-estate-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL wireframe-to-solid house materialization, asymmetric-anchored composition */}
      <div id="real-estate-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 2.5, 7.4], fov: 44 }} dpr={[1, 1.75]} shadows>
                <BlueprintScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="How We Help You Move"
        subtitle={`Real estate services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why Work With ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Your Path to Home" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Make Your Move?"
        subline={`Free, no-obligation home valuation for ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${IVORY}66`, borderTop: `1px solid ${IVORY}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
