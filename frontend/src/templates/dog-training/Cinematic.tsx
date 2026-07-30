import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, GraduationCap, Heart, Users, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#14181D'
const CHARCOAL_DEEP = '#0A0D11'
const CYAN = '#4FD1E8'
const GOLD = '#E8C468'
const TEXT = '#EEF2F4'
const TEXT_MUTED = 'rgba(238,242,244,0.7)'

const palette: SectionPalette = {
  accent: CYAN,
  accent2: GOLD,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Professional Trainers', icon: GraduationCap },
  { label: 'Positive-Reinforcement Methods', icon: Heart },
  { label: 'Group & Private Sessions Available', icon: Users },
]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Course" — a winding 3D path threaded through a series of glowing
// ring gates. A comet-like energy trail follows the path as the user
// scrolls: wobbly and imprecise early on, settling into a smooth, precise
// line as scroll progresses. Each gate locks in (cyan -> gold + a radiating
// pulse) the instant the trail's own progress-along-the-curve reaches that
// gate's fixed position-along-the-curve — never a hardcoded scroll
// threshold unrelated to the path geometry. Zero skeletal/joint geometry and
// no literal dog/human figure anywhere: rings, the path, the trail, and
// particles only. Mechanically distinct from Veterinarian's 2D waveform
// amplitude/frequency lerp (no path-traversal, no discrete lock-in gates)
// and from Physical Therapist's arc-widening. ─────────────────────────────

const CONTROL_POINTS: [number, number, number][] = [
  [-3.3, 1.35, -1.05],
  [-2.15, 0.55, 0.85],
  [-0.75, 1.05, 1.55],
  [0.35, -0.35, 0.35],
  [1.55, 0.45, -1.25],
  [2.55, 1.3, -0.15],
  [3.35, 0.15, 1.3],
]

interface RingCfg {
  id: number
  /** Fixed position-along-path, 0..1 — the sole source of truth for lock-in,
   * compared every frame against the trail's own progress-along-path. */
  t: number
  outerRadius: number
  tubeRadius: number
  rollDeg: number
  tiltDeg: number
}

// Unevenly spaced, each individually sized and rotated — never uniform
// placement or identical rings.
const RING_CONFIGS: RingCfg[] = [
  { id: 0, t: 0.08, outerRadius: 0.62, tubeRadius: 0.046, rollDeg: 22, tiltDeg: 8 },
  { id: 1, t: 0.24, outerRadius: 0.48, tubeRadius: 0.032, rollDeg: -38, tiltDeg: -12 },
  { id: 2, t: 0.39, outerRadius: 0.76, tubeRadius: 0.052, rollDeg: 64, tiltDeg: 5 },
  { id: 3, t: 0.56, outerRadius: 0.54, tubeRadius: 0.036, rollDeg: -19, tiltDeg: 15 },
  { id: 4, t: 0.73, outerRadius: 0.7, tubeRadius: 0.044, rollDeg: 47, tiltDeg: -7 },
  { id: 5, t: 0.92, outerRadius: 0.58, tubeRadius: 0.038, rollDeg: -58, tiltDeg: 10 },
]

const WORLD_UP = new THREE.Vector3(0, 1, 0)
const WORLD_RIGHT = new THREE.Vector3(1, 0, 0)
const LOCAL_Z = new THREE.Vector3(0, 0, 1)
const LOCAL_X = new THREE.Vector3(1, 0, 0)

function curveFrame(curve: THREE.CatmullRomCurve3, t: number) {
  const clamped = THREE.MathUtils.clamp(t, 0, 1)
  const tangent = curve.getTangentAt(clamped).normalize()
  let normal = new THREE.Vector3().crossVectors(tangent, WORLD_UP)
  if (normal.lengthSq() < 1e-6) normal = new THREE.Vector3().crossVectors(tangent, WORLD_RIGHT)
  normal.normalize()
  const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize()
  return { tangent, normal, binormal }
}

const JITTER_MAX = 0.55
const JITTER_MIN = 0.015
const TRAIL_HISTORY = 16
const TRAIL_SPAN = 0.16
const LOCK_HYSTERESIS = 0.025
const PULSE_DURATION = 0.85

function buildTrailTubeGeometry(curve: THREE.CatmullRomCurve3, t: number, trailSpan: number) {
  const end = THREE.MathUtils.clamp(t, 0, 1)
  const start = Math.max(0, end - trailSpan)
  if (end - start < 0.004) return null
  const segments = Math.max(6, Math.round((end - start) * 160))
  const points: THREE.Vector3[] = []
  for (let i = 0; i <= segments; i++) {
    const u = THREE.MathUtils.lerp(start, end, i / segments)
    points.push(curve.getPointAt(u))
  }
  const subCurve = new THREE.CatmullRomCurve3(points)
  return new THREE.TubeGeometry(subCurve, Math.max(segments, 8), 0.052, 10, false)
}

// ─── Reference track — a faint, dim, full-length tube so the whole course
// silhouette stays legible even where the comet hasn't reached yet. ────────

function ReferencePath({ curve }: { curve: THREE.CatmullRomCurve3 }) {
  const geometry = useMemo(() => new THREE.TubeGeometry(curve, 220, 0.018, 8, false), [curve])
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color={CYAN} transparent opacity={0.15} toneMapped={false} />
    </mesh>
  )
}

// ─── Ring gate — a torus (rotationally symmetric, so a lathe/revolve-style
// primitive is legitimate here) aligned to the path tangent at its own fixed
// t, then rolled/tilted by its own individual offsets so it never reads as a
// mechanically identical copy of its neighbors. Locks in (cyan -> gold +
// radiating pulse ring) purely by comparing the shared trail progress
// against its own `cfg.t`. ──────────────────────────────────────────────────

function RingGate({ cfg, curve, trailTRef }: { cfg: RingCfg; curve: THREE.CatmullRomCurve3; trailTRef: MutableRefObject<number> }) {
  const torusRef = useRef<THREE.Mesh>(null)
  const pulseRef = useRef<THREE.Mesh>(null)
  const lockAmountRef = useRef(0)
  const lockedRef = useRef(false)
  const pulseStartRef = useRef<number | null>(null)

  const cyanColor = useMemo(() => new THREE.Color(CYAN), [])
  const goldColor = useMemo(() => new THREE.Color(GOLD), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: CYAN, emissive: CYAN, emissiveIntensity: 1.1, roughness: 0.3, metalness: 0.35, toneMapped: false }),
    []
  )
  const pulseMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false }),
    []
  )

  const { point, quaternion } = useMemo(() => {
    const { tangent, normal, binormal } = curveFrame(curve, cfg.t)
    const p = curve.getPointAt(cfg.t)
    // Basis: local Z (the torus's "through" axis) -> tangent, so the comet
    // passes straight through the gate's opening as it travels the path.
    const m = new THREE.Matrix4().makeBasis(normal, binormal, tangent)
    const q = new THREE.Quaternion().setFromRotationMatrix(m)
    const rollLocal = new THREE.Quaternion().setFromAxisAngle(LOCAL_Z, THREE.MathUtils.degToRad(cfg.rollDeg))
    const tiltLocal = new THREE.Quaternion().setFromAxisAngle(LOCAL_X, THREE.MathUtils.degToRad(cfg.tiltDeg))
    q.multiply(rollLocal).multiply(tiltLocal)
    return { point: p, quaternion: q }
  }, [curve, cfg])

  useFrame((state) => {
    const trailT = trailTRef.current
    if (trailT >= cfg.t) lockedRef.current = true
    else if (trailT < cfg.t - LOCK_HYSTERESIS * 3) lockedRef.current = false
    const target = lockedRef.current ? 1 : 0
    lockAmountRef.current += (target - lockAmountRef.current) * 0.12

    if (lockedRef.current && pulseStartRef.current == null) pulseStartRef.current = state.clock.elapsedTime
    else if (!lockedRef.current) pulseStartRef.current = null

    scratchColor.copy(cyanColor).lerp(goldColor, lockAmountRef.current)
    material.color.copy(scratchColor)
    material.emissive.copy(scratchColor)
    const shimmer = 1 + Math.sin(state.clock.elapsedTime * 2.6 + cfg.id) * 0.12
    material.emissiveIntensity = THREE.MathUtils.lerp(1.0, 2.6, lockAmountRef.current) * shimmer

    if (pulseStartRef.current != null && pulseRef.current) {
      const age = state.clock.elapsedTime - pulseStartRef.current
      const pt = THREE.MathUtils.clamp(age / PULSE_DURATION, 0, 1)
      pulseRef.current.scale.setScalar(THREE.MathUtils.lerp(0.6, 2.6, pt))
      pulseMaterial.opacity = pt < 1 ? (1 - pt) * 0.75 : 0
    } else {
      pulseMaterial.opacity = 0
    }
  })

  return (
    <group position={point} quaternion={quaternion}>
      <mesh ref={torusRef} material={material} castShadow receiveShadow>
        <torusGeometry args={[cfg.outerRadius, cfg.tubeRadius, 14, 40]} />
      </mesh>
      <mesh ref={pulseRef} material={pulseMaterial}>
        <ringGeometry args={[cfg.outerRadius * 0.92, cfg.outerRadius * 1.05, 40]} />
      </mesh>
    </group>
  )
}

// ─── Comet trail — a glowing head sphere with a short particle sparkle tail
// (jittered, perpendicular to the path, imprecise early / precise late) plus
// a bright TubeGeometry segment that renders only the recent trailing window
// of the already-traveled path (undisplaced, so the "already covered"
// ground reads clean even while the very tip is still wobbling). ──────────

function CometTrail({ curve, scrollProgress, trailTRef }: { curve: THREE.CatmullRomCurve3; scrollProgress: MutableRefObject<number>; trailTRef: MutableRefObject<number> }) {
  const headRef = useRef<THREE.Mesh>(null)
  const tubeMeshRef = useRef<THREE.Mesh>(null)
  const lastTubeStepRef = useRef(-1)
  const headMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: CYAN, emissive: CYAN, emissiveIntensity: 2.2, roughness: 0.25, metalness: 0.2, toneMapped: false }),
    []
  )
  const tubeMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.82, toneMapped: false }),
    []
  )
  const seedA = useMemo(() => Math.random() * Math.PI * 2, [])
  const seedB = useMemo(() => Math.random() * Math.PI * 2, [])
  const history = useMemo(() => Array.from({ length: TRAIL_HISTORY }, () => new THREE.Vector3()), [])
  const particleRefs = useRef<(THREE.Mesh | null)[]>([])
  const particleMaterials = useMemo(
    () => Array.from({ length: TRAIL_HISTORY }, () => new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, toneMapped: false })),
    []
  )
  const initialTube = useMemo(() => buildTrailTubeGeometry(curve, 0.01, TRAIL_SPAN) ?? new THREE.TubeGeometry(curve, 4, 0.001, 6, false), [curve])

  useFrame((state) => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    trailTRef.current = eased

    const { normal, binormal } = curveFrame(curve, eased)
    const point = curve.getPointAt(eased)
    // Wobble amplitude lerps from large (imprecise) down to near-zero
    // (precise) as the trail's own progress-along-path advances.
    const amp = THREE.MathUtils.lerp(JITTER_MAX, JITTER_MIN, eased)
    const wobbleN = Math.sin(state.clock.elapsedTime * 7.4 + seedA) * amp
    const wobbleB = Math.cos(state.clock.elapsedTime * 5.2 + seedB) * amp * 0.82
    const headPos = point.clone().addScaledVector(normal, wobbleN).addScaledVector(binormal, wobbleB)

    if (headRef.current) headRef.current.position.copy(headPos)
    const headPulse = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.2
    headMaterial.emissiveIntensity = THREE.MathUtils.lerp(1.6, 2.8, 1 - eased) * headPulse

    for (let i = history.length - 1; i > 0; i--) history[i].copy(history[i - 1])
    history[0].copy(headPos)
    for (let i = 0; i < particleRefs.current.length; i++) {
      const mesh = particleRefs.current[i]
      if (!mesh) continue
      mesh.position.copy(history[i])
      const age = i / (TRAIL_HISTORY - 1)
      mesh.scale.setScalar(THREE.MathUtils.lerp(1, 0.15, age))
      particleMaterials[i].opacity = THREE.MathUtils.lerp(0.7, 0, age) * THREE.MathUtils.lerp(1, 0.4, eased)
    }

    const step = Math.round(eased * 140)
    if (step !== lastTubeStepRef.current && tubeMeshRef.current) {
      lastTubeStepRef.current = step
      const newGeo = buildTrailTubeGeometry(curve, eased, TRAIL_SPAN)
      if (newGeo) {
        tubeMeshRef.current.geometry.dispose()
        tubeMeshRef.current.geometry = newGeo
        tubeMeshRef.current.visible = true
      } else {
        tubeMeshRef.current.visible = false
      }
    }
  })

  return (
    <group>
      <mesh ref={tubeMeshRef} geometry={initialTube} material={tubeMaterial} />
      <mesh ref={headRef} material={headMaterial}>
        <sphereGeometry args={[0.075, 20, 16]} />
      </mesh>
      {Array.from({ length: TRAIL_HISTORY }).map((_, i) => (
        <mesh key={i} ref={(el) => { particleRefs.current[i] = el }} material={particleMaterials[i]}>
          <sphereGeometry args={[0.045, 10, 8]} />
        </mesh>
      ))}
    </group>
  )
}

function DogCourseScene({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)
  const trailTRef = useRef(0)
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(CONTROL_POINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5),
    []
  )

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.08
    const targetX = -pointer.y * 0.04
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.05} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color={CYAN} />
      <directionalLight position={[4, -2, 3]} intensity={0.55} color={GOLD} />
      <StudioEnvironment tint={CYAN} wallColor={CHARCOAL_DEEP} />

      <ReferencePath curve={curve} />
      {RING_CONFIGS.map((cfg) => (
        <RingGate key={cfg.id} cfg={cfg} curve={curve} trailTRef={trailTRef} />
      ))}
      <CometTrail curve={curve} scrollProgress={scrollProgress} trailTRef={trailTRef} />
    </group>
  )
}

// ─── Hero copy — left/center-neutral so it sits correctly in either half of
// SplitScreen (per that component's own retrofit note). ────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${GOLD}55`, background: 'rgba(10,13,17,0.55)', color: GOLD, backdropFilter: 'blur(4px)' }}
      >
        <Award size={13} />
        Certified Positive-Reinforcement Trainers
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CYAN }}
          className="inline-flex items-center justify-center gap-2 text-[#14181D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Programs
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(238,242,244,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><GraduationCap size={13} color={GOLD} /> Certified Trainers</span>
        <span className="inline-flex items-center gap-1.5"><Heart size={13} color={GOLD} /> Positive Reinforcement</span>
      </div>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${CYAN}1a 0%, transparent 60%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#dog-training-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CYAN, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: the ring-course path occupies one half, copy
          the other. WebGL scroll-driven comet trail traverses a winding
          CatmullRomCurve3 path through 6 individually sized/rotated ring
          gates, wobbling early and settling smooth as scroll progresses,
          locking each gate gold the instant the trail's own
          progress-along-the-curve reaches that gate's fixed position.
          Pinned via the shared useScrollProgress hook so the hero stays put
          on screen for the whole scrub instead of scrolling out mid-animation. */}
      <div id="dog-training-cinematic-hero">
        <SplitScreen
          palette={palette}
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicVisualPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0.4, 0.6, 6.4], fov: 42 }} dpr={[1, 1.75]} shadows>
                <DogCourseScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="Training Programs"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="Your Dog's Training Journey" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Owners Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Give Your Dog the Foundation They Deserve"
        subline={`Certified, positive-reinforcement training for ${data.city}, ${data.state} — group and private sessions available.`}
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
