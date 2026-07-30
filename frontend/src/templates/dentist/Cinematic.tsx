import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Sparkles, ShieldCheck, CheckCircle2, Smile } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import Integrated from '../shared/sections/trust/Integrated'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0B1220'
const PORCELAIN = '#F7F5F2'
const BLUE = '#0EA5E9'
const CYAN = '#7DD3FC'
const STAIN = '#C9A66B'
const PEDESTAL = '#050810'

const palette: SectionPalette = {
  accent: BLUE,
  accent2: CYAN,
  text: PORCELAIN,
  textMuted: `${PORCELAIN}b3`,
  surface: `${PORCELAIN}08`,
  surfaceBorder: `${PORCELAIN}14`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const TRUST_BADGES = [
  { label: 'Gentle, painless care', icon: Smile },
  { label: 'Licensed & certified', icon: ShieldCheck },
  { label: 'Most insurance accepted', icon: CheckCircle2 },
]

// ─── Molar geometry — tapered root + faceted (square-prism) crown + 4 cusp
// bumps on the chewing surface. A lathe/revolve profile was tried first and
// rejected: teeth are NOT rotationally symmetric — they have flat facets and
// cusps — so any lathe-revolved profile reads as a smooth round bead or vase,
// never as a recognizable tooth. This compound shape fixes that directly:
// the crown's square cross-section (a real molar's chewing surface is
// roughly square with 4 cusps at the corners) is what actually reads as
// "tooth" rather than "gem/bead."

const ROOT_TIP_Y = -1.5
const NECK_Y = -0.55
const CROWN_TOP_Y = 0.58

const TOP_Y = CROWN_TOP_Y + 0.14
const BOTTOM_Y = ROOT_TIP_Y

// Approximate enclosing radius by height — used only for the cosmetic
// sweep-ring/sparkle-orbit radius (not collision geometry), so a rough
// piecewise envelope tracing the widest point at each height is enough to
// keep the ring hugging the silhouette as it descends.
const RADIUS_ENVELOPE: Array<[number, number]> = [
  [ROOT_TIP_Y, 0.03],
  [-1.3, 0.14],
  [-1.0, 0.19],
  [NECK_Y, 0.15],
  [-0.3, 0.32],
  [0.05, 0.45],
  [0.35, 0.5],
  [CROWN_TOP_Y, 0.36],
]

function radiusAtY(y: number): number {
  for (let i = 0; i < RADIUS_ENVELOPE.length - 1; i++) {
    const [yA, rA] = RADIUS_ENVELOPE[i]
    const [yB, rB] = RADIUS_ENVELOPE[i + 1]
    if (y >= yA && y <= yB) {
      const t = (y - yA) / (yB - yA || 1)
      return rA + (rB - rA) * t
    }
  }
  return 0.1
}

function useToothGeometry() {
  return useMemo(() => {
    // Root — tapered, narrow at the tip widening toward the neck. Roots are
    // genuinely close to round in real anatomy, so a smooth cylinder taper
    // is correct here (the facets belong on the crown, not the root).
    const root = new THREE.CylinderGeometry(0.15, 0.03, NECK_Y - ROOT_TIP_Y, 14, 1)
    root.translate(0, (ROOT_TIP_Y + NECK_Y) / 2, 0)

    // Crown — 4-sided prism (square cross-section), rotated 45° so a flat
    // face reads forward. This is the key change from the old lathe shape.
    const crown = new THREE.CylinderGeometry(0.34, 0.16, CROWN_TOP_Y - NECK_Y, 4, 1)
    crown.rotateY(Math.PI / 4)
    crown.translate(0, (NECK_Y + CROWN_TOP_Y) / 2, 0)

    // Cusps — 4 small dome bumps on the chewing surface in a 2x2 grid,
    // slightly embedded into the crown top so they blend rather than float.
    const cusps = [[0.14, 0.14], [-0.14, 0.14], [0.14, -0.14], [-0.14, -0.14]].map(([x, z]) => {
      const cusp = new THREE.SphereGeometry(0.13, 16, 12)
      cusp.translate(x, CROWN_TOP_Y - 0.04, z)
      return cusp
    })

    const merged = mergeGeometries([root, crown, ...cusps], false)
    merged.computeVertexNormals()
    return merged
  }, [])
}

// ─── Reveal group: stained + polished layers split by a moving clip plane ────

function RevealTooth({ progressRef }: { progressRef: { current: number } }) {
  const geometry = useToothGeometry()
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP_Y + 0.2)), [])
  const groupRef = useRef<THREE.Group>(null)
  const sweepRef = useRef<THREE.Mesh>(null)
  const sweepGlowRef = useRef<THREE.Mesh>(null)
  const sparkleRef = useRef<THREE.Points>(null)

  const sparkleCount = 70
  const { basePositions, trailOffsets, angles, radiusJitter } = useMemo(() => {
    const basePositions = new Float32Array(sparkleCount * 3)
    const trailOffsets = new Float32Array(sparkleCount)
    const angles = new Float32Array(sparkleCount)
    const radiusJitter = new Float32Array(sparkleCount)
    for (let i = 0; i < sparkleCount; i++) {
      trailOffsets[i] = Math.random() * 0.55
      angles[i] = Math.random() * Math.PI * 2
      radiusJitter[i] = 0.85 + Math.random() * 0.5
    }
    return { basePositions, trailOffsets, angles, radiusJitter }
  }, [])

  useFrame((state, delta) => {
    const progress = progressRef.current
    const sweepY = THREE.MathUtils.lerp(TOP_Y + 0.2, BOTTOM_Y - 0.2, progress)
    plane.constant = -sweepY

    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.18
    }

    if (sweepRef.current && sweepGlowRef.current) {
      const r = radiusAtY(THREE.MathUtils.clamp(sweepY, BOTTOM_Y, TOP_Y)) + 0.06
      sweepRef.current.position.y = sweepY
      sweepGlowRef.current.position.y = sweepY
      sweepRef.current.scale.setScalar(r / 0.4)
      sweepGlowRef.current.scale.setScalar((r / 0.4) * 1.6)
      const twinkle = 0.55 + 0.35 * Math.sin(state.clock.elapsedTime * 3)
      const activeSweep = progress > 0.02 && progress < 0.98 ? 1 : 0.15
      ;(sweepRef.current.material as THREE.MeshBasicMaterial).opacity = twinkle * activeSweep
      ;(sweepGlowRef.current.material as THREE.MeshBasicMaterial).opacity = 0.25 * activeSweep
    }

    if (sparkleRef.current) {
      const arr = sparkleRef.current.geometry.attributes.position.array as Float32Array
      const t = state.clock.elapsedTime
      const activeSweep = progress > 0.02 && progress < 0.98 ? 1 : 0
      for (let i = 0; i < sparkleCount; i++) {
        const y = sweepY + trailOffsets[i]
        const r = radiusAtY(THREE.MathUtils.clamp(y, BOTTOM_Y, TOP_Y)) * radiusJitter[i] + 0.04
        const angle = angles[i] + t * 0.3
        arr[i * 3] = Math.cos(angle) * r
        arr[i * 3 + 1] = y + Math.sin(t * 2 + i) * 0.015
        arr[i * 3 + 2] = Math.sin(angle) * r
      }
      sparkleRef.current.geometry.attributes.position.needsUpdate = true
      ;(sparkleRef.current.material as THREE.PointsMaterial).opacity = 0.8 * activeSweep
    }
  })

  const sparkleMaterial = useMemo(
    () => new THREE.PointsMaterial({ color: CYAN, size: 0.028, transparent: true, opacity: 0, sizeAttenuation: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    []
  )

  return (
    <group ref={groupRef}>
      {/* Stained base layer — always fully visible underneath */}
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshPhysicalMaterial color={STAIN} roughness={0.75} metalness={0} clearcoat={0.08} />
      </mesh>
      {/* Polished layer — clipped to reveal only above the descending sweep line */}
      <mesh geometry={geometry} scale={1.006} castShadow>
        <meshPhysicalMaterial
          color={PORCELAIN}
          roughness={0.12}
          metalness={0}
          clearcoat={1}
          clearcoatRoughness={0.06}
          clippingPlanes={[plane]}
        />
      </mesh>
      {/* Sweep light bar */}
      <mesh ref={sweepRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.4, 0.02, 12, 48]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={sweepGlowRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.4, 0.05, 12, 48]} />
        <meshBasicMaterial color={BLUE} transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <points ref={sparkleRef} material={sparkleMaterial}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[basePositions, 3]} />
        </bufferGeometry>
      </points>
    </group>
  )
}

function Pedestal() {
  return (
    <group position={[0, -1.72, 0]}>
      <mesh receiveShadow>
        <cylinderGeometry args={[0.95, 1.15, 0.22, 48]} />
        <meshPhysicalMaterial color={PEDESTAL} roughness={0.2} metalness={0.55} clearcoat={0.5} />
      </mesh>
      <mesh position={[0, 0.115, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.96, 0.008, 8, 64]} />
        <meshBasicMaterial color={BLUE} toneMapped={false} />
      </mesh>
    </group>
  )
}

function ToothScene({ progressRef }: { progressRef: { current: number } }) {
  return (
    <>
      <ambientLight intensity={0.4} />
      <directionalLight position={[2.2, 4, 3]} intensity={1.3} color={PORCELAIN} castShadow />
      <directionalLight position={[-2.5, 1, -3]} intensity={0.55} color={BLUE} />
      <StudioEnvironment tint={BLUE} wallColor="#050a12" />
      <Pedestal />
      <RevealTooth progressRef={progressRef} />
    </>
  )
}

// ─── Hero copy (rendered as the `copy` half of the SplitScreen hero) ────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 text-left" style={{ color: PORCELAIN }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BLUE}55`, background: `${BLUE}14`, color: BLUE }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-bold leading-[1.05] mb-6 tracking-tight">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${PORCELAIN}b3` }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <Integrated palette={palette} badges={TRUST_BADGES} />
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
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
          style={{ fontFamily: SANS, borderColor: `${PORCELAIN}40`, color: PORCELAIN }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

function ToothVisualPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 30% 35%, ${BLUE}22, transparent 60%), radial-gradient(ellipse at 70% 65%, ${CYAN}1a, transparent 60%), ${NAVY}` }}
    />
  )
}

function ToothCanvas() {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef(0)

  useEffect(() => {
    if (!wrapperRef.current) return
    const el = wrapperRef.current
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom top',
      scrub: 0.5,
      onUpdate: (self) => {
        progressRef.current = self.progress
      },
    })
    return () => trigger.kill()
  }, [])

  return (
    <div ref={wrapperRef} className="relative w-full h-full">
      <Canvas camera={{ position: [0, 0.15, 4.4], fov: 38 }} dpr={[1, 1.75]} gl={{ localClippingEnabled: true }}>
        <ToothScene progressRef={progressRef} />
      </Canvas>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: PORCELAIN }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${PORCELAIN}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: PORCELAIN }} className="font-bold text-lg tracking-tight">{data.business_name}</span>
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

      {/* Hero — split screen: copy on the left, WebGL tooth reveal on the right */}
      <SplitScreen
        palette={palette}
        visualSide="right"
        visual={
          <PerfShell placeholder={<ToothVisualPlaceholder />} minHeight="100%">
            <ToothCanvas />
          </PerfShell>
        }
        copy={<HeroCopy data={data} />}
      />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="Care Worth Smiling About"
        subtitle={`Dental services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Patients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Love Your Smile?"
        subline={`Serving ${data.city}, ${data.state} — gentle, painless care`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${PORCELAIN}66`, borderTop: `1px solid ${PORCELAIN}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
