import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Gavel, Landmark, Award, ShieldCheck, Star, BookOpenCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#161311'
const BRASS = '#A8834A'
const BRASS_SOFT = '#C9A66B'
const BURGUNDY = '#7A2E2E' // used sparingly — pre-heal crack glow only, never in the shared palette
const IVORY = '#EDE8DE'

// Shared section palette — built from this file's own color consts, reused
// across every shared section/hero component call below.
const palette: SectionPalette = {
  accent: BRASS,
  accent2: BRASS_SOFT,
  text: IVORY,
  textMuted: `${IVORY}b3`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}

// TR2 BadgeRow — standalone trust section (distinct from the benefits BadgeRow
// above), rendered near the foot of the page per this type's assignment.
const trustBadges: TrustBadgeDef[] = [
  { label: 'State Bar Certified', icon: Landmark },
  { label: '15+ Years of Practice', icon: Award },
  { label: 'Free Case Consultation', icon: Gavel },
  { label: '500+ Cases Resolved', icon: ShieldCheck },
  { label: '5-Star Client Reviews', icon: Star },
]

const serviceIcons = [Gavel, ShieldCheck, Landmark, Award, BookOpenCheck]

// ─── "The Resolution" — gavel strikes cracked marble, cracks heal ───────────
// A 3D gavel (built from distinct handle/head/sound-block primitives — never
// lathed as one non-symmetric whole) strikes down onto a fractured marble
// surface. The fracture is a radiating network of irregular, branching crack
// ribbons, all sharing one epicenter at the strike point — as the user
// scrolls, that epicenter group scales toward zero, so every crack visually
// retracts/heals back into the point of impact while the marble's finish
// sheens from dull to polished. Deliberately structural/architectural healing
// (not body-based, unlike Chiropractor's spine) and deliberately not
// balance-scale imagery (Accountant's parallel concept).

const SLAB_TOP_Y = -0.15
const BLOCK_TOP_Y = SLAB_TOP_Y + 0.3
const HEAD_RADIUS = 0.32
const STRIKE_Y = BLOCK_TOP_Y + HEAD_RADIUS
const RAISED_Y = STRIKE_Y + 1.9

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

// ─── Procedural irregular crack network (radiates from the strike point) ───

interface CrackSeg {
  pts: [number, number][]
  widths: number[]
}

function buildCrackPath(angle: number, length: number, segments: number, baseWidth: number, originX = 0, originZ = 0): CrackSeg {
  const pts: [number, number][] = [[originX, originZ]]
  const widths: number[] = [baseWidth]
  let curAngle = angle
  let x = originX
  let z = originZ
  for (let s = 1; s <= segments; s++) {
    curAngle += (Math.random() - 0.5) * 0.55
    const stepLen = (length / segments) * (0.65 + Math.random() * 0.7)
    x += Math.cos(curAngle) * stepLen
    z += Math.sin(curAngle) * stepLen
    pts.push([x, z])
    const t = s / segments
    const taper = Math.pow(1 - t, 0.7)
    widths.push(baseWidth * (0.35 + taper * 0.9) * (0.6 + Math.random() * 0.7))
  }
  return { pts, widths }
}

function buildBranch(parent: CrackSeg, fromIdx: number, angleOffset: number, length: number, segments: number, baseWidth: number): CrackSeg {
  const [sx, sz] = parent.pts[fromIdx]
  const [px, pz] = parent.pts[Math.max(0, fromIdx - 1)]
  const baseAngle = Math.atan2(sz - pz, sx - px) + angleOffset
  return buildCrackPath(baseAngle, length, segments, baseWidth, sx, sz)
}

function buildCrackNetwork(): CrackSeg[] {
  const segs: CrackSeg[] = []
  const mainCount = 7
  for (let i = 0; i < mainCount; i++) {
    const angle = (i / mainCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.6
    const length = 1.3 + Math.random() * 1.3
    const segments = 7
    const baseWidth = 0.045 + Math.random() * 0.03
    const main = buildCrackPath(angle, length, segments, baseWidth)
    segs.push(main)
    const branchCount = Math.random() < 0.7 ? 1 : Math.random() < 0.4 ? 2 : 0
    for (let b = 0; b < branchCount; b++) {
      const fromIdx = Math.max(1, Math.floor(segments * (0.3 + Math.random() * 0.4)))
      const angleOffset = (Math.random() < 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.9)
      const branch = buildBranch(main, fromIdx, angleOffset, length * (0.28 + Math.random() * 0.3), 4, baseWidth * 0.6)
      segs.push(branch)
    }
  }
  return segs
}

function buildRibbonGeometry(seg: CrackSeg): THREE.BufferGeometry {
  const n = seg.pts.length
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < n; i++) {
    const prev = seg.pts[Math.max(0, i - 1)]
    const next = seg.pts[Math.min(n - 1, i + 1)]
    const dx = next[0] - prev[0]
    const dz = next[1] - prev[1]
    const len = Math.hypot(dx, dz) || 1
    const nx = -dz / len
    const nz = dx / len
    const hw = seg.widths[i]
    const [x, z] = seg.pts[i]
    positions.push(x + nx * hw, 0.001, z + nz * hw)
    positions.push(x - nx * hw, 0.001, z - nz * hw)
  }
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1
    indices.push(a, c, b, b, c, d)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function CrackNetwork({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  const geometries = useMemo(() => buildCrackNetwork().map(buildRibbonGeometry), [])
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: BURGUNDY, emissive: BURGUNDY, emissiveIntensity: 1.3,
      roughness: 0.5, transparent: true, opacity: 1, side: THREE.DoubleSide,
    }),
    []
  )

  useFrame(() => {
    const p = scrollProgress.current
    const heal = smoothstep(0.42, 0.95, p)
    if (group.current) group.current.scale.setScalar(Math.max(0.001, 1 - heal))
    material.emissiveIntensity = THREE.MathUtils.lerp(1.4, 0, heal)
    material.opacity = THREE.MathUtils.lerp(1, 0, heal)
  })

  return (
    <group ref={group} position={[0, SLAB_TOP_Y + 0.01, 0]}>
      {geometries.map((geo, i) => <mesh key={i} geometry={geo} material={material} />)}
    </group>
  )
}

function MarbleSlab({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#C9C2B4', roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4, metalness: 0.02 }),
    []
  )
  const dull = useMemo(() => new THREE.Color('#C9C2B4'), [])
  const polished = useMemo(() => new THREE.Color(IVORY), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const heal = smoothstep(0.42, 0.95, scrollProgress.current)
    material.roughness = THREE.MathUtils.lerp(0.6, 0.08, heal)
    material.clearcoat = THREE.MathUtils.lerp(0.15, 1, heal)
    material.clearcoatRoughness = THREE.MathUtils.lerp(0.4, 0.05, heal)
    material.color.copy(scratch.copy(dull).lerp(polished, heal))
  })

  return (
    <mesh ref={meshRef} position={[0, SLAB_TOP_Y - 0.25, 0]} material={material} receiveShadow castShadow>
      <boxGeometry args={[5.4, 0.5, 3.4]} />
    </mesh>
  )
}

/** Gavel — assembled from three distinct primitive groups (handle, head,
 * sound-block base) rather than a single revolve, since the gavel as a whole
 * is not rotationally symmetric even though its head and handle individually
 * are. Strikes down and settles as scrollProgress advances. */
function GavelStrike({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const gavelGroup = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame((_, delta) => {
    const p = scrollProgress.current
    const t = smoothstep(0, 0.42, p)
    if (gavelGroup.current) {
      gavelGroup.current.position.y = THREE.MathUtils.lerp(RAISED_Y, STRIKE_Y, t)
      gavelGroup.current.position.x = THREE.MathUtils.lerp(-0.55, 0, t)
      gavelGroup.current.rotation.z = THREE.MathUtils.lerp(-0.75, 0, t)
      // gentle idle bob/parallax, strongest before the strike, settles after
      const idle = Math.sin(performance.now() * 0.0012) * 0.02 * (1 - t * 0.85)
      gavelGroup.current.position.y += idle
      const targetTilt = THREE.MathUtils.clamp(pointer.x * 0.06, -0.08, 0.08) * (1 - t * 0.7)
      gavelGroup.current.rotation.x = THREE.MathUtils.damp(gavelGroup.current.rotation.x, targetTilt, 4, delta)
    }
  })

  return (
    <group ref={gavelGroup} position={[-0.55, RAISED_Y, 0]}>
      {/* head — horizontal barrel of 3 stacked cylinders (body + 2 brass ferrules) */}
      <group rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow>
          <cylinderGeometry args={[HEAD_RADIUS - 0.02, HEAD_RADIUS - 0.02, 0.9, 24]} />
          <meshPhysicalMaterial color="#3b2a1a" roughness={0.45} clearcoat={0.3} />
        </mesh>
        <mesh position={[0, 0.44, 0]} castShadow>
          <cylinderGeometry args={[HEAD_RADIUS, HEAD_RADIUS, 0.05, 24]} />
          <meshPhysicalMaterial color={BRASS} roughness={0.3} metalness={0.85} />
        </mesh>
        <mesh position={[0, -0.44, 0]} castShadow>
          <cylinderGeometry args={[HEAD_RADIUS, HEAD_RADIUS, 0.05, 24]} />
          <meshPhysicalMaterial color={BRASS} roughness={0.3} metalness={0.85} />
        </mesh>
      </group>
      {/* handle — tapered vertical cylinder above the head, with a brass
          ferrule at the junction and a pommel knob at the grip end */}
      <mesh position={[0, HEAD_RADIUS + 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.09, 0.1, 16]} />
        <meshPhysicalMaterial color={BRASS} roughness={0.3} metalness={0.85} />
      </mesh>
      <mesh position={[0, HEAD_RADIUS + 0.65, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.075, 1.1, 16]} />
        <meshPhysicalMaterial color="#4a3420" roughness={0.5} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, HEAD_RADIUS + 1.24, 0]} castShadow>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshPhysicalMaterial color="#4a3420" roughness={0.4} clearcoat={0.3} />
      </mesh>
    </group>
  )
}

/** Sound-block base — separate small dark-wood block with a brass cap that
 * sits on the marble slab; the gavel head strikes down onto this, not the
 * marble directly. */
function SoundBlock() {
  return (
    <group position={[0, SLAB_TOP_Y, 0]}>
      <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.55, 0.58, 0.3, 32]} />
        <meshPhysicalMaterial color="#2b1f16" roughness={0.55} clearcoat={0.2} />
      </mesh>
      <mesh position={[0, 0.31, 0]} castShadow>
        <cylinderGeometry args={[0.56, 0.56, 0.03, 32]} />
        <meshPhysicalMaterial color={BRASS} roughness={0.25} metalness={0.85} />
      </mesh>
    </group>
  )
}

/** A brief brass shockwave ring flashing outward at the moment of impact —
 * fully a function of scroll progress, so it scrubs cleanly in both
 * directions rather than firing as a one-shot timer. */
function ImpactRing({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: BRASS, transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide }),
    []
  )

  useFrame(() => {
    const p = scrollProgress.current
    const grow = smoothstep(0.4, 0.62, p)
    const fade = 1 - smoothstep(0.5, 0.75, p)
    material.opacity = grow * fade * 0.85
    const scale = 0.2 + grow * 3.2
    mesh.current?.scale.set(scale, scale, scale)
  })

  return (
    <mesh ref={mesh} material={material} position={[0, SLAB_TOP_Y + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.7, 0.86, 48]} />
    </mesh>
  )
}

/** Ambient drifting brass dust motes — a slow, time-based loop independent
 * of scroll, for baseline liveliness in the studio-lit scene. */
function DustMotes({ count = 90 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { positions, speeds, drift } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const drift = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -2.6 + Math.random() * 5.2
      positions[i * 3 + 1] = Math.random() * 3
      positions[i * 3 + 2] = -1.6 + Math.random() * 3.2
      speeds[i] = 0.05 + Math.random() * 0.1
      drift[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, drift }
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: BRASS, size: 0.018, transparent: true, opacity: 0.5, sizeAttenuation: true }),
    []
  )

  useFrame((_, delta) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      arr[idx + 1] += speeds[i] * delta
      drift[i] += delta
      arr[idx] += Math.sin(drift[i]) * delta * 0.05
      if (arr[idx + 1] > 3) arr[idx + 1] = 0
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

function ResolutionScene({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 6, 2]} intensity={1.15} color={IVORY} castShadow />
      <StudioEnvironment tint={BRASS} wallColor="#0f0d0b" />
      <MarbleSlab scrollProgress={scrollProgress} />
      <CrackNetwork scrollProgress={scrollProgress} />
      <SoundBlock />
      <GavelStrike scrollProgress={scrollProgress} />
      <ImpactRing scrollProgress={scrollProgress} />
      <DustMotes />
    </>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: IVORY }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BRASS}66`, background: `${BRASS}1a`, color: BRASS_SOFT }}
      >
        <Gavel size={13} />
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
          style={{ fontFamily: SANS, background: BRASS }}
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
          Practice Areas
        </a>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${BURGUNDY}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${BRASS}22, transparent 60%), ${CHARCOAL}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#lawyer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BRASS }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL gavel-strike / crack-healing scene, asymmetric-anchored composition */}
      <div id="lawyer-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 2.3, 6.2], fov: 42 }} dpr={[1, 1.75]} shadows>
                <ResolutionScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Areas of Practice"
        subtitle={`Legal representation for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why Clients Choose ${data.business_name}`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="How We Resolve Your Case" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* Trust — TR2 BadgeRow (standalone, distinct from the benefits BadgeRow above) */}
      <TrustBadgeRow badges={trustBadges} palette={palette} id="trust" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Every Case Deserves Resolution."
        subline={`Free consultation for ${data.city}, ${data.state} — no obligation, no pressure.`}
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
