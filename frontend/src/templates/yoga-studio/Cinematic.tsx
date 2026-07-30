import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, GraduationCap, Users, CalendarClock, Leaf, Wind, Sunrise, Heart, Sparkles, Infinity as InfinityIcon } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import SplitScreen from '../shared/hero/SplitScreen'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const TEAL = '#16211E'
const TEAL_DEEP = '#0D1512'
const TERRACOTTA = '#C97B5A'
const CREAM = '#F0E6D8'
const TEXT = CREAM
const TEXT_MUTED = 'rgba(240,230,216,0.7)'
// Muted, desaturated sage-teal — the ribbon's color while still tense/rigid,
// lerped toward TERRACOTTA as it settles into a smooth flowing loop.
const TENSE = '#54655D'

const palette: SectionPalette = {
  accent: TERRACOTTA,
  accent2: CREAM,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: TEAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Instructors', icon: GraduationCap },
  { label: 'All-Levels Classes Welcome', icon: Users },
  { label: 'Drop-In & Membership Options', icon: CalendarClock },
]

const serviceIcons = [Leaf, Wind, Sunrise, Heart, Sparkles, InfinityIcon]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Flow" — a single glowing CLOSED-LOOP ribbon (a TubeGeometry threaded
// along a closed CatmullRomCurve3). The curve's own control points start in a
// jagged, irregular arrangement — sharp radius/depth swings around the loop,
// reading as tension/rigidity — and lerp toward a gentle, continuous flowing
// loop (a soft rounded shape with the faintest two-lobe/figure-eight lean) as
// the user scrolls. This is a genuine shape-morph of the curve's control
// points: the loop never opens or breaks apart, and there is no particle pool
// anywhere. Mechanically distinct from Veterinarian's OPEN heartbeat line
// (amplitude/frequency decay on a line with two loose ends) and from Massage
// Therapist's knots-dissolving-into-particles (a dissolution effect, not a
// single continuous loop). An independent slow ambient "breathing" glow —
// emissive intensity oscillating on its own clock-time cycle, decoupled from
// scroll — layers a breath rhythm on top that keeps going regardless of
// scroll position. Zero human figures/poses/silhouettes anywhere: just the
// ribbon loop and a soft backdrop glow. ─────────────────────────────────────

const LOOP_POINTS = 12
const R_BASE = 1.7

function buildAngles(n: number) {
  return Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2)
}

// Jagged (tense) control-point offsets — large, irregular per-point radius
// and out-of-plane swings so the Catmull-Rom curve through them reads as
// kinked/rigid rather than smooth. Random per-instance jitter is decorative
// only, matching the project's existing precedent for this kind of shape.
function buildJaggedOffsets(n: number) {
  const radii: number[] = []
  const zs: number[] = []
  for (let i = 0; i < n; i++) {
    radii.push(R_BASE * (1 + (Math.random() - 0.5) * 1.05))
    zs.push((Math.random() - 0.5) * 1.15)
  }
  return { radii, zs }
}

// Smooth (flowing) control-point offsets — a gentle, continuous, deterministic
// two-lobe radius modulation (a soft figure-eight lean rather than a plain
// circle) plus a shallow single-cycle depth wave. Continuous and analytic, no
// per-point jitter, so the resulting curve reads as calm and unbroken.
function buildSmoothOffsets(angles: number[]) {
  const phase = Math.random() * Math.PI * 2
  const radii = angles.map((a) => R_BASE * (1 + 0.14 * Math.sin(a * 2 + phase)))
  const zs = angles.map((a) => R_BASE * 0.06 * Math.sin(a + phase))
  return { radii, zs }
}

function buildLoopGeometry(
  eased: number,
  angles: number[],
  jaggedR: number[],
  jaggedZ: number[],
  smoothR: number[],
  smoothZ: number[]
) {
  const points = angles.map((angle, i) => {
    const r = THREE.MathUtils.lerp(jaggedR[i], smoothR[i], eased)
    const z = THREE.MathUtils.lerp(jaggedZ[i], smoothZ[i], eased)
    return new THREE.Vector3(r * Math.cos(angle), r * Math.sin(angle), z)
  })
  const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5)
  const tubeRadius = THREE.MathUtils.lerp(0.07, 0.044, eased)
  return new THREE.TubeGeometry(curve, 220, tubeRadius, 14, true)
}

function FlowLoop({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const lastRoundedRef = useRef(-1)
  const tenseColor = useMemo(() => new THREE.Color(TENSE), [])
  const flowColor = useMemo(() => new THREE.Color(TERRACOTTA), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: TENSE, emissive: TENSE, emissiveIntensity: 1.1, roughness: 0.32, metalness: 0.15, toneMapped: false }),
    []
  )

  const { angles, jaggedR, jaggedZ, smoothR, smoothZ } = useMemo(() => {
    const angles = buildAngles(LOOP_POINTS)
    const { radii: jaggedR, zs: jaggedZ } = buildJaggedOffsets(LOOP_POINTS)
    const { radii: smoothR, zs: smoothZ } = buildSmoothOffsets(angles)
    return { angles, jaggedR, jaggedZ, smoothR, smoothZ }
  }, [])

  const initialGeometry = useMemo(
    () => buildLoopGeometry(0, angles, jaggedR, jaggedZ, smoothR, smoothZ),
    [angles, jaggedR, jaggedZ, smoothR, smoothZ]
  )

  useFrame((state) => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    const rounded = Math.round(eased * 220)
    if (rounded !== lastRoundedRef.current && meshRef.current) {
      lastRoundedRef.current = rounded
      const newGeo = buildLoopGeometry(eased, angles, jaggedR, jaggedZ, smoothR, smoothZ)
      meshRef.current.geometry.dispose()
      meshRef.current.geometry = newGeo
    }
    scratchColor.copy(tenseColor).lerp(flowColor, eased)
    material.color.copy(scratchColor)
    material.emissive.copy(scratchColor)
    // Independent ambient "breathing" pulse — driven purely by elapsed clock
    // time, never by scrollProgress, so the breath cycle keeps going exactly
    // the same whether the user is scrolling or sitting still.
    const breath = 1 + Math.sin(state.clock.elapsedTime * 0.55) * 0.32
    material.emissiveIntensity = THREE.MathUtils.lerp(0.85, 2.1, eased) * breath
  })

  return <mesh ref={meshRef} geometry={initialGeometry} material={material} castShadow receiveShadow />
}

// ─── Soft backdrop aura — a single glowing disc (not a particle system)
// breathing on the same independent clock-driven rhythm as the ribbon's
// emissive pulse, reinforcing that the breath cycle is its own constant. ────

function AuraGlow() {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: CREAM, transparent: true, opacity: 0.1, side: THREE.DoubleSide, toneMapped: false }),
    []
  )

  useFrame((state) => {
    const breath = 1 + Math.sin(state.clock.elapsedTime * 0.55 + Math.PI / 3) * 0.4
    if (meshRef.current) meshRef.current.scale.setScalar(2.3 * breath)
    material.opacity = 0.07 + 0.05 * breath
  })

  return (
    <mesh ref={meshRef} material={material} position={[0, 0, -0.9]}>
      <circleGeometry args={[1, 48]} />
    </mesh>
  )
}

function FlowScene({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.09
    const targetX = -pointer.y * 0.045
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.0} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.55} color={TERRACOTTA} />
      <directionalLight position={[4, -2, 3]} intensity={0.5} color={CREAM} />
      <StudioEnvironment tint={CREAM} wallColor={TEAL_DEEP} />
      <AuraGlow />
      <FlowLoop scrollProgress={scrollProgress} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas by SplitScreen ─────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${TERRACOTTA}55`, background: 'rgba(13,21,18,0.55)', color: TERRACOTTA, backdropFilter: 'blur(4px)' }}
      >
        <GraduationCap size={13} />
        Certified Instructors — All Levels Welcome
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
          style={{ fontFamily: SANS, background: TERRACOTTA }}
          className="inline-flex items-center justify-center gap-2 text-[#16211E] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          View Classes
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(240,230,216,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Users size={13} color={CREAM} /> All Levels</span>
        <span className="inline-flex items-center gap-1.5"><CalendarClock size={13} color={CREAM} /> Drop-In &amp; Memberships</span>
      </div>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${TERRACOTTA}1a 0%, transparent 60%), linear-gradient(180deg, ${TEAL_DEEP} 0%, ${TEAL} 60%, ${TEAL_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#yoga-studio-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: TEAL, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${TEAL}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TERRACOTTA, color: TEAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: the closed-loop ribbon occupies one half, copy
          the other. WebGL scroll-driven shape-morph: the ribbon's own curve
          control points lerp from a jagged, kinked arrangement toward a
          smooth, continuous flowing loop as scroll advances, while an
          independent clock-driven breathing glow pulses regardless of scroll
          position. Pinned via the shared useScrollProgress hook so the hero
          stays fixed on screen for the whole scrub instead of scrolling out
          mid-animation. */}
      <div id="yoga-studio-cinematic-hero">
        <SplitScreen
          palette={palette}
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicVisualPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0, 6.4], fov: 42 }} dpr={[1, 1.75]} shadows>
                <FlowScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Find Your Practice"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Practices With ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Your First Class" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Students Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Find Your Flow."
        subline={`Certified instructors, all-levels classes, drop-in and membership options — serving ${data.city}, ${data.state}.`}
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
