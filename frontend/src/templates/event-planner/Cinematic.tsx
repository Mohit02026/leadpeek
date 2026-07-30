import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, PartyPopper, Utensils, Music4, Camera as CameraIcon, Flower2, CalendarCheck, Handshake } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import Checklist from '../shared/sections/benefits/Checklist'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const AUBERGINE = '#211320'
const AUBERGINE_DEEP = '#170f18'
const GOLD = '#D4AF6A'
const BLUSH = '#E8B4C0'
const CREAM = '#F6EEE9'
const CREAM_MUTED = `${CREAM}b3`

const palette: SectionPalette = {
  accent: GOLD,
  accent2: BLUSH,
  text: CREAM,
  textMuted: CREAM_MUTED,
  surface: `${CREAM}0d`,
  surfaceBorder: `${CREAM}14`,
  pageBg: AUBERGINE,
  displayFont: SERIF,
  bodyFont: SANS,
}

const TRUST_STATS: TrustStatDef[] = [
  { label: 'Events Planned', target: 450, suffix: '+' },
  { label: 'Vendor Partners', target: 60, suffix: '+' },
  { label: 'Years Coordinating', target: 12, suffix: '+' },
  { label: '5-Star Reviews', target: 300, suffix: '+' },
]

const serviceIcons = [PartyPopper, Utensils, Music4, CameraIcon, Flower2]

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ─── "The Reveal" — an empty rectangular venue volume (bare floor plane +
// faint corner markers) that fills in with THREE heterogeneous prop types,
// each gated to its own scroll-phase window and each using a genuinely
// different transform: festoon string-lights ignite bulb-by-bulb along a
// sagging catenary (color/emissive ramp), fabric drape panels unfurl
// DOWNWARD from a fixed top edge (vertical scale-from-0 + wave settle), and
// abstract centerpiece forms rise-and-scale up from the floor with orbiting
// accent spheres. Distinct from every prior "many similar objects settling"
// batch (Spa's uniform stones, Videographer's uniform panels, Pet Boarding's
// uniform pods) — heterogeneity of shape AND mechanic is the whole point. ──

const LIGHTS_RANGE: [number, number] = [0, 0.4]
const DRAPES_RANGE: [number, number] = [0.3, 0.7]
const CENTERPIECES_RANGE: [number, number] = [0.6, 1.0]

const FLOOR_W = 6.4
const FLOOR_D = 4.2
const VENUE_H = 2.4
const HALF_W = FLOOR_W / 2
const HALF_D = FLOOR_D / 2

const CORNER_POSITIONS: [number, number, number][] = [
  [-HALF_W, 0, -HALF_D],
  [HALF_W, 0, -HALF_D],
  [HALF_W, 0, HALF_D],
  [-HALF_W, 0, HALF_D],
]

// ─── Venue shell — deliberately sparse: a floor plane, a faint perimeter
// outline, and faint corner marker poles. Static throughout; the props are
// what fill this empty volume in. ──────────────────────────────────────────

function FloorEdgeOutline() {
  const geometry = useMemo(() => {
    const points = CORNER_POSITIONS.map((p) => new THREE.Vector3(p[0], 0.015, p[2]))
    return new THREE.BufferGeometry().setFromPoints(points)
  }, [])
  return (
    <lineLoop geometry={geometry}>
      <lineBasicMaterial color={GOLD} transparent opacity={0.22} toneMapped={false} />
    </lineLoop>
  )
}

function CornerMarker({ position }: { position: [number, number, number] }) {
  return (
    <mesh position={[position[0], VENUE_H / 2, position[2]]}>
      <cylinderGeometry args={[0.008, 0.008, VENUE_H, 6]} />
      <meshBasicMaterial color={GOLD} transparent opacity={0.12} toneMapped={false} />
    </mesh>
  )
}

function VenueShell() {
  return (
    <>
      <mesh position={[0, -0.02, 0]} receiveShadow>
        <boxGeometry args={[FLOOR_W, 0.04, FLOOR_D]} />
        <meshStandardMaterial color={AUBERGINE_DEEP} roughness={0.85} metalness={0.05} />
      </mesh>
      <FloorEdgeOutline />
      {CORNER_POSITIONS.map((c, i) => (
        <CornerMarker key={i} position={c} />
      ))}
    </>
  )
}

// ─── Prop 1: festoon string-lights — glowing bulbs along a sagging curve
// between two anchors, igniting in sequence as this phase's window
// progresses. Y-UP scene: sag lowers y at the curve's midpoint (subtracting
// the sag term), the correct direction for "drooping" in this coordinate
// system. ───────────────────────────────────────────────────────────────────

interface StringDef {
  start: [number, number, number]
  end: [number, number, number]
  sag: number
  bulbCount: number
  phaseOffset: number
}

const STRING_DEFS: StringDef[] = [
  { start: [-HALF_W + 0.3, VENUE_H - 0.15, -HALF_D + 0.3], end: [HALF_W - 0.3, VENUE_H - 0.2, HALF_D - 0.3], sag: 0.55, bulbCount: 13, phaseOffset: 0 },
  { start: [-HALF_W + 0.3, VENUE_H - 0.2, HALF_D - 0.3], end: [HALF_W - 0.3, VENUE_H - 0.28, -HALF_D + 0.3], sag: 0.4, bulbCount: 11, phaseOffset: 0.08 },
  { start: [-HALF_W + 0.5, VENUE_H - 0.35, 0], end: [HALF_W - 0.5, VENUE_H - 0.4, 0], sag: 0.3, bulbCount: 9, phaseOffset: 0.16 },
]

function sagPoint(start: THREE.Vector3, end: THREE.Vector3, sag: number, t: number) {
  const p = start.clone().lerp(end, t)
  p.y -= sag * 4 * t * (1 - t)
  return p
}

function Bulb({
  position,
  t,
  phaseOffset,
  scrollProgress,
}: {
  position: [number, number, number]
  t: number
  phaseOffset: number
  scrollProgress: MutableRefObject<number>
}) {
  const bulbMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#4a3f42', emissive: GOLD, emissiveIntensity: 0, roughness: 0.3, metalness: 0.2, toneMapped: false }),
    []
  )
  const glowMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, toneMapped: false }),
    []
  )
  const glowRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    const [r0, r1] = LIGHTS_RANGE
    const span = r1 - r0
    // This bulb's own ignition threshold is purely a function of its position
    // along the string (t) plus a small per-string stagger — never a
    // hardcoded scroll value unrelated to the bulb's place in the sequence.
    const threshold = r0 + phaseOffset + t * (span - phaseOffset) * 0.94
    const ignite = smoothstep(threshold - 0.02, threshold + 0.02, scrollProgress.current)
    const flicker = 1 + Math.sin(state.clock.elapsedTime * 3.2 + t * 12) * 0.1 * ignite
    bulbMaterial.emissiveIntensity = ignite * 2.6 * flicker
    glowMaterial.opacity = ignite * 0.45
    if (glowRef.current) glowRef.current.scale.setScalar(THREE.MathUtils.lerp(1, 2.4, ignite))
  })

  return (
    <group position={position}>
      <mesh material={bulbMaterial}>
        <sphereGeometry args={[0.045, 12, 10]} />
      </mesh>
      <mesh ref={glowRef} material={glowMaterial}>
        <sphereGeometry args={[0.045, 10, 8]} />
      </mesh>
    </group>
  )
}

function FestoonString({ def, scrollProgress }: { def: StringDef; scrollProgress: MutableRefObject<number> }) {
  const start = useMemo(() => new THREE.Vector3(...def.start), [def])
  const end = useMemo(() => new THREE.Vector3(...def.end), [def])

  const cableGeo = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 40; i++) pts.push(sagPoint(start, end, def.sag, i / 40))
    const curve = new THREE.CatmullRomCurve3(pts)
    return new THREE.TubeGeometry(curve, 60, 0.008, 6, false)
  }, [start, end, def.sag])

  const bulbs = useMemo(
    () =>
      Array.from({ length: def.bulbCount }, (_, i) => {
        const t = def.bulbCount === 1 ? 0.5 : i / (def.bulbCount - 1)
        return { t, position: sagPoint(start, end, def.sag, t) }
      }),
    [start, end, def.sag, def.bulbCount]
  )

  return (
    <group>
      <mesh geometry={cableGeo}>
        <meshBasicMaterial color="#3a2a35" toneMapped={false} />
      </mesh>
      {bulbs.map((b, i) => (
        <Bulb
          key={i}
          position={[b.position.x, b.position.y, b.position.z]}
          t={b.t}
          phaseOffset={def.phaseOffset}
          scrollProgress={scrollProgress}
        />
      ))}
    </group>
  )
}

// ─── Prop 2: fabric drape panels — vertical planes anchored at a fixed top
// edge that unfurl DOWNWARD (vertical scale-from-0, top pivot held fixed)
// with a gentle fold/wave vertex displacement that settles as each panel
// finishes unfurling. Geometry is pre-translated so its top edge sits at
// local y=0 — scaling the parent group's Y axis from 0 keeps that top edge
// fixed in world space while the bottom extends down, which is the correct
// "unfurls from a fixed top" mechanic (never a lathe/revolve — a drape is
// not rotationally symmetric). ─────────────────────────────────────────────

interface DrapeDef {
  x: number
  z: number
  width: number
  height: number
  topY: number
  index: number
}

const DRAPE_DEFS: DrapeDef[] = [
  { x: -2.1, z: -HALF_D + 0.15, width: 0.9, height: 2.0, topY: VENUE_H - 0.1, index: 0 },
  { x: -0.7, z: -HALF_D + 0.15, width: 0.95, height: 2.15, topY: VENUE_H - 0.05, index: 1 },
  { x: 0.8, z: -HALF_D + 0.15, width: 0.85, height: 1.95, topY: VENUE_H - 0.15, index: 2 },
  { x: 2.15, z: -HALF_D + 0.15, width: 0.9, height: 2.05, topY: VENUE_H - 0.08, index: 3 },
]

function DrapePanel({
  def,
  totalCount,
  scrollProgress,
}: {
  def: DrapeDef
  totalCount: number
  scrollProgress: MutableRefObject<number>
}) {
  const segments = 14
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(def.width, def.height, 1, segments)
    // Shift so the panel's top edge sits at local y=0 — the fixed pivot the
    // group scales away from.
    geo.translate(0, -def.height / 2, 0)
    return geo
  }, [def.width, def.height])

  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: BLUSH, roughness: 0.75, metalness: 0.02, side: THREE.DoubleSide }),
    []
  )
  const groupRef = useRef<THREE.Group>(null)
  const basePositions = useMemo(() => (geometry.attributes.position.array as Float32Array).slice(), [geometry])

  const [r0, r1] = DRAPES_RANGE
  const span = r1 - r0
  const localStart = r0 + (def.index / totalCount) * span * 0.5
  const localEnd = Math.min(localStart + span * 0.6, r1)

  useFrame((state) => {
    const t = smoothstep(localStart, localEnd, scrollProgress.current)
    if (groupRef.current) groupRef.current.scale.y = Math.max(0.001, t)

    // Fold amplitude is large while still unfurling and settles down to a
    // subtle continuous sway once fully hung — never fully static, but calm.
    const posAttr = geometry.attributes.position
    const arr = posAttr.array as Float32Array
    const amp = THREE.MathUtils.lerp(0.16, 0.03, t)
    const time = state.clock.elapsedTime
    for (let i = 0; i < arr.length; i += 3) {
      const y = basePositions[i + 1]
      const wave = Math.sin(y * 2.6 + time * 0.6 + def.index) * amp * t
      arr[i + 2] = basePositions[i + 2] + wave
    }
    posAttr.needsUpdate = true
  })

  return (
    <group ref={groupRef} position={[def.x, def.topY, def.z]} scale={[1, 0.001, 1]}>
      <mesh geometry={geometry} material={material} castShadow />
    </group>
  )
}

// ─── Prop 3: centerpiece shapes — a tapered vase-like form (a legitimate use
// of LatheGeometry: this profile IS rotationally symmetric, unlike the drape
// panels or floor) plus two orbiting accent spheres, rising AND scaling up
// from the floor. Genuinely distinct mechanic from both other prop types:
// no color ignition, no vertical-only unfurl — a combined position+scale
// tween plus a continuous, phase-independent orbital spin. ─────────────────

interface CenterpieceDef {
  x: number
  z: number
  scale: number
  index: number
  orbitRadius: number
  orbitSpeed: number
}

const CENTERPIECE_DEFS: CenterpieceDef[] = [
  { x: -1.6, z: 0.6, scale: 1.0, index: 0, orbitRadius: 0.26, orbitSpeed: 0.6 },
  { x: 0.3, z: -0.5, scale: 0.85, index: 1, orbitRadius: 0.22, orbitSpeed: -0.5 },
  { x: 1.8, z: 0.9, scale: 1.1, index: 2, orbitRadius: 0.3, orbitSpeed: 0.45 },
]

function buildVaseProfile(): THREE.Vector2[] {
  return [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.12, 0.04),
    new THREE.Vector2(0.07, 0.09),
    new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.19, 0.34),
    new THREE.Vector2(0.14, 0.44),
    new THREE.Vector2(0.09, 0.5),
    new THREE.Vector2(0.09, 0.54),
  ]
}

function Centerpiece({
  def,
  totalCount,
  vaseGeo,
  scrollProgress,
}: {
  def: CenterpieceDef
  totalCount: number
  vaseGeo: THREE.BufferGeometry
  scrollProgress: MutableRefObject<number>
}) {
  const groupRef = useRef<THREE.Group>(null)
  const orbitARef = useRef<THREE.Mesh>(null)
  const orbitBRef = useRef<THREE.Mesh>(null)
  const vaseMaterial = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: GOLD, roughness: 0.25, metalness: 0.6, clearcoat: 0.4 }),
    []
  )
  const accentMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: BLUSH, roughness: 0.3, metalness: 0.1, emissive: BLUSH, emissiveIntensity: 0.2 }),
    []
  )

  const [r0, r1] = CENTERPIECES_RANGE
  const span = r1 - r0
  const localStart = r0 + (def.index / totalCount) * span * 0.5
  const localEnd = Math.min(localStart + span * 0.6, r1)

  useFrame((state) => {
    const t = smoothstep(localStart, localEnd, scrollProgress.current)
    if (groupRef.current) {
      groupRef.current.scale.setScalar(Math.max(0.001, t) * def.scale)
      // Rises from slightly below the floor plane into resting position —
      // combined with the scale-up above, this is the "rise-and-scale"
      // mechanic distinct from the lights' emissive ramp and the drapes'
      // pure vertical unfurl.
      groupRef.current.position.y = THREE.MathUtils.lerp(-0.15, 0, t)
    }

    const time = state.clock.elapsedTime
    const angleA = time * def.orbitSpeed
    const angleB = time * def.orbitSpeed * -1.3 + Math.PI
    if (orbitARef.current) {
      orbitARef.current.position.set(Math.cos(angleA) * def.orbitRadius, 0.32, Math.sin(angleA) * def.orbitRadius)
      orbitARef.current.visible = t > 0.05
    }
    if (orbitBRef.current) {
      orbitBRef.current.position.set(Math.cos(angleB) * def.orbitRadius * 0.8, 0.4, Math.sin(angleB) * def.orbitRadius * 0.8)
      orbitBRef.current.visible = t > 0.05
    }
  })

  return (
    <group position={[def.x, 0, def.z]}>
      <group ref={groupRef} scale={0.001}>
        <mesh geometry={vaseGeo} material={vaseMaterial} castShadow receiveShadow />
        <mesh ref={orbitARef} material={accentMaterial}>
          <sphereGeometry args={[0.045, 12, 10]} />
        </mesh>
        <mesh ref={orbitBRef} material={accentMaterial}>
          <sphereGeometry args={[0.035, 10, 8]} />
        </mesh>
      </group>
    </group>
  )
}

function VenueRevealScene({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const vaseGeo = useMemo(() => new THREE.LatheGeometry(buildVaseProfile(), 24), [])

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 3]} intensity={1.1} color={CREAM} castShadow />
      <directionalLight position={[-4, 3, -2]} intensity={0.4} color={BLUSH} />
      <StudioEnvironment tint={GOLD} wallColor={AUBERGINE_DEEP} />

      <VenueShell />

      {STRING_DEFS.map((def, i) => (
        <FestoonString key={i} def={def} scrollProgress={scrollProgress} />
      ))}

      {DRAPE_DEFS.map((def, i) => (
        <DrapePanel key={i} def={def} totalCount={DRAPE_DEFS.length} scrollProgress={scrollProgress} />
      ))}

      {CENTERPIECE_DEFS.map((def, i) => (
        <Centerpiece key={i} def={def} totalCount={CENTERPIECE_DEFS.length} vaseGeo={vaseGeo} scrollProgress={scrollProgress} />
      ))}
    </>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CREAM }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${GOLD}55`, background: `${GOLD}1a`, color: GOLD }}
      >
        <PartyPopper size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CREAM_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GOLD }}
          className="inline-flex items-center justify-center gap-2 text-[#211320] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: `${CREAM}a6` }}>
        <span className="inline-flex items-center gap-1.5"><CalendarCheck size={13} color={GOLD} /> Full-Service Coordination</span>
        <span className="inline-flex items-center gap-1.5"><Handshake size={13} color={GOLD} /> Established Vendor Network</span>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 30% 75%, ${GOLD}14, transparent 55%), radial-gradient(ellipse at 70% 25%, ${BLUSH}12, transparent 60%), ${AUBERGINE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#event-planner-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: AUBERGINE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${AUBERGINE}cc`, borderColor: `${CREAM}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: CREAM }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GOLD, color: AUBERGINE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL empty-venue reveal, asymmetric-anchored composition */}
      <div id="event-planner-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [3.4, 2.3, 6.6], fov: 42 }} dpr={[1, 1.75]} shadows>
                <VenueRevealScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Services We Coordinate"
        subtitle={`Full-service event planning for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why Host With ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Planning Your Event" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={TRUST_STATS} palette={palette} />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Let's Plan Something Unforgettable"
        subline={`Full-service coordination for ${data.city}, ${data.state} — day-of support available.`}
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
