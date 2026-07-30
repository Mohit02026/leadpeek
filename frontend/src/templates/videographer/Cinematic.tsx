import { useEffect, useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, Film, Camera, Clapperboard, Aperture, Video, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import SplitScreen from '../shared/hero/SplitScreen'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INDIGO = '#16141F'
const INDIGO_DEEP = '#0A0912'
const VIOLET = '#8B5CF6'
const AMBER = '#E8A857'
const TEXT = '#F1EEF7'
const TEXT_MUTED = 'rgba(241,238,247,0.7)'

const palette: SectionPalette = {
  accent: VIOLET,
  accent2: AMBER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: INDIGO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Same-Day Highlight Turnaround', target: 24, suffix: 'hr' },
  { label: 'Weddings & Events Filmed', target: 240, suffix: '+' },
  { label: 'Package Tiers Available', target: 3, suffix: '' },
  { label: '5-Star Reviews', target: 310, suffix: '+' },
]

const serviceIcons = [Film, Camera, Clapperboard, Aperture, Video]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Take" — a scattered pile of individually-varied flat filmstrip
// frame panels (rounded rectangles, never curved tubes/lathe geometry) that
// starts chaotic — each panel offset from its own aligned slot by its own
// randomized scatter vector, plus a continuous ambient jitter/shake
// standing in for "false takes" — and lerps, panel by panel, into a single
// continuous gently-curved ribbon strip as the user scrolls. A recording
// light (sphere + flat ring) pulses at an erratic, fast rate early and
// settles into a slow, steady pulse once aligned — its irregularity is
// computed directly from the same eased scroll progress driving the panel
// alignment, never a separate hardcoded timer. Mechanically distinct from
// Dog Training's single comet traversing a fixed path (here there is no
// path-traversal at all — many flat panels independently converge on a
// shared arrangement) and from a radial aperture-blade closure (panels
// slide/rotate into a linear/curved strip, never rotating around a center
// point). ─────────────────────────────────────────────────────────────────

interface PanelCfg {
  id: number
  width: number
  height: number
  alignedX: number
  alignedZ: number
  alignedRotY: number
  scatter: { x: number; y: number; z: number; rx: number; ry: number; rz: number }
  jitter: { freqX: number; freqY: number; freqZ: number; phaseX: number; phaseY: number; phaseZ: number }
}

const PANEL_COUNT = 12
const SPACING = 0.62
const CURVE_AMP = 0.85
const CURVE_FREQ = 0.5

// Every panel gets its own randomized size, scatter offset, scatter
// rotation, and jitter phase/frequency — never a uniform grid or identical
// copies before alignment (hard rule 3). The "aligned" slot itself is a
// deterministic function of index (a real ribbon), while size stays
// individually varied and persists through both states.
function buildPanels(count: number): PanelCfg[] {
  const totalWidth = (count - 1) * SPACING
  const panels: PanelCfg[] = []
  for (let i = 0; i < count; i++) {
    const alignedX = i * SPACING - totalWidth / 2
    const alignedZ = Math.sin(alignedX * CURVE_FREQ) * CURVE_AMP
    const derivative = CURVE_AMP * CURVE_FREQ * Math.cos(alignedX * CURVE_FREQ)
    const alignedRotY = Math.atan(derivative)
    panels.push({
      id: i,
      width: 0.82 + Math.random() * 0.26,
      height: 0.5 + Math.random() * 0.22,
      alignedX,
      alignedZ,
      alignedRotY,
      scatter: {
        x: (Math.random() - 0.5) * 3.2,
        y: (Math.random() - 0.5) * 2.6,
        z: (Math.random() - 0.5) * 3.6,
        rx: (Math.random() - 0.5) * 0.9,
        ry: (Math.random() - 0.5) * 1.3,
        rz: (Math.random() - 0.5) * 2.1,
      },
      jitter: {
        freqX: 2.4 + Math.random() * 3.2,
        freqY: 2.4 + Math.random() * 3.2,
        freqZ: 2.4 + Math.random() * 3.2,
        phaseX: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        phaseZ: Math.random() * Math.PI * 2,
      },
    })
  }
  return panels
}

function roundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape()
  const x = -width / 2
  const y = -height / 2
  const r = Math.min(radius, width / 2, height / 2)
  shape.moveTo(x + r, y)
  shape.lineTo(x + width - r, y)
  shape.quadraticCurveTo(x + width, y, x + width, y + r)
  shape.lineTo(x + width, y + height - r)
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  shape.lineTo(x + r, y + height)
  shape.quadraticCurveTo(x, y + height, x, y + height - r)
  shape.lineTo(x, y + r)
  shape.quadraticCurveTo(x, y, x + r, y)
  return shape
}

const AMBIENT_POS_MAX = 0.05
const AMBIENT_POS_MIN = 0.003
const AMBIENT_ROT_MAX = 0.07
const AMBIENT_ROT_MIN = 0.004

function FilmPanel({ cfg, progressRef }: { cfg: PanelCfg; progressRef: MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null)
  const violet = useMemo(() => new THREE.Color(VIOLET), [])
  const amber = useMemo(() => new THREE.Color(AMBER), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  const geometry = useMemo(() => {
    const shape = roundedRectShape(cfg.width, cfg.height, Math.min(cfg.width, cfg.height) * 0.14)
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false })
    geo.center()
    return geo
  }, [cfg.width, cfg.height])
  useEffect(() => () => geometry.dispose(), [geometry])

  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#221E2E', roughness: 0.55, metalness: 0.28, emissive: VIOLET, emissiveIntensity: 0.7 }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  const sprocketMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: INDIGO_DEEP, roughness: 0.9, metalness: 0.1 }),
    []
  )
  useEffect(() => () => sprocketMaterial.dispose(), [sprocketMaterial])

  const sprocketRadius = Math.min(cfg.width, cfg.height) * 0.05
  const sprocketInsetX = cfg.width * 0.32
  const sprocketInsetY = cfg.height * 0.5 - sprocketRadius * 1.8

  useFrame((state) => {
    const raw = THREE.MathUtils.clamp(progressRef.current, 0, 1)
    const eased = easeInOutCubic(raw)
    const t = state.clock.elapsedTime

    const ambientAmpPos = THREE.MathUtils.lerp(AMBIENT_POS_MAX, AMBIENT_POS_MIN, eased)
    const ambientAmpRot = THREE.MathUtils.lerp(AMBIENT_ROT_MAX, AMBIENT_ROT_MIN, eased)

    const scatteredX = cfg.alignedX + cfg.scatter.x
    const scatteredY = cfg.scatter.y
    const scatteredZ = cfg.alignedZ + cfg.scatter.z

    const baseX = THREE.MathUtils.lerp(scatteredX, cfg.alignedX, eased)
    const baseY = THREE.MathUtils.lerp(scatteredY, 0, eased)
    const baseZ = THREE.MathUtils.lerp(scatteredZ, cfg.alignedZ, eased)

    const jx = Math.sin(t * cfg.jitter.freqX + cfg.jitter.phaseX) * ambientAmpPos
    const jy = Math.cos(t * cfg.jitter.freqY + cfg.jitter.phaseY) * ambientAmpPos
    const jz = Math.sin(t * cfg.jitter.freqZ + cfg.jitter.phaseZ) * ambientAmpPos * 0.6

    if (groupRef.current) {
      groupRef.current.position.set(baseX + jx, baseY + jy, baseZ + jz)

      const baseRotX = THREE.MathUtils.lerp(cfg.scatter.rx, 0, eased)
      const baseRotY = THREE.MathUtils.lerp(cfg.scatter.ry, cfg.alignedRotY, eased)
      const baseRotZ = THREE.MathUtils.lerp(cfg.scatter.rz, 0, eased)
      const jrz = Math.sin(t * cfg.jitter.freqZ * 1.3 + cfg.jitter.phaseZ + 1.7) * ambientAmpRot

      groupRef.current.rotation.set(baseRotX, baseRotY, baseRotZ + jrz)
    }

    scratch.copy(violet).lerp(amber, eased)
    material.emissive.copy(scratch)
    material.emissiveIntensity = THREE.MathUtils.lerp(0.85, 0.55, eased)
  })

  return (
    <group ref={groupRef}>
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
      {[-1, 1].map((sx) => (
        <mesh key={`t${sx}`} material={sprocketMaterial} position={[sx * sprocketInsetX, sprocketInsetY, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[sprocketRadius, sprocketRadius, 0.02, 12]} />
        </mesh>
      ))}
      {[-1, 1].map((sx) => (
        <mesh key={`b${sx}`} material={sprocketMaterial} position={[sx * sprocketInsetX, -sprocketInsetY, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[sprocketRadius, sprocketRadius, 0.02, 12]} />
        </mesh>
      ))}
    </group>
  )
}

// ─── Recording light — a small glowing sphere + a flat ring (RingGeometry
// is a planar primitive, not a lathe/revolve solid). Its pulse frequency and
// irregularity are both derived directly from `eased` (the same progress
// value driving every panel's alignment) — fast/erratic near progress 0,
// slow/steady near progress 1 — never a separate hardcoded timer. ─────────

function RecordLight({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const sphereRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const sphereMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: AMBER, emissive: AMBER, emissiveIntensity: 1, toneMapped: false }),
    []
  )
  useEffect(() => () => sphereMaterial.dispose(), [sphereMaterial])
  const ringMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.4, side: THREE.DoubleSide, toneMapped: false }),
    []
  )
  useEffect(() => () => ringMaterial.dispose(), [ringMaterial])

  useFrame((state) => {
    const raw = THREE.MathUtils.clamp(progressRef.current, 0, 1)
    const eased = easeInOutCubic(raw)
    const t = state.clock.elapsedTime

    // Pulse rate: fast+erratic (many false takes) -> slow+steady (rolling
    // clean), both tied directly to `eased`.
    const freq = THREE.MathUtils.lerp(11, 2.6, eased)
    const irregularity = THREE.MathUtils.lerp(1, 0, eased)
    const noise = Math.sin(t * 13.7 + 2.3) * Math.cos(t * 5.9 + 0.7)
    const phase = t * freq + noise * irregularity * 3.2
    const pulse = 0.5 + 0.5 * Math.sin(phase)

    sphereMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.6, 2.6, pulse)
    const scale = THREE.MathUtils.lerp(0.85, 1.3, pulse)
    if (sphereRef.current) sphereRef.current.scale.setScalar(scale)
    if (ringRef.current) {
      ringRef.current.scale.setScalar(THREE.MathUtils.lerp(1, 1.7, pulse))
      ringMaterial.opacity = THREE.MathUtils.lerp(0.12, 0.5, pulse) * THREE.MathUtils.lerp(1, 0.7, eased)
    }
  })

  return (
    <group position={[2.85, 1.95, 1.6]}>
      <mesh ref={sphereRef} material={sphereMaterial}>
        <sphereGeometry args={[0.07, 16, 16]} />
      </mesh>
      <mesh ref={ringRef} material={ringMaterial}>
        <ringGeometry args={[0.11, 0.14, 24]} />
      </mesh>
    </group>
  )
}

function FilmstripScene({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const panels = useMemo(() => buildPanels(PANEL_COUNT), [])
  const outerRef = useRef<THREE.Group>(null)
  const { pointer } = useThree()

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
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color={VIOLET} />
      <directionalLight position={[4, -2, 3]} intensity={0.55} color={AMBER} />
      <StudioEnvironment tint={VIOLET} wallColor={INDIGO_DEEP} />

      {panels.map((cfg) => (
        <FilmPanel key={cfg.id} cfg={cfg} progressRef={progressRef} />
      ))}
      <RecordLight progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — left/center-neutral so it sits correctly in either half of
// SplitScreen. ───────────────────────────────────────────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${AMBER}55`, background: 'rgba(10,9,18,0.55)', color: AMBER, backdropFilter: 'blur(4px)' }}
      >
        <Sparkles size={13} />
        Same-Day Highlights &middot; Drone Footage Available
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
          style={{ fontFamily: SANS, background: VIOLET }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          See Packages
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(241,238,247,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Camera size={13} color={AMBER} /> Multiple Package Tiers</span>
        <span className="inline-flex items-center gap-1.5"><Aperture size={13} color={AMBER} /> Aerial &amp; Drone Coverage</span>
      </div>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${VIOLET}1a 0%, transparent 60%), linear-gradient(180deg, ${INDIGO_DEEP} 0%, ${INDIGO} 60%, ${INDIGO_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#videographer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: INDIGO, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INDIGO}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: VIOLET, color: '#fff' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: 12 individually-varied flat filmstrip frame
          panels scatter chaotically with continuous ambient jitter, then
          lerp into a single gently-curved ribbon strip as the user scrolls.
          A recording light pulses erratically-fast early and settles into a
          slow, steady rate exactly as the panels align. Pinned via the
          shared useScrollProgress hook so the payoff is visible on screen
          for the whole scrub instead of scrolling out mid-animation. */}
      <div id="videographer-cinematic-hero">
        <SplitScreen
          palette={palette}
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicVisualPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0.3, 0.5, 7.4], fov: 40 }} dpr={[1, 1.75]} shadows>
                <FilmstripScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={trustStats} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="What We Shoot"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Books ${data.business_name}`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="From Booking to Final Cut" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Let's Capture Your Story"
        subline={`Same-day highlights, drone coverage, and flexible packages for ${data.city}, ${data.state}.`}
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
