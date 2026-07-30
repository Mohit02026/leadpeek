import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, Dumbbell, Target, TrendingUp, Users, CalendarCheck, Flame, GraduationCap, ClipboardList, Home } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#16141B'
const BASE_DEEP = '#0B0A0F'
const ACCENT = '#E8543A'
const ACCENT_GLOW = '#FF8265'
const ACCENT2 = '#9CA3AB'
const STEEL_DARK = '#4B4F57'
const TEXT = '#F3F1F5'
const TEXT_MUTED = 'rgba(243,241,245,0.7)'

const palette: SectionPalette = {
  accent: ACCENT,
  accent2: ACCENT2,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified Personal Trainers', icon: GraduationCap },
  { label: 'Custom Program Design', icon: ClipboardList },
  { label: 'In-Home & Gym Sessions', icon: Home },
]

const serviceIcons = [Dumbbell, Target, TrendingUp, Users, CalendarCheck, Flame]

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Classic Robert Penner "bounce out" easing — overshoots past the target
 * with decreasing bounces and settles exactly at 1. Used verbatim (not a
 * cosmetic substitute) so each plate's arrival reads as a real physical
 * impact-and-settle rather than a plain slide-to-stop. */
function easeOutBounce(x: number): number {
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) {
    const t = x - 1.5 / d1
    return n1 * t * t + 0.75
  }
  if (x < 2.5 / d1) {
    const t = x - 2.25 / d1
    return n1 * t * t + 0.9375
  }
  const t = x - 2.625 / d1
  return n1 * t * t + 0.984375
}

// ─── "The Load" — a barbell whose bar is built along a CatmullRomCurve3
// rather than a straight cylinder. Plates load onto each end ONE AT A TIME,
// scroll-scrubbed: each slides in from beyond the sleeve tip and settles with
// a genuine easeOutBounce impact, firing a brief glowing "power" burst on
// arrival. Simultaneously — the mechanic that makes this distinct from Auto
// Repair's parts-lock-into-fixed-slots (nothing there ever deforms) — the
// bar's own INTERIOR control points deflect downward proportionally to how
// much total weight has loaded so far, a real elastic-deformation curve, not
// a fixed prop. The two outermost control points (where the rigid sleeves
// are welded on) never move, since a real bar only flexes along its thinner
// mid-section between the sleeves, not at the sleeve welds themselves.
//
// Weight plates ARE deliberately uniform within their own weight class —
// exactly like Tire Shop's tread blocks or Photographer's aperture blades,
// real plates are cast from a matched mold so a left/right pair (and every
// plate of the same class) is legitimately identical. Nothing about the
// plates is randomized; only the transient power-burst particles are (per
// the general variety rule, since sparks are not manufactured objects). ─────

const BAR_HALF_LEN = 3.6
const BAR_RADIUS = 0.075
const BAR_SEGMENTS = 7
const MAX_SAG = 0.42

const SLEEVE_LEN = 1.5
const SLEEVE_RADIUS = 0.1

const PLATE_THICKNESS = 0.17
const PLATE_GAP = 0.02
const SLIDE_DISTANCE = 0.85

interface PlateClass {
  weight: number
  radius: number
  color: string
}

// Heaviest plate loads first (closest to the collar), lighter ones stack
// outward after it — the real-world order a lifter loads a bar in.
const PLATE_CLASSES: PlateClass[] = [
  { weight: 45, radius: 0.62, color: ACCENT },
  { weight: 35, radius: 0.52, color: ACCENT2 },
  { weight: 25, radius: 0.44, color: ACCENT2 },
]

interface PlateOrderEntry {
  side: -1 | 1
  pairIndex: number
  rangeStart: number
  rangeEnd: number
}

// Alternating left/right so the bar visibly loads evenly, each window
// overlapping its neighbor slightly for a continuous, staggered feel.
const PLATE_ORDER: PlateOrderEntry[] = [
  { side: -1, pairIndex: 0, rangeStart: 0.0, rangeEnd: 0.15 },
  { side: 1, pairIndex: 0, rangeStart: 0.09, rangeEnd: 0.24 },
  { side: -1, pairIndex: 1, rangeStart: 0.22, rangeEnd: 0.37 },
  { side: 1, pairIndex: 1, rangeStart: 0.3, rangeEnd: 0.45 },
  { side: -1, pairIndex: 2, rangeStart: 0.43, rangeEnd: 0.58 },
  { side: 1, pairIndex: 2, rangeStart: 0.51, rangeEnd: 0.66 },
]

interface PlateCfg extends PlateOrderEntry, PlateClass {}

const PLATE_CFGS: PlateCfg[] = PLATE_ORDER.map((o) => ({ ...o, ...PLATE_CLASSES[o.pairIndex] }))
const TOTAL_WEIGHT = PLATE_CFGS.reduce((sum, c) => sum + c.weight, 0)

function plateLocalT(p: number, cfg: PlateOrderEntry) {
  return THREE.MathUtils.clamp((p - cfg.rangeStart) / (cfg.rangeEnd - cfg.rangeStart), 0, 1)
}

/** Fraction of total weight loaded so far — the single source of truth the
 * bar-bend reads from, so the curve always tracks the REAL cumulative load
 * rather than raw scroll position. */
function loadFraction(p: number) {
  let sum = 0
  for (const c of PLATE_CFGS) sum += c.weight * plateLocalT(p, c)
  return sum / TOTAL_WEIGHT
}

/** A brief extra dip right as each plate lands — standing in for the physical
 * jolt of a heavy disc slamming onto the sleeve — summed across whichever
 * plates are landing near this instant. */
function impactJolt(p: number) {
  let sum = 0
  for (const c of PLATE_CFGS) {
    const grow = smoothstep(c.rangeEnd - 0.04, c.rangeEnd, p)
    const fade = 1 - smoothstep(c.rangeEnd, c.rangeEnd + 0.1, p)
    sum += grow * fade
  }
  return Math.min(sum, 1)
}

/** Bell-shaped falloff, 1 at the bar's center and 0 exactly at the two
 * sleeve-weld control points — only the interior of the bar deflects. */
function sagProfile(x: number) {
  return Math.cos((x / BAR_HALF_LEN) * (Math.PI / 2))
}

function restX(cfg: PlateCfg) {
  return cfg.side * (BAR_HALF_LEN + PLATE_THICKNESS * 0.5 + cfg.pairIndex * (PLATE_THICKNESS + PLATE_GAP) + 0.04)
}
function startX(cfg: PlateCfg) {
  return restX(cfg) + cfg.side * (SLEEVE_LEN * 0.5 + SLIDE_DISTANCE)
}

/** The bar shaft itself — a TubeGeometry rebuilt (not lathed/revolved; a
 * revolve profile can't deform along its length) from a CatmullRomCurve3
 * whose control points re-sag every time the load fraction changes. Rebuilds
 * are gated to a quantized progress step (matching the established
 * "quantize + rebuild" pattern for scroll-driven geometry) rather than every
 * single frame. */
function BarShaft({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: ACCENT2, roughness: 0.28, metalness: 0.9, clearcoat: 0.35 }),
    []
  )
  const xs = useMemo(
    () => Array.from({ length: BAR_SEGMENTS }, (_, i) => THREE.MathUtils.lerp(-BAR_HALF_LEN, BAR_HALF_LEN, i / (BAR_SEGMENTS - 1))),
    []
  )
  const lastStepRef = useRef(-1)

  const initialGeometry = useMemo(() => {
    const points = xs.map((x) => new THREE.Vector3(x, 0, 0))
    const curve = new THREE.CatmullRomCurve3(points)
    return new THREE.TubeGeometry(curve, 64, BAR_RADIUS, 12, false)
  }, [xs])

  useFrame(() => {
    const p = progressRef.current
    const step = Math.round(p * 200)
    if (step === lastStepRef.current) return
    lastStepRef.current = step

    const sagFactor = Math.min(loadFraction(p) + impactJolt(p) * 0.55, 1.2)
    const points = xs.map((x) => new THREE.Vector3(x, -MAX_SAG * sagProfile(x) * sagFactor, 0))
    const curve = new THREE.CatmullRomCurve3(points)
    const newGeometry = new THREE.TubeGeometry(curve, 64, BAR_RADIUS, 12, false)

    if (meshRef.current) {
      meshRef.current.geometry.dispose()
      meshRef.current.geometry = newGeometry
    }
  })

  return <mesh ref={meshRef} geometry={initialGeometry} material={material} castShadow receiveShadow />
}

/** The rigid sleeve each side's plates thread onto — deliberately NOT part of
 * the flexing curve above (real sleeves are a thicker, separate weld that
 * doesn't visibly bend), so plate positions stay stable regardless of bend. */
function Sleeve({ side }: { side: -1 | 1 }) {
  const midX = side * (BAR_HALF_LEN + SLEEVE_LEN / 2)
  return (
    <mesh position={[midX, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
      <cylinderGeometry args={[SLEEVE_RADIUS, SLEEVE_RADIUS, SLEEVE_LEN, 20]} />
      <meshPhysicalMaterial color={STEEL_DARK} roughness={0.35} metalness={0.85} />
    </mesh>
  )
}

/** A brief glowing "power" burst — an additive flash plus an expanding ring —
 * gated purely by comparing scroll progress against this plate's own
 * `rangeEnd`, so it scrubs cleanly forward AND backward with scroll. */
function PowerBurst({ rangeEnd, progressRef, color }: { rangeEnd: number; progressRef: MutableRefObject<number>; color: string }) {
  const flashRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const flashMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, toneMapped: false }), [color])
  const ringMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false }),
    [color]
  )

  useFrame(() => {
    const p = progressRef.current
    const grow = smoothstep(rangeEnd - 0.04, rangeEnd, p)
    const fade = 1 - smoothstep(rangeEnd, rangeEnd + 0.14, p)
    const v = grow * fade
    flashMaterial.opacity = v * 0.95
    flashRef.current?.scale.setScalar(0.1 + v * 0.4)
    ringMaterial.opacity = v * 0.6
    ringRef.current?.scale.setScalar(0.35 + v * 1.7)
  })

  return (
    <group>
      <mesh ref={flashRef} material={flashMaterial}>
        <icosahedronGeometry args={[1, 0]} />
      </mesh>
      <mesh ref={ringRef} material={ringMaterial}>
        <ringGeometry args={[0.6, 0.78, 28]} />
      </mesh>
    </group>
  )
}

/** One weight plate — a cylinder (legitimately rotationally symmetric, never
 * a Lathe) rotated so its flat face threads onto the bar's X axis. Slides
 * in from beyond the sleeve tip and settles into its stacking slot with a
 * real easeOutBounce impact. */
function Plate({ cfg, progressRef }: { cfg: PlateCfg; progressRef: MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null)
  const sx = useMemo(() => startX(cfg), [cfg])
  const rx = useMemo(() => restX(cfg), [cfg])

  useFrame(() => {
    const t = plateLocalT(progressRef.current, cfg)
    const eased = easeOutBounce(t)
    if (groupRef.current) groupRef.current.position.x = THREE.MathUtils.lerp(sx, rx, eased)
  })

  return (
    <group ref={groupRef} position={[sx, 0, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[cfg.radius, cfg.radius, PLATE_THICKNESS, 40]} />
        <meshPhysicalMaterial color={cfg.color} roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[cfg.radius * 0.2, cfg.radius * 0.2, PLATE_THICKNESS + 0.01, 24]} />
        <meshPhysicalMaterial color={ACCENT_GLOW} roughness={0.3} metalness={0.4} emissive={ACCENT} emissiveIntensity={0.2} />
      </mesh>
      <PowerBurst rangeEnd={cfg.rangeEnd} progressRef={progressRef} color={ACCENT_GLOW} />
    </group>
  )
}

/** Ambient finishing glow that ramps in once the whole bar is loaded — a
 * closing beat, mirroring the established "finished assembly" convention. */
function FinishGlow({ progressRef }: { progressRef: MutableRefObject<number> }) {
  const light = useRef<THREE.PointLight>(null)
  useFrame(() => {
    const v = smoothstep(0.78, 1, progressRef.current)
    if (light.current) light.current.intensity = v * 1.3
  })
  return <pointLight ref={light} position={[0, 0.35, 1]} color={ACCENT} intensity={0} distance={5.5} />
}

function BarbellScene({ progressRef }: { progressRef: MutableRefObject<number> }) {
  return (
    <group position={[0, -0.15, 0]}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.2} color={TEXT} castShadow />
      <directionalLight position={[-4, 1, 2]} intensity={0.4} color={ACCENT2} />
      <directionalLight position={[4, -1, 3]} intensity={0.5} color={ACCENT} />
      <StudioEnvironment tint={ACCENT} wallColor={BASE_DEEP} />
      <BarShaft progressRef={progressRef} />
      <Sleeve side={-1} />
      <Sleeve side={1} />
      {PLATE_CFGS.map((cfg, i) => (
        <Plate key={i} cfg={cfg} progressRef={progressRef} />
      ))}
      <FinishGlow progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — TR3 Integrated trust chips folded directly in, per the
// asymmetric-anchor convention (copy is left-aligned, DOM sibling after the
// Canvas). ───────────────────────────────────────────────────────────────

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
          style={{ fontFamily: SANS, background: ACCENT }}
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
          Our Programs
        </a>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse at 65% 55%, ${ACCENT}1a, transparent 58%), radial-gradient(ellipse at 25% 25%, ${ACCENT2}12, transparent 60%), ${BASE}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#personal-trainer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: BASE, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ACCENT }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored. WebGL scroll-driven "The Load": 3
          matched plate pairs slide onto the bar one at a time, each settling
          with a real easeOutBounce impact and a glowing power burst, while
          the bar's own CatmullRomCurve3 control points sag further downward
          the more weight has loaded — pinned via the shared useScrollProgress
          hook so the hero stays put on screen for the whole scrub. */}
      <div id="personal-trainer-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.4, 10.2], fov: 44 }} dpr={[1, 1.75]} shadows>
                <BarbellScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        palette={palette}
        icons={serviceIcons}
        title="Training Built Around You"
        subtitle={`Certified personal training in ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="How We Build Your Program" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="Real Results, Real Clients" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        palette={palette}
        headline="Ready to Load Up and Get Stronger?"
        subline={`Custom-built training programs for ${data.city}, ${data.state} — in-home or in-gym sessions available.`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${TEXT}66`, borderTop: `1px solid ${TEXT}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
