import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Zap, ShieldCheck, Clock } from 'lucide-react'
import { PerfShell } from '../shared/PerfShell'
import type { PageData } from '../../components/LandingPage'
import FramedObject from '../shared/hero/FramedObject'
import type { SectionPalette } from '../shared/sections/types'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BadgeRowBenefits from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import TrustBadgeRow from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

gsap.registerPlugin(ScrollTrigger)

const HEAD_FONT = "'Space Grotesk Variable', system-ui, sans-serif"
const BODY_FONT = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#0B0F14'
const AMBER = '#F4A300'
const VOLT_BLUE = '#2E5EFF'
const COOL_WHITE = '#E8ECEF'
const COPPER = '#C97A3D'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: VOLT_BLUE,
  text: COOL_WHITE,
  textMuted: 'rgba(232,236,239,0.7)',
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.10)',
  pageBg: CHARCOAL,
  displayFont: HEAD_FONT,
  bodyFont: BODY_FONT,
}

// ─── WebGL breaker panel scene ────────────────────────────────────────────────

interface BreakerProps {
  position: [number, number, number]
  index: number
  onHover: (index: number | null) => void
  hovered: boolean
}

function Breaker({ position, index, onHover, hovered }: BreakerProps) {
  return (
    <group position={position}>
      <mesh
        onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(index) }}
        onPointerOut={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(null) }}
      >
        <boxGeometry args={[0.32, 0.55, 0.18]} />
        <meshPhysicalMaterial
          color={hovered ? '#2a2a2a' : '#111111'}
          metalness={0.1}
          roughness={0.8}
          emissive={hovered ? AMBER : '#000000'}
          emissiveIntensity={hovered ? 0.35 : 0}
        />
      </mesh>
      {/* switch lever */}
      <mesh position={[0, hovered ? 0.08 : 0.02, 0.11]}>
        <boxGeometry args={[0.1, 0.2, 0.05]} />
        <meshPhysicalMaterial color="#1a1a1a" metalness={0.15} roughness={0.75} />
      </mesh>
      {hovered && (
        <Html center distanceFactor={6} position={[0, 0.5, 0.2]} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              fontFamily: BODY_FONT, background: 'rgba(11,15,20,0.92)', color: COOL_WHITE,
              padding: '4px 10px', borderRadius: 6, fontSize: 11, whiteSpace: 'nowrap',
              border: `1px solid ${AMBER}55`,
            }}
          >
            Breaker {index + 1}
          </div>
        </Html>
      )}
    </group>
  )
}

function CurrentPulse({ busbarLength }: { busbarLength: number }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const materialRef = useRef<THREE.MeshStandardMaterial>(null)
  const uniforms = useMemo(() => ({ t: 0 }), [])

  useFrame((_, delta) => {
    uniforms.t = (uniforms.t + delta * 0.35) % 1
    if (meshRef.current) {
      meshRef.current.position.x = -busbarLength / 2 + uniforms.t * busbarLength
    }
    if (materialRef.current) {
      // pulse brightness so it reads as a traveling charge, not a static dot
      const pulse = 0.6 + Math.sin(uniforms.t * Math.PI) * 1.4
      materialRef.current.emissiveIntensity = pulse
    }
  })

  return (
    <mesh ref={meshRef} position={[0, 0.62, 0.09]}>
      <sphereGeometry args={[0.06, 12, 12]} />
      <meshStandardMaterial ref={materialRef} color={VOLT_BLUE} emissive={VOLT_BLUE} emissiveIntensity={1} toneMapped={false} />
    </mesh>
  )
}

function PanelScene() {
  const groupRef = useRef<THREE.Group>(null)
  const { pointer } = useThree()
  const [hoveredBreaker, setHoveredBreaker] = useState<number | null>(null)
  const targetRotation = useRef({ x: 0, y: 0 })

  useFrame(() => {
    if (!groupRef.current) return
    targetRotation.current.y = pointer.x * 0.18
    targetRotation.current.x = -pointer.y * 0.1
    groupRef.current.rotation.y += (targetRotation.current.y - groupRef.current.rotation.y) * 0.05
    groupRef.current.rotation.x += (targetRotation.current.x - groupRef.current.rotation.x) * 0.05
  })

  const busbarLength = 2.4
  const breakerCount = 6

  return (
    <group ref={groupRef}>
      {/* panel backplate */}
      <mesh position={[0, 0, -0.15]}>
        <boxGeometry args={[3, 2, 0.15]} />
        <meshPhysicalMaterial color="#3a3d42" metalness={0.8} roughness={0.35} />
      </mesh>

      {/* copper busbars */}
      <mesh position={[0, 0.62, 0.05]}>
        <cylinderGeometry args={[0.045, 0.045, busbarLength, 16]} />
        <meshPhysicalMaterial color={COPPER} metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.35, 0.05]}>
        <cylinderGeometry args={[0.045, 0.045, busbarLength, 16]} />
        <meshPhysicalMaterial color={COPPER} metalness={0.85} roughness={0.3} />
      </mesh>

      <CurrentPulse busbarLength={busbarLength} />

      {/* breakers */}
      {Array.from({ length: breakerCount }).map((_, i) => (
        <Breaker
          key={i}
          index={i}
          position={[-1.0 + i * 0.4, -0.35, 0.05]}
          onHover={setHoveredBreaker}
          hovered={hoveredBreaker === i}
        />
      ))}
    </group>
  )
}

function BreakerPanelCanvas() {
  return (
    <Canvas camera={{ position: [0, 0, 4.2], fov: 40 }} dpr={[1, 1.75]} gl={{ antialias: true }}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 4, 5]} intensity={1.2} color={AMBER} />
      <directionalLight position={[-3, -2, 3]} intensity={0.5} color={VOLT_BLUE} />
      <StudioEnvironment tint={AMBER} wallColor="#14171c" />
      <PanelScene />
    </Canvas>
  )
}

function HeroPlaceholder() {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{ background: 'radial-gradient(ellipse 70% 60% at 50% 40%, rgba(244,163,0,0.10) 0%, transparent 65%), linear-gradient(180deg, #0B0F14 0%, #0E1420 60%, #0B0F14 100%)' }}
    />
  )
}

// ─── Hero copy — left/majority-width beside the framed breaker panel ─────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="w-full max-w-xl text-left flex flex-col items-start">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: 'rgba(244,163,0,0.3)', color: AMBER, backgroundColor: 'rgba(11,15,20,0.55)' }}
      >
        <Zap size={13} strokeWidth={2.5} />
        {data.tagline}
      </div>
      <h1
        style={{ fontFamily: HEAD_FONT, color: COOL_WHITE }}
        className="text-4xl md:text-6xl font-semibold leading-[1.08] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p className="text-lg leading-relaxed max-w-xl mb-10" style={{ color: 'rgba(232,236,239,0.75)' }}>
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ backgroundColor: AMBER, color: CHARCOAL }}
          className="font-semibold px-8 py-4 rounded-md text-base hover:brightness-110 transition-all shadow-lg"
        >
          {data.hero.cta}
        </a>
        <a
          href="#services"
          className="font-semibold px-8 py-4 rounded-md text-base border transition-colors"
          style={{ borderColor: 'rgba(232,236,239,0.35)', color: COOL_WHITE, backgroundColor: 'rgba(11,15,20,0.4)' }}
        >
          View Services
        </a>
      </div>
    </div>
  )
}

export default function Cinematic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: BODY_FONT, backgroundColor: CHARCOAL, color: COOL_WHITE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ backgroundColor: 'rgba(11,15,20,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: HEAD_FONT, color: COOL_WHITE }} className="font-semibold text-lg tracking-tight">
            {data.business_name}
          </span>
          <a
            href={`tel:${data.phone}`}
            style={{ backgroundColor: AMBER, color: CHARCOAL }}
            className="font-semibold text-sm px-5 py-2.5 rounded-md hover:brightness-110 transition-all inline-flex items-center gap-2"
          >
            <Phone size={15} strokeWidth={2.5} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H4 FramedObject: WebGL breaker panel contained in a bordered frame, copy beside it */}
      <FramedObject
        palette={palette}
        minHeight="90vh"
        frameSide="right"
        copy={<HeroCopy data={data} />}
        visual={
          <PerfShell placeholder={<HeroPlaceholder />} minHeight="100%" className="h-full">
            <BreakerPanelCanvas />
          </PerfShell>
        }
      />

      {/* Trust strip — TR2 BadgeRow, adapted from real hardcoded phrases already in this file */}
      <TrustBadgeRow
        badges={[
          { label: 'Licensed Electricians', icon: ShieldCheck },
          { label: 'Ready When You Need Us', icon: Clock },
        ]}
        palette={palette}
      />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        palette={palette}
        icons={[Zap]}
        title="Our Services"
        subtitle={`Licensed electrical work in ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BadgeRowBenefits items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Frequently Asked Questions" />

      {/* CTA Banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Get Started?"
        subline={`Serving ${data.city}, ${data.state} — licensed electricians ready when you need them.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs border-t" style={{ borderColor: 'rgba(232,236,239,0.08)', color: 'rgba(232,236,239,0.4)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
