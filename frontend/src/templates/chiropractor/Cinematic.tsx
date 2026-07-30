import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, ShieldCheck, BadgeCheck, Activity, HeartPulse, Bone, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0C1A2E'
const NAVY_DEEP = '#080F1C'
const TENSION = '#F97316'
const CALM = '#06B6D4'
const SILVER = '#E8EAED'
const DISK = '#1C2A40'
const CLOUD = 'rgba(232,236,239,0.75)'

const palette: SectionPalette = {
  accent: CALM,
  accent2: TENSION,
  text: SILVER,
  textMuted: 'rgba(232,236,239,0.75)',
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Bone, Activity, HeartPulse, ShieldCheck, Sparkles, BadgeCheck]

const TRUST_STATS = [
  { label: 'Years in Practice', target: 16, suffix: '+' },
  { label: 'Patients Treated', target: 8400, suffix: '+' },
  { label: '5-Star Reviews', target: 720, suffix: '+' },
  { label: 'Insurance Plans Accepted', target: 30, suffix: '+' },
]

// ─── Scroll-driven vertebral column — misaligned → aligned, tension → calm ────

const VERTEBRA_COUNT = 9
const STAGGER = 0.085
const WINDOW = 0.24

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

interface ReleaseParticle {
  active: boolean
  position: THREE.Vector3
  velocity: THREE.Vector3
  life: number
  maxLife: number
}

const MAX_PARTICLES = 80

function SpineColumn({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const vertebraRefs = useRef<(THREE.Group | null)[]>([])
  const tensionMeshRefs = useRef<(THREE.Mesh | null)[]>([])
  const connectorRefs = useRef<(THREE.Mesh | null)[]>([])
  const lockedRef = useRef<boolean[]>(new Array(VERTEBRA_COUNT).fill(false))
  const particlesRef = useRef<ReleaseParticle[]>(
    Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
    }))
  )
  const particlePointsRef = useRef<THREE.Points>(null)

  const amberColor = useMemo(() => new THREE.Color(TENSION), [])
  const cyanColor = useMemo(() => new THREE.Color(CALM), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])

  // i=0 is the bottom of the column (lumbar — largest vertebrae in real
  // anatomy), i=VERTEBRA_COUNT-1 is the top (cervical — smallest). Tapering
  // the radius and using a genuine double-curve (S-shape, not a single sine
  // hump) for the misaligned rest state is what makes this read as a spine
  // rather than a row of identical beads.
  const { misalignedX, yPos, radii } = useMemo(() => {
    const misalignedX: number[] = []
    const yPos: number[] = []
    const radii: number[] = []
    for (let i = 0; i < VERTEBRA_COUNT; i++) {
      const t = i / (VERTEBRA_COUNT - 1)
      misalignedX.push(Math.sin(t * Math.PI * 2 + 0.15) * 0.38 * (1 - t * 0.35))
      yPos.push(-1.7 + t * 3.4)
      radii.push(THREE.MathUtils.lerp(0.42, 0.24, t))
    }
    return { misalignedX, yPos, radii }
  }, [])

  const particleGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(MAX_PARTICLES * 3)
    for (let i = 0; i < MAX_PARTICLES; i++) positions[i * 3 + 1] = -999
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [])

  const particleMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: new THREE.Color(CALM),
        size: 0.05,
        transparent: true,
        opacity: 0.85,
        sizeAttenuation: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    []
  )

  function spawnBurst(origin: THREE.Vector3) {
    const pool = particlesRef.current
    let spawned = 0
    for (let i = 0; i < pool.length && spawned < 10; i++) {
      const p = pool[i]
      if (p.active) continue
      p.active = true
      p.position.copy(origin)
      const angle = Math.random() * Math.PI * 2
      const speed = 0.5 + Math.random() * 0.6
      p.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed * 0.6 + 0.3, (Math.random() - 0.5) * speed)
      p.life = 0
      p.maxLife = 0.7 + Math.random() * 0.4
      spawned++
    }
  }

  useFrame((state, delta) => {
    const progress = progressRef.current
    const t = state.clock.elapsedTime

    for (let i = 0; i < VERTEBRA_COUNT; i++) {
      const start = i * STAGGER
      const local = THREE.MathUtils.clamp((progress - start) / WINDOW, 0, 1)
      const eased = easeInOutCubic(local)
      const group = vertebraRefs.current[i]
      if (group) {
        group.position.x = THREE.MathUtils.lerp(misalignedX[i], 0, eased)
      }
      const tensionMesh = tensionMeshRefs.current[i]
      if (tensionMesh) {
        const mat = tensionMesh.material as THREE.MeshStandardMaterial
        scratchColor.copy(amberColor).lerp(cyanColor, eased)
        mat.color.copy(scratchColor)
        mat.emissive.copy(scratchColor)
        const pulse = 1 + Math.sin(t * 2.2 + i * 0.8) * 0.18
        mat.emissiveIntensity = THREE.MathUtils.lerp(2.4, 0.85, eased) * pulse
      }

      if (eased > 0.96 && !lockedRef.current[i] && group) {
        lockedRef.current[i] = true
        spawnBurst(new THREE.Vector3(group.position.x, yPos[i], 0.28))
      } else if (eased < 0.5 && lockedRef.current[i]) {
        lockedRef.current[i] = false
      }
    }

    // connector rods linking adjacent vertebrae
    for (let i = 0; i < VERTEBRA_COUNT - 1; i++) {
      const a = vertebraRefs.current[i]
      const b = vertebraRefs.current[i + 1]
      const connector = connectorRefs.current[i]
      if (a && b && connector) {
        const ax = a.position.x
        const bx = b.position.x
        const ay = yPos[i]
        const by = yPos[i + 1]
        const dx = bx - ax
        const dy = by - ay
        const dist = Math.hypot(dx, dy)
        connector.position.set((ax + bx) / 2, (ay + by) / 2, 0)
        connector.scale.y = dist
        connector.rotation.z = Math.atan2(-dx, dy)
      }
    }

    // particle physics
    const posAttr = particleGeometry.getAttribute('position') as THREE.BufferAttribute
    const pool = particlesRef.current
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]
      if (!p.active) {
        posAttr.setXYZ(i, 0, -999, 0)
        continue
      }
      p.velocity.y -= delta * 0.4
      p.position.addScaledVector(p.velocity, delta)
      p.life += delta
      if (p.life >= p.maxLife) {
        p.active = false
        posAttr.setXYZ(i, 0, -999, 0)
        continue
      }
      posAttr.setXYZ(i, p.position.x, p.position.y, p.position.z)
    }
    posAttr.needsUpdate = true
  })

  return (
    <group>
      {Array.from({ length: VERTEBRA_COUNT }).map((_, i) => (
        <group key={i} ref={(el) => { vertebraRefs.current[i] = el }} position={[misalignedX[i], yPos[i], 0]}>
          {/* Vertebral body — tapered per index (lumbar/bottom largest, cervical/top smallest) */}
          <mesh scale={[1, 0.42, 0.8]} castShadow receiveShadow>
            <sphereGeometry args={[radii[i], 20, 16]} />
            <meshPhysicalMaterial color={SILVER} metalness={0.55} roughness={0.22} clearcoat={0.6} clearcoatRoughness={0.2} />
          </mesh>
          {/* Spinous process — the small bony spike pointing back, the one
              recognizably "vertebra" feature rather than a plain lozenge.
              Cone default-points +Y; rotating -90° about X points it -Z (back). */}
          <mesh position={[0, -radii[i] * 0.1, -radii[i] * 0.85]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
            <coneGeometry args={[radii[i] * 0.3, radii[i] * 1.1, 6]} />
            <meshPhysicalMaterial color={SILVER} metalness={0.5} roughness={0.3} clearcoat={0.4} />
          </mesh>
          <mesh ref={(el) => { tensionMeshRefs.current[i] = el }} position={[0, 0, radii[i] * 0.85]}>
            <sphereGeometry args={[0.085, 16, 16]} />
            <meshStandardMaterial color={TENSION} emissive={TENSION} emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: VERTEBRA_COUNT - 1 }).map((_, i) => (
        <mesh key={i} ref={(el) => { connectorRefs.current[i] = el }}>
          <cylinderGeometry args={[0.045, 0.045, 1, 8]} />
          <meshPhysicalMaterial color={DISK} roughness={0.75} metalness={0.1} />
        </mesh>
      ))}
      <points ref={particlePointsRef} geometry={particleGeometry} material={particleMaterial} />
    </group>
  )
}

function SpineScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.16
    const targetX = -pointer.y * 0.08
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 4, 5]} intensity={1.1} color={SILVER} castShadow />
      <directionalLight position={[-4, 1, 2]} intensity={0.6} color={TENSION} />
      <directionalLight position={[4, -1, 3]} intensity={0.7} color={CALM} />
      <StudioEnvironment tint={CALM} wallColor={NAVY} />
      <SpineColumn progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — rendered as the anchored `copy` corner of AsymmetricAnchored ─

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${CALM}55`, background: 'rgba(8,15,28,0.55)', color: CALM, backdropFilter: 'blur(4px)' }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Board-Certified Chiropractic Care
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: SILVER, textShadow: '0 2px 24px rgba(8,15,28,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CLOUD, textShadow: '0 2px 12px rgba(8,15,28,0.9)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CALM }}
          className="inline-flex items-center justify-center gap-2 text-[#0C1A2E] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SILVER}30`, color: SILVER }}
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
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, rgba(6,182,212,0.12) 0%, transparent 65%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    />
  )
}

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

  const heroVisual = (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0, 0, 7], fov: 42 }} dpr={[1, 1.75]} shadows>
        <SpineScene progressRef={progressRef} />
      </Canvas>
    </div>
  )

  const heroBlock = (
    <AsymmetricAnchored
      palette={palette}
      anchor="bottom-left"
      minHeight="100vh"
      visual={
        <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
          {heroVisual}
        </PerfShell>
      }
      copy={<HeroCopy data={data} />}
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(12,26,46,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CALM, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — asymmetric-anchored: WebGL scroll-driven spine realignment fills
          the frame, copy anchored to the bottom-left corner. Pinned across a
          tall scroll section so the vertebrae straighten one-by-one as the
          user scrolls, each tension zone fading amber/red → cyan and releasing
          a burst of particles as it locks into place. Under reduced motion,
          PerfShell never mounts the Canvas, so we skip the tall pin section
          entirely and render a normal hero. */}
      {reducedMotion ? (
        heroBlock
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '340vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">
            {heroBlock}
          </div>
        </section>
      )}

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={TRUST_STATS} palette={palette} />

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        palette={palette}
        icons={SERVICE_ICONS}
        title="Care That Realigns You"
        subtitle={`Chiropractic treatments for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Patients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA — C3 BoldTypography */}
      <BoldTypography
        headline="Ready to Feel Aligned Again?"
        subline={`Serving ${data.city}, ${data.state} — most insurance plans accepted, call now`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(232,236,239,0.4)', borderTop: '1px solid rgba(232,236,239,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
