import { useMemo, useRef, type MutableRefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer, DepthOfField, Bloom, Vignette } from '@react-three/postprocessing'
import type { DepthOfFieldEffect } from 'postprocessing'
import { Phone, Camera, Aperture as ApertureIcon, Image, Printer, Sparkles, ShieldCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import type { SectionPalette } from '../shared/sections/types'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

// Palette per spec — deep charcoal base, warm brass accent, cool silver-white accent2.
const CHARCOAL = '#17151A'
const CHARCOAL_DEEP = '#0B0A0D'
const BRASS = '#C08552'
const SILVER = '#E8E6E0'
const BLADE_METAL = '#241F1C' // near-black warm metal — the blades themselves stay dark, brass/silver read as trim & light

const palette: SectionPalette = {
  accent: BRASS,
  accent2: SILVER,
  text: SILVER,
  textMuted: `${SILVER}b3`,
  surface: `${SILVER}0a`,
  surfaceBorder: `${SILVER}18`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Fast Turnaround Delivery', icon: Clock },
  { label: 'Licensed for Commercial & Event Use', icon: ShieldCheck },
  { label: 'Print & Digital Delivery', icon: Printer },
]

const serviceIcons = [Camera, ApertureIcon, Image, Printer, Sparkles]

// ─── "The Aperture" — a mechanical camera iris: 7 individually-modeled blade
// shapes (THREE.Shape + ExtrudeGeometry, each a curved/angled polygon — never
// LatheGeometry/revolve, since a single blade is not rotationally symmetric)
// pivoted at fixed points around a housing ring. Scroll drives ONE shared
// rotation value that sweeps every blade about its own pivot identically —
// only their fixed placement angle differs. A real iris diaphragm's blades
// ARE mechanically identical and evenly spaced by design (same justification
// as Tire Shop's tread blocks / spokes), so uniform blade shape/spacing here
// is the mechanically correct choice, not a shortcut, and is deliberately
// NOT randomized. Starts wide open over a blurred bokeh backdrop
// (DepthOfField, high bokehScale), closes down to a small aperture as the
// user scrolls (bokehScale imperatively lerped down in the same useFrame —
// never passed as a prop, so the effect is never rebuilt per frame), with
// light rays intensifying as it closes. At the end of the scroll range a
// bright additive shutter-flash fires, then a thin "print" panel with a
// procedural canvas-textured captured scene slides/fades in as a distinct
// final beat — never the aperture-closing animation itself. ─────────────────

const BLADE_COUNT = 7
const ANGLE_STEP = (Math.PI * 2) / BLADE_COUNT
const PIVOT_RING = 1.3
const BLADE_LENGTH = 1.5
const BLADE_WIDTH = 0.62
const ROTATION_OPEN_OFFSET = Math.PI / 2 // blade retracted, lying roughly tangential to the rim
const ROTATION_SWEEP = 1.95 // additional sweep toward radial-inward as the iris closes

/** A single aperture blade: pivot fixed at local origin (0,0), body curving
 * outward toward its cutting tip along +X. All 7 blades share this exact
 * geometry — see the uniform-blade exception above. */
function buildBladeShape(): THREE.Shape {
  const L = BLADE_LENGTH
  const W = BLADE_WIDTH
  const shape = new THREE.Shape()
  shape.moveTo(0, -W * 0.16)
  shape.lineTo(L * 0.92, -W * 0.05)
  shape.quadraticCurveTo(L * 1.04, W * 0.02, L * 0.9, W * 0.32)
  shape.quadraticCurveTo(L * 0.46, W * 0.62, 0.02, W * 0.24)
  shape.quadraticCurveTo(-W * 0.1, W * 0.02, 0, -W * 0.16)
  return shape
}

const BLADE_PIVOTS: [number, number, number][] = Array.from({ length: BLADE_COUNT }, (_, i) => {
  const angle = i * ANGLE_STEP
  return [Math.cos(angle) * PIVOT_RING, Math.sin(angle) * PIVOT_RING, 0]
})

/** All 7 blades driven by one shared rotation value (`closeAmount`, derived
 * from scroll progress) — each blade differs only in its fixed placement
 * angle, never in how it moves. */
function ApertureMechanism({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const groupRefs = useRef<(THREE.Group | null)[]>([])
  const bladeGeometry = useMemo(
    () => new THREE.ExtrudeGeometry(buildBladeShape(), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 16 }),
    []
  )
  const bladeMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: BLADE_METAL, roughness: 0.4, metalness: 0.75, emissive: BRASS, emissiveIntensity: 0.04 }),
    []
  )

  useFrame(() => {
    const closeAmount = THREE.MathUtils.smoothstep(progressRef.current, 0, 0.7)
    for (let i = 0; i < BLADE_COUNT; i++) {
      const g = groupRefs.current[i]
      if (!g) continue
      const baseAngle = i * ANGLE_STEP
      g.rotation.z = baseAngle + ROTATION_OPEN_OFFSET + closeAmount * ROTATION_SWEEP
    }
  })

  return (
    <group>
      {BLADE_PIVOTS.map((pos, i) => (
        <group key={i} position={pos} ref={(el) => { groupRefs.current[i] = el }}>
          <mesh geometry={bladeGeometry} material={bladeMaterial} castShadow receiveShadow />
        </group>
      ))}
    </group>
  )
}

/** Static outer housing ring — a real camera barrel rim genuinely IS
 * rotationally symmetric, so a torus is the correct primitive here (unlike
 * the blades, which must never use lathe/revolve geometry). */
function HousingRing() {
  return (
    <mesh rotation={[0, 0, 0]}>
      <torusGeometry args={[PIVOT_RING + 0.28, 0.045, 16, 64]} />
      <meshStandardMaterial color={BRASS} roughness={0.32} metalness={0.85} />
    </mesh>
  )
}

/** Bokeh light field behind the iris — the "world" the aperture blurs then
 * sharpens. Randomized point cloud (not a manufactured/uniform pattern, so
 * unlike the blades it deliberately IS varied per-point). */
function BokehField({ count = 150 }: { count?: number }) {
  const pointsRef = useRef<THREE.Points>(null)
  const { positions, colors, base } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const base = new Float32Array(count * 3)
    const brass = new THREE.Color(BRASS)
    const silver = new THREE.Color(SILVER)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const radius = 1.2 + Math.random() * 6.5
      const x = Math.cos(angle) * radius
      const y = (Math.random() - 0.5) * 5.2
      const z = -8 + Math.random() * 11
      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z
      base[i * 3] = x
      base[i * 3 + 1] = y
      base[i * 3 + 2] = z
      const c = brass.clone().lerp(silver, Math.random())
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
      arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.25 + i) * 0.14
    }
    pointsRef.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.1} vertexColors sizeAttenuation transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  )
}

/** Radial light rays converging behind the iris — a diffraction-star pattern
 * IS inherently radially symmetric around an evenly-spaced aperture, so
 * uniform ray spacing here follows the same real-world logic as the blades
 * themselves, not a shortcut. Length/opacity intensify together as the iris
 * closes, driven by the same shared `progressRef`. */
const RAY_COUNT = 10

function useRayGradientTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 8
    canvas.height = 64
    const ctx = canvas.getContext('2d')!
    const grad = ctx.createLinearGradient(0, 0, 0, 64)
    grad.addColorStop(0, 'rgba(255,255,255,0.95)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 8, 64)
    return new THREE.CanvasTexture(canvas)
  }, [])
}

function LightRays({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const meshRefs = useRef<(THREE.Mesh | null)[]>([])
  const texture = useRayGradientTexture()
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.06, 1, 1, 6)
    g.translate(0, 0.5, 0) // base sits at the pivot origin, tip extends toward +Y
    return g
  }, [])

  useFrame(() => {
    const closeAmount = THREE.MathUtils.smoothstep(progressRef.current, 0, 0.7)
    const len = THREE.MathUtils.lerp(0.3, 1.7, closeAmount)
    const opacity = THREE.MathUtils.lerp(0.06, 0.6, closeAmount)
    for (let i = 0; i < RAY_COUNT; i++) {
      const m = meshRefs.current[i]
      if (!m) continue
      m.scale.set(1, len, 1)
      ;(m.material as THREE.MeshBasicMaterial).opacity = opacity
    }
  })

  return (
    <group position={[0, 0, -0.45]}>
      {Array.from({ length: RAY_COUNT }).map((_, i) => {
        const angle = (i / RAY_COUNT) * Math.PI * 2
        return (
          <mesh key={i} ref={(el) => { meshRefs.current[i] = el }} geometry={geometry} rotation={[0, 0, angle]}>
            <meshBasicMaterial map={texture} color={SILVER} transparent opacity={0.06} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        )
      })}
    </group>
  )
}

/** A small glowing point behind the iris standing in for the light source
 * being squeezed down as the aperture stops down — brighter and tighter as
 * it closes. */
function CenterGlow({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const closeAmount = THREE.MathUtils.smoothstep(progressRef.current, 0, 0.7)
    if (!ref.current) return
    const mat = ref.current.material as THREE.MeshBasicMaterial
    mat.opacity = THREE.MathUtils.lerp(0.22, 0.85, closeAmount)
    ref.current.scale.setScalar(THREE.MathUtils.lerp(1, 0.5, closeAmount))
  })
  return (
    <mesh ref={ref} position={[0, 0, -0.55]}>
      <circleGeometry args={[0.5, 32]} />
      <meshBasicMaterial color={SILVER} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/** Depth-of-field driver — mutates the effect instance directly so scroll
 * updates never rebuild the postprocessing pass. bokehScale lerps from a
 * wide-open blur down to sharp focus in lockstep with the iris closing. */
function FocusDriver({ dofRef, progressRef }: { dofRef: MutableRefObject<DepthOfFieldEffect>; progressRef: MutableRefObject<number> }) {
  useFrame(() => {
    if (!dofRef.current) return
    const closeAmount = THREE.MathUtils.smoothstep(progressRef.current, 0, 0.7)
    dofRef.current.bokehScale = THREE.MathUtils.lerp(6.5, 0.15, closeAmount)
  })
  return null
}

/** Bright additive shutter-flash burst — purely a function of scroll
 * progress (a triangular bump centered near the end of the closing range),
 * never a one-shot timer, so scrubbing back and forth replays it cleanly. */
function ShutterFlash({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const materialRef = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (!materialRef.current) return
    const p = progressRef.current
    const flash = Math.max(0, 1 - Math.abs(p - 0.86) / 0.05)
    materialRef.current.opacity = flash * 0.85
  })
  return (
    <mesh position={[0, 0, 3.2]}>
      <planeGeometry args={[10, 10]} />
      <meshBasicMaterial ref={materialRef} color={SILVER} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

/** Procedural "captured scene" texture — a simple gradient landscape with a
 * horizon band, generated once on a small canvas rather than fetched. */
function useCapturedPhotoTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 100
    const ctx = canvas.getContext('2d')!
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height * 0.7)
    sky.addColorStop(0, '#3c5064')
    sky.addColorStop(0.55, '#c9986a')
    sky.addColorStop(1, SILVER)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, canvas.width, canvas.height * 0.7)
    ctx.fillStyle = '#161219'
    ctx.fillRect(0, canvas.height * 0.68, canvas.width, canvas.height * 0.14)
    const fg = ctx.createLinearGradient(0, canvas.height * 0.8, 0, canvas.height)
    fg.addColorStop(0, '#2a2530')
    fg.addColorStop(1, '#0d0b10')
    ctx.fillStyle = fg
    ctx.fillRect(0, canvas.height * 0.8, canvas.width, canvas.height * 0.2)
    const sun = ctx.createRadialGradient(canvas.width * 0.64, canvas.height * 0.52, 2, canvas.width * 0.64, canvas.height * 0.52, 34)
    sun.addColorStop(0, 'rgba(232,230,224,0.95)')
    sun.addColorStop(1, 'rgba(232,230,224,0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }, [])
}

/** The final "captured photo" payoff — a thin print panel that slides up and
 * fades in only after the shutter flash, a distinct beat from the aperture
 * closing itself. */
function PrintPanel({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null)
  const photoMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const borderMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const texture = useCapturedPhotoTexture()

  useFrame(() => {
    const reveal = THREE.MathUtils.smoothstep(progressRef.current, 0.86, 1.0)
    if (groupRef.current) {
      groupRef.current.position.y = THREE.MathUtils.lerp(-1.35, -0.05, reveal)
      groupRef.current.scale.setScalar(THREE.MathUtils.lerp(0.85, 1, reveal))
    }
    if (photoMatRef.current) photoMatRef.current.opacity = reveal
    if (borderMatRef.current) borderMatRef.current.opacity = reveal
  })

  return (
    <group ref={groupRef} position={[0, -1.35, 1.1]}>
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[1.7, 1.14]} />
        <meshBasicMaterial ref={borderMatRef} color={SILVER} transparent opacity={0} toneMapped={false} />
      </mesh>
      <mesh>
        <planeGeometry args={[1.55, 1]} />
        <meshBasicMaterial ref={photoMatRef} map={texture} transparent opacity={0} toneMapped={false} />
      </mesh>
    </group>
  )
}

function ApertureScene({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const dofRef = useRef<DepthOfFieldEffect>(null!)
  return (
    <>
      <ambientLight intensity={0.4} />
      <directionalLight position={[2.6, 3.4, 3.4]} intensity={1.1} color={SILVER} castShadow />
      <directionalLight position={[-3, 1, -2.4]} intensity={0.45} color={BRASS} />
      <StudioEnvironment tint={BRASS} wallColor={CHARCOAL_DEEP} />

      {/* The mechanism itself, anchored off-center toward one edge of the frame */}
      <group position={[1.0, 0.4, 0]}>
        <HousingRing />
        <ApertureMechanism progressRef={progressRef} />
        <LightRays progressRef={progressRef} />
        <CenterGlow progressRef={progressRef} />
      </group>

      <BokehField />

      {/* The capture payoff — centered, independent of the mechanism's anchor */}
      <ShutterFlash progressRef={progressRef} />
      <PrintPanel progressRef={progressRef} />

      <EffectComposer multisampling={0}>
        <DepthOfField ref={dofRef} focusDistance={0.02} focusRange={0.02} bokehScale={6.5} />
        <Bloom intensity={0.6} luminanceThreshold={0.22} luminanceSmoothing={0.85} />
        <Vignette eskil={false} offset={0.25} darkness={0.68} />
      </EffectComposer>
      <FocusDriver dofRef={dofRef} progressRef={progressRef} />
    </>
  )
}

// ─── Hero copy (DOM sibling, rendered after the Canvas by AsymmetricAnchored
// itself — see that component's own placement of `copy` after `visual`). ────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: SILVER }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BRASS}66`, background: `${BRASS}1a`, color: BRASS }}
      >
        <ApertureIcon size={13} />
        {data.tagline}
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6 tracking-tight">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${SILVER}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BRASS }}
          className="inline-flex items-center justify-center gap-2 text-[#17151A] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SILVER}40`, color: SILVER }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          See Our Work
        </a>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 65% 40%, ${BRASS}22, transparent 55%), radial-gradient(ellipse at 25% 75%, ${SILVER}14, transparent 60%), ${CHARCOAL}` }}
    />
  )
}

function ApertureHero({ progressRef }: { progressRef: MutableRefObject<number> }) {
  return (
    <Canvas camera={{ position: [0, 0.1, 5.6], fov: 40 }} dpr={[1, 1.75]} shadows>
      <ApertureScene progressRef={progressRef} />
    </Canvas>
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#photographer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${SILVER}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BRASS, color: '#17151A' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL scroll-driven aperture closing, asymmetric-anchored so
          the mechanism reads off toward one edge while copy anchors the
          opposite corner. Pinned via the shared useScrollProgress hook. */}
      <div id="photographer-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <ApertureHero progressRef={scrollProgress} />
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S1 GridCards */}
      <GridCards
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="Photography Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="From Booking to Delivery" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Let's Capture It Right"
        subline={`Serving ${data.city}, ${data.state} — fast turnaround, licensed for commercial and event work, print and digital delivery.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${SILVER}66`, borderTop: `1px solid ${SILVER}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
