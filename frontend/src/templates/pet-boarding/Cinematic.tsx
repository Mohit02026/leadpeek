import { useEffect, useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, Clock, Video, Thermometer, PawPrint, BedDouble, Sun, Moon, HeartHandshake, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Manrope Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#1C1712'
const BASE_DEEP = '#0F0C08'
const AMBER = '#E0A458'
const DUSK = '#7C93A8'
const TEXT = '#F3ECE1'
const TEXT_MUTED = 'rgba(243,236,225,0.7)'

// Cool/dim and warm/glowing endpoint tones — deliberately NOT part of the
// shared page palette (mirroring spa's STONE_A/STONE_B and dog-groomer's
// FUR_MATTED/FUR_FLUFFED convention), so the pod ignition reads as a real
// material change, never page chrome.
const COOL_POD = '#333A40'
const COOL_FLAP = '#3E4A56'
const WARM_FLAP = '#E8C79A'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: DUSK,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: '24/7 Supervised Care', icon: Clock },
  { label: 'Live Webcam Updates', icon: Video },
  { label: 'Climate-Controlled Suites', icon: Thermometer },
]

const serviceIcons = [BedDouble, PawPrint, Sun, Moon, HeartHandshake, ShieldCheck]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Stay" — a loosely scattered, honeycomb-ish cluster of 7 individually
// -shaped den pods (deformed/squashed icosahedra, never LatheGeometry/revolve
// — hard rule 4). As the user scrolls, each pod ignites from a cool, dim,
// desaturated tone to a warm amber glow ONE AT A TIME in a staggered
// sequence (never simultaneously) — a per-pod color/emissive lerp, plus a
// real point light that switches on with it. Each pod also carries its own
// soft cloth-flap at its opening (a subdivided plane with a few sine-based
// per-pod creases) that visibly relaxes toward flat/smooth as ITS pod warms
// — a displacement-amplitude lerp on a flap, never on the pod body itself.
// Mechanically distinct from Spa's balancing stones (a position/rotation
// lerp on rigid, already-formed stones — nothing here moves position) and
// from Esthetician's single-orb global glow (one object, one glow — this is
// MULTIPLE discrete pods igniting in sequence, each with its own flap). ────

interface PodLayout {
  x: number
  y: number
  z: number
  baseRadius: number
}

// Manually authored scatter — a loose, honeycomb-ish cluster (varied depth
// too), never a straight line or perfect grid.
const POD_LAYOUT: PodLayout[] = [
  { x: 0.05, y: -0.55, z: 0.15, baseRadius: 0.62 },
  { x: -1.0, y: -0.22, z: -0.12, baseRadius: 0.52 },
  { x: 1.02, y: -0.12, z: 0.08, baseRadius: 0.5 },
  { x: -0.55, y: 0.58, z: 0.28, baseRadius: 0.42 },
  { x: 0.68, y: 0.66, z: -0.05, baseRadius: 0.44 },
  { x: -1.58, y: 0.32, z: -0.4, baseRadius: 0.36 },
  { x: 0.02, y: 1.08, z: 0.12, baseRadius: 0.35 },
]

const WARM_WINDOW = 0.3

/** Evenly spans starts across [0, 1-window], shuffles the order, then
 * jitters — staggered-but-irregular, never a uniform simultaneous ignition
 * and never a perfectly metronomic sweep either. */
function assignStaggeredStarts(count: number, window: number): number[] {
  const span = 1 - window
  const slots = Array.from({ length: count }, (_, i) => (i / count) * span)
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[slots[i], slots[j]] = [slots[j], slots[i]]
  }
  const jitterRange = (span / count) * 0.6
  return slots.map((s) => THREE.MathUtils.clamp(s + (Math.random() - 0.5) * jitterRange, 0, span))
}

interface CreaseDef {
  freqX: number
  freqY: number
  phase: number
  ampShare: number
}

interface FlapDef {
  width: number
  height: number
  localPos: [number, number, number]
  rotY: number
  rotX: number
  creases: CreaseDef[]
}

interface PodDef {
  id: number
  radius: number
  squashY: number
  pos: [number, number, number]
  warmStart: number
  noiseAmp1: number
  noiseAmp2: number
  noiseAmp3: number
  noiseFreq1: number
  noiseFreq2: number
  noiseFreq3: number
  noisePhase1: number
  noisePhase1b: number
  noisePhase2: number
  noisePhase2b: number
  noisePhase3: number
  flap: FlapDef
}

/** Every pod gets its own randomized radius, squash (height), position
 * jitter, ignition start time, surface-noise seeds, and flap crease pattern
 * — never a repeating index-driven formula (hard rule 3). */
function buildPods(): PodDef[] {
  const starts = assignStaggeredStarts(POD_LAYOUT.length, WARM_WINDOW)
  return POD_LAYOUT.map((layout, i) => {
    const radius = layout.baseRadius * (0.92 + Math.random() * 0.16)
    const squashY = 0.72 + Math.random() * 0.42
    const jitterX = (Math.random() - 0.5) * 0.06
    const jitterZ = (Math.random() - 0.5) * 0.06

    const creaseCount = 2 + Math.floor(Math.random() * 2)
    const creases: CreaseDef[] = Array.from({ length: creaseCount }, () => ({
      freqX: 1.4 + Math.random() * 2.2,
      freqY: 0.8 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      ampShare: 0.5 + Math.random() * 0.5,
    }))

    const flapWidth = radius * (1.05 + Math.random() * 0.25)
    const flapHeight = radius * (0.95 + Math.random() * 0.3)
    const faceAngle = (Math.random() - 0.5) * 0.9
    const localPos: [number, number, number] = [
      Math.sin(faceAngle) * radius * 0.94,
      -radius * squashY * 0.08,
      Math.cos(faceAngle) * radius * 0.94,
    ]

    return {
      id: i,
      radius,
      squashY,
      pos: [layout.x + jitterX, layout.y, layout.z + jitterZ],
      warmStart: starts[i],
      noiseAmp1: 0.05 + Math.random() * 0.05,
      noiseAmp2: 0.04 + Math.random() * 0.05,
      noiseAmp3: 0.03 + Math.random() * 0.04,
      noiseFreq1: 1.6 + Math.random() * 1.6,
      noiseFreq2: 1.8 + Math.random() * 2.0,
      noiseFreq3: 2.4 + Math.random() * 2.4,
      noisePhase1: Math.random() * Math.PI * 2,
      noisePhase1b: Math.random() * Math.PI * 2,
      noisePhase2: Math.random() * Math.PI * 2,
      noisePhase2b: Math.random() * Math.PI * 2,
      noisePhase3: Math.random() * Math.PI * 2,
      flap: { width: flapWidth, height: flapHeight, localPos, rotY: faceAngle, rotX: -0.12 + Math.random() * 0.1, creases },
    }
  })
}

// Deformed icosahedron (never a Lathe/revolve — hard rule 4): a smooth
// pseudo-noise field built from summed sine/cosine terms with per-pod
// randomized frequency/phase/amplitude displaces every vertex along its own
// normal; a non-uniform scale then bakes in that pod's own radius + squash.
function buildPodGeometry(pod: PodDef): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 3)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    n.copy(v).normalize()
    const bump =
      pod.noiseAmp1 * Math.sin(n.x * pod.noiseFreq1 + pod.noisePhase1) * Math.cos(n.y * pod.noiseFreq1 * 1.3 + pod.noisePhase1b) +
      pod.noiseAmp2 * Math.sin(n.z * pod.noiseFreq2 + pod.noisePhase2) * Math.cos(n.x * pod.noiseFreq2 * 0.7 + pod.noisePhase2b) +
      pod.noiseAmp3 * Math.sin((n.x + n.y + n.z) * pod.noiseFreq3 + pod.noisePhase3)
    v.addScaledVector(n, bump)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.scale(pod.radius, pod.radius * pod.squashY, pod.radius)
  geo.computeVertexNormals()
  return geo
}

function Pod({ pod, progressRef }: { pod: PodDef; progressRef: MutableRefObject<number> }) {
  const lightRef = useRef<THREE.PointLight>(null)

  const geometry = useMemo(() => buildPodGeometry(pod), [pod])
  useEffect(() => () => geometry.dispose(), [geometry])

  const coolColor = useMemo(() => new THREE.Color(COOL_POD), [])
  const warmColor = useMemo(() => new THREE.Color(AMBER), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: coolColor.clone(),
        emissive: coolColor.clone(),
        emissiveIntensity: 0.06,
        roughness: 0.85,
        metalness: 0.05,
        clearcoat: 0.12,
        clearcoatRoughness: 0.6,
        toneMapped: false,
      }),
    [coolColor]
  )
  useEffect(() => () => material.dispose(), [material])

  const flapGeometry = useMemo(() => new THREE.PlaneGeometry(pod.flap.width, pod.flap.height, 6, 5), [pod])
  useEffect(() => () => flapGeometry.dispose(), [flapGeometry])
  const flapOrig = useMemo(() => {
    const posAttr = flapGeometry.attributes.position as THREE.BufferAttribute
    const arr = new Float32Array(posAttr.count * 2)
    for (let i = 0; i < posAttr.count; i++) {
      arr[i * 2] = posAttr.getX(i)
      arr[i * 2 + 1] = posAttr.getY(i)
    }
    return arr
  }, [flapGeometry])

  const flapCoolColor = useMemo(() => new THREE.Color(COOL_FLAP), [])
  const flapWarmColor = useMemo(() => new THREE.Color(WARM_FLAP), [])
  const flapScratch = useMemo(() => new THREE.Color(), [])
  const flapMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: flapCoolColor.clone(), roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide }),
    [flapCoolColor]
  )
  useEffect(() => () => flapMaterial.dispose(), [flapMaterial])

  useFrame((state) => {
    const local = THREE.MathUtils.clamp((progressRef.current - pod.warmStart) / WARM_WINDOW, 0, 1)
    const eased = easeInOutCubic(local)

    scratchColor.copy(coolColor).lerp(warmColor, eased)
    material.color.copy(scratchColor)
    material.emissive.copy(scratchColor)
    material.emissiveIntensity = THREE.MathUtils.lerp(0.06, 2.3, eased)
    material.roughness = THREE.MathUtils.lerp(0.85, 0.4, eased)

    if (lightRef.current) {
      lightRef.current.intensity = THREE.MathUtils.lerp(0, 1.5, eased)
    }

    // Flap relax: displacement amplitude lerps from wrinkled toward flat/
    // smooth as THIS pod warms — the settling motion lives on the flap, not
    // the pod body. Idle sine drift fades out in lockstep so a fully-warmed
    // pod's flap goes fully static.
    const wrinkleAmp = THREE.MathUtils.lerp(0.16, 0.015, eased)
    const drift = (1 - eased) * state.clock.elapsedTime * 0.4
    const posAttr = flapGeometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < posAttr.count; i++) {
      const x = flapOrig[i * 2]
      const y = flapOrig[i * 2 + 1]
      let z = 0
      for (const c of pod.flap.creases) {
        z += c.ampShare * Math.sin(x * c.freqX + y * c.freqY + c.phase + drift)
      }
      posAttr.setZ(i, z * wrinkleAmp)
    }
    posAttr.needsUpdate = true

    flapScratch.copy(flapCoolColor).lerp(flapWarmColor, eased)
    flapMaterial.color.copy(flapScratch)
  })

  return (
    <group position={pod.pos}>
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
      <mesh geometry={flapGeometry} material={flapMaterial} position={pod.flap.localPos} rotation={[pod.flap.rotX, pod.flap.rotY, 0]} castShadow />
      <pointLight
        ref={lightRef}
        color={AMBER}
        intensity={0}
        distance={2.6}
        decay={2}
        position={[pod.flap.localPos[0] * 0.6, pod.radius * 0.25, pod.radius * 0.9]}
      />
    </group>
  )
}

function PodCluster({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const pods = useMemo(buildPods, [])
  const outer = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame(() => {
    if (!outer.current) return
    const targetY = pointer.x * 0.08
    const targetX = -pointer.y * 0.04
    outer.current.rotation.y += (targetY - outer.current.rotation.y) * 0.05
    outer.current.rotation.x += (targetX - outer.current.rotation.x) * 0.05
  })

  return (
    <group ref={outer}>
      {pods.map((p) => (
        <Pod key={p.id} pod={p} progressRef={progressRef} />
      ))}
    </group>
  )
}

function PetBoardingScene({ progressRef }: { progressRef: MutableRefObject<number> }) {
  return (
    <group position={[0, -0.15, 0]}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.05} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.4} color={DUSK} />
      <directionalLight position={[4, -2, 3]} intensity={0.5} color={AMBER} />
      <StudioEnvironment tint={AMBER} wallColor={BASE_DEEP} />
      <PodCluster progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas via AsymmetricAnchored;
// TR3 Integrated trust chips folded directly into the hero copy, no separate
// trust section (established convention, see spa's HeroCopy). ─────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT, textShadow: `0 2px 24px ${BASE_DEEP}e6` }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: `0 2px 12px ${BASE_DEEP}e6` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#1C1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${AMBER}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${DUSK}14, transparent 60%), ${BASE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#pet-boarding-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: BASE, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: BASE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored: WebGL den-pod cluster, scroll-pinned via
          the shared useScrollProgress hook. Pods ignite cool-to-warm one at a
          time in a staggered sequence, each pod's own cloth flap relaxing
          flatter as it warms. */}
      <div id="pet-boarding-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.2, 6.4], fov: 42 }} dpr={[1, 1.75]} shadows>
                <PetBoardingScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Boarding & Daycare Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="Your Pet's Stay, Step by Step" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Pet Parents Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Book Your Pet's Stay Today."
        subline={`24/7 supervised care in ${data.city}, ${data.state} — live webcam updates, climate-controlled suites`}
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
