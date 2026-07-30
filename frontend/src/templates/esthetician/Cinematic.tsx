import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Sparkles, Droplet, Sun, Flower2, Waves, ShieldCheck, ClipboardCheck, FlaskConical } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const TAUPE = '#1E1A17'
const CORAL = '#E8927C'
const CHAMPAGNE = '#F2E4D8'
const DULL = '#5C534A' // desaturated, matte "unpolished" orb tone at rest — never the skin-toned kind of color, reads as raw uncoated mineral, same convention nail-salon used for BARE
const EMBER = '#FFB088' // hotter than the CORAL surface accent — the emissive glow needs to read as light being emitted, not just a color match to the surface

const palette: SectionPalette = {
  accent: CORAL,
  accent2: CHAMPAGNE,
  text: CHAMPAGNE,
  textMuted: `${CHAMPAGNE}b3`,
  surface: `${CORAL}0d`,
  surfaceBorder: `${CHAMPAGNE}14`,
  pageBg: TAUPE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sparkles, Droplet, Sun, Flower2, Waves, ShieldCheck]

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Estheticians', icon: ShieldCheck },
  { label: 'Customized Treatment Plans', icon: ClipboardCheck },
  { label: 'Medical-Grade Product Lines', icon: FlaskConical },
]

// ─── "The Radiance" — a fully abstract glowing orb whose entire surface
// smooths from bumpy/dull to luminous as the user scrolls ──────────────────
//
// This is deliberately a DIFFERENT displacement pattern from Auto Body Shop's
// Cinematic tier. Auto Body Shop heals one localized, irregular dent region
// on an otherwise-flat panel (a handful of overlapping elliptical pits + one
// crease, built with `buildPits`/`dentAt`, blended with max()) back to the
// panel's correct convex curvature — a spot repair. This orb instead runs a
// genuine per-vertex noise field (a hand-rolled fBm sum-of-sines evaluated
// along each vertex's own normalized direction on the sphere, since no noise
// library is installed in this project — see `fbmNoise3` below) across EVERY
// vertex of the geometry, uniformly. There is no single "damaged spot": the
// whole surface is uneven at rest and the whole surface smooths together.
// Paired with that, the material ramps an emissive "inner glow" from 0 up to
// a warm intensity in lockstep with the smoothing — Auto Body Shop's concept
// has no emissive/glow component at all, only a specular sweep + gloss lerp.
//
// No literal face/head/figure anywhere — this is an abstract lit sphere.
// Base geometry is an icosahedron (rotationally-symmetric-before-displacement
// is fine per the brief) subdivided for a smooth, evenly-distributed vertex
// field, then displaced outward along each vertex's own radial direction.

const ORB_RADIUS = 1.35
const ORB_DETAIL = 4

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

// Five non-axis-aligned unit directions + rising frequencies/falling
// amplitudes (fBm) — a standard "sum of sines" pseudo-noise approximation.
// Using non-axis-aligned directions (rather than e.g. pure x/y/z sines) keeps
// the bump field from banding along the sphere's poles or equator.
const NOISE_OCTAVES: Array<{ dir: [number, number, number]; freq: number; phase: number }> = [
  { dir: norm3(0.6, 0.5, -0.5), freq: 3.1, phase: 0.4 },
  { dir: norm3(-0.4, 0.7, 0.6), freq: 5.7, phase: 2.6 },
  { dir: norm3(0.2, -0.6, 0.8), freq: 8.3, phase: 1.1 },
  { dir: norm3(-0.8, -0.1, 0.5), freq: 11.9, phase: 4.2 },
  { dir: norm3(0.3, 0.8, 0.5), freq: 17.4, phase: 3.0 },
]

/** Deterministic per-point fBm-style noise in roughly [-1, 1], evaluated
 * along a unit direction so it wraps seamlessly around the sphere with no UV
 * seam. Genuinely per-vertex when fed each vertex's own normalized position. */
function fbmNoise3(x: number, y: number, z: number): number {
  let sum = 0
  let ampSum = 0
  let amp = 1
  for (const o of NOISE_OCTAVES) {
    const d = x * o.dir[0] + y * o.dir[1] + z * o.dir[2]
    sum += Math.sin(d * o.freq + o.phase) * amp
    ampSum += amp
    amp *= 0.55
  }
  return sum / ampSum
}

function useOrbGeometry() {
  return useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(ORB_RADIUS, ORB_DETAIL)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const count = pos.count
    const dirX = new Float32Array(count)
    const dirY = new Float32Array(count)
    const dirZ = new Float32Array(count)
    const noiseBase = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const len = Math.hypot(x, y, z) || 1
      const nx = x / len
      const ny = y / len
      const nz = z / len
      dirX[i] = nx
      dirY[i] = ny
      dirZ[i] = nz
      // Two octave scales blended so the blemish pattern reads as organic
      // and uneven rather than a single-frequency ripple.
      noiseBase[i] = fbmNoise3(nx, ny, nz) * 0.7 + fbmNoise3(nx * 2.3, ny * 2.3, nz * 2.3) * 0.3
    }
    return { geo, dirX, dirY, dirZ, noiseBase, count }
  }, [])
}

/** The orb surface — per-vertex radial displacement lerps from a bumpy noise
 * field down to a perfectly smooth sphere as scroll progresses, while the
 * material lerps dull/matte → warm/glossy and emissive intensity ramps
 * 0 → full, all driven by the same scroll-progress curve. */
function RadianceOrb({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const { geo, dirX, dirY, dirZ, noiseBase, count } = useOrbGeometry()
  const groupRef = useRef<THREE.Group>(null)
  const innerGlowRef = useRef<THREE.Mesh>(null)
  const glowLightRef = useRef<THREE.PointLight>(null)

  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: DULL,
        roughness: 0.88,
        metalness: 0.05,
        clearcoat: 0.03,
        clearcoatRoughness: 0.7,
        emissive: '#000000',
        emissiveIntensity: 0,
      }),
    []
  )
  const dullColor = useMemo(() => new THREE.Color(DULL), [])
  const warmColor = useMemo(() => new THREE.Color(CORAL), [])
  const emberColor = useMemo(() => new THREE.Color(EMBER), [])
  const blackColor = useMemo(() => new THREE.Color('#000000'), [])
  const scratchA = useMemo(() => new THREE.Color(), [])
  const scratchB = useMemo(() => new THREE.Color(), [])

  useFrame((state, delta) => {
    const progress = scrollProgress.current
    // One shared curve drives BOTH the global smoothing and the glow ramp —
    // "simultaneously," per the brief — across the entire surface at once.
    const t = smoothstep(0.05, 0.85, progress)
    const amplitude = THREE.MathUtils.lerp(0.2, 0.0, t)
    const idleFade = 1 - t
    const time = state.clock.elapsedTime

    const posAttr = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < count; i++) {
      const nx = dirX[i]
      const ny = dirY[i]
      const nz = dirZ[i]
      // Tiny time-based idle shimmer, independent of scroll, so the orb
      // isn't a dead-static prop before the user starts scrolling — fades
      // out as the surface finishes smoothing.
      const idle = Math.sin(time * 0.4 + noiseBase[i] * 6) * 0.01 * idleFade
      const disp = noiseBase[i] * amplitude + idle
      const r = ORB_RADIUS + disp
      posAttr.setXYZ(i, nx * r, ny * r, nz * r)
    }
    posAttr.needsUpdate = true
    geo.computeVertexNormals()

    material.color.copy(scratchA.copy(dullColor).lerp(warmColor, t))
    material.emissive.copy(scratchB.copy(blackColor).lerp(emberColor, t))
    material.emissiveIntensity = THREE.MathUtils.lerp(0, 1.3, t)
    material.roughness = THREE.MathUtils.lerp(0.88, 0.38, t)
    material.clearcoat = THREE.MathUtils.lerp(0.03, 0.55, t)
    material.clearcoatRoughness = THREE.MathUtils.lerp(0.7, 0.25, t)

    if (groupRef.current) groupRef.current.rotation.y += delta * 0.1
    if (glowLightRef.current) glowLightRef.current.intensity = THREE.MathUtils.lerp(0, 2.2, t)
    if (innerGlowRef.current) {
      const mat = innerGlowRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = THREE.MathUtils.lerp(0, 0.55, t)
      const pulse = 1 + Math.sin(time * 1.6) * 0.04 * t
      innerGlowRef.current.scale.setScalar(pulse)
    }
  })

  return (
    <group ref={groupRef}>
      <mesh geometry={geo} material={material} castShadow receiveShadow />
      <mesh ref={innerGlowRef}>
        <sphereGeometry args={[ORB_RADIUS * 0.6, 32, 32]} />
        <meshBasicMaterial color={EMBER} transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={glowLightRef} color={EMBER} intensity={0} distance={4.5} decay={2} />
    </group>
  )
}

/** Warm motes drifting upward around the orb, igniting (fading in) as the
 * glow ramps — ambient baseline liveliness tied to the same scroll curve. */
function EmberMotes({ scrollProgress, count = 70 }: { scrollProgress: React.MutableRefObject<number>; count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: CORAL,
        size: 0.02,
        transparent: true,
        opacity: 0,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  )
  const { positions, speeds, driftPhase } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const driftPhase = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const r = 1.9 + Math.random() * 1.5
      positions[i * 3] = Math.cos(angle) * r
      positions[i * 3 + 1] = -1.7 + Math.random() * 3.3
      positions[i * 3 + 2] = Math.sin(angle) * r * 0.6
      speeds[i] = 0.08 + Math.random() * 0.14
      driftPhase[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, driftPhase }
  }, [count])

  useFrame((_, delta) => {
    if (!ref.current) return
    const t = smoothstep(0.05, 0.85, scrollProgress.current)
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      arr[idx + 1] += speeds[i] * delta
      driftPhase[i] += delta
      arr[idx] += Math.sin(driftPhase[i]) * delta * 0.06
      if (arr[idx + 1] > 1.9) arr[idx + 1] = -1.9
    }
    ref.current.geometry.attributes.position.needsUpdate = true
    material.opacity = 0.55 * t
  })

  return (
    <points ref={ref} material={material}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
    </points>
  )
}

function RadianceScene({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  return (
    <>
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} color={CHAMPAGNE} castShadow />
      <directionalLight position={[-3, -1, -3]} intensity={0.35} color={CORAL} />
      <StudioEnvironment tint={CORAL} wallColor="#141110" />
      <RadianceOrb scrollProgress={scrollProgress} />
      <EmberMotes scrollProgress={scrollProgress} />
    </>
  )
}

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

// H2 SplitScreen keeps copy left-aligned/neutral by default — no
// text-center classes here.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CHAMPAGNE }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${CORAL}66`, background: `${CORAL}1a`, color: CHAMPAGNE }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CHAMPAGNE}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CORAL }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CHAMPAGNE}40`, color: CHAMPAGNE }}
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
      style={{ background: `radial-gradient(ellipse at 50% 50%, ${CORAL}22, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHAMPAGNE}14, transparent 60%), ${TAUPE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#esthetician-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: TAUPE, color: CHAMPAGNE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${TAUPE}cc`, borderColor: `${CHAMPAGNE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CHAMPAGNE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CORAL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL glowing-orb scene, H2 SplitScreen composition */}
      <div id="esthetician-cinematic-hero">
        <SplitScreen
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.1, 5], fov: 40 }} dpr={[1, 1.75]} shadows>
                <RadianceScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Trust strip — TR2 BadgeRow */}
      <TrustBadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={palette}
        title="Our Treatments"
        subtitle={`Personalized skincare for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Your Treatment Journey" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Skincare Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Reveal Your Radiance."
        subline={`Licensed estheticians, customized treatment plans, and medical-grade product lines — serving ${data.city}, ${data.state}.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CHAMPAGNE}66`, borderTop: `1px solid ${CHAMPAGNE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
