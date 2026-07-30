import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Umbrella, ShieldCheck, Home, Car, HeartPulse, Landmark, Users, FileText, Award, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const NAVY_LIGHT = '#141F35'
const TRUST_BLUE = '#1E3A5F'
const BLUE = '#2563EB'
const SKY = '#60A5FA'
const SILVER = '#D9DCE2'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: SKY,
  accent2: BLUE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [ShieldCheck, Home, Car, HeartPulse, Landmark, Users, FileText, Award]

const TRUST_BADGES: TrustBadgeDef[] = [
  { label: 'Licensed & Bonded', icon: ShieldCheck },
  { label: 'Free, No-Obligation Quote', icon: FileText },
  { label: 'Claims Support 24/7', icon: Clock },
]

// ─── "The Umbrella" — a 3D umbrella, closed and furled at rest, opens as the
// user scrolls, deploying over a small stylized house beneath it. Once fully
// open, abstract storm particles (simplified rain streaks / hail, never
// photorealistic weather) fall and deflect harmlessly off the canopy. Built
// from distinct primitives — a tapered shaft/handle, individually-animated
// ribs, and fan-shaped scalloped canopy panels between them — rather than a
// single lathe/revolve, since a real umbrella has visible ribs and a
// scalloped panel edge even though the overall silhouette is close to
// radially symmetric when open. ───────────────────────────────────────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

const RIB_COUNT = 8
const RIB_BASE_LEN = 1
const RIB_LEN = 1.55
const HUB_Y = 1.1
const THETA_CLOSED = 0.09
const THETA_OPEN = 1.28
const OPEN_END = 0.62 // fraction of total scroll progress by which the canopy finishes opening
const GROUND_Y = -1.7

const CROOK_Y = GROUND_Y + 0.3
const SHAFT_BOTTOM_Y = GROUND_Y + 0.55
const SHAFT_TOP_Y = HUB_Y - 0.08
const SHAFT_HEIGHT = SHAFT_TOP_Y - SHAFT_BOTTOM_Y
const SHAFT_CENTER_Y = (SHAFT_TOP_Y + SHAFT_BOTTOM_Y) / 2

const UP = new THREE.Vector3(0, 1, 0)

function getOpenness(progress: number) {
  return easeInOutCubic(THREE.MathUtils.clamp(progress / OPEN_END, 0, 1))
}

function getTheta(progress: number) {
  return THREE.MathUtils.lerp(THETA_CLOSED, THETA_OPEN, getOpenness(progress))
}

// Direction+length from the hub (local origin of the canopy group) to a rib
// tip at a given furl angle `theta` (measured from straight-down) and
// azimuth `phi`. theta=0 -> tip hangs straight down against the shaft
// (closed/furled); theta near THETA_OPEN -> tip sweeps outward and slightly
// above the hub, forming the dome.
function ribTipLocal(theta: number, phi: number, len: number): THREE.Vector3 {
  return new THREE.Vector3(Math.sin(theta) * Math.cos(phi) * len, -Math.cos(theta) * len, Math.sin(theta) * Math.sin(phi) * len)
}

// Shortest-path circular midpoint between two angles (handles wraparound for
// the last rib pair) — a plain average would break for ribs spanning 0/2π.
function circularMidpoint(a: number, b: number) {
  const diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  return a + diff / 2
}

function canopyExtent(progress: number) {
  const theta = getTheta(progress)
  const maxR = Math.sin(theta) * RIB_LEN
  const rimY = HUB_Y - Math.cos(theta) * RIB_LEN
  return { maxR, rimY }
}

function canopyHeightAt(r: number, ext: { maxR: number; rimY: number }) {
  if (ext.maxR < 0.05 || r > ext.maxR) return -Infinity
  return HUB_Y + (r / ext.maxR) * (ext.rimY - HUB_Y)
}

// ─── Ribs — 8 radial spokes, each with its own slight length/angle jitter so
// the opened canopy never reads as N mechanically identical copies. ────────

interface RibCfg {
  id: number
  phi: number
  lenScale: number
  scallopDroop: number
  scallopRadiusScale: number
}

function useRibConfigs(count: number): RibCfg[] {
  return useMemo(() => {
    const arr: RibCfg[] = []
    for (let i = 0; i < count; i++) {
      const base = (i / count) * Math.PI * 2
      arr.push({
        id: i,
        phi: base + (Math.random() - 0.5) * 0.05,
        lenScale: 0.93 + Math.random() * 0.14,
        scallopDroop: 0.11 + Math.random() * 0.09,
        scallopRadiusScale: 0.85 + Math.random() * 0.09,
      })
    }
    return arr
  }, [count])
}

function Rib({ cfg, progressRef }: { cfg: RibCfg; progressRef: React.MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null)
  const meshRef = useRef<THREE.Mesh>(null)

  useFrame(() => {
    const theta = getTheta(progressRef.current)
    const len = RIB_LEN * cfg.lenScale
    const dir = ribTipLocal(theta, cfg.phi, 1).normalize()
    if (groupRef.current) {
      groupRef.current.quaternion.setFromUnitVectors(UP, dir)
    }
    if (meshRef.current) {
      meshRef.current.scale.y = len / RIB_BASE_LEN
      meshRef.current.position.y = len / 2
    }
  })

  return (
    <group ref={groupRef}>
      <mesh ref={meshRef} castShadow>
        <cylinderGeometry args={[0.022, 0.014, RIB_BASE_LEN, 8]} />
        <meshStandardMaterial color={SILVER} metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  )
}

// ─── Canopy panel — a scalloped fan wedge between two adjacent ribs. Geometry
// is a 4-vertex fan (hub, tipA, scalloped valley, tipB) whose position buffer
// is mutated in place every frame rather than rebuilt, since only vertex
// positions change (never the topology). ───────────────────────────────────

function CanopyPanel({ cfgA, cfgB, progressRef }: { cfgA: RibCfg; cfgB: RibCfg; progressRef: React.MutableRefObject<number> }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3), 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    return geo
  }, [])

  useFrame(() => {
    const progress = progressRef.current
    const theta = getTheta(progress)
    const openness = getOpenness(progress)
    const tipA = ribTipLocal(theta, cfgA.phi, RIB_LEN * cfgA.lenScale)
    const tipB = ribTipLocal(theta, cfgB.phi, RIB_LEN * cfgB.lenScale)
    const thetaValley = theta + cfgA.scallopDroop * openness
    const phiMid = circularMidpoint(cfgA.phi, cfgB.phi)
    const avgLen = (RIB_LEN * cfgA.lenScale + RIB_LEN * cfgB.lenScale) * 0.5 * cfgA.scallopRadiusScale
    const valley = ribTipLocal(thetaValley, phiMid, avgLen)

    const pos = geometry.attributes.position as THREE.BufferAttribute
    pos.setXYZ(0, 0, 0, 0)
    pos.setXYZ(1, tipA.x, tipA.y, tipA.z)
    pos.setXYZ(2, valley.x, valley.y, valley.z)
    pos.setXYZ(3, tipB.x, tipB.y, tipB.z)
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  })

  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={TRUST_BLUE} roughness={0.6} metalness={0.06} emissive={SKY} emissiveIntensity={0.15} side={THREE.DoubleSide} />
    </mesh>
  )
}

// ─── The rig — crook handle, tapered shaft, hub/runner, finial tip, and the
// full set of ribs + panels arranged radially around the hub. ─────────────

function UmbrellaAssembly({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const ribConfigs = useRibConfigs(RIB_COUNT)
  const hubGlowRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    const openness = getOpenness(progressRef.current)
    if (hubGlowRef.current) {
      const mat = hubGlowRef.current.material as THREE.MeshStandardMaterial
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.3) * 0.15
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.25, 1.7, openness) * pulse
    }
  })

  return (
    <group>
      {/* crook handle */}
      <mesh position={[0, CROOK_Y, 0]} rotation={[0, 0, Math.PI * 0.15]} castShadow receiveShadow>
        <torusGeometry args={[0.22, 0.038, 12, 28, Math.PI * 1.55]} />
        <meshPhysicalMaterial color={TRUST_BLUE} roughness={0.35} metalness={0.4} clearcoat={0.4} />
      </mesh>

      {/* tapered shaft */}
      <mesh position={[0, SHAFT_CENTER_Y, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.032, 0.05, SHAFT_HEIGHT, 16]} />
        <meshPhysicalMaterial color={NAVY_LIGHT} roughness={0.35} metalness={0.5} clearcoat={0.3} />
      </mesh>

      {/* hub / runner */}
      <mesh ref={hubGlowRef} position={[0, HUB_Y, 0]}>
        <sphereGeometry args={[0.09, 20, 16]} />
        <meshStandardMaterial color={SKY} emissive={SKY} emissiveIntensity={0.25} toneMapped={false} metalness={0.5} roughness={0.3} />
      </mesh>

      {/* finial tip */}
      <mesh position={[0, HUB_Y + 0.17, 0]} castShadow>
        <coneGeometry args={[0.03, 0.22, 10]} />
        <meshPhysicalMaterial color={SILVER} metalness={0.7} roughness={0.25} clearcoat={0.4} />
      </mesh>

      {/* canopy — hub-relative group holding ribs and scalloped panels */}
      <group position={[0, HUB_Y, 0]}>
        {ribConfigs.map((cfg) => (
          <Rib key={`rib-${cfg.id}`} cfg={cfg} progressRef={progressRef} />
        ))}
        {ribConfigs.map((cfg, i) => (
          <CanopyPanel key={`panel-${cfg.id}`} cfgA={cfg} cfgB={ribConfigs[(i + 1) % ribConfigs.length]} progressRef={progressRef} />
        ))}
      </group>
    </group>
  )
}

// ─── Stylized house — box walls, 4-sided pyramid roof, chimney, door and lit
// windows, all distinct primitives, offset from the shaft so the umbrella
// visibly shelters it rather than clipping through it. ─────────────────────

const HOUSE_X = 1.05
const HOUSE_Z = -0.3

function HouseModel() {
  return (
    <group position={[HOUSE_X, GROUND_Y, HOUSE_Z]} scale={0.85}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.95, 0.84, 0.85]} />
        <meshStandardMaterial color="#D9C9A3" roughness={0.75} metalness={0.02} />
      </mesh>
      <mesh position={[0, 0.98, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <coneGeometry args={[0.78, 0.5, 4]} />
        <meshStandardMaterial color={TRUST_BLUE} roughness={0.55} metalness={0.1} />
      </mesh>
      <mesh position={[0.28, 1.14, -0.1]} castShadow>
        <boxGeometry args={[0.12, 0.32, 0.12]} />
        <meshStandardMaterial color="#8B5E4A" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.2, 0.431]}>
        <planeGeometry args={[0.22, 0.4]} />
        <meshStandardMaterial color="#3B2A22" roughness={0.7} />
      </mesh>
      <mesh position={[-0.28, 0.5, 0.431]}>
        <planeGeometry args={[0.18, 0.18]} />
        <meshStandardMaterial color={SKY} emissive={SKY} emissiveIntensity={0.35} roughness={0.3} />
      </mesh>
      <mesh position={[0.3, 0.5, 0.431]}>
        <planeGeometry args={[0.18, 0.18]} />
        <meshStandardMaterial color={SKY} emissive={SKY} emissiveIntensity={0.35} roughness={0.3} />
      </mesh>
    </group>
  )
}

function Ground() {
  return (
    <mesh position={[0, GROUND_Y - 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[3.4, 48]} />
      <meshPhysicalMaterial color={NAVY_DEEP} roughness={0.28} metalness={0.15} clearcoat={0.5} />
    </mesh>
  )
}

// ─── Storm particles — abstract rain streaks / hail (simplified geometric
// shapes, never photorealistic), each varied in size/speed/position. Fall
// freely until they reach the live canopy surface height beneath them, then
// deflect outward and fade — the same math naturally gates the effect on
// canopy openness, since the coverage radius grows from ~0 as it opens. ────

const SPAWN_Y = HUB_Y + 3.2
const STORM_FLOOR_Y = GROUND_Y - 0.3

interface StormCfg {
  id: number
  phi: number
  r: number
  size: number
  fallSpeed: number
  deflectSpeed: number
  kind: 'drop' | 'hail'
  spawnOffset: number
}

function useStormConfigs(count: number): StormCfg[] {
  return useMemo(() => {
    const arr: StormCfg[] = []
    for (let i = 0; i < count; i++) {
      arr.push({
        id: i,
        phi: Math.random() * Math.PI * 2,
        r: 0.25 + Math.random() * 2.15,
        size: 0.55 + Math.random() * 0.55,
        fallSpeed: 1.5 + Math.random() * 1.2,
        deflectSpeed: 0.85 + Math.random() * 0.75,
        kind: Math.random() < 0.7 ? 'drop' : 'hail',
        spawnOffset: Math.random() * 6,
      })
    }
    return arr
  }, [count])
}

function StormParticle({ cfg, progressRef }: { cfg: StormCfg; progressRef: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const stateRef = useRef({ y: SPAWN_Y + cfg.spawnOffset, deflected: false, drift: 0, opacity: 0.85 })

  useFrame((_, delta) => {
    const mesh = meshRef.current
    if (!mesh) return
    const st = stateRef.current
    const ext = canopyExtent(progressRef.current)
    const surfaceY = canopyHeightAt(cfg.r, ext)
    const dt = Math.min(delta, 0.05)

    if (!st.deflected) {
      st.y -= cfg.fallSpeed * dt
      if (st.y <= surfaceY) {
        st.deflected = true
        st.y = surfaceY
      }
    } else {
      st.drift += cfg.deflectSpeed * dt
      st.y += cfg.deflectSpeed * 0.35 * dt
      st.opacity -= dt * 0.9
    }

    if (st.y < STORM_FLOOR_Y || st.opacity <= 0) {
      st.y = SPAWN_Y + Math.random() * 2.5
      st.deflected = false
      st.drift = 0
      st.opacity = 0.85
    }

    const r = cfg.r + st.drift
    mesh.position.set(Math.cos(cfg.phi) * r, st.y, Math.sin(cfg.phi) * r)
    const mat = mesh.material as THREE.MeshStandardMaterial
    mat.opacity = st.deflected ? Math.max(st.opacity, 0) : 0.85
  })

  return (
    <mesh ref={meshRef}>
      {cfg.kind === 'drop' ? (
        <cylinderGeometry args={[0.012 * cfg.size, 0.03 * cfg.size, 0.22 * cfg.size, 6]} />
      ) : (
        <octahedronGeometry args={[0.05 * cfg.size, 0]} />
      )}
      <meshStandardMaterial
        color={cfg.kind === 'drop' ? SKY : '#DCE7F5'}
        transparent
        opacity={0.85}
        emissive={SKY}
        emissiveIntensity={cfg.kind === 'drop' ? 0.3 : 0.15}
        metalness={0.1}
        roughness={0.25}
      />
    </mesh>
  )
}

function StormField({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const configs = useStormConfigs(22)
  return (
    <group>
      {configs.map((cfg) => (
        <StormParticle key={cfg.id} cfg={cfg} progressRef={progressRef} />
      ))}
    </group>
  )
}

function UmbrellaScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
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
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 4, 5]} intensity={1.1} color="#EAF2FF" castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color={TRUST_BLUE} />
      <directionalLight position={[4, -1, 2]} intensity={0.55} color={SKY} />
      <StudioEnvironment tint={SKY} wallColor={NAVY_DEEP} />

      <Ground />
      <HouseModel />
      <UmbrellaAssembly progressRef={progressRef} />
      <StormField progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — centered on top of the full-bleed scene per H1 composition ─

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SKY}55`, background: 'rgba(5,8,16,0.55)', color: SKY, backdropFilter: 'blur(4px)' }}
      >
        <Umbrella size={13} />
        {data.tagline}
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: TEXT, textShadow: '0 2px 24px rgba(5,8,16,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(5,8,16,0.9)' }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BLUE }}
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
          View Coverage
        </a>
      </div>
      <Integrated palette={palette} badges={TRUST_BADGES} />
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(ellipse 70% 60% at 50% 45%, rgba(96,165,250,0.14) 0%, transparent 65%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)`,
      }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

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

  const heroFullBleed = (minH: string) => (
    <FullBleedCentered
      minHeight={minH}
      copy={<HeroCopy data={data} />}
      visual={
        <PerfShell minHeight="100%" placeholder={<CinematicVisualPlaceholder />}>
          <Canvas camera={{ position: [1.1, 0.4, 7.2], fov: 38 }} dpr={[1, 1.75]} shadows>
            <UmbrellaScene progressRef={progressRef} />
          </Canvas>
        </PerfShell>
      }
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,15,30,0.85)', borderColor: 'rgba(236,238,243,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BLUE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H1 FullBleedCentered. WebGL scroll-driven umbrella unfurl over
          a small stylized house, pinned across a tall scroll section: ribs
          and scalloped canopy panels sweep open, then abstract storm
          particles fall and deflect off the finished dome. Under reduced
          motion, PerfShell never mounts the Canvas, so the tall pin section
          is skipped entirely. */}
      {reducedMotion ? (
        heroFullBleed('100vh')
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '280vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">{heroFullBleed('100%')}</div>
        </section>
      )}

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={palette}
        title="Coverage We Offer"
        subtitle={`Insurance services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Getting Covered Is Simple" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        palette={palette}
        headline="Protected, Whatever the Forecast"
        subline={`Serving ${data.city}, ${data.state} — free, no-obligation quote in minutes`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
