import { useEffect, useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, Salad, Users, Wine } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const ESPRESSO = '#1E1712'
const ESPRESSO_DEEP = '#120D09'
const SAFFRON = '#E0A030'
const SAGE = '#8FAE7D'
const TEXT = '#F6EFE4'
const TEXT_MUTED = 'rgba(246,239,228,0.72)'

const palette: SectionPalette = {
  accent: SAFFRON,
  accent2: SAGE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: ESPRESSO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Custom Menus & Dietary Accommodations', icon: Salad },
  { label: 'Full-Service Event Staffing', icon: Users },
  { label: 'Complimentary Tastings Available', icon: Wine },
]

function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}
function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Spread" — six individually sized cloche dome lids (LatheGeometry
// revolves — the one legitimate use of a lathe profile here, since a cloche
// genuinely is rotationally symmetric) arranged with UNEVEN spacing along a
// serving-table line. As the user scrolls, each lid PHYSICALLY lifts (real
// +Y translation), slides sideways, and tilts away (real Z-axis rotation) in
// a staggered left-to-right sweep — never a color/opacity change in place.
// Underneath each: a warm glow disc + point light switch on, a small
// additive-blended steam particle system rises continuously once its lid has
// visibly lifted, and three abstract garnish primitives (sphere / thin ring /
// small cone — never Lathe) cascade into place on their own staggered
// schedule nested inside the lid's own reveal window. Mechanically distinct
// from Pet Boarding's pod ignition (a color/emissive lerp on STATIC pods —
// nothing there translates or rotates in world space; only a flap's surface
// displacement eases flatter) — every motion here is a genuine translate +
// rotate on rigid geometry that physically leaves its resting position. ─────

interface DomeLayout {
  x: number
  z: number
  radius: number
  domeHeight: number
}

// Manually authored, unevenly spaced row — deliberately irregular gaps and
// individually varied sizes, never a uniform grid or repeated copy.
const DOME_LAYOUT: DomeLayout[] = [
  { x: -2.7, z: 0.05, radius: 0.44, domeHeight: 0.56 },
  { x: -1.68, z: -0.08, radius: 0.6, domeHeight: 0.78 },
  { x: -0.62, z: 0.1, radius: 0.5, domeHeight: 0.62 },
  { x: 0.52, z: -0.05, radius: 0.67, domeHeight: 0.88 },
  { x: 1.72, z: 0.08, radius: 0.47, domeHeight: 0.58 },
  { x: 2.78, z: -0.03, radius: 0.56, domeHeight: 0.7 },
]

const LIFT_WINDOW = 0.32

/** Sequential-with-jitter across [0, 1-window] — a legible left-to-right
 * "unveiling the spread" sweep down the table rather than a fully shuffled
 * order, distinct from the fully-shuffled stagger used elsewhere. */
function assignStaggeredStarts(count: number, window: number): number[] {
  const span = 1 - window
  const jitterRange = (span / count) * 0.55
  return Array.from({ length: count }, (_, i) => {
    const base = (i / count) * span
    return clamp01(base + (Math.random() - 0.5) * jitterRange)
  })
}

interface GarnishDef {
  sphereOffset: [number, number]
  ringOffset: [number, number]
  coneOffset: [number, number]
  sphereScale: number
  ringScale: number
  coneScale: number
  sphereRise: number
  ringRise: number
  coneRise: number
  t0: number
  t1: number
  t2: number
  window: number
  sphereColor: string
  ringColor: string
  coneColor: string
}

interface SteamSeed {
  xOff: number
  zOff: number
  phase: number
  speed: number
  riseHeight: number
}

interface DomeCfg {
  id: number
  x: number
  z: number
  radius: number
  domeHeight: number
  knobHeight: number
  liftStart: number
  liftHeight: number
  slideX: number
  slideZ: number
  tiltDeg: number
  tiltSign: 1 | -1
  garnish: GarnishDef
  steam: SteamSeed[]
}

function buildGarnish(radius: number): GarnishDef {
  const angleA = Math.random() * Math.PI * 2
  const angleB = angleA + Math.PI * (0.6 + Math.random() * 0.5)
  const angleC = angleA - Math.PI * (0.6 + Math.random() * 0.5)
  const r = radius * 0.38
  const useSaffronFirst = Math.random() < 0.5
  return {
    sphereOffset: [Math.cos(angleA) * r, Math.sin(angleA) * r],
    ringOffset: [Math.cos(angleB) * r * 0.9, Math.sin(angleB) * r * 0.9],
    coneOffset: [Math.cos(angleC) * r * 0.85, Math.sin(angleC) * r * 0.85],
    sphereScale: radius * (0.85 + Math.random() * 0.3),
    ringScale: radius * (0.8 + Math.random() * 0.3),
    coneScale: radius * (0.8 + Math.random() * 0.35),
    sphereRise: 0.05 + Math.random() * 0.03,
    ringRise: 0.03 + Math.random() * 0.02,
    coneRise: 0.06 + Math.random() * 0.03,
    t0: 0.3 + Math.random() * 0.1,
    t1: 0.48 + Math.random() * 0.1,
    t2: 0.66 + Math.random() * 0.1,
    window: 0.32,
    sphereColor: useSaffronFirst ? SAFFRON : SAGE,
    ringColor: useSaffronFirst ? SAGE : SAFFRON,
    coneColor: useSaffronFirst ? SAFFRON : SAGE,
  }
}

function buildSteam(): SteamSeed[] {
  const count = 3 + Math.floor(Math.random() * 2)
  return Array.from({ length: count }, () => ({
    xOff: (Math.random() - 0.5) * 0.14,
    zOff: (Math.random() - 0.5) * 0.1,
    phase: Math.random(),
    speed: 0.11 + Math.random() * 0.07,
    riseHeight: 0.75 + Math.random() * 0.5,
  }))
}

function buildDomes(): DomeCfg[] {
  const starts = assignStaggeredStarts(DOME_LAYOUT.length, LIFT_WINDOW)
  return DOME_LAYOUT.map((layout, i) => {
    const knobHeight = layout.domeHeight * (0.16 + Math.random() * 0.08)
    const liftHeight = layout.radius * (2.15 + Math.random() * 0.85)
    const dir: 1 | -1 = layout.x === 0 ? (Math.random() < 0.5 ? -1 : 1) : (Math.sign(layout.x) as 1 | -1)
    const slideX = dir * (0.42 + Math.random() * 0.3)
    const slideZ = 0.14 + Math.random() * 0.2
    const tiltDeg = 44 + Math.random() * 26
    return {
      id: i,
      x: layout.x,
      z: layout.z,
      radius: layout.radius,
      domeHeight: layout.domeHeight,
      knobHeight,
      liftStart: starts[i],
      liftHeight,
      slideX,
      slideZ,
      tiltDeg,
      tiltSign: dir,
      garnish: buildGarnish(layout.radius),
      steam: buildSteam(),
    }
  })
}

// Cloche profile revolved around Y: rim -> dome curve -> knob shaft -> apex.
// The one legitimate lathe/revolve shape per hard rule 4 — a cloche genuinely
// is rotationally symmetric.
function buildDomeProfile(radius: number, domeHeight: number, knobHeight: number): THREE.Vector2[] {
  const points: THREE.Vector2[] = []
  const domeSegments = 9
  const angleMax = (Math.PI / 2) * 0.94
  for (let i = 0; i <= domeSegments; i++) {
    const t = i / domeSegments
    const angle = t * angleMax
    const x = Math.max(radius * Math.cos(angle), 0.0008)
    const y = domeHeight * Math.sin(angle)
    points.push(new THREE.Vector2(x, y))
  }
  const last = points[points.length - 1]
  points.push(new THREE.Vector2(Math.max(last.x * 0.5, 0.0008), last.y + knobHeight * 0.6))
  points.push(new THREE.Vector2(0.0008, last.y + knobHeight))
  return points
}

function DomeUnit({ cfg, progressRef }: { cfg: DomeCfg; progressRef: MutableRefObject<number> }) {
  const lidRef = useRef<THREE.Group>(null)
  const glowRef = useRef<THREE.Mesh>(null)
  const sphereRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const coneRef = useRef<THREE.Mesh>(null)
  const steamRefs = useRef<(THREE.Mesh | null)[]>([])
  const lightRef = useRef<THREE.PointLight>(null)

  const domeGeometry = useMemo(() => {
    const profile = buildDomeProfile(cfg.radius, cfg.domeHeight, cfg.knobHeight)
    return new THREE.LatheGeometry(profile, 28)
  }, [cfg])
  useEffect(() => () => domeGeometry.dispose(), [domeGeometry])

  const plateGeometry = useMemo(() => new THREE.CylinderGeometry(cfg.radius * 1.16, cfg.radius * 1.22, 0.045, 32), [cfg])
  useEffect(() => () => plateGeometry.dispose(), [plateGeometry])

  const glowGeometry = useMemo(() => new THREE.CircleGeometry(cfg.radius * 0.92, 32), [cfg])
  useEffect(() => () => glowGeometry.dispose(), [glowGeometry])

  const domeMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#4A3520'),
        emissive: new THREE.Color(SAFFRON),
        emissiveIntensity: 0.05,
        metalness: 0.72,
        roughness: 0.26,
        clearcoat: 0.4,
        clearcoatRoughness: 0.25,
        toneMapped: false,
      }),
    []
  )
  useEffect(() => () => domeMaterial.dispose(), [domeMaterial])

  const plateMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#EDE3D0', roughness: 0.5, metalness: 0.05 }), [])
  useEffect(() => () => plateMaterial.dispose(), [plateMaterial])

  const glowMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: SAFFRON, transparent: true, opacity: 0, toneMapped: false }),
    []
  )
  useEffect(() => () => glowMaterial.dispose(), [glowMaterial])

  const sphereMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: cfg.garnish.sphereColor, roughness: 0.35, metalness: 0.1, emissive: cfg.garnish.sphereColor, emissiveIntensity: 0.18 }),
    [cfg]
  )
  const ringMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: cfg.garnish.ringColor, roughness: 0.4, metalness: 0.15 }), [cfg])
  const coneMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: cfg.garnish.coneColor, roughness: 0.42, metalness: 0.1 }), [cfg])
  useEffect(() => () => {
    sphereMaterial.dispose()
    ringMaterial.dispose()
    coneMaterial.dispose()
  }, [sphereMaterial, ringMaterial, coneMaterial])

  const steamMaterials = useMemo(
    () =>
      cfg.steam.map(
        () => new THREE.MeshBasicMaterial({ color: TEXT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
      ),
    [cfg]
  )
  useEffect(() => () => steamMaterials.forEach((m) => m.dispose()), [steamMaterials])

  useFrame((state) => {
    const local = clamp01((progressRef.current - cfg.liftStart) / LIFT_WINDOW)
    const eased = easeInOutCubic(local)

    if (lidRef.current) {
      const idleBob = Math.sin(state.clock.elapsedTime * 0.6 + cfg.id) * 0.02 * eased
      lidRef.current.position.set(eased * cfg.slideX, eased * cfg.liftHeight + idleBob, eased * cfg.slideZ)
      lidRef.current.rotation.z = cfg.tiltSign * eased * THREE.MathUtils.degToRad(cfg.tiltDeg)
    }

    glowMaterial.opacity = eased * 0.85
    if (glowRef.current) glowRef.current.scale.setScalar(THREE.MathUtils.lerp(0.55, 1.15, eased))
    if (lightRef.current) lightRef.current.intensity = THREE.MathUtils.lerp(0, 2.3, eased)

    const g = cfg.garnish
    const sphereP = easeInOutCubic(clamp01((local - g.t0) / g.window))
    const ringP = easeInOutCubic(clamp01((local - g.t1) / g.window))
    const coneP = easeInOutCubic(clamp01((local - g.t2) / g.window))
    if (sphereRef.current) {
      sphereRef.current.scale.setScalar(sphereP)
      sphereRef.current.position.y = 0.05 + sphereP * g.sphereRise
    }
    if (ringRef.current) {
      ringRef.current.scale.setScalar(ringP)
      ringRef.current.position.y = 0.04 + ringP * g.ringRise
    }
    if (coneRef.current) {
      coneRef.current.scale.setScalar(coneP)
      coneRef.current.position.y = 0.06 + coneP * g.coneRise
    }

    const steamGate = THREE.MathUtils.smoothstep(eased, 0.12, 0.42)
    cfg.steam.forEach((seed, i) => {
      const mesh = steamRefs.current[i]
      const mat = steamMaterials[i]
      if (!mesh || !mat) return
      const cycle = (state.clock.elapsedTime * seed.speed + seed.phase) % 1
      mesh.position.set(seed.xOff + Math.sin(state.clock.elapsedTime * 1.1 + seed.phase * 6) * 0.02, cycle * seed.riseHeight, seed.zOff)
      const fade = Math.sin(cycle * Math.PI)
      mat.opacity = fade * steamGate * 0.5
      mesh.scale.setScalar(THREE.MathUtils.lerp(0.5, 1.3, cycle))
    })
  })

  return (
    <group position={[cfg.x, 0, cfg.z]}>
      <mesh geometry={plateGeometry} material={plateMaterial} position={[0, 0.02, 0]} receiveShadow />

      <mesh ref={glowRef} geometry={glowGeometry} material={glowMaterial} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      <pointLight ref={lightRef} color={SAFFRON} intensity={0} distance={cfg.radius * 3.4} decay={2} position={[0, cfg.radius * 0.55, 0]} />

      {/* Garnish accents — simple primitives only, never Lathe (hard rule 4) */}
      <mesh ref={sphereRef} material={sphereMaterial} position={[cfg.garnish.sphereOffset[0], 0.05, cfg.garnish.sphereOffset[1]]}>
        <sphereGeometry args={[cfg.radius * 0.14, 16, 12]} />
      </mesh>
      <mesh ref={ringRef} material={ringMaterial} position={[cfg.garnish.ringOffset[0], 0.04, cfg.garnish.ringOffset[1]]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[cfg.radius * 0.22, cfg.radius * 0.03, 10, 24]} />
      </mesh>
      <mesh ref={coneRef} material={coneMaterial} position={[cfg.garnish.coneOffset[0], 0.06, cfg.garnish.coneOffset[1]]}>
        <coneGeometry args={[cfg.radius * 0.11, cfg.radius * 0.24, 12]} />
      </mesh>

      {/* Steam wisp — small additive-blended particle system, gated by lift progress */}
      {cfg.steam.map((_, i) => (
        <mesh key={i} ref={(el) => { steamRefs.current[i] = el }} material={steamMaterials[i]}>
          <sphereGeometry args={[cfg.radius * 0.05, 8, 6]} />
        </mesh>
      ))}

      {/* The lid — physically lifts (+Y translate), slides, and tilts away (Z rotate) */}
      <group ref={lidRef}>
        <mesh geometry={domeGeometry} material={domeMaterial} castShadow receiveShadow />
      </group>
    </group>
  )
}

function DomeRow({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const domes = useMemo(buildDomes, [])
  const outer = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame(() => {
    if (!outer.current) return
    const targetY = pointer.x * 0.06
    const targetX = -pointer.y * 0.03
    outer.current.rotation.y += (targetY - outer.current.rotation.y) * 0.05
    outer.current.rotation.x += (targetX - outer.current.rotation.x) * 0.05
  })

  return (
    <group ref={outer}>
      {domes.map((d) => (
        <DomeUnit key={d.id} cfg={d} progressRef={progressRef} />
      ))}
    </group>
  )
}

function CatererScene({ progressRef }: { progressRef: MutableRefObject<number> }) {
  return (
    <group position={[0, -0.45, 0]}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.05} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.4} color={SAGE} />
      <directionalLight position={[4, -2, 3]} intensity={0.5} color={SAFFRON} />
      <StudioEnvironment tint={SAFFRON} wallColor={ESPRESSO_DEEP} />

      {/* Serving table line — BoxGeometry only, never Lathe */}
      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[7.4, 0.12, 1.6]} />
        <meshStandardMaterial color="#2A2019" roughness={0.65} metalness={0.05} />
      </mesh>

      <DomeRow progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas via SplitScreen. ───────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SAFFRON}55`, background: `${ESPRESSO_DEEP}88`, color: SAFFRON }}
      >
        <Wine size={13} />
        Custom Menus · Tastings Available
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: SAFFRON }}
          className="inline-flex items-center justify-center gap-2 text-[#1E1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}30`, color: TEXT }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 55%, ${SAFFRON}18 0%, transparent 60%), linear-gradient(180deg, ${ESPRESSO_DEEP} 0%, ${ESPRESSO} 60%, ${ESPRESSO_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ─────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#caterer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: ESPRESSO, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${ESPRESSO}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SAFFRON, color: ESPRESSO }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: the cloche dome row occupies one half, copy
          the other. Scroll-pinned via the shared useScrollProgress hook so
          the reveal sequence stays on screen for its full scrub. */}
      <div id="caterer-cinematic-hero">
        <SplitScreen
          palette={palette}
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicVisualPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0.3, 0.55, 6.6], fov: 42 }} dpr={[1, 1.75]} shadows>
                <CatererScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="What We Cater"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="Booking Your Event" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Hosts Are Saying" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Let's Plan Your Menu"
        subline={`Custom menus and full-service staffing for ${data.city}, ${data.state} — tastings available.`}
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
