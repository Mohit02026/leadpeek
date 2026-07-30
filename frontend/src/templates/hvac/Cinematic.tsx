import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Snowflake, Flame, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import type { SectionPalette } from '../shared/sections/types'
import ServicesGridCards from '../shared/sections/services/GridCards'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'

gsap.registerPlugin(ScrollTrigger)

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0B1D26'
const EMBER = '#FF6A3D'
const TEAL = '#2FD5C8'
const IVORY = '#F5EFE6'

const palette: SectionPalette = {
  accent: EMBER,
  accent2: TEAL,
  text: IVORY,
  textMuted: `${IVORY}99`,
  surface: `${IVORY}08`,
  surfaceBorder: `${IVORY}14`,
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

// ─── House cross-section geometry ────────────────────────────────────────────

function House() {
  return (
    <group position={[0, -0.3, 0]}>
      {/* base structure */}
      <mesh position={[0, 0, 0]} receiveShadow castShadow>
        <boxGeometry args={[3.4, 2, 1.6]} />
        <meshPhysicalMaterial color={IVORY} roughness={0.35} metalness={0.05} clearcoat={0.15} />
      </mesh>
      {/* roof */}
      <mesh position={[0, 1.25, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.6, 1, 4]} />
        <meshPhysicalMaterial color={EMBER} roughness={0.5} metalness={0} />
      </mesh>
      {/* dividing wall (cross-section split) */}
      <mesh position={[0, 0, 0.81]}>
        <planeGeometry args={[3.4, 2]} />
        <meshPhysicalMaterial color={NAVY} roughness={0.9} transparent opacity={0.55} />
      </mesh>
    </group>
  )
}

// ─── Cursor-driven hot/cold particle systems ─────────────────────────────────

function ZoneParticles({ side, color, count = 260 }: { side: -1 | 1; color: string; count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { pointer } = useThree()

  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = side * (0.3 + Math.random() * 1.5)
      positions[i * 3 + 1] = -1 + Math.random() * 2.4
      positions[i * 3 + 2] = -0.6 + Math.random() * 1.2
      seeds[i] = Math.random() * Math.PI * 2
    }
    return { positions, seeds }
  }, [side, count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color, size: side < 0 ? 0.045 : 0.03, transparent: true, opacity: 0.85, sizeAttenuation: true }),
    [color, side]
  )

  useFrame((state, delta) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    const t = state.clock.elapsedTime
    // pointer.x in [-1, 1]; drives intensity of this zone when cursor is on its side
    const intensity = side < 0 ? THREE.MathUtils.clamp(-pointer.x, 0.15, 1) : THREE.MathUtils.clamp(pointer.x, 0.15, 1)

    for (let i = 0; i < count; i++) {
      const seed = seeds[i]
      if (side < 0) {
        // heat: slow upward drift with gentle sway
        arr[i * 3 + 1] += delta * (0.15 + intensity * 0.25)
        arr[i * 3] += Math.sin(t * 0.6 + seed) * delta * 0.05
        if (arr[i * 3 + 1] > 1.4) arr[i * 3 + 1] = -1
      } else {
        // airflow: crisper faster streaks, mostly horizontal
        arr[i * 3] += delta * (0.4 + intensity * 0.9)
        arr[i * 3 + 1] += Math.sin(t * 2 + seed) * delta * 0.08
        if (arr[i * 3] > 2.1) arr[i * 3] = 0.3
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

function DustMotes({ count = 120 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      arr[i * 3] = -3 + Math.random() * 6
      arr[i * 3 + 1] = -1.5 + Math.random() * 3.5
      arr[i * 3 + 2] = -1 + Math.random() * 3
    }
    return arr
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: IVORY, size: 0.012, transparent: true, opacity: 0.35, sizeAttenuation: true }),
    []
  )

  useFrame((state) => {
    if (!ref.current) return
    ref.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.05) * 0.1
  })

  return (
    <points ref={ref} material={material}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
    </points>
  )
}

function ComfortScene() {
  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 4, 2]} intensity={1.1} color={IVORY} />
      <StudioEnvironment tint={EMBER} wallColor="#0e1a20" />
      <House />
      <ZoneParticles side={-1} color={EMBER} />
      <ZoneParticles side={1} color={TEAL} />
      <DustMotes />
    </>
  )
}

function CinematicHeroPlaceholder({ data }: { data: PageData }) {
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden"
      style={{ background: `radial-gradient(ellipse at 30% 40%, ${EMBER}22, transparent 60%), radial-gradient(ellipse at 70% 60%, ${TEAL}22, transparent 60%), ${NAVY}` }}
    >
      <HeroCopy data={data} />
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-3xl mx-auto px-6 text-center" style={{ color: IVORY }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${TEAL}55`, background: `${TEAL}14`, color: TEAL }}
      >
        <Flame size={13} style={{ color: EMBER }} />
        {data.tagline}
        <Snowflake size={13} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${IVORY}b3` }} className="text-lg max-w-xl mx-auto mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: EMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#0D0D0D] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${IVORY}40`, color: IVORY }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: IVORY }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${IVORY}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: IVORY }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: EMBER }}
            className="inline-flex items-center gap-2 text-[#0D0D0D] font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL house cross-section */}
      <PerfShell placeholder={<CinematicHeroPlaceholder data={data} />} minHeight="100vh">
        <div className="relative w-full h-full">
          <Canvas camera={{ position: [0, 0.5, 5.5], fov: 45 }} dpr={[1, 1.75]}>
            <ComfortScene />
          </Canvas>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="pointer-events-auto">
              <HeroCopy data={data} />
            </div>
          </div>
        </div>
      </PerfShell>

      {/* Trust strip — TR1 CounterStrip, the same real numbers this file already hardcoded */}
      <CounterStrip
        palette={palette}
        stats={[
          { label: 'SEER Rating', target: 20, suffix: '+' },
          { label: '5-Star Reviews', target: 480, suffix: '+' },
          { label: 'Years Experience', target: 18 },
          { label: 'Same-Day Response', target: 100, suffix: '%' },
        ]}
      />

      {/* Services — S1 GridCards */}
      <ServicesGridCards
        items={data.services}
        palette={palette}
        icons={[Flame, Snowflake, ShieldCheck]}
        title="Comfort, Engineered"
        subtitle={`Heating and cooling services for ${data.city}, ${data.state}`}
        id="services"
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

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Customers Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready for Year-Round Comfort?"
        subline={`Serving ${data.city}, ${data.state} — call now for fast service`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${IVORY}66`, borderTop: `1px solid ${IVORY}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
