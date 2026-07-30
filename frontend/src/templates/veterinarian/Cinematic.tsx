import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, ShieldCheck, Clock, HeartPulse, Activity, ClipboardCheck, Sparkles, BadgeCheck, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import BentoGrid from '../shared/sections/services/BentoGrid'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#131B24'
const NAVY_DEEP = '#0B1017'
const AMBER = '#E8A94A'
const MINT = '#C9E8D8'
const TEXT = '#EDEFF1'
const TEXT_MUTED = 'rgba(237,239,241,0.72)'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: MINT,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Veterinarians', icon: ShieldCheck },
  { label: 'Emergency & Urgent Care Available', icon: Clock },
  { label: 'Wellness & Preventive Care Plans', icon: CalendarClock },
]

const serviceIcons = [HeartPulse, ShieldCheck, Activity, ClipboardCheck, Sparkles, BadgeCheck]

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Steady Pulse" — a glowing heartbeat waveform settles from jagged,
// erratic distress into a calm, textbook-steady rhythm as the user scrolls,
// then a paw-print stamp seals the "certified healthy" payoff. Zero skeletal/
// joint/vertebra geometry anywhere — this is a line (tube) + a stamp shape
// only, mechanically distinct from Chiropractor's vertebra realignment and
// Physical Therapist's arm-joint arc. ──────────────────────────────────────

const WAVE_POINTS = 140
const X_MIN = -3.4
const X_MAX = 3.4
const EDGE_FADE = 0.08

// Precomputed once at mount (random per-instance jitter is fine — this is
// decorative, not test-sensitive). Erratic: high-frequency layered sine +
// per-point noise, enveloped to fall back to baseline at both ends so the
// tube doesn't truncate abruptly off-screen.
function buildErraticPoints(n: number) {
  const ys: number[] = []
  const zs: number[] = []
  const phase1 = Math.random() * Math.PI * 2
  const phase2 = Math.random() * Math.PI * 2
  const jitterY: number[] = Array.from({ length: n }, () => Math.random() - 0.5)
  const jitterZ: number[] = Array.from({ length: n }, () => Math.random() - 0.5)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const env = smoothstep(0, EDGE_FADE, t) * smoothstep(0, EDGE_FADE, 1 - t)
    const wave = Math.sin(t * 54 + phase1) * 0.5 + Math.sin(t * 121 + phase2) * 0.32 + jitterY[i] * 0.55
    ys.push(wave * 0.62 * env)
    zs.push(jitterZ[i] * 0.5 * env)
  }
  return { ys, zs }
}

// Calm: analytic, deterministic textbook heartbeat trace — a repeating
// P-QRS-T shape (small bump, sharp spike, quick dip, gentle broader bump) at
// a few evenly spaced beat centers, flat baseline elsewhere. `bump` is a
// smooth raised-cosine-like lobe centered at u=0.
function bump(u: number, halfWidth: number, power = 2) {
  const x = THREE.MathUtils.clamp(1 - Math.pow(u / halfWidth, 2), 0, 1)
  return Math.pow(x, power)
}

const BEAT_COUNT = 3
const BEAT_SPAN: [number, number] = [0.14, 0.86]

function buildCalmPoints(n: number) {
  const ys: number[] = []
  const beatWidth = (BEAT_SPAN[1] - BEAT_SPAN[0]) / BEAT_COUNT
  const beatCenters = Array.from({ length: BEAT_COUNT }, (_, i) => THREE.MathUtils.lerp(BEAT_SPAN[0], BEAT_SPAN[1], (i + 0.5) / BEAT_COUNT))
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    let y = 0
    for (const bc of beatCenters) {
      const u = (t - bc) / beatWidth
      y += bump(u + 0.28, 0.09, 2) * 0.16 // P wave
      y += bump(u, 0.045, 1) * 0.95 // R spike
      y -= bump(u - 0.07, 0.05, 2) * 0.4 // S dip
      y += bump(u - 0.24, 0.13, 2) * 0.26 // T wave
    }
    ys.push(y)
  }
  return ys
}

function buildTubeGeometry(
  eased: number,
  xs: number[],
  erraticY: number[],
  erraticZ: number[],
  calmY: number[]
) {
  const points = xs.map((x, i) => new THREE.Vector3(
    x,
    THREE.MathUtils.lerp(erraticY[i], calmY[i], eased),
    THREE.MathUtils.lerp(erraticZ[i], 0, eased)
  ))
  const curve = new THREE.CatmullRomCurve3(points)
  const radius = THREE.MathUtils.lerp(0.032, 0.05, eased)
  return new THREE.TubeGeometry(curve, 200, radius, 12, false)
}

function PulseWaveform({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const lastRoundedRef = useRef(-1)
  const amberColor = useMemo(() => new THREE.Color(AMBER), [])
  const mintColor = useMemo(() => new THREE.Color(MINT), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: AMBER, emissive: AMBER, emissiveIntensity: 2.4, roughness: 0.35, metalness: 0.1, toneMapped: false }),
    []
  )
  const { xs, erraticY, erraticZ, calmY } = useMemo(() => {
    const xs = Array.from({ length: WAVE_POINTS }, (_, i) => THREE.MathUtils.lerp(X_MIN, X_MAX, i / (WAVE_POINTS - 1)))
    const { ys: erraticY, zs: erraticZ } = buildErraticPoints(WAVE_POINTS)
    const calmY = buildCalmPoints(WAVE_POINTS)
    return { xs, erraticY, erraticZ, calmY }
  }, [])
  const initialGeometry = useMemo(() => buildTubeGeometry(0, xs, erraticY, erraticZ, calmY), [xs, erraticY, erraticZ, calmY])

  useFrame((state) => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    const rounded = Math.round(eased * 180)
    if (rounded !== lastRoundedRef.current && meshRef.current) {
      lastRoundedRef.current = rounded
      const newGeo = buildTubeGeometry(eased, xs, erraticY, erraticZ, calmY)
      meshRef.current.geometry.dispose()
      meshRef.current.geometry = newGeo
    }
    scratchColor.copy(amberColor).lerp(mintColor, eased)
    material.color.copy(scratchColor)
    material.emissive.copy(scratchColor)
    const pulse = 1 + Math.sin(state.clock.elapsedTime * THREE.MathUtils.lerp(5.5, 2.2, eased)) * 0.15
    material.emissiveIntensity = THREE.MathUtils.lerp(2.6, 1.6, eased) * pulse
  })

  return <mesh ref={meshRef} geometry={initialGeometry} material={material} castShadow receiveShadow />
}

// ─── Paw-print stamp — a base pad (flattened ellipsoid) plus four distinct
// rounded-primitive "toe" lobes clustered asymmetrically above it (never
// rotationally symmetric — a real paw print isn't). No LatheGeometry/revolve
// anywhere. Materializes with a scale-up (slight overshoot, like a stamp
// striking paper) plus a radiating ring once the waveform settles calm. ────

const STAMP_POS: [number, number, number] = [0, -1.55, 0.15]
const TOE_OFFSETS = [
  { x: -0.24, y: 0.34, z: 0.02, rx: 0.85, ry: 1.05, rz: 0.8 },
  { x: -0.08, y: 0.42, z: 0.05, rx: 0.92, ry: 1.15, rz: 0.86 },
  { x: 0.1, y: 0.4, z: 0.04, rx: 0.88, ry: 1.1, rz: 0.82 },
  { x: 0.27, y: 0.3, z: 0.0, rx: 0.78, ry: 0.98, rz: 0.76 },
]
const RING_DURATION = 0.9

function PawStamp({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const stampedRef = useRef(false)
  const ringStartRef = useRef<number | null>(null)
  const ringMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false }),
    []
  )
  const padMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: MINT, emissive: MINT, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.05, toneMapped: false }),
    []
  )

  useFrame((state) => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    const stampT = smoothstep(0.82, 0.94, eased)

    if (stampT > 0.98 && !stampedRef.current) {
      stampedRef.current = true
      ringStartRef.current = state.clock.elapsedTime
    } else if (stampT < 0.5 && stampedRef.current) {
      stampedRef.current = false
      ringStartRef.current = null
    }

    const overshoot = 1 + 0.18 * Math.sin(Math.PI * stampT) * (1 - stampT)
    if (groupRef.current) groupRef.current.scale.setScalar(Math.max(stampT * overshoot, 0.0001))

    if (ringStartRef.current != null) {
      const age = state.clock.elapsedTime - ringStartRef.current
      const t = THREE.MathUtils.clamp(age / RING_DURATION, 0, 1)
      if (ringRef.current) ringRef.current.scale.setScalar(THREE.MathUtils.lerp(0.4, 2.4, t))
      ringMaterial.opacity = (1 - t) * 0.7
    } else {
      ringMaterial.opacity = 0
    }
  })

  return (
    <group position={STAMP_POS}>
      <group ref={groupRef}>
        <mesh scale={[1, 0.62, 0.7]} material={padMaterial} castShadow>
          <sphereGeometry args={[0.34, 20, 16]} />
        </mesh>
        {TOE_OFFSETS.map((o, i) => (
          <mesh key={i} position={[o.x, o.y, o.z]} scale={[o.rx, o.ry, o.rz]} material={padMaterial} castShadow>
            <sphereGeometry args={[0.15, 16, 14]} />
          </mesh>
        ))}
      </group>
      <mesh ref={ringRef} material={ringMaterial}>
        <ringGeometry args={[0.42, 0.5, 40]} />
      </mesh>
    </group>
  )
}

function VetScene({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.07
    const targetX = -pointer.y * 0.035
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.55} color={AMBER} />
      <directionalLight position={[4, -2, 3]} intensity={0.65} color={MINT} />
      <StudioEnvironment tint={MINT} wallColor={NAVY_DEEP} />
      <PulseWaveform scrollProgress={scrollProgress} />
      <PawStamp scrollProgress={scrollProgress} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas by FullBleedCentered ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${AMBER}55`, background: 'rgba(11,16,23,0.55)', color: AMBER, backdropFilter: 'blur(4px)' }}
      >
        <ShieldCheck size={13} />
        Licensed Veterinary Care Team
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: TEXT, textShadow: '0 2px 24px rgba(11,16,23,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(11,16,23,0.9)' }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: AMBER }}
          className="inline-flex items-center justify-center gap-2 text-[#131B24] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(237,239,241,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={MINT} /> Licensed Veterinarians</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={13} color={MINT} /> Emergency &amp; Urgent Care</span>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${AMBER}1a 0%, transparent 60%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#veterinarian-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: AMBER, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H1 FullBleedCentered. A horizontal glowing pulse waveform needs
          the full canvas width to read as one continuous line rather than
          being cropped awkwardly in a half-screen split composition, so the
          full-bleed H1 is a deliberate, justified exception here (same
          justification pattern as HVAC, Landscaper, Physical Therapist).
          WebGL scroll-driven waveform: jagged/erratic settles into a calm,
          textbook-steady heartbeat rhythm, then a paw-print stamp seals the
          "certified healthy" payoff with a radiating impact ring. Pinned via
          the shared useScrollProgress hook so the hero stays fixed on screen
          for the whole scrub instead of scrolling out mid-animation. */}
      <div id="veterinarian-cinematic-hero">
        <FullBleedCentered
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0, 7], fov: 44 }} dpr={[1, 1.75]} shadows>
                <VetScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Complete Veterinary Care"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Your Visit, Step by Step" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Pet Owners Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Same-Day Appointments Available."
        subline={`Compassionate, licensed veterinary care for ${data.city}, ${data.state} — emergency and wellness visits welcome.`}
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
