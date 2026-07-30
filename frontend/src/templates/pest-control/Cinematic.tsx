import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { Phone, ShieldCheck, BadgeCheck, Leaf, Clock, Bug, Star } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import type { SectionPalette } from '../shared/sections/types'
import FramedObject from '../shared/hero/FramedObject'
import BentoGrid from '../shared/sections/services/BentoGrid'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import TestimonialGridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const OFFWHITE = '#F7F7F5'
const SHIELD = '#2FBF8F'
const INK = '#1A1A1A'
const ACCENT_TEXT = '#1a8f6b'

const palette: SectionPalette = {
  accent: ACCENT_TEXT,
  accent2: SHIELD,
  text: INK,
  textMuted: `${INK}99`,
  surface: `${INK}05`,
  surfaceBorder: `${INK}12`,
  pageBg: OFFWHITE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [ShieldCheck, Leaf, Bug, BadgeCheck, Clock]

const TRUST_BADGES: TrustBadgeDef[] = [
  { label: 'Licensed & Insured', icon: BadgeCheck },
  { label: '5,200+ Homes Protected', icon: ShieldCheck },
  { label: '640+ 5-Star Reviews', icon: Star },
  { label: '24-Hour Response', icon: Clock },
]

const SHIELD_RADIUS = 2.6

// ─── Simple geometric house ───────────────────────────────────────────────────

function House() {
  return (
    <group position={[0, -0.5, 0]}>
      <mesh position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 1.2, 1.4]} />
        <meshPhysicalMaterial color={OFFWHITE} roughness={0.35} metalness={0.02} clearcoat={0.1} />
      </mesh>
      <mesh position={[0, 0.95, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.5, 0.75, 4]} />
        <meshPhysicalMaterial color="#e4e4df" roughness={0.5} metalness={0} />
      </mesh>
      {/* window cutout planes */}
      <mesh position={[0.46, 0.1, 0.71]}>
        <planeGeometry args={[0.32, 0.32]} />
        <meshPhysicalMaterial color={SHIELD} roughness={0.1} metalness={0} transparent opacity={0.55} />
      </mesh>
      <mesh position={[-0.46, 0.1, 0.71]}>
        <planeGeometry args={[0.32, 0.32]} />
        <meshPhysicalMaterial color={SHIELD} roughness={0.1} metalness={0} transparent opacity={0.55} />
      </mesh>
    </group>
  )
}

// ─── Fresnel-style translucent shield dome ───────────────────────────────────

function ShieldDome({ pulseRate }: { pulseRate: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Mesh>(null)
  const scaleRef = useRef(0)
  const { pointer } = useThree()

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(SHIELD) },
      uOpacity: { value: 0.0 },
      uGlow: { value: 0.5 },
    }),
    []
  )

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uGlow;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.5);
            float alpha = clamp(fresnel * uGlow, 0.0, 1.0) * uOpacity;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      }),
    [uniforms]
  )

  useFrame((state) => {
    if (!ref.current) return
    // materialize via scale-up on mount
    scaleRef.current = Math.min(scaleRef.current + 0.02, 1)
    const t = state.clock.elapsedTime
    const pulse = 1 + Math.sin(t * pulseRate.current) * 0.015
    ref.current.scale.setScalar(scaleRef.current * pulse)

    // cursor modulates glow intensity based on horizontal position
    const cursorGlow = 0.45 + Math.abs(pointer.x) * 0.35
    uniforms.uGlow.value = THREE.MathUtils.lerp(uniforms.uGlow.value, cursorGlow, 0.05)
    uniforms.uOpacity.value = THREE.MathUtils.lerp(uniforms.uOpacity.value, scaleRef.current, 0.1)
  })

  return (
    <mesh ref={ref} position={[0, -0.1, 0]} material={material}>
      <sphereGeometry args={[SHIELD_RADIUS, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
    </mesh>
  )
}

// ─── Perimeter ring on the ground ────────────────────────────────────────────

function PerimeterRing() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!ref.current) return
    const mat = ref.current.material as THREE.MeshStandardMaterial
    mat.emissiveIntensity = 1.2 + Math.sin(state.clock.elapsedTime * 1.4) * 0.5
  })
  return (
    <mesh ref={ref} position={[0, -1.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <torusGeometry args={[SHIELD_RADIUS - 0.05, 0.02, 16, 96]} />
      <meshStandardMaterial color={SHIELD} emissive={SHIELD} emissiveIntensity={1.2} toneMapped={false} />
    </mesh>
  )
}

// ─── Abstract pest — a small dark capsule/ellipsoid, never realistic ────────

interface PestState {
  angle: number
  progress: number
  speed: number
  dissolving: boolean
  dissolveT: number
  dead: boolean
}

function AbstractPest({ initial, onRespawn }: { initial: PestState; onRespawn: () => PestState }) {
  const ref = useRef<THREE.Group>(null)
  const flashRef = useRef<THREE.PointLight>(null)
  const stateRef = useRef<PestState>(initial)
  const startRadius = 6

  useFrame((_, delta) => {
    const s = stateRef.current
    const group = ref.current
    if (!group) return

    if (s.dissolving) {
      s.dissolveT += delta * 2.2
      const scale = Math.max(0, 1 - s.dissolveT)
      group.scale.setScalar(scale)
      if (flashRef.current) {
        flashRef.current.intensity = Math.max(0, 1.5 - s.dissolveT * 3)
      }
      if (s.dissolveT >= 1) {
        Object.assign(stateRef.current, onRespawn())
        group.scale.setScalar(1)
      }
      return
    }

    s.progress += delta * s.speed
    const radius = THREE.MathUtils.lerp(startRadius, SHIELD_RADIUS, Math.min(s.progress, 1))
    const x = Math.cos(s.angle) * radius
    const z = Math.sin(s.angle) * radius
    group.position.set(x, -0.9, z)
    group.lookAt(0, -0.9, 0)

    if (radius <= SHIELD_RADIUS + 0.05) {
      s.dissolving = true
      s.dissolveT = 0
    }
  })

  return (
    <group ref={ref}>
      <mesh castShadow>
        <capsuleGeometry args={[0.045, 0.14, 4, 8]} />
        <meshPhysicalMaterial color={INK} roughness={0.6} metalness={0.1} />
      </mesh>
      <pointLight ref={flashRef} color={SHIELD} intensity={0} distance={1.2} />
    </group>
  )
}

/** Small burst of fading particles triggered conceptually at the dissolve boundary. Each pest carries its own tiny burst via opacity-scaled points, reused across respawns. */
function DissolveParticles({ count = 40 }: { count?: number }) {
  const pestCount = 5
  const pests = useMemo<PestState[]>(() => {
    const arr: PestState[] = []
    for (let i = 0; i < pestCount; i++) {
      arr.push({
        angle: (i / pestCount) * Math.PI * 2 + Math.random() * 0.5,
        progress: Math.random() * 0.4,
        speed: 0.09 + Math.random() * 0.06,
        dissolving: false,
        dissolveT: 0,
        dead: false,
      })
    }
    return arr
  }, [])

  const makeRespawn = (): PestState => ({
    angle: Math.random() * Math.PI * 2,
    progress: 0,
    speed: 0.09 + Math.random() * 0.06,
    dissolving: false,
    dissolveT: 0,
    dead: false,
  })

  return (
    <>
      {pests.map((p, i) => (
        <AbstractPest key={i} initial={p} onRespawn={makeRespawn} />
      ))}
      <ParticleBurstField count={count} />
    </>
  )
}

/** Ambient soft particle field around the perimeter, standing in for dissolve bursts at the boundary. */
function ParticleBurstField({ count = 40 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const r = SHIELD_RADIUS + (Math.random() - 0.5) * 0.3
      arr[i * 3] = Math.cos(angle) * r
      arr[i * 3 + 1] = -1 + Math.random() * 1.6
      arr[i * 3 + 2] = Math.sin(angle) * r
    }
    return arr
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: SHIELD, size: 0.03, transparent: true, opacity: 0.5, sizeAttenuation: true }),
    []
  )

  useFrame((state) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    const t = state.clock.elapsedTime
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += Math.sin(t * 0.5 + i) * 0.0015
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

function ShieldScene() {
  const pulseRate = useRef(1.1)
  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[3, 5, 2]} intensity={1.15} color={OFFWHITE} castShadow />
      <StudioEnvironment tint={SHIELD} wallColor="#e8e8e5" />
      <House />
      <ShieldDome pulseRate={pulseRate} />
      <PerimeterRing />
      <DissolveParticles />
    </>
  )
}

// ─── Hero copy — left-aligned to sit beside the FramedObject visual ─────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left" style={{ color: INK }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SHIELD}55`, background: `${SHIELD}14`, color: ACCENT_TEXT }}
      >
        <ShieldCheck size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${INK}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: SHIELD }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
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

// ─── Visual placeholder — static gradient shown for LCP before the WebGL
// shield scene activates; the FramedObject frame clips it to the window ─────

function VisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ background: `radial-gradient(ellipse at 50% 55%, ${SHIELD}33, transparent 60%), ${OFFWHITE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: OFFWHITE, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${OFFWHITE}cc`, borderColor: `${INK}12` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SHIELD }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-105"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H4 FramedObject: WebGL protective shield scene contained in a
          bordered window, copy flowing beside it (unchanged scene/animation) */}
      <FramedObject
        palette={palette}
        minHeight="100vh"
        frameSide="right"
        copy={<HeroCopy data={data} />}
        visual={
          <PerfShell placeholder={<VisualPlaceholder />} minHeight="100%" className="w-full h-full">
            <Canvas camera={{ position: [0, 1.2, 6.5], fov: 42 }} dpr={[1, 1.75]} shadows>
              <ShieldScene />
            </Canvas>
          </PerfShell>
        }
      />

      {/* Trust strip — TR2 BadgeRow (icon + label, adapted from the same numeric stats) */}
      <TrustBadgeRow badges={TRUST_BADGES} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        palette={palette}
        icons={SERVICE_ICONS}
        title="Protection, Perimeter to Pantry"
        subtitle={`Pest control services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable
        items={data.benefits}
        palette={palette}
        businessName={data.business_name}
        title={`Why ${data.city} Trusts Us`}
      />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T1 GridCards */}
      <TestimonialGridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        palette={palette}
        headline="Ready for a Protected Home?"
        subline={`Serving ${data.city}, ${data.state} — free inspection, fast scheduling`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${INK}66`, borderTop: `1px solid ${INK}12` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
