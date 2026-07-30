import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, ShieldCheck, GraduationCap, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import SplitScreen from '../shared/hero/SplitScreen'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#12161F'
const NAVY_DEEP = '#0A0D13'
const CYAN = '#4FA8E8'
const AMBER = '#E8B84F'
const NODE_DIM = '#3A4356'
const TEXT = '#EEF1F6'
const TEXT_MUTED = 'rgba(238,241,246,0.7)'

const palette: SectionPalette = {
  accent: CYAN,
  accent2: AMBER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified, Background-Checked Tutors', icon: ShieldCheck },
  { label: 'All Subjects & Grade Levels', icon: GraduationCap },
  { label: 'Personalized Learning Plans', icon: Sparkles },
]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ─── "The Connection" — 11 dim, disconnected node points scattered
// irregularly through 3D space. As the user scrolls, thin glowing tubes draw
// progressively between nearby pairs — each growing from one fixed endpoint
// toward the other rather than appearing instantly — in a staggered,
// deliberately shuffled sequence (never enumerated in simple index order).
// Every time a tube finishes drawing, both of its endpoint nodes step up
// their emissive glow. By the end of the scroll range the whole scatter reads
// as one fully-connected, brightly-glowing constellation. Mechanically
// distinct from Auto Repair's solid parts flying into fixed slots — nothing
// here is a solid object in transit, only abstract line connections forming
// between points that never move. ──────────────────────────────────────────

interface NodeCfg {
  id: number
  position: [number, number, number]
  radius: number
}

// Irregular scatter — every position hand-varied, never a grid or evenly
// spaced lattice.
const NODES: NodeCfg[] = [
  { id: 0, position: [-2.8, 1.6, -1.2], radius: 0.13 },
  { id: 1, position: [-1.4, 2.6, 0.75], radius: 0.095 },
  { id: 2, position: [0.35, 1.85, -2.05], radius: 0.11 },
  { id: 3, position: [1.85, 2.35, 1.35], radius: 0.1 },
  { id: 4, position: [3.05, 0.75, -0.55], radius: 0.14 },
  { id: 5, position: [-3.15, -0.65, 1.05], radius: 0.09 },
  { id: 6, position: [-1.1, -1.55, -1.75], radius: 0.15 },
  { id: 7, position: [0.6, -2.35, 0.85], radius: 0.1 },
  { id: 8, position: [2.35, -1.25, 1.95], radius: 0.115 },
  { id: 9, position: [-0.4, 0.3, 2.55], radius: 0.085 },
  { id: 10, position: [1.3, -0.15, -2.75], radius: 0.12 },
]

interface EdgeCfg {
  id: number
  a: number
  b: number
  rangeStart: number
  rangeEnd: number
  color: string
  /** When true, the tube grows from node b toward node a instead — hand
   * varied per edge so the draw-in direction never reads as uniform. */
  reverse?: boolean
}

// 18 connections across the 11 nodes — every node ends up with 3-4
// incident connections, forming one connected constellation once fully
// drawn. Draw ranges are deliberately shuffled (not sorted by node index or
// distance) and staggered across the scroll range, with some natural
// overlap since several connections are "in flight" at once.
const EDGES: EdgeCfg[] = [
  { id: 0, a: 0, b: 1, rangeStart: 0.0, rangeEnd: 0.14, color: CYAN },
  { id: 1, a: 6, b: 10, rangeStart: 0.46, rangeEnd: 0.6, color: CYAN, reverse: true },
  { id: 2, a: 2, b: 3, rangeStart: 0.08, rangeEnd: 0.22, color: AMBER },
  { id: 3, a: 8, b: 4, rangeStart: 0.62, rangeEnd: 0.76, color: CYAN },
  { id: 4, a: 0, b: 5, rangeStart: 0.04, rangeEnd: 0.18, color: CYAN, reverse: true },
  { id: 5, a: 9, b: 2, rangeStart: 0.3, rangeEnd: 0.44, color: CYAN },
  { id: 6, a: 5, b: 6, rangeStart: 0.1, rangeEnd: 0.24, color: AMBER },
  { id: 7, a: 3, b: 9, rangeStart: 0.52, rangeEnd: 0.66, color: CYAN, reverse: true },
  { id: 8, a: 1, b: 9, rangeStart: 0.2, rangeEnd: 0.34, color: CYAN },
  { id: 9, a: 7, b: 10, rangeStart: 0.68, rangeEnd: 0.82, color: AMBER },
  { id: 10, a: 6, b: 7, rangeStart: 0.16, rangeEnd: 0.3, color: CYAN, reverse: true },
  { id: 11, a: 0, b: 6, rangeStart: 0.58, rangeEnd: 0.72, color: CYAN },
  { id: 12, a: 3, b: 4, rangeStart: 0.26, rangeEnd: 0.4, color: CYAN },
  { id: 13, a: 10, b: 4, rangeStart: 0.74, rangeEnd: 0.88, color: AMBER, reverse: true },
  { id: 14, a: 9, b: 5, rangeStart: 0.36, rangeEnd: 0.5, color: CYAN },
  { id: 15, a: 7, b: 8, rangeStart: 0.42, rangeEnd: 0.56, color: CYAN },
  { id: 16, a: 1, b: 2, rangeStart: 0.12, rangeEnd: 0.26, color: AMBER, reverse: true },
  { id: 17, a: 10, b: 8, rangeStart: 0.78, rangeEnd: 0.9, color: CYAN },
]

const NODE_LIT_COLOR = new THREE.Color(CYAN)
const NODE_DIM_COLOR = new THREE.Color(NODE_DIM)
const DIM_INTENSITY = 0.18
const LIT_INTENSITY = 2.35

function ConnectionTube({ edge, progressRef }: { edge: EdgeCfg; progressRef: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: edge.color, emissive: edge.color, emissiveIntensity: 1.7, roughness: 0.3, metalness: 0.3, toneMapped: false }),
    [edge.color]
  )

  const { startVec, dirNorm, fullLength, quaternion } = useMemo(() => {
    const posA = new THREE.Vector3(...NODES[edge.a].position)
    const posB = new THREE.Vector3(...NODES[edge.b].position)
    const start = edge.reverse ? posB : posA
    const end = edge.reverse ? posA : posB
    const direction = end.clone().sub(start)
    const len = direction.length()
    const norm = direction.clone().normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), norm)
    return { startVec: start, dirNorm: norm, fullLength: len, quaternion: q }
  }, [edge])

  useFrame(() => {
    const p = progressRef.current
    const local = THREE.MathUtils.clamp((p - edge.rangeStart) / (edge.rangeEnd - edge.rangeStart), 0, 1)
    const eased = easeInOutCubic(local)
    const mesh = meshRef.current
    if (!mesh) return
    if (eased <= 0.001) {
      mesh.visible = false
      return
    }
    mesh.visible = true
    const currentLen = Math.max(fullLength * eased, 0.001)
    mesh.scale.set(1, currentLen, 1)
    mesh.position.copy(startVec).addScaledVector(dirNorm, currentLen / 2)
  })

  return (
    <mesh ref={meshRef} quaternion={quaternion} material={material} visible={false}>
      <cylinderGeometry args={[0.032, 0.032, 1, 8]} />
    </mesh>
  )
}

function ConstellationNode({ cfg, progressRef }: { cfg: NodeCfg; progressRef: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const litRef = useRef(0)
  const scratchColor = useMemo(() => new THREE.Color(), [])

  const incident = useMemo(() => EDGES.filter((e) => e.a === cfg.id || e.b === cfg.id), [cfg.id])

  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: NODE_DIM_COLOR, emissive: NODE_DIM_COLOR, emissiveIntensity: DIM_INTENSITY, roughness: 0.4, metalness: 0.35, toneMapped: false }),
    []
  )
  const haloMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false }),
    []
  )

  useFrame((state) => {
    const p = progressRef.current
    // Each incident connection contributes a smooth step of completion right
    // around its own rangeEnd — summed and normalized by this node's own
    // degree, so every node reaches full brightness exactly once every one
    // of its own connections has finished drawing.
    let completed = 0
    for (const e of incident) completed += smoothstep(e.rangeEnd - 0.04, e.rangeEnd, p)
    const targetLit = THREE.MathUtils.clamp(completed / incident.length, 0, 1)
    litRef.current += (targetLit - litRef.current) * 0.15

    const shimmer = 1 + Math.sin(state.clock.elapsedTime * 1.6 + cfg.id) * 0.08
    scratchColor.copy(NODE_DIM_COLOR).lerp(NODE_LIT_COLOR, litRef.current)
    material.color.copy(scratchColor)
    material.emissive.copy(scratchColor)
    material.emissiveIntensity = THREE.MathUtils.lerp(DIM_INTENSITY, LIT_INTENSITY, litRef.current) * shimmer

    haloMaterial.opacity = litRef.current * 0.35
    if (haloRef.current) haloRef.current.scale.setScalar(1 + litRef.current * 0.9)
  })

  return (
    <group position={cfg.position}>
      <mesh ref={meshRef} material={material} castShadow receiveShadow>
        <sphereGeometry args={[cfg.radius, 20, 16]} />
      </mesh>
      <mesh ref={haloRef} material={haloMaterial}>
        <sphereGeometry args={[cfg.radius * 1.9, 16, 12]} />
      </mesh>
    </group>
  )
}

function ConstellationScene({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.1
    const targetX = -pointer.y * 0.05
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 5, 4]} intensity={1.0} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color={CYAN} />
      <directionalLight position={[4, -2, 3]} intensity={0.4} color={AMBER} />
      <StudioEnvironment tint={CYAN} wallColor={NAVY_DEEP} />

      {NODES.map((n) => (
        <ConstellationNode key={n.id} cfg={n} progressRef={progressRef} />
      ))}
      {EDGES.map((e) => (
        <ConnectionTube key={e.id} edge={e} progressRef={progressRef} />
      ))}
    </group>
  )
}

// ─── Hero copy — left/center-neutral so it sits correctly in either half of
// SplitScreen. TR3 Integrated trust chips folded directly in, no separate
// trust section. ────────────────────────────────────────────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT, textShadow: `0 2px 24px ${NAVY_DEEP}e6` }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6 text-center md:text-left">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: `0 2px 12px ${NAVY_DEEP}e6` }} className="text-lg mb-10 leading-relaxed text-center md:text-left">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center md:justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CYAN }}
          className="inline-flex items-center justify-center gap-2 text-[#0A0D13] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${CYAN}1a 0%, transparent 60%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#tutor-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CYAN, color: NAVY_DEEP }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. WebGL scroll-driven "The Connection": 11
          dim, scattered node points draw 18 glowing tube connections between
          them in a staggered, shuffled sequence, each tube growing from one
          fixed endpoint to the other and stepping up both endpoint nodes'
          glow on completion, ending in a fully-connected constellation.
          Pinned via the shared useScrollProgress hook so the hero stays put
          on screen for the whole scrub instead of scrolling out mid-animation. */}
      <div id="tutor-cinematic-hero">
        <SplitScreen
          palette={palette}
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicVisualPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0.3, 0.5, 7.2], fov: 44 }} dpr={[1, 1.75]} shadows>
                <ConstellationScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Services — S1 GridCards */}
      <GridCards
        items={data.services}
        palette={palette}
        title="How We Help You Learn"
        subtitle={`Tutoring for every subject and grade level in ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why Families Trust ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Getting Started Is Simple" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Parents & Students Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        palette={palette}
        headline="Ready to Build Real Confidence?"
        subline={`Personalized tutoring plans for students in ${data.city}, ${data.state} — every subject, every grade level.`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${TEXT}66`, borderTop: `1px solid ${TEXT}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
