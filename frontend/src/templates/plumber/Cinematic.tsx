import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Wrench, Droplets, CheckCircle2 } from 'lucide-react'
import type { Group } from 'three'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import type { SectionPalette } from '../shared/sections/types'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import TestimonialGridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'

gsap.registerPlugin(ScrollTrigger)

const NAVY = '#0A1F33'
const TEAL = '#0E7C86'
const COPPER = '#C77B3B'
const CREAM = '#F4F1EA'
const AQUA = '#2ED9C3'

const DISPLAY_FONT = "'Fraunces Variable', serif"
const BODY_FONT = "'InterVariable', system-ui, sans-serif"

const palette: SectionPalette = {
  accent: AQUA,
  accent2: TEAL,
  text: CREAM,
  textMuted: 'rgba(244,241,234,0.75)',
  surface: 'rgba(244,241,234,0.04)',
  surfaceBorder: 'rgba(199,123,59,0.2)',
  pageBg: NAVY,
  displayFont: DISPLAY_FONT,
  bodyFont: BODY_FONT,
}

// ─── 3D Hero Scene ────────────────────────────────────────────────────────

function WrenchPipeRig() {
  const group = useRef<Group>(null)
  const { pointer } = useThree()

  useFrame((_, delta) => {
    if (!group.current) return
    group.current.rotation.y += delta * 0.15
    const targetX = pointer.y * 0.25
    const targetZ = -pointer.x * 0.25
    group.current.rotation.x += (targetX - group.current.rotation.x) * 0.04
    group.current.rotation.z += (targetZ - group.current.rotation.z) * 0.04
  })

  return (
    <group ref={group}>
      {/* Copper pipe */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.55, 0.55, 3.2, 48]} />
        <meshPhysicalMaterial color={COPPER} metalness={0.9} roughness={0.25} />
      </mesh>
      {/* Pipe fitting collar */}
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0, 0]}>
        <cylinderGeometry args={[0.72, 0.72, 0.5, 48]} />
        <meshPhysicalMaterial color={COPPER} metalness={0.9} roughness={0.18} />
      </mesh>
      {/* Chrome wrench jaw — torus suggesting the wrench head clamped on the fitting */}
      <mesh rotation={[Math.PI / 2, 0.3, 0]} position={[0, 0.1, 0.1]}>
        <torusGeometry args={[1.15, 0.22, 32, 64, Math.PI * 1.35]} />
        <meshPhysicalMaterial color="#e8ecef" metalness={1} roughness={0.1} />
      </mesh>
      {/* Wrench handle */}
      <mesh rotation={[0, 0, -0.6]} position={[1.6, -1.2, 0.3]}>
        <cylinderGeometry args={[0.16, 0.2, 2.4, 32]} />
        <meshPhysicalMaterial color="#e8ecef" metalness={1} roughness={0.12} />
      </mesh>
      {/* Water droplets */}
      {[[-1.4, 0.9, 0.6, 0.18], [1.1, 1.3, -0.4, 0.12], [-0.6, -1.1, 0.8, 0.1]].map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]}>
          <sphereGeometry args={[s, 24, 24]} />
          <meshPhysicalMaterial
            color={TEAL}
            metalness={0.1}
            roughness={0.05}
            transmission={0.85}
            thickness={0.5}
            ior={1.33}
          />
        </mesh>
      ))}
    </group>
  )
}

function HeroScene() {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 42 }} dpr={[1, 1.75]} gl={{ antialias: true }}>
      <ambientLight intensity={0.4} />
      <spotLight position={[5, 5, 5]} intensity={1.2} color={AQUA} />
      <spotLight position={[-5, -3, 4]} intensity={0.6} color={COPPER} />
      <StudioEnvironment tint={AQUA} wallColor="#0d1e26" />
      <WrenchPipeRig />
    </Canvas>
  )
}

// ─── Hero copy — left-aligned to sit beside the visual in SplitScreen ────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="w-full max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm mb-8 border"
        style={{ background: 'rgba(244,241,234,0.08)', borderColor: 'rgba(46,217,195,0.4)', color: AQUA }}
      >
        <Droplets size={14} />
        {data.tagline}
      </div>
      <h1
        style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, color: CREAM }}
        className="text-4xl md:text-6xl leading-tight mb-6"
      >
        {data.hero.headline}
      </h1>
      <p className="text-lg max-w-xl mb-10 leading-relaxed" style={{ color: 'rgba(244,241,234,0.75)' }}>
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          className="font-bold px-8 py-4 rounded-full text-base transition-transform hover:scale-105 shadow-lg"
          style={{ background: AQUA, color: NAVY }}
        >
          {data.hero.cta}
        </a>
        <a
          href="#services"
          className="border font-semibold px-8 py-4 rounded-full text-base transition-colors hover:bg-white/10"
          style={{ borderColor: 'rgba(244,241,234,0.35)', color: CREAM }}
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

// ─── Scroll-reveal helper (GSAP) ──────────────────────────────────────────

function useStagger(selector: string, deps: unknown[] = []) {
  const ref = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (reducedMotion || !ref.current) return
    const items = ref.current.querySelectorAll(selector)
    if (!items.length) return
    const ctx = gsap.context(() => {
      gsap.fromTo(
        items,
        { opacity: 0, y: 32 },
        {
          opacity: 1,
          y: 0,
          duration: 0.6,
          stagger: 0.08,
          ease: 'power2.out',
          scrollTrigger: { trigger: ref.current, start: 'top 80%' },
        }
      )
    }, ref)
    return () => ctx.revert()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, ...deps])

  return ref
}

export default function Cinematic({ data }: { data: PageData }) {
  const testimonialsRef = useStagger('.testimonial-card', [data.testimonials.length])
  const [hasPhone] = useState(() => Boolean(data.phone))

  return (
    <div style={{ fontFamily: BODY_FONT, background: NAVY, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,31,51,0.85)', borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY_FONT, fontWeight: 600 }} className="text-lg tracking-tight">
            {data.business_name}
          </span>
          <a
            href={`tel:${data.phone}`}
            className="flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-colors"
            style={{ background: AQUA, color: NAVY }}
          >
            <Phone size={15} strokeWidth={2.5} />
            {hasPhone ? data.phone : 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: WebGL wrench/pipe rig on one half, copy on the other */}
      <SplitScreen
        palette={palette}
        minHeight="90vh"
        visualSide="right"
        copy={<HeroCopy data={data} />}
        visual={
          <PerfShell
            minHeight="100%"
            placeholder={<div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${NAVY}, ${TEAL})` }} />}
          >
            <HeroScene />
          </PerfShell>
        }
      />

      {/* Trust strip — TR1 CounterStrip (only real hardcoded number in the prior badges was the 5-star rating) */}
      <CounterStrip stats={[{ label: 'Star Rating', target: 5 }]} palette={palette} />

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        items={data.services}
        palette={palette}
        icons={[Wrench, Droplets, CheckCircle2]}
        title="What We Do"
        subtitle={`Professional plumbing services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T1 GridCards */}
      <div ref={testimonialsRef}>
        <TestimonialGridCards items={data.testimonials} palette={palette} title="What Neighbors Say" />
      </div>

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA Banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready for Reliable Plumbing?"
        subline={`Serving ${data.city}, ${data.state} — call us today`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs border-t" style={{ borderColor: 'rgba(244,241,234,0.1)', color: 'rgba(244,241,234,0.5)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
