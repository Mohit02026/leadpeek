import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer, DepthOfField, Bloom, Vignette } from '@react-three/postprocessing'
import type { DepthOfFieldEffect } from 'postprocessing'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Sparkles, ShieldCheck, CheckCircle2, Clock, Eye } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import FramedObject from '../shared/hero/FramedObject'
import type { SectionPalette } from '../shared/sections/types'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import Accordion from '../shared/sections/faq/Accordion'
import Integrated from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

// Palette — deep indigo backdrop, precision blue, clear sky accent.
const INDIGO = '#0B1126'
const STEEL = '#1E3A8A'
const SKY = '#93C5FD'
const FROST = '#EAF0FF'
const PUPIL = '#040611'

// Shared palette reused across every below-the-fold section component so the
// generic layouts still read as this template's own identity.
const palette: SectionPalette = {
  accent: STEEL,
  accent2: SKY,
  text: FROST,
  textMuted: `${FROST}99`,
  surface: `${FROST}08`,
  surfaceBorder: `${FROST}14`,
  pageBg: INDIGO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

// ─── Eye / lens object ────────────────────────────────────────────────────
// An eyeball is genuinely close to a sphere/lens shape, so building it from
// sphere + torus + flattened-sphere primitives (all rotationally symmetric
// around the eye's forward axis) is legitimate here — unlike a tooth, which
// has flat facets and cusps and breaks under a single revolved profile.
// We deliberately do NOT add eyelids, lashes, or frames: those are real-world
// details that are NOT radially symmetric and would need their own
// purpose-built (non-lathe) geometry, which is out of scope for this
// stylized, non-clinical hero object.

const EYE_FRONT_Z = 0.72

function EyeGroup({ progressRef }: { progressRef: { current: number } }) {
  const groupRef = useRef<THREE.Group>(null)
  const pupilRef = useRef<THREE.Mesh>(null)
  const irisGlowRef = useRef<THREE.Mesh>(null)

  useFrame((state, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.12
      groupRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.25) * 0.05
    }
    // Pupil constricts as the world sharpens — dilated/blurry at scroll 0,
    // constricted/focused at scroll 1. Purely a uniform scale on a
    // rotationally-symmetric shape, so it stays geometrically safe.
    const progress = THREE.MathUtils.smoothstep(progressRef.current, 0, 1)
    const pupilScale = THREE.MathUtils.lerp(1.35, 0.7, progress)
    if (pupilRef.current) pupilRef.current.scale.setScalar(pupilScale)
    if (irisGlowRef.current) {
      const mat = irisGlowRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = THREE.MathUtils.lerp(0.15, 0.55, progress)
    }
  })

  return (
    <group ref={groupRef}>
      {/* Sclera */}
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[0.95, 48, 48]} />
        <meshPhysicalMaterial color={FROST} roughness={0.4} metalness={0} clearcoat={0.5} clearcoatRoughness={0.25} />
      </mesh>

      {/* Iris — nested rings, all flat tori facing the camera along +Z */}
      <mesh position={[0, 0, EYE_FRONT_Z - 0.06]}>
        <circleGeometry args={[0.46, 48]} />
        <meshPhysicalMaterial color={STEEL} roughness={0.3} metalness={0.1} clearcoat={0.8} clearcoatRoughness={0.1} />
      </mesh>
      <mesh position={[0, 0, EYE_FRONT_Z - 0.03]}>
        <torusGeometry args={[0.34, 0.03, 16, 48]} />
        <meshBasicMaterial color={SKY} toneMapped={false} transparent opacity={0.8} />
      </mesh>
      <mesh position={[0, 0, EYE_FRONT_Z - 0.02]}>
        <torusGeometry args={[0.2, 0.018, 16, 48]} />
        <meshBasicMaterial color={FROST} toneMapped={false} transparent opacity={0.55} />
      </mesh>
      {/* Iris glow — brightens as focus sharpens */}
      <mesh ref={irisGlowRef} position={[0, 0, EYE_FRONT_Z - 0.05]}>
        <circleGeometry args={[0.5, 48]} />
        <meshBasicMaterial color={SKY} toneMapped={false} transparent opacity={0.15} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* Pupil — dilates/constricts with scroll progress */}
      <mesh ref={pupilRef} position={[0, 0, EYE_FRONT_Z]}>
        <sphereGeometry args={[0.19, 32, 32]} />
        <meshBasicMaterial color={PUPIL} toneMapped={false} />
      </mesh>

      {/* Corneal catchlight — a small bright highlight, purely decorative */}
      <mesh position={[-0.22, 0.24, EYE_FRONT_Z + 0.04]}>
        <sphereGeometry args={[0.09, 16, 16]} />
        <meshBasicMaterial color="#FFFFFF" toneMapped={false} transparent opacity={0.85} />
      </mesh>
    </group>
  )
}

function Pedestal() {
  return (
    <group position={[0, -1.5, 0]}>
      <mesh receiveShadow>
        <cylinderGeometry args={[0.85, 1.05, 0.2, 48]} />
        <meshPhysicalMaterial color="#060912" roughness={0.25} metalness={0.5} clearcoat={0.4} />
      </mesh>
      <mesh position={[0, 0.105, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.86, 0.007, 8, 64]} />
        <meshBasicMaterial color={SKY} toneMapped={false} />
      </mesh>
    </group>
  )
}

// ─── Bokeh light field — the "world" that blurs then sharpens ───────────────
// Small emissive points spread across a wide depth range so the DoF pass has
// something dramatic to defocus/refocus; classic bokeh dots sell the blur
// transition far more convincingly than blurring flat geometry would.

function BokehField({ count = 160 }: { count?: number }) {
  const pointsRef = useRef<THREE.Points>(null)
  const { positions, colors, base } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const base = new Float32Array(count * 3)
    const skyColor = new THREE.Color(SKY)
    const steelColor = new THREE.Color(STEEL)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const radius = 1.5 + Math.random() * 6
      const x = Math.cos(angle) * radius
      const y = (Math.random() - 0.5) * 5
      const z = -7 + Math.random() * 12
      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z
      base[i * 3] = x
      base[i * 3 + 1] = y
      base[i * 3 + 2] = z
      const c = skyColor.clone().lerp(steelColor, Math.random())
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    return { positions, colors, base }
  }, [count])

  useFrame((state) => {
    if (!pointsRef.current) return
    const arr = pointsRef.current.geometry.attributes.position.array as Float32Array
    const t = state.clock.elapsedTime
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.3 + i) * 0.12
    }
    pointsRef.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.09} vertexColors sizeAttenuation transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  )
}

// ─── Depth-of-field driver — mutates the effect instance directly so scroll
// updates never trigger a react-three-postprocessing effect rebuild ─────────

function FocusDriver({ dofRef, progressRef }: { dofRef: React.RefObject<DepthOfFieldEffect>; progressRef: { current: number } }) {
  useFrame(() => {
    if (!dofRef.current) return
    const progress = THREE.MathUtils.smoothstep(progressRef.current, 0, 1)
    // Blurred, uncorrected vision at scroll 0 → crisp, corrected focus at scroll 1.
    dofRef.current.bokehScale = THREE.MathUtils.lerp(7.5, 0.1, progress)
  })
  return null
}

function EyeScene({ progressRef }: { progressRef: { current: number } }) {
  const dofRef = useRef<DepthOfFieldEffect>(null!)
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[2.4, 3.6, 3]} intensity={1.2} color={FROST} castShadow />
      <directionalLight position={[-2.8, 1, -2.5]} intensity={0.5} color={SKY} />
      <StudioEnvironment tint={SKY} wallColor="#070b18" />
      <Pedestal />
      <EyeGroup progressRef={progressRef} />
      <BokehField />
      <EffectComposer multisampling={0}>
        <DepthOfField ref={dofRef} focusDistance={0.03} focusRange={0.02} bokehScale={7.5} />
        <Bloom intensity={0.55} luminanceThreshold={0.25} luminanceSmoothing={0.85} />
        <Vignette eskil={false} offset={0.25} darkness={0.65} />
      </EffectComposer>
      <FocusDriver dofRef={dofRef} progressRef={progressRef} />
    </>
  )
}

// ─── Hero copy (DOM sibling, rendered beside the framed visual) ─────────────
// NOTE: left-aligned (not centered) now that it sits next to FramedObject's
// bounded viewfinder instead of floating over a full-bleed scene.

function HeroCopy({ data }: { data: PageData }) {
  const trustBadges = [
    { label: 'Licensed optometrist', icon: ShieldCheck },
    { label: 'Same-day exams available', icon: Clock },
    { label: 'Most insurance accepted', icon: CheckCircle2 },
  ]
  return (
    <div className="relative z-10 text-left" style={{ color: FROST }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${STEEL}70`, background: `${STEEL}22`, color: SKY }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-bold leading-[1.05] mb-6 tracking-tight">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${FROST}b3` }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <Integrated badges={trustBadges} palette={palette} />
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: STEEL }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${FROST}40`, color: FROST }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ background: `radial-gradient(ellipse at 30% 35%, ${STEEL}2a, transparent 60%), radial-gradient(ellipse at 70% 65%, ${SKY}1a, transparent 60%), ${INDIGO}` }}
    />
  )
}

function FocusHero() {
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
      {/* Canvas has no hardcoded viewport-sized dimensions — it fills its
          parent (react-three-fiber default), so it adapts to FramedObject's
          380px square frame instead of assuming a full-bleed viewport. */}
      <Canvas camera={{ position: [0, 0.1, 5.2], fov: 40 }} dpr={[1, 1.75]}>
        <EyeScene progressRef={progressRef} />
      </Canvas>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: INDIGO, color: FROST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INDIGO}cc`, borderColor: `${FROST}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: FROST }} className="font-bold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: STEEL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL scroll-driven blur-to-sharp reveal, now composed inside
          a bounded viewfinder frame beside left-aligned copy */}
      <FramedObject
        palette={palette}
        visual={
          <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%" className="w-full h-full">
            <FocusHero />
          </PerfShell>
        }
        copy={<HeroCopy data={data} />}
      />

      {/* Services */}
      <AlternatingRows
        items={data.services}
        palette={palette}
        icons={[Eye, ShieldCheck, Sparkles, CheckCircle2]}
        title="Clarity, Care & Confidence"
        subtitle={`Eye care services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits */}
      <ComparisonTable
        items={data.benefits}
        palette={palette}
        businessName={data.business_name}
        title={`Why ${data.city} Trusts Us`}
      />

      {/* Process */}
      <StepWheel items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Patients Say" />

      {/* FAQ */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner */}
      <SplitDecorative
        headline="See Life More Clearly"
        subline={`Serving ${data.city}, ${data.state} — licensed optometrist, same-day exams`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${FROST}66`, borderTop: `1px solid ${FROST}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
