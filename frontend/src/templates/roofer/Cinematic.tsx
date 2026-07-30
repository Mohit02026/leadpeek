import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, ShieldCheck, CloudRain, BadgeCheck, HomeIcon, Star } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import Checklist from '../shared/sections/benefits/Checklist'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1C2027'
const CEDAR = '#8B5A2B'
const STORM = '#3D6B8C'
const STONE = '#E8E4DC'

// Shared section palette — built from this file's own color consts, reused
// across every shared section/hero component call below.
const palette: SectionPalette = {
  accent: CEDAR,
  accent2: STORM,
  text: STONE,
  textMuted: `${STONE}cc`,
  surface: `${STONE}08`,
  surfaceBorder: `${STONE}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}


// TR3 Integrated — no separate trust-stat section; the trust signals that
// used to live in the counter strip are folded into the hero as short badges.
const trustBadges: TrustBadgeDef[] = [
  { label: '22+ Years Experience', icon: BadgeCheck },
  { label: '3,400+ Roofs Installed', icon: HomeIcon },
  { label: '510+ 5-Star Reviews', icon: Star },
  { label: '25-Year Warranty', icon: ShieldCheck },
]

// ─── Exploded roof cross-section geometry ────────────────────────────────────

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

function RoofLayers({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  const shingles = useRef<THREE.Mesh>(null)
  const underlayment = useRef<THREE.Mesh>(null)
  const decking = useRef<THREE.Mesh>(null)
  const { pointer } = useThree()

  useFrame((_, delta) => {
    const p = scrollProgress.current
    // base separation + scroll-driven additional separation
    const sep = 0.35 + p * 1.1
    if (shingles.current) shingles.current.position.y = sep * 2
    if (underlayment.current) underlayment.current.position.y = sep
    if (decking.current) decking.current.position.y = 0

    // cursor-driven parallax tilt on whole group
    if (group.current) {
      const targetX = THREE.MathUtils.clamp(pointer.y * 0.15, -0.2, 0.2)
      const targetY = THREE.MathUtils.clamp(pointer.x * 0.2, -0.25, 0.25)
      group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -0.35 + targetX, 4, delta)
      group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, targetY, 4, delta)
    }
  })

  return (
    <group ref={group} rotation={[-0.35, 0, 0]}>
      {/* decking (bottom, warm wood) */}
      <mesh ref={decking} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.14, 2.2]} />
        <meshPhysicalMaterial color="#A9772F" roughness={0.6} metalness={0.02} clearcoat={0.1} />
      </mesh>
      {/* underlayment (middle, cedar tone) */}
      <mesh ref={underlayment} castShadow receiveShadow>
        <boxGeometry args={[3.3, 0.09, 2.1]} />
        <meshPhysicalMaterial color={CEDAR} roughness={0.5} metalness={0.03} clearcoat={0.2} />
      </mesh>
      {/* shingle layer (top, dark charcoal, ridged via segments) */}
      <mesh ref={shingles} castShadow receiveShadow>
        <boxGeometry args={[3.2, 0.1, 2, 12, 1, 8]} />
        <meshPhysicalMaterial color="#22262d" roughness={0.7} metalness={0.05} clearcoat={0.15} />
      </mesh>
    </group>
  )
}

/** Rain/hail particles impacting and deflecting off the top shingle layer. */
function RainDeflection({ count = 400 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const impactY = 0.9 // approximate top-of-shingle height once separated

  const { positions, velocities, phase } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const velocities = new Float32Array(count)
    const phase = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -2 + Math.random() * 4
      positions[i * 3 + 1] = Math.random() * 6
      positions[i * 3 + 2] = -1.5 + Math.random() * 3
      velocities[i] = 2 + Math.random() * 2.5
      phase[i] = Math.random()
    }
    return { positions, velocities, phase }
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: '#D6E6F0', size: 0.02, transparent: true, opacity: 0.75, sizeAttenuation: true }),
    []
  )

  useFrame((_, delta) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      if (arr[idx + 1] > impactY) {
        arr[idx + 1] -= velocities[i] * delta
      } else {
        // deflect: kick sideways and reset upward after impact
        phase[i] += delta
        arr[idx] += Math.sin(phase[i] * 8 + i) * delta * 1.5
        arr[idx + 1] -= delta * 0.5
        if (arr[idx + 1] < impactY - 0.4) {
          arr[idx] = -2 + Math.random() * 4
          arr[idx + 1] = 5 + Math.random() * 2
          arr[idx + 2] = -1.5 + Math.random() * 3
        }
      }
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

function RoofScene({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 2]} intensity={1.2} color={STONE} castShadow />
      <StudioEnvironment tint={STORM} wallColor="#12151a" />
      <RoofLayers scrollProgress={scrollProgress} />
      <RainDeflection />
    </>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment now comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: STONE }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${STORM}66`, background: `${STORM}1a`, color: STORM }}
      >
        <ShieldCheck size={13} />
        {data.tagline}
        <CloudRain size={13} />
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${STONE}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CEDAR }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${STONE}40`, color: STONE }}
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
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 30% 40%, ${STORM}22, transparent 60%), radial-gradient(ellipse at 70% 60%, ${CEDAR}22, transparent 60%), ${CHARCOAL}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#roofer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: STONE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${STONE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: STONE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CEDAR }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL exploded roof cross-section, asymmetric-anchored composition */}
      <div id="roofer-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 1.4, 5.5], fov: 45 }} dpr={[1, 1.75]} shadows>
                <RoofScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        items={data.services}
        palette={palette}
        title="Built to Weather Anything"
        subtitle={`Roofing services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Protect What Matters Most"
        subline={`Serving ${data.city}, ${data.state} — free inspection, fast estimates`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${STONE}66`, borderTop: `1px solid ${STONE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
