import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, ShieldCheck, BadgeCheck, Heart, Sparkles, Flower2, Waves } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const PLUM = '#1A0E2E'
const PLUM_DEEP = '#120A20'
const VIOLET = '#7E22CE'
const LAVENDER = '#D8B4FE'
const MIST = '#F3E8FF'
const CLOUD = 'rgba(243,232,255,0.75)'

const PALETTE: SectionPalette = {
  accent: VIOLET,
  accent2: LAVENDER,
  text: MIST,
  textMuted: 'rgba(243,232,255,0.65)',
  surface: 'rgba(243,232,255,0.03)',
  surfaceBorder: 'rgba(243,232,255,0.1)',
  pageBg: PLUM,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

// ─── "The Release" — an abstract, non-anatomical silhouette with a handful of
// glowing tension knots across the shoulders/upper back. Scrolling dissolves
// each knot outward into soft, drifting silk-ribbon particles. Deliberately
// distinct from Chiropractor's rigid vertebra-column mechanic: there is no
// bone/joint geometry here at all — just one smooth sculptural silhouette and
// a few free-floating glow points that melt into flowing particles rather
// than realigning into a straight column. ──────────────────────────────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── Silhouette geometry — a single smooth, symmetric bust outline built from
// a hand-authored half-profile mirrored across x=0. Rounded head, tapered
// neck, softly irregular shoulder line, tapering torso — an elegant abstract
// shape, not a clinical/skeletal diagram. ─────────────────────────────────

const HALF_PROFILE: THREE.Vector2[] = [
  new THREE.Vector2(0.34, 1.66),
  new THREE.Vector2(0.4, 1.42),
  new THREE.Vector2(0.28, 1.24),
  new THREE.Vector2(0.33, 1.06),
  new THREE.Vector2(0.98, 0.97),
  new THREE.Vector2(1.08, 0.54),
  new THREE.Vector2(0.92, -0.18),
  new THREE.Vector2(0.62, -1.13),
  new THREE.Vector2(0.5, -1.7),
]

function buildSilhouetteShape(): THREE.Shape {
  const shape = new THREE.Shape()
  shape.moveTo(0, 1.7)
  shape.splineThru(HALF_PROFILE)
  shape.lineTo(-0.5, -1.7)
  const mirrored = HALF_PROFILE.slice()
    .reverse()
    .map((p) => new THREE.Vector2(-p.x, p.y))
  shape.splineThru(mirrored)
  shape.closePath()
  return shape
}

const EXTRUDE_DEPTH = 0.45
// Front face sits roughly here once the extruded geometry is re-centered via
// geometry.center() — a fixed offset independent of the profile numbers above,
// so knot placement never silently depends on the exact extrude math.
const KNOT_Z = 0.27

interface Knot {
  label: string
  x: number
  y: number
  radius: number
  start: number
}

// Four tension knots placed irregularly across the shoulders/upper back.
// Sizes and offsets are hand-authored (not derived from a single repeating
// index-based formula), so no two knots read as duplicates and none sit on a
// straight or evenly-spaced line — the mistake that made an earlier tier's
// vertebrae read as a row of generic beads. This is a Three.js (Y-up) scene,
// so "higher on the shoulders" means a LARGER y value here. The Dynamic and
// Refined tiers render in SVG (Y-down) and re-author their own coordinates
// from scratch rather than reusing these numbers or flipping them mechanically.
const KNOTS: Knot[] = [
  { label: 'left-shoulder', x: -0.62, y: 0.98, radius: 0.16, start: 0 },
  { label: 'right-shoulder', x: 0.56, y: 0.92, radius: 0.23, start: 0.16 },
  { label: 'neck-base', x: 0.06, y: 1.24, radius: 0.11, start: 0.34 },
  { label: 'upper-back', x: -0.2, y: 0.58, radius: 0.19, start: 0.5 },
]

const WINDOW = 0.42
const MAX_PARTICLES = 150

interface RibbonParticle {
  active: boolean
  position: THREE.Vector3
  velocity: THREE.Vector3
  life: number
  maxLife: number
  phase: number
  freq: number
  amp: number
}

function ReleaseFigure({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const knotRefs = useRef<(THREE.Mesh | null)[]>([])
  const spawnTimers = useRef<number[]>(KNOTS.map(() => 0))
  const pointsRef = useRef<THREE.Points>(null)

  const violetColor = useMemo(() => new THREE.Color(VIOLET), [])
  const lavenderColor = useMemo(() => new THREE.Color(LAVENDER), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])

  const particlesRef = useRef<RibbonParticle[]>(
    Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      phase: 0,
      freq: 1,
      amp: 0,
    }))
  )

  const silhouetteGeometry = useMemo(() => {
    const shape = buildSilhouetteShape()
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: EXTRUDE_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 4,
      steps: 1,
    })
    geo.center()
    geo.computeVertexNormals()
    return geo
  }, [])

  const particleGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(MAX_PARTICLES * 3)
    const colors = new Float32Array(MAX_PARTICLES * 3)
    for (let i = 0; i < MAX_PARTICLES; i++) positions[i * 3 + 1] = -999
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geo
  }, [])

  const particleMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.05,
        vertexColors: true,
        transparent: true,
        sizeAttenuation: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  )

  function spawnRibbon(knot: Knot) {
    const free = particlesRef.current.find((p) => !p.active)
    if (!free) return
    free.active = true
    free.position.set(
      knot.x + (Math.random() - 0.5) * 0.06,
      knot.y + (Math.random() - 0.5) * 0.06,
      KNOT_Z + (Math.random() - 0.5) * 0.08
    )
    // Drift outward/upward from the knot rather than falling — silk, not sparks.
    const dir = new THREE.Vector2(knot.x, knot.y - 0.3).normalize()
    const speed = 0.12 + Math.random() * 0.14
    free.velocity.set(dir.x * speed, dir.y * speed + 0.05, (Math.random() - 0.5) * 0.05)
    free.life = 0
    free.maxLife = 3 + Math.random() * 2
    free.phase = Math.random() * Math.PI * 2
    free.freq = 0.6 + Math.random() * 0.8
    free.amp = 0.15 + Math.random() * 0.2
  }

  useFrame((state, delta) => {
    const progress = progressRef.current
    const t = state.clock.elapsedTime

    KNOTS.forEach((knot, i) => {
      const local = THREE.MathUtils.clamp((progress - knot.start) / WINDOW, 0, 1)
      const eased = easeInOutCubic(local)
      const mesh = knotRefs.current[i]
      if (mesh) {
        mesh.scale.setScalar(THREE.MathUtils.lerp(1, 0.12, eased))
        const mat = mesh.material as THREE.MeshStandardMaterial
        const pulse = 1 + Math.sin(t * 2 + i * 1.3) * 0.15
        mat.emissiveIntensity = THREE.MathUtils.lerp(2.2, 0.3, eased) * pulse
        mat.opacity = THREE.MathUtils.lerp(1, 0.12, eased)
      }
      if (local > 0.02 && local < 0.98) {
        spawnTimers.current[i] += delta
        if (spawnTimers.current[i] > 0.06) {
          spawnTimers.current[i] = 0
          spawnRibbon(knot)
        }
      }
    })

    const posAttr = particleGeometry.getAttribute('position') as THREE.BufferAttribute
    const colorAttr = particleGeometry.getAttribute('color') as THREE.BufferAttribute
    const pool = particlesRef.current
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]
      if (!p.active) {
        posAttr.setXYZ(i, 0, -999, 0)
        continue
      }
      p.position.addScaledVector(p.velocity, delta)
      p.position.x += Math.sin(t * p.freq + p.phase) * p.amp * delta
      p.life += delta
      if (p.life >= p.maxLife) {
        p.active = false
        posAttr.setXYZ(i, 0, -999, 0)
        continue
      }
      const lifeT = p.life / p.maxLife
      scratchColor.copy(violetColor).lerp(lavenderColor, lifeT)
      const fade = 1 - lifeT
      posAttr.setXYZ(i, p.position.x, p.position.y, p.position.z)
      colorAttr.setXYZ(i, scratchColor.r * fade, scratchColor.g * fade, scratchColor.b * fade)
    }
    posAttr.needsUpdate = true
    colorAttr.needsUpdate = true
  })

  return (
    <group>
      <mesh geometry={silhouetteGeometry} castShadow receiveShadow>
        <meshPhysicalMaterial color={VIOLET} roughness={0.55} metalness={0} clearcoat={0.35} clearcoatRoughness={0.35} />
      </mesh>
      {KNOTS.map((knot, i) => (
        <mesh key={knot.label} ref={(el) => { knotRefs.current[i] = el }} position={[knot.x, knot.y, KNOT_Z]}>
          <sphereGeometry args={[knot.radius, 20, 20]} />
          <meshStandardMaterial color={LAVENDER} emissive={LAVENDER} emissiveIntensity={2.2} transparent opacity={1} toneMapped={false} />
        </mesh>
      ))}
      <points ref={pointsRef} geometry={particleGeometry} material={particleMaterial} />
    </group>
  )
}

function ReleaseScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.14
    const targetX = -pointer.y * 0.07
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[2, 4, 5]} intensity={1.1} color={LAVENDER} castShadow />
      <directionalLight position={[-4, 1, 3]} intensity={0.5} color={VIOLET} />
      <StudioEnvironment tint={LAVENDER} wallColor={PLUM_DEEP} />
      <ReleaseFigure progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas, same relative wrapper ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl px-6 md:px-0 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${LAVENDER}55`, background: 'rgba(18,10,32,0.55)', color: LAVENDER, backdropFilter: 'blur(4px)' }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Certified — Personalized Treatment
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: MIST, textShadow: '0 2px 24px rgba(18,10,32,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CLOUD, textShadow: '0 2px 12px rgba(18,10,32,0.9)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: LAVENDER }}
          className="inline-flex items-center justify-center gap-2 text-[#1A0E2E] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${MIST}30`, color: MIST }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Treatments
        </a>
      </div>
    </div>
  )
}

// Visual-only placeholder (LCP fallback) — no HeroCopy here anymore, since
// HeroCopy is now its own half of the SplitScreen rather than overlaid on
// top of this background.
function CinematicVisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, rgba(126,34,206,0.18) 0%, transparent 65%), linear-gradient(180deg, ${PLUM_DEEP} 0%, ${PLUM} 60%, ${PLUM_DEEP} 100%)` }}
    />
  )
}

const SERVICE_ICONS = [Heart, Sparkles, ShieldCheck, BadgeCheck, Flower2, Waves]

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const progressRef = useRef(0)
  const sectionRef = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (!sectionRef.current || reducedMotion) return
    const el = sectionRef.current
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.6,
      onUpdate: (self) => { progressRef.current = self.progress },
    })
    return () => trigger.kill()
  }, [reducedMotion])

  // H2 SplitScreen — the pinned scroll section stays exactly as before; only
  // the visual+copy composition inside it changes (was: absolute-overlay
  // full-bleed; now: SplitScreen's 50/50 grid). PerfShell now wraps just the
  // Canvas half, matching the shared-hero pattern — HeroCopy is its own half
  // and is not gated behind the WebGL IntersectionObserver.
  const heroSplit = (minH: string) => (
    <SplitScreen
      palette={PALETTE}
      minHeight={minH}
      visualSide="right"
      copy={<HeroCopy data={data} />}
      visual={
        <PerfShell minHeight="100%" placeholder={<CinematicVisualPlaceholder />}>
          <Canvas camera={{ position: [0, 0, 6.5], fov: 42 }} dpr={[1, 1.75]} shadows>
            <ReleaseScene progressRef={progressRef} />
          </Canvas>
        </PerfShell>
      }
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: PLUM, color: MIST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(26,14,46,0.85)', borderColor: 'rgba(243,232,255,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: MIST }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: LAVENDER, color: PLUM }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. WebGL scroll-driven tension release still pinned
          across a tall scroll section so each glowing shoulder/upper-back knot
          dissolves outward into soft, drifting silk-ribbon particles as the
          user scrolls; now rendered in its own half of the split rather than
          full-bleed behind centered copy. Under reduced motion, PerfShell never
          mounts the Canvas, so we skip the tall pin section entirely. */}
      {reducedMotion ? (
        heroSplit('100vh')
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '280vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">
            {heroSplit('100%')}
          </div>
        </section>
      )}

      {/* Trust strip — TR1 CounterStrip, same real numbers as before */}
      <CounterStrip
        palette={PALETTE}
        stats={[
          { label: 'Years in Practice', target: 12, suffix: '+' },
          { label: 'Clients Relaxed', target: 6200, suffix: '+' },
          { label: '5-Star Reviews', target: 480, suffix: '+' },
          { label: 'Modalities Offered', target: 8, suffix: '+' },
        ]}
      />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={PALETTE}
        title="Treatments Tailored to You"
        subtitle={`Personalized massage therapy for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={PALETTE} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={PALETTE} title="How It Works" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={PALETTE} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={PALETTE} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready to Let the Tension Go?"
        subline={`Serving ${data.city}, ${data.state} — personalized sessions, call now`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(243,232,255,0.4)', borderTop: '1px solid rgba(243,232,255,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
