import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, BadgeCheck, Gift, CalendarClock, Leaf, Droplets, Flame, Waves, Sparkles, Heart } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SLATE = '#1B211D'
const SLATE_DEEP = '#0E120C'
const AMBER = '#C9A66B'
const MIST = '#EAEFE9'

const PALETTE: SectionPalette = {
  accent: AMBER,
  accent2: MIST,
  text: MIST,
  textMuted: 'rgba(234,239,233,0.65)',
  surface: 'rgba(234,239,233,0.03)',
  surfaceBorder: 'rgba(234,239,233,0.1)',
  pageBg: SLATE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

// Stone tones — deliberately NOT part of the shared page palette (mirroring
// hair-salon's DULL_HAIR / massage's silhouette violet convention), so
// per-stone color variation reads as natural rock tone, never page chrome.
const STONE_A = '#565F55'
const STONE_B = '#767F70'

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Massage & Esthetic Therapists', icon: BadgeCheck },
  { label: 'Spa Packages & Gift Cards', icon: Gift },
  { label: 'By Appointment Only', icon: CalendarClock },
]

const serviceIcons = [Leaf, Droplets, Flame, Waves, Sparkles, Heart]

// ─── "The Cairn" — 5 individually-shaped balancing stones (irregular deformed
// icosahedra, never a Lathe/revolve — hard rule 3) settle into balance one at
// a time, bottom to top, as the user scrolls: each stone lerps from an
// off-kilter, wobbling position/rotation into its final settled pose on its
// own scroll-progress window (a position/rotation lerp, never a physics sim).
// Every settle fires an expanding ripple ring from the cairn's base. Ambient
// mist drifts around the whole scene — chaotic/fast early, slow and gentle
// once most stones have settled — turbulence is a direct function of overall
// scroll progress. Mechanically distinct from Massage Therapist's glowing
// knots dissolving into ribbon particles: nothing here dissolves or spawns
// from a glow point — stones physically move from one pose to another. ──────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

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

// ─── Stone definitions — every stone gets its own randomized radius, squash,
// horizontal offset, tilt, wobble parameters and surface-noise seeds. Never a
// repeating index-driven formula (hard rule 2). ─────────────────────────────

interface StoneDef {
  id: number
  radius: number
  squashY: number
  finalY: number
  finalOffsetX: number
  finalOffsetZ: number
  finalRotX: number
  finalRotZ: number
  wobbleOffsetX: number
  wobbleOffsetY: number
  wobbleOffsetZ: number
  wobbleRotX: number
  wobbleRotZ: number
  wobbleFreq: number
  wobblePhaseX: number
  wobblePhaseZ: number
  colorMix: number
  noiseAmp1: number
  noiseAmp2: number
  noiseAmp3: number
  noiseFreq1: number
  noiseFreq2: number
  noiseFreq3: number
  noisePhase1: number
  noisePhase1b: number
  noisePhase2: number
  noisePhase2b: number
  noisePhase3: number
  start: number
}

const STONE_COUNT = 5
const GROUND_Y = -1.85
const WINDOW = 0.34

function buildStones(): StoneDef[] {
  const stones: StoneDef[] = []
  const spacing = (1 - WINDOW) / (STONE_COUNT - 1)
  let top = GROUND_Y
  for (let i = 0; i < STONE_COUNT; i++) {
    const t = i / (STONE_COUNT - 1)
    const radius = THREE.MathUtils.lerp(0.86, 0.3, t) + (Math.random() - 0.5) * 0.12
    const squashY = 0.52 + Math.random() * 0.3
    const height = radius * squashY * 2
    const nestle = i === 0 ? 0 : radius * (0.16 + Math.random() * 0.1)
    const finalY = top + height / 2 - nestle
    top = finalY + height / 2 - nestle * 0.3

    const maxOffset = THREE.MathUtils.lerp(0.22, 0.05, t)
    const finalOffsetX = (Math.random() - 0.5) * 2 * maxOffset
    const finalOffsetZ = (Math.random() - 0.5) * 2 * maxOffset
    const maxTilt = THREE.MathUtils.lerp(0.17, 0.06, t)
    const finalRotX = (Math.random() - 0.5) * 2 * maxTilt * 0.6
    const finalRotZ = (Math.random() - 0.5) * 2 * maxTilt

    stones.push({
      id: i,
      radius,
      squashY,
      finalY,
      finalOffsetX,
      finalOffsetZ,
      finalRotX,
      finalRotZ,
      wobbleOffsetX: finalOffsetX + (Math.random() - 0.5) * 0.55,
      wobbleOffsetY: 0.4 + Math.random() * 0.55,
      wobbleOffsetZ: finalOffsetZ + (Math.random() - 0.5) * 0.5,
      wobbleRotX: finalRotX + (Math.random() - 0.5) * 1.0,
      wobbleRotZ: finalRotZ + (Math.random() - 0.5) * 1.1,
      wobbleFreq: 1.0 + Math.random() * 1.4,
      wobblePhaseX: Math.random() * Math.PI * 2,
      wobblePhaseZ: Math.random() * Math.PI * 2,
      colorMix: Math.random(),
      noiseAmp1: 0.05 + Math.random() * 0.05,
      noiseAmp2: 0.04 + Math.random() * 0.05,
      noiseAmp3: 0.03 + Math.random() * 0.04,
      noiseFreq1: 1.6 + Math.random() * 1.6,
      noiseFreq2: 1.8 + Math.random() * 2.0,
      noiseFreq3: 2.4 + Math.random() * 2.4,
      noisePhase1: Math.random() * Math.PI * 2,
      noisePhase1b: Math.random() * Math.PI * 2,
      noisePhase2: Math.random() * Math.PI * 2,
      noisePhase2b: Math.random() * Math.PI * 2,
      noisePhase3: Math.random() * Math.PI * 2,
      start: THREE.MathUtils.clamp(i * spacing + (Math.random() - 0.5) * spacing * 0.3, 0, 1 - WINDOW),
    })
  }
  return stones
}

// Deformed icosahedron (never a Lathe/revolve — hard rule 3): a smooth
// pseudo-noise field built from summed sine/cosine terms with per-stone
// randomized frequency/phase/amplitude displaces every vertex along its own
// normal; a non-uniform scale then bakes in that stone's own radius + squash.
function buildStoneGeometry(stone: StoneDef): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 3)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    n.copy(v).normalize()
    const bump =
      stone.noiseAmp1 * Math.sin(n.x * stone.noiseFreq1 + stone.noisePhase1) * Math.cos(n.y * stone.noiseFreq1 * 1.3 + stone.noisePhase1b) +
      stone.noiseAmp2 * Math.sin(n.z * stone.noiseFreq2 + stone.noisePhase2) * Math.cos(n.x * stone.noiseFreq2 * 0.7 + stone.noisePhase2b) +
      stone.noiseAmp3 * Math.sin((n.x + n.y + n.z) * stone.noiseFreq3 + stone.noisePhase3)
    v.addScaledVector(n, bump)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.scale(stone.radius, stone.radius * stone.squashY, stone.radius)
  geo.computeVertexNormals()
  return geo
}

function Stone({ stone, progressRef, onSettle }: { stone: StoneDef; progressRef: React.MutableRefObject<number>; onSettle: () => void }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => buildStoneGeometry(stone), [stone])
  useEffect(() => () => geometry.dispose(), [geometry])

  const material = useMemo(() => {
    const color = new THREE.Color(STONE_A).lerp(new THREE.Color(STONE_B), stone.colorMix)
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.85, metalness: 0.04, clearcoat: 0.1, clearcoatRoughness: 0.65 })
  }, [stone])
  useEffect(() => () => material.dispose(), [material])

  const hasRung = useRef(false)

  useFrame((state) => {
    const progress = progressRef.current
    const local = THREE.MathUtils.clamp((progress - stone.start) / WINDOW, 0, 1)
    const eased = easeInOutCubic(local)
    const settleFactor = 1 - eased

    const t = state.clock.elapsedTime
    const wobbleX = Math.sin(t * stone.wobbleFreq + stone.wobblePhaseX) * 0.06 * settleFactor
    const wobbleZ = Math.cos(t * stone.wobbleFreq * 1.17 + stone.wobblePhaseZ) * 0.06 * settleFactor

    const posX = THREE.MathUtils.lerp(stone.wobbleOffsetX, stone.finalOffsetX, eased) + wobbleX
    const posY = THREE.MathUtils.lerp(stone.finalY + stone.wobbleOffsetY, stone.finalY, eased)
    const posZ = THREE.MathUtils.lerp(stone.wobbleOffsetZ, stone.finalOffsetZ, eased) + wobbleZ

    const rotX = THREE.MathUtils.lerp(stone.wobbleRotX, stone.finalRotX, eased) + wobbleX * 0.35
    const rotZ = THREE.MathUtils.lerp(stone.wobbleRotZ, stone.finalRotZ, eased) + wobbleZ * 0.35

    if (meshRef.current) {
      meshRef.current.position.set(posX, posY, posZ)
      meshRef.current.rotation.set(rotX, 0, rotZ)
    }

    if (!hasRung.current && local >= 0.97) {
      hasRung.current = true
      onSettle()
    } else if (hasRung.current && local < 0.5) {
      hasRung.current = false
    }
  })

  return <mesh ref={meshRef} geometry={geometry} material={material} castShadow receiveShadow />
}

// ─── Ripple field — a small pool of flat rings lying on the ground plane at
// the cairn's base. Each settle event grabs a free slot and expands/fades it
// independently (a real pool, not one shared ring), so overlapping settles
// (fast scrubbing) still each get their own ripple. ──────────────────────────

interface RippleHandle {
  spawn: () => void
}

const MAX_RIPPLES = 8
const RIPPLE_LIFE = 1.3
const RIPPLE_MAX_SCALE = 3.2

const RippleField = forwardRef<RippleHandle>(function RippleField(_props, ref) {
  const slots = useRef(
    Array.from({ length: MAX_RIPPLES }, () => ({ active: false, age: 0, speedMult: 1 }))
  )
  const meshRefs = useRef<(THREE.Mesh | null)[]>([])
  const geometry = useMemo(() => new THREE.RingGeometry(0.5, 0.62, 64), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const materials = useMemo(
    () =>
      Array.from(
        { length: MAX_RIPPLES },
        () => new THREE.MeshBasicMaterial({ color: MIST, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      ),
    []
  )
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])

  useImperativeHandle(ref, () => ({
    spawn: () => {
      const slot = slots.current.find((s) => !s.active)
      if (!slot) return
      slot.active = true
      slot.age = 0
      slot.speedMult = 0.85 + Math.random() * 0.3
    },
  }), [])

  useFrame((_, delta) => {
    slots.current.forEach((slot, i) => {
      const mesh = meshRefs.current[i]
      const material = materials[i]
      if (!mesh || !material) return
      if (!slot.active) {
        material.opacity = 0
        return
      }
      slot.age += delta * slot.speedMult
      const lifeT = slot.age / RIPPLE_LIFE
      if (lifeT >= 1) {
        slot.active = false
        material.opacity = 0
        return
      }
      mesh.scale.setScalar(1 + lifeT * RIPPLE_MAX_SCALE)
      material.opacity = Math.sin(Math.PI * (1 - lifeT)) * 0.55
    })
  })

  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y + 0.015, 0]}>
      {materials.map((material, i) => (
        <mesh key={i} ref={(el) => { meshRefs.current[i] = el }} geometry={geometry} material={material} />
      ))}
    </group>
  )
})

// ─── Ambient mist — turbulence is a direct function of overall scroll
// progress: fast/chaotic drift early, slow gentle wisps once most stones have
// settled. Every particle gets its own randomized speed, sway phase/frequency
// (on two independent axes) and size (hard rule 2). ─────────────────────────

interface MistParticle {
  x: number
  z: number
  riseOffset: number
  speed: number
  swayAmp: number
  swayFreq: number
  swayPhase: number
  swayFreqZ: number
  swayPhaseZ: number
  size: number
}

const MIST_COUNT = 46
const MIST_MIN_Y = -1.9
const MIST_MAX_Y = 2.3
const MIST_RANGE = MIST_MAX_Y - MIST_MIN_Y

function buildMist(): MistParticle[] {
  return Array.from({ length: MIST_COUNT }, () => ({
    x: (Math.random() - 0.5) * 4.6,
    z: (Math.random() - 0.5) * 2.8,
    riseOffset: Math.random(),
    speed: 0.05 + Math.random() * 0.12,
    swayAmp: 0.14 + Math.random() * 0.32,
    swayFreq: 0.18 + Math.random() * 0.4,
    swayPhase: Math.random() * Math.PI * 2,
    swayFreqZ: 0.15 + Math.random() * 0.35,
    swayPhaseZ: Math.random() * Math.PI * 2,
    size: 0.032 + Math.random() * 0.07,
  }))
}

function MistField({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const particles = useMemo(buildMist, [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const jitterX = useRef(new Float32Array(MIST_COUNT))
  const jitterZ = useRef(new Float32Array(MIST_COUNT))
  const geometry = useMemo(() => new THREE.IcosahedronGeometry(1, 0), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: MIST, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  useFrame((state) => {
    const mesh = meshRef.current
    if (!mesh) return
    const calm = easeInOutCubic(THREE.MathUtils.clamp(progressRef.current, 0, 1))
    const speedMult = THREE.MathUtils.lerp(2.6, 0.55, calm)
    const swayMult = THREE.MathUtils.lerp(1.9, 0.4, calm)
    const jitterAmp = THREE.MathUtils.lerp(0.05, 0.004, calm)
    const t = state.clock.elapsedTime
    const jx = jitterX.current
    const jz = jitterZ.current
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]
      jx[i] = (jx[i] + (Math.random() - 0.5) * jitterAmp) * 0.9
      jz[i] = (jz[i] + (Math.random() - 0.5) * jitterAmp) * 0.9
      const frac = (p.riseOffset + (t * p.speed * speedMult) / MIST_RANGE) % 1
      const y = MIST_MIN_Y + frac * MIST_RANGE
      const x = p.x + Math.sin(t * p.swayFreq + p.swayPhase) * p.swayAmp * swayMult + jx[i]
      const z = p.z + Math.cos(t * p.swayFreqZ + p.swayPhaseZ) * p.swayAmp * swayMult * 0.8 + jz[i]
      dummy.position.set(x, y, z)
      dummy.rotation.set(t * 0.1 + i, t * 0.07 + i, 0)
      dummy.scale.setScalar(p.size)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={meshRef} args={[geometry, material, MIST_COUNT]} frustumCulled={false} />
}

function GroundDisc() {
  const geometry = useMemo(() => new THREE.CircleGeometry(2.1, 48), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y - 0.02, 0]} receiveShadow>
      <meshPhysicalMaterial color={SLATE_DEEP} roughness={0.4} metalness={0.05} clearcoat={0.3} clearcoatRoughness={0.5} />
    </mesh>
  )
}

function CairnGroup({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const stones = useMemo(buildStones, [])
  const rippleRef = useRef<RippleHandle>(null)
  const outer = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame(() => {
    if (!outer.current) return
    const targetY = pointer.x * 0.1
    const targetX = -pointer.y * 0.05
    outer.current.rotation.y += (targetY - outer.current.rotation.y) * 0.05
    outer.current.rotation.x += (targetX - outer.current.rotation.x) * 0.05
  })

  return (
    <group ref={outer}>
      <GroundDisc />
      {stones.map((s) => (
        <Stone key={s.id} stone={s} progressRef={progressRef} onSettle={() => rippleRef.current?.spawn()} />
      ))}
      <RippleField ref={rippleRef} />
      <MistField progressRef={progressRef} />
    </group>
  )
}

function CairnScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  return (
    <group>
      <ambientLight intensity={0.55} />
      <directionalLight position={[2, 4, 5]} intensity={1.1} color={MIST} castShadow />
      <directionalLight position={[-3, 1, 3]} intensity={0.45} color={AMBER} />
      <StudioEnvironment tint={AMBER} wallColor={SLATE_DEEP} />
      <CairnGroup progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas via AsymmetricAnchored ─
// (AsymmetricAnchored reads best with left-aligned copy, per shared convention.)

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: MIST }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${AMBER}66`, background: `${AMBER}1a`, color: AMBER }}
      >
        <Sparkles size={13} />
        {data.tagline || 'Find Your Balance'}
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={PALETTE} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: MIST, textShadow: `0 2px 24px ${SLATE_DEEP}e6` }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: 'rgba(234,239,233,0.75)', textShadow: `0 2px 12px ${SLATE_DEEP}e6` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#1B211D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 30% 75%, ${AMBER}1a, transparent 55%), radial-gradient(ellipse at 70% 25%, ${MIST}12, transparent 60%), ${SLATE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#spa-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: SLATE, color: MIST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${SLATE}cc`, borderColor: `${MIST}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: MIST }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: SLATE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL cairn scene: 5 individually-shaped balancing stones settle
          bottom-to-top on scroll, each firing a ripple at the base; asymmetric-
          anchored composition, ambient mist calms as the cairn settles. */}
      <div id="spa-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={PALETTE}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.3, 6.2], fov: 42 }} dpr={[1, 1.75]} shadows>
                <CairnScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={PALETTE}
        title="Spa Services"
        subtitle={`Personalized care for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={PALETTE} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={PALETTE} title="Your Visit, Step by Step" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={PALETTE} title="What Our Guests Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={PALETTE} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Find Your Balance?"
        subline={`Serving ${data.city}, ${data.state} — by appointment, gift cards available`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(234,239,233,0.4)', borderTop: '1px solid rgba(234,239,233,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
