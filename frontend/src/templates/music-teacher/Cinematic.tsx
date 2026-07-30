import { useMemo, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, GraduationCap, Users, CalendarClock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { useScrollProgress } from '../shared/useScrollProgress'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const WALNUT = '#1D1712'
const WALNUT_DEEP = '#120D09'
const GOLD = '#D9A94E'
const TEAL = '#5CA8A0'
const TENSION = '#7C5A45' // dull, muted — each string's color before it locks into tune
const TEXT = '#F3EBDD'
const TEXT_MUTED = 'rgba(243,235,221,0.72)'

const palette: SectionPalette = {
  accent: GOLD,
  accent2: TEAL,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: `${TEXT}0d`,
  surfaceBorder: `${TEXT}1a`,
  pageBg: WALNUT,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Certified & Degreed Instructors', icon: GraduationCap },
  { label: 'All Instruments, All Ages', icon: Users },
  { label: 'Recital Opportunities Year-Round', icon: CalendarClock },
]

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── "The Harmony" — 7 individually-tensioned strings, each a thin tube
// stretched between its OWN pair of fixed anchor points: a tight cluster near
// the upper-right corner fanning out to a spread of points along the left
// edge, so the anchor-point spacing (string length) genuinely differs per
// string. Early in scroll every string oscillates on its own mismatched
// temporal frequency + phase (a sum of two sine terms per string, phase- and
// frequency-scattered relative to every other string) — jittery, dissonant,
// out of sync with its neighbors. As the user scrolls, each string's own
// frequency AND phase are lerped toward ONE shared target (identical
// frequency, identical phase for every string) so all seven end up
// oscillating together in visible harmony; once locked in, a soft glow
// blooms and pulses on that same now-shared frequency. This is a
// WAVE-SYNCHRONIZATION-ACROSS-MULTIPLE-ELEMENTS mechanic — mechanically
// distinct from Veterinarian's single OPEN line (its own amplitude/frequency
// decaying toward one calm target, with no second element to synchronize
// against) and from Yoga Studio's single CLOSED-loop control-point
// shape-morph (no vibration/oscillation concept at all). No
// LatheGeometry/revolve anywhere — CatmullRom-curved tubes only. ───────────

const STRING_COUNT = 7
const STRING_SEGMENTS = 44
const TUBE_RADIAL_SEGMENTS = 6

// Convergence anchors — a tight cluster near the top-right corner.
const ANCHOR_A: Array<[number, number, number]> = [
  [2.75, 1.62, 0.05],
  [2.7, 1.32, -0.05],
  [2.8, 1.02, 0.08],
  [2.65, 0.74, -0.08],
  [2.78, 0.46, 0.04],
  [2.62, 0.2, -0.06],
  [2.72, -0.06, 0.02],
]

// Fan-out anchors — spread widely along the left edge. Combined with
// ANCHOR_A above, each string's own length (anchor-point spacing) differs
// substantially from the next — never identical.
const ANCHOR_B: Array<[number, number, number]> = [
  [-2.9, -2.05, 0.25],
  [-2.75, -1.35, -0.2],
  [-2.95, -0.68, 0.15],
  [-2.7, 0.02, -0.25],
  [-2.9, 0.72, 0.2],
  [-2.7, 1.4, -0.15],
  [-2.85, 2.1, 0.1],
]

// Own natural amplitude per string — never identical.
const AMP_BASE = [0.24, 0.35, 0.17, 0.41, 0.26, 0.31, 0.2]

// Dissonant, mismatched temporal frequencies/phases (two sine terms each) —
// deliberately unrelated numbers so no two strings ever read as "in step"
// before synchronization begins.
const FREQ1_BASE = [4.9, 1.7, 6.2, 2.8, 5.6, 1.2, 3.8]
const FREQ2_BASE = [7.8, 3.3, 2.0, 8.5, 1.9, 6.1, 4.3]
const PHASE1_BASE = [0.3, 2.9, 4.8, 1.1, 5.7, 0.6, 3.4]
const PHASE2_BASE = [4.2, 0.8, 3.5, 5.9, 1.3, 2.3, 6.0]

// Shared target every string lerps toward — identical frequency AND phase
// for all seven is what makes the payoff read as "in tune."
const SYNC_FREQ = 2.35
const SYNC_PHASE = 0

function buildStringGeometry(
  anchorA: THREE.Vector3,
  anchorB: THREE.Vector3,
  ampBase: number,
  freq1: number,
  freq2: number,
  phase1: number,
  phase2: number,
  t: number,
  eased: number
) {
  const dir = anchorB.clone().sub(anchorA).normalize()
  const perp = new THREE.Vector3(-dir.y, dir.x, 0)
  if (perp.lengthSq() < 1e-6) perp.set(0, 1, 0)
  perp.normalize()
  const perp2 = dir.clone().cross(perp).normalize()

  const points: THREE.Vector3[] = []
  for (let i = 0; i < STRING_SEGMENTS; i++) {
    const u = i / (STRING_SEGMENTS - 1)
    const envelope = Math.sin(Math.PI * u) // zero at both fixed anchor points, like a real taut string
    const w1 = Math.sin(t * freq1 + phase1)
    const w2 = Math.sin(t * freq2 + phase2)
    const dispMain = ampBase * envelope * (w1 + 0.5 * w2)
    const dispDepth = ampBase * envelope * 0.22 * w2
    const p = anchorA.clone().lerp(anchorB, u)
    p.addScaledVector(perp, dispMain)
    p.addScaledVector(perp2, dispDepth)
    points.push(p)
  }
  const curve = new THREE.CatmullRomCurve3(points)
  const radius = THREE.MathUtils.lerp(0.026, 0.042, eased)
  return new THREE.TubeGeometry(curve, STRING_SEGMENTS - 1, radius, TUBE_RADIAL_SEGMENTS, false)
}

function HarmonyStrings({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const meshRefs = useRef<(THREE.Mesh | null)[]>([])
  const tensionColor = useMemo(() => new THREE.Color(TENSION), [])
  const goldColor = useMemo(() => new THREE.Color(GOLD), [])
  const scratchColor = useMemo(() => new THREE.Color(), [])

  const anchorsA = useMemo(() => ANCHOR_A.map((a) => new THREE.Vector3(...a)), [])
  const anchorsB = useMemo(() => ANCHOR_B.map((b) => new THREE.Vector3(...b)), [])

  const materials = useMemo(
    () =>
      Array.from(
        { length: STRING_COUNT },
        () =>
          new THREE.MeshStandardMaterial({
            color: TENSION,
            emissive: TENSION,
            emissiveIntensity: 1.1,
            roughness: 0.32,
            metalness: 0.2,
            toneMapped: false,
          })
      ),
    []
  )

  const initialGeometries = useMemo(
    () =>
      anchorsA.map((a, i) =>
        buildStringGeometry(a, anchorsB[i], AMP_BASE[i], FREQ1_BASE[i], FREQ2_BASE[i], PHASE1_BASE[i], PHASE2_BASE[i], 0, 0)
      ),
    [anchorsA, anchorsB]
  )

  useFrame((state) => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    const t = state.clock.elapsedTime

    for (let i = 0; i < STRING_COUNT; i++) {
      const mesh = meshRefs.current[i]
      if (!mesh) continue
      const freq1 = THREE.MathUtils.lerp(FREQ1_BASE[i], SYNC_FREQ, eased)
      const freq2 = THREE.MathUtils.lerp(FREQ2_BASE[i], SYNC_FREQ, eased)
      const phase1 = THREE.MathUtils.lerp(PHASE1_BASE[i], SYNC_PHASE, eased)
      const phase2 = THREE.MathUtils.lerp(PHASE2_BASE[i], SYNC_PHASE, eased)
      const newGeo = buildStringGeometry(anchorsA[i], anchorsB[i], AMP_BASE[i], freq1, freq2, phase1, phase2, t, eased)
      mesh.geometry.dispose()
      mesh.geometry = newGeo

      const material = materials[i]
      scratchColor.copy(tensionColor).lerp(goldColor, eased)
      material.color.copy(scratchColor)
      material.emissive.copy(scratchColor)
      // Soft glow that only blooms once the strings have locked into tune,
      // pulsing on the SAME shared frequency every string now shares.
      const syncGlow = THREE.MathUtils.smoothstep(eased, 0.72, 1)
      const sharedPulse = 0.5 + 0.5 * Math.sin(t * SYNC_FREQ)
      material.emissiveIntensity = THREE.MathUtils.lerp(1.0, 1.3, eased) + syncGlow * sharedPulse * 2.2
    }
  })

  return (
    <>
      {initialGeometries.map((geo, i) => (
        <mesh
          key={i}
          ref={(el) => {
            meshRefs.current[i] = el
          }}
          geometry={geo}
          material={materials[i]}
          castShadow
          receiveShadow
        />
      ))}
    </>
  )
}

// ─── Small fixed "peg" markers at each anchor point — plain spheres, purely
// abstract, reinforcing the fixed-anchor concept without depicting any
// instrument part. ───────────────────────────────────────────────────────

function AnchorPegs() {
  const positions = useMemo(
    () => [...ANCHOR_A.map((a) => new THREE.Vector3(...a)), ...ANCHOR_B.map((b) => new THREE.Vector3(...b))],
    []
  )
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.3, toneMapped: false }),
    []
  )
  return (
    <>
      {positions.map((p, i) => (
        <mesh key={i} position={p} material={material}>
          <sphereGeometry args={[0.045, 12, 10]} />
        </mesh>
      ))}
    </>
  )
}

// ─── Soft ambient halo — brightens and pulses only once the strings have
// synchronized, on the same shared frequency as the strings' own glow. ─────

function HarmonyGlow({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false }),
    []
  )

  useFrame((state) => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(scrollProgress.current, 0, 1))
    const syncGlow = THREE.MathUtils.smoothstep(eased, 0.72, 1)
    const sharedPulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * SYNC_FREQ)
    material.opacity = syncGlow * (0.12 + 0.22 * sharedPulse)
    if (meshRef.current) meshRef.current.scale.setScalar(2.6 + sharedPulse * 0.3 * syncGlow)
  })

  return (
    <mesh ref={meshRef} material={material} position={[0, 0, -0.6]}>
      <circleGeometry args={[1.4, 48]} />
    </mesh>
  )
}

function HarmonyScene({ scrollProgress }: { scrollProgress: MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.06
    const targetX = -pointer.y * 0.03
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.05} color={TEXT} castShadow />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color={GOLD} />
      <directionalLight position={[4, -2, 3]} intensity={0.55} color={TEAL} />
      <StudioEnvironment tint={TEAL} wallColor={WALNUT_DEEP} />
      <HarmonyGlow scrollProgress={scrollProgress} />
      <AnchorPegs />
      <HarmonyStrings scrollProgress={scrollProgress} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas by AsymmetricAnchored,
// left-aligned to match the anchored-corner composition. ───────────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-lg text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${GOLD}55`, background: 'rgba(18,13,9,0.55)', color: GOLD, backdropFilter: 'blur(4px)' }}
      >
        <GraduationCap size={13} />
        Certified, Degreed Instructors
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: TEXT, textShadow: '0 2px 24px rgba(18,13,9,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(18,13,9,0.9)' }} className="text-lg max-w-xl mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GOLD }}
          className="inline-flex items-center justify-center gap-2 text-[#1D1712] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(243,235,221,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><Users size={13} color={TEAL} /> All Instruments, All Ages</span>
        <span className="inline-flex items-center gap-1.5"><CalendarClock size={13} color={TEAL} /> Recital Opportunities</span>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{
        background: `radial-gradient(ellipse 65% 55% at 68% 40%, ${GOLD}1a 0%, transparent 60%), linear-gradient(180deg, ${WALNUT_DEEP} 0%, ${WALNUT} 60%, ${WALNUT_DEEP} 100%)`,
      }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#music-teacher-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: WALNUT, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${WALNUT}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GOLD, color: WALNUT }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H3 AsymmetricAnchored. Seven strings converge near the
          top-right corner and fan out across the frame; copy anchors to the
          bottom-left, where the built-in scrim keeps it readable over the
          visual. WebGL scroll-driven string synchronization: every string
          starts vibrating on its own mismatched temporal frequency/phase,
          scroll lerps every string toward one shared frequency + phase, and
          a soft glow blooms once they lock into tune. Pinned via the shared
          useScrollProgress hook so the hero stays fixed on screen for the
          whole scrub instead of scrolling out mid-animation. */}
      <div id="music-teacher-cinematic-hero">
        <AsymmetricAnchored
          palette={palette}
          anchor="bottom-left"
          copy={<HeroCopy data={data} />}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0, 7.2], fov: 45 }} dpr={[1, 1.75]} shadows>
                <HarmonyScene scrollProgress={scrollProgress} />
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
        title="Lessons & Programs"
        subtitle={`Serving ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Families Choose ${data.business_name}`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="Getting Started" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Students & Parents Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Find Your Sound."
        subline={`Certified, degreed instructors teaching all instruments and all ages — with recital opportunities in ${data.city}, ${data.state}.`}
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
