import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, GraduationCap, Music, Users, Trophy, Heart, Sparkles, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import SplitScreen from '../shared/hero/SplitScreen'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import BadgeRow from '../shared/sections/benefits/BadgeRow'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import GridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip, { type TrustStatDef } from '../shared/sections/trust/CounterStrip'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const PLUM = '#1A0F1C'
const PLUM_DEEP = '#120B14'
const CORAL = '#E88BA3'
const LAVENDER = '#B8A8D9'
const TEXT = '#F5ECEF'
const TEXT_MUTED = 'rgba(245,236,239,0.7)'

const palette: SectionPalette = {
  accent: CORAL,
  accent2: LAVENDER,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: PLUM,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustStats: TrustStatDef[] = [
  { label: 'Years Teaching Dance', target: 14, suffix: '+' },
  { label: 'Students Enrolled', target: 850, suffix: '+' },
  { label: '5-Star Reviews', target: 320, suffix: '+' },
  { label: 'Recitals Performed', target: 45, suffix: '+' },
]

const serviceIcons = [Music, Users, Trophy, Heart, Sparkles, CalendarClock]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Routine" — 5 individually-timed glowing ribbon trails (each a
// THREE.TubeGeometry threaded along its OWN THREE.CatmullRomCurve3). Each
// trail starts as a short, disconnected, jittery fragment scattered away from
// a shared central vertical axis — representing uncoordinated movement — and
// as the user scrolls, its own control points lerp from that scattered
// cluster toward a point on a shared helix wrapped around the central axis,
// while its visible span (a sub-range of its own curve) extends outward from
// a short seed fragment toward its full length. Each trail carries its own
// color tint, curve radius/weave shape, timing-offset (staggered start), and
// starting-fragment cluster position — never identical copies of one
// another. By the end of the scroll range all 5 strands read as one unified
// interlocking braid around the shared axis. This is a MULTI-STRAND braiding
// mechanic — mechanically distinct from Dog Training's single trail
// following one fixed path with lock-in gates, and from Yoga Studio's single
// closed-loop shape-morph (one loop's own control points changing, never
// multiple separate objects converging into one formation). Zero human
// figures/silhouettes anywhere: ribbons and a soft central axis glow only. ──

const POINTS_PER_TRAIL = 9
const BRAID_HEIGHT = 3.2
const BRAID_TURNS = 2.6
const JITTER_MAX = 0.5
const JITTER_MIN = 0.02
const SEED_SPAN = [0.4, 0.6] as const // fragment span at localProgress = 0
const TUBE_RADIUS_START = 0.05
const TUBE_RADIUS_END = 0.032

interface TrailCfg {
  id: number
  color: string
  phase: number
  radiusBase: number
  weaveAmp: number
  weaveFreq: number
  delay: number
  clusterCenter: [number, number, number]
}

// 5 trails — evenly spaced phase around the axis with individual irregular
// offsets, distinct radii/weave shapes, staggered timing delays, and
// scattered starting clusters spread through the surrounding space.
const TRAIL_CONFIGS: TrailCfg[] = [
  { id: 0, color: CORAL, phase: 0 + 0.0, radiusBase: 1.0, weaveAmp: 0.16, weaveFreq: 2.6, delay: 0.0, clusterCenter: [-2.6, 0.95, -0.5] },
  { id: 1, color: LAVENDER, phase: (2 * Math.PI) / 5 + 0.18, radiusBase: 0.85, weaveAmp: 0.2, weaveFreq: 3.0, delay: 0.08, clusterCenter: [2.35, -0.65, 0.55] },
  { id: 2, color: '#CB9AC4', phase: (4 * Math.PI) / 5 - 0.12, radiusBase: 1.15, weaveAmp: 0.14, weaveFreq: 3.4, delay: 0.16, clusterCenter: [-1.5, -1.35, 0.85] },
  { id: 3, color: '#C97690', phase: (6 * Math.PI) / 5 + 0.25, radiusBase: 0.78, weaveAmp: 0.22, weaveFreq: 2.8, delay: 0.05, clusterCenter: [1.75, 1.45, -0.75] },
  { id: 4, color: '#A6AEE0', phase: (8 * Math.PI) / 5 - 0.2, radiusBase: 1.05, weaveAmp: 0.18, weaveFreq: 3.2, delay: 0.22, clusterCenter: [0.15, 0.05, 1.75] },
]

function braidedPoint(cfg: TrailCfg, u: number): THREE.Vector3 {
  const angle = u * BRAID_TURNS * Math.PI * 2 + cfg.phase
  const r = cfg.radiusBase + cfg.weaveAmp * Math.sin(cfg.weaveFreq * angle)
  const y = THREE.MathUtils.lerp(-BRAID_HEIGHT / 2, BRAID_HEIGHT / 2, u)
  return new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle))
}

function buildRevealGeometry(points: THREE.Vector3[], revealStart: number, revealEnd: number, tubeRadius: number) {
  if (revealEnd - revealStart < 0.006) return null
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5)
  const segments = Math.max(8, Math.round((revealEnd - revealStart) * 90))
  const sampled: THREE.Vector3[] = []
  for (let i = 0; i <= segments; i++) {
    const u = THREE.MathUtils.lerp(revealStart, revealEnd, i / segments)
    sampled.push(curve.getPointAt(THREE.MathUtils.clamp(u, 0, 1)))
  }
  const subCurve = new THREE.CatmullRomCurve3(sampled)
  return new THREE.TubeGeometry(subCurve, Math.max(segments, 8), tubeRadius, 8, false)
}

function RibbonTrail({ cfg, scrollProgress }: { cfg: TrailCfg; scrollProgress: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const materialColor = useMemo(() => new THREE.Color(cfg.color), [cfg.color])
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: cfg.color, emissive: cfg.color, emissiveIntensity: 1.3, roughness: 0.3, metalness: 0.25, toneMapped: false }),
    [cfg.color]
  )

  // Scattered starting-cluster offsets — random per-point jitter around the
  // trail's own cluster center, baked once so the fragment reads as a small
  // tangled squiggle rather than a straight line.
  const scatterOffsets = useMemo(
    () => Array.from({ length: POINTS_PER_TRAIL }, () => new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7)),
    []
  )
  const jitterPhases = useMemo(
    () => Array.from({ length: POINTS_PER_TRAIL }, () => Math.random() * Math.PI * 2),
    []
  )
  const clusterCenter = useMemo(() => new THREE.Vector3(...cfg.clusterCenter), [cfg])
  const scratchPoints = useMemo(() => Array.from({ length: POINTS_PER_TRAIL }, () => new THREE.Vector3()), [])
  const initialGeometry = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([clusterCenter, clusterCenter.clone().add(new THREE.Vector3(0.01, 0.01, 0.01))]), 4, 0.001, 6, false), [clusterCenter])

  useFrame((state) => {
    const globalEased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    const localRaw = THREE.MathUtils.clamp((globalEased - cfg.delay) / (1 - cfg.delay), 0, 1)
    const localEased = easeInOutCubic(localRaw)
    const jitterFade = 1 - localEased
    const jitterAmp = THREE.MathUtils.lerp(JITTER_MAX, JITTER_MIN, localEased)
    const t = state.clock.elapsedTime

    for (let j = 0; j < POINTS_PER_TRAIL; j++) {
      const u = j / (POINTS_PER_TRAIL - 1)
      const scattered = clusterCenter.clone().add(scatterOffsets[j])
      const braided = braidedPoint(cfg, u)
      const point = scattered.lerp(braided, localEased)
      // Independent per-point wobble, decaying to near-zero once braided —
      // representing uncoordinated jitter that settles as the strand locks in.
      const seed = jitterPhases[j]
      point.x += Math.sin(t * 3.1 + seed) * jitterAmp * jitterFade
      point.y += Math.cos(t * 2.4 + seed * 1.3) * jitterAmp * 0.6 * jitterFade
      point.z += Math.sin(t * 2.8 + seed * 0.7) * jitterAmp * jitterFade
      scratchPoints[j].copy(point)
    }

    const revealStart = THREE.MathUtils.lerp(SEED_SPAN[0], 0, localEased)
    const revealEnd = THREE.MathUtils.lerp(SEED_SPAN[1], 1, localEased)
    const tubeRadius = THREE.MathUtils.lerp(TUBE_RADIUS_START, TUBE_RADIUS_END, localEased)
    const newGeo = buildRevealGeometry(scratchPoints, revealStart, revealEnd, tubeRadius)
    if (meshRef.current) {
      if (newGeo) {
        meshRef.current.geometry.dispose()
        meshRef.current.geometry = newGeo
        meshRef.current.visible = true
      } else {
        meshRef.current.visible = false
      }
    }

    const shimmer = 1 + Math.sin(t * 2.2 + cfg.id) * 0.15
    material.emissiveIntensity = THREE.MathUtils.lerp(1.1, 2.4, localEased) * shimmer
    material.color.copy(materialColor)
  })

  return <mesh ref={meshRef} geometry={initialGeometry} material={material} castShadow receiveShadow />
}

// ─── Shared central vertical axis — a faint glowing core the trails braid
// around, fading in as the routine comes together. ─────────────────────────

function AxisGlow({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const materialRef = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    if (materialRef.current) materialRef.current.opacity = THREE.MathUtils.lerp(0.02, 0.32, eased)
  })
  return (
    <mesh position={[0, 0, 0]}>
      <cylinderGeometry args={[0.018, 0.018, BRAID_HEIGHT, 12]} />
      <meshBasicMaterial ref={materialRef} color={LAVENDER} transparent opacity={0.02} toneMapped={false} />
    </mesh>
  )
}

function RoutineScene({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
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
      <directionalLight position={[-4, 2, 3]} intensity={0.55} color={CORAL} />
      <directionalLight position={[4, -2, 3]} intensity={0.5} color={LAVENDER} />
      <StudioEnvironment tint={CORAL} wallColor={PLUM_DEEP} />

      <AxisGlow scrollProgress={scrollProgress} />
      {TRAIL_CONFIGS.map((cfg) => (
        <RibbonTrail key={cfg.id} cfg={cfg} scrollProgress={scrollProgress} />
      ))}
    </group>
  )
}

// ─── Hero copy — left/center-neutral so it sits correctly in either half of
// SplitScreen. ───────────────────────────────────────────────────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${CORAL}55`, background: 'rgba(18,11,20,0.55)', color: CORAL, backdropFilter: 'blur(4px)' }}
      >
        <GraduationCap size={13} />
        Certified Instructors — All Ages &amp; Skill Levels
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
          style={{ fontFamily: SANS, background: CORAL }}
          className="inline-flex items-center justify-center gap-2 text-[#1A0F1C] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(245,236,239,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Users size={13} color={LAVENDER} /> All Ages Welcome</span>
        <span className="inline-flex items-center gap-1.5"><Trophy size={13} color={LAVENDER} /> Recital Opportunities</span>
      </div>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, ${CORAL}1a 0%, transparent 60%), linear-gradient(180deg, ${PLUM_DEEP} 0%, ${PLUM} 60%, ${PLUM_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#dance-studio-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: PLUM, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${PLUM}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CORAL, color: PLUM }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen: 5 individually-timed glowing ribbon trails
          occupy one half, copy the other. Each trail starts as a short,
          jittery, disconnected fragment scattered away from a shared central
          axis and, scroll-driven, extends and braids into a unified helix
          around that axis. Pinned via the shared useScrollProgress hook so
          the hero stays put on screen for the whole scrub instead of
          scrolling out mid-animation. */}
      <div id="dance-studio-cinematic-hero">
        <SplitScreen
          palette={palette}
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicVisualPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0.3, 0.1, 7.2], fov: 40 }} dpr={[1, 1.75]} shadows>
                <RoutineScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
        />
      </div>

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={trustStats} palette={palette} />

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Our Dance Programs"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B4 BadgeRow */}
      <BadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Families Choose ${data.business_name}`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="Getting Your Dancer Started" />

      {/* Testimonials — T1 GridCards */}
      <GridCards items={data.testimonials} palette={palette} title="What Dance Families Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Join The Routine."
        subline={`Certified instructors, all ages and skill levels, recital and performance opportunities — serving ${data.city}, ${data.state}.`}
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
