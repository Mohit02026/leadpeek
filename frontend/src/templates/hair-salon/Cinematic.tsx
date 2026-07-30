import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, BadgeCheck, Clock, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1A1614'
const CHARCOAL_DEEP = '#0F0C0B'
const ROSE_GOLD = '#C98B6B'
const CREAM = '#F3E9DE'
const DULL_HAIR = '#4A403A' // desaturated, matte "before" strand color — never used for page chrome

const PALETTE: SectionPalette = {
  accent: ROSE_GOLD,
  accent2: CREAM,
  text: CREAM,
  textMuted: 'rgba(243,233,222,0.65)',
  surface: 'rgba(243,233,222,0.03)',
  surfaceBorder: 'rgba(243,233,222,0.1)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed Stylists', icon: BadgeCheck },
  { label: 'Walk-Ins Welcome', icon: Clock },
  { label: 'Color-Safe & Keratin Lines Carried', icon: ShieldCheck },
]

// ─── "The Transformation" — an abstract hanging bundle of individually-curved
// hair strands (THREE.CatmullRomCurve3 + THREE.TubeGeometry per strand), NOT
// attached to any literal head/face/figure. It starts dull, frizzy and
// desaturated with flyaway wisps; scrolling straightens each strand
// (strand-by-strand, via a per-strand progress window) while its material
// glosses up and tints toward the rose-gold accent. A comb prop sweeps
// through as a decorative accent only — the transform itself is driven
// directly by scroll progress, not by the comb's position. Distinct from the
// Massage Therapist precedent's single sculptural silhouette + knot-dissolve:
// here the repeated element IS the primary subject (many independent tube
// strands), so per-strand randomization (hard rule 2) is load-bearing rather
// than decorative. ───────────────────────────────────────────────────────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

interface StrandDef {
  id: number
  anchorX: number
  anchorZ: number
  anchorY: number
  length: number
  radius: number
  curlAmpFrizzy: number
  curlFreqFrizzy: number
  curlAmpSleek: number
  curlFreqSleek: number
  phaseX: number
  phaseZ: number
  bendX: number
  start: number
  isWisp: boolean
}

const BUNDLE_TOP_Y = 1.55
const BUNDLE_RADIUS_X = 0.9
const BUNDLE_RADIUS_Z = 0.5
const CORE_COUNT = 22
const WISP_COUNT = 9
// Per-strand transformation window (in scroll-progress units) — each strand's
// own `start` is randomized across [0, 1-WINDOW] so the bundle straightens
// strand-by-strand as the user scrolls, never all at once.
const WINDOW = 0.55

// Every strand gets its own randomized anchor position, length, curl
// amplitude/frequency and thickness — never a repeating index-driven formula
// (hard rule 2). Outer-radius strands are more likely to be flagged as thin,
// short, high-curl "wisps" (flyaways), but wisps still each get their own
// independently randomized parameters rather than sharing one wisp profile.
function buildStrands(): StrandDef[] {
  const strands: StrandDef[] = []
  for (let i = 0; i < CORE_COUNT + WISP_COUNT; i++) {
    const angle = Math.random() * Math.PI * 2
    // sqrt(random) gives an even areal distribution across the disc rather
    // than clustering strands toward the center.
    const radial = Math.sqrt(Math.random())
    const isWisp = radial > 0.7 && Math.random() < 0.6
    const anchorX = Math.cos(angle) * radial * BUNDLE_RADIUS_X
    const anchorZ = Math.sin(angle) * radial * BUNDLE_RADIUS_Z
    const anchorY = BUNDLE_TOP_Y + (Math.random() - 0.5) * 0.3
    const length = isWisp ? 1.0 + Math.random() * 0.9 : 2.1 + Math.random() * 1.6
    const radius = isWisp ? 0.011 + Math.random() * 0.009 : 0.021 + Math.random() * 0.018
    const curlAmpFrizzy = isWisp ? 0.3 + Math.random() * 0.24 : 0.15 + Math.random() * 0.22
    const curlFreqFrizzy = 2.1 + Math.random() * 2.0
    // Sleek state keeps a tiny residual, long-period wave (flowing, not a
    // rigid rod) rather than lerping curl amplitude all the way to a literal
    // zero — real "sleek" hair still has soft movement.
    const curlAmpSleek = curlAmpFrizzy * (0.04 + Math.random() * 0.05)
    const curlFreqSleek = 0.55 + Math.random() * 0.45
    const phaseX = Math.random() * Math.PI * 2
    const phaseZ = Math.random() * Math.PI * 2
    const bendX = (Math.random() - 0.5) * 0.34
    const start = Math.random() * (1 - WINDOW)
    strands.push({ id: i, anchorX, anchorZ, anchorY, length, radius, curlAmpFrizzy, curlFreqFrizzy, curlAmpSleek, curlFreqSleek, phaseX, phaseZ, bendX, start, isWisp })
  }
  return strands
}

const CONTROL_SEGMENTS = 7
const TUBULAR_SEGMENTS = 16
const RADIAL_SEGMENTS = 6

// Builds the strand's centerline for a given curl amplitude/frequency. This
// is a Three.js (Y-up) scene: the strand hangs DOWN from its anchor, so `y`
// DECREASES as `t` (0 = root, 1 = tip) increases. Curl envelope ramps up from
// the root (a strand doesn't kink right where it's anchored) and oscillates
// on two independent, differently-phased axes so the curl reads as a real 3D
// wave rather than a flat, planar squiggle.
function buildCurvePoints(strand: StrandDef, curlAmp: number, curlFreq: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = []
  for (let j = 0; j <= CONTROL_SEGMENTS; j++) {
    const t = j / CONTROL_SEGMENTS
    const envelope = Math.min(1, t / 0.18)
    const y = strand.anchorY - t * strand.length
    const x = strand.anchorX + curlAmp * envelope * Math.sin(t * curlFreq * Math.PI * 2 + strand.phaseX) + strand.bendX * t
    const z = strand.anchorZ + curlAmp * envelope * Math.cos(t * curlFreq * Math.PI * 2 * 1.27 + strand.phaseZ)
    pts.push(new THREE.Vector3(x, y, z))
  }
  return pts
}

function buildStrandGeometry(strand: StrandDef, curlAmp: number, curlFreq: number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(buildCurvePoints(strand, curlAmp, curlFreq))
  return new THREE.TubeGeometry(curve, TUBULAR_SEGMENTS, strand.radius, RADIAL_SEGMENTS, false)
}

/** A single strand: two precomputed geometries (frizzy/sleek extremes) with
 * IDENTICAL topology (same control-point count, tubular/radial segments) so
 * their position buffers line up 1:1 — every frame we lerp the live
 * geometry's vertex positions between the two buffers per-strand, keyed to
 * that strand's own progress window, rather than rebuilding curves/frenet
 * frames from scratch every frame. */
function Strand({ strand, progressRef }: { strand: StrandDef; progressRef: React.MutableRefObject<number> }) {
  const dullColor = useMemo(() => new THREE.Color(DULL_HAIR), [])
  const glossyColor = useMemo(() => new THREE.Color(ROSE_GOLD), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  const { liveGeometry, frizzyPositions, sleekPositions } = useMemo(() => {
    const frizzyGeo = buildStrandGeometry(strand, strand.curlAmpFrizzy, strand.curlFreqFrizzy)
    const frizzyPositions = new Float32Array(frizzyGeo.attributes.position.array)
    const liveGeometry = frizzyGeo.clone()
    frizzyGeo.dispose()

    const sleekGeo = buildStrandGeometry(strand, strand.curlAmpSleek, strand.curlFreqSleek)
    const sleekPositions = new Float32Array(sleekGeo.attributes.position.array)
    sleekGeo.dispose()

    return { liveGeometry, frizzyPositions, sleekPositions }
  }, [strand])

  useEffect(() => () => liveGeometry.dispose(), [liveGeometry])

  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: DULL_HAIR, roughness: 0.88, clearcoat: 0, clearcoatRoughness: 0.6, metalness: 0.05 }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  useFrame(() => {
    const raw = progressRef.current
    const local = THREE.MathUtils.clamp((raw - strand.start) / WINDOW, 0, 1)
    const eased = easeInOutCubic(local)

    const posAttr = liveGeometry.attributes.position as THREE.BufferAttribute
    const arr = posAttr.array as Float32Array
    for (let k = 0; k < arr.length; k++) {
      arr[k] = frizzyPositions[k] + (sleekPositions[k] - frizzyPositions[k]) * eased
    }
    posAttr.needsUpdate = true
    liveGeometry.computeVertexNormals()

    scratch.copy(dullColor).lerp(glossyColor, eased)
    material.color.copy(scratch)
    material.roughness = THREE.MathUtils.lerp(0.88, 0.16, eased)
    material.clearcoat = THREE.MathUtils.lerp(0, 0.75, eased)
    material.clearcoatRoughness = THREE.MathUtils.lerp(0.6, 0.08, eased)
  })

  return <mesh geometry={liveGeometry} material={material} castShadow />
}

// ─── Styling comb — a subtle "styling" accent that sweeps through the bundle
// on scroll. Purely decorative: its own position is driven by progress, but
// it does NOT drive the strand transform (each Strand reads progressRef
// directly). Teeth lengths are jittered per-tooth so they don't read as N
// identical copies. ────────────────────────────────────────────────────────
function StylingComb({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#9A9A9A', roughness: 0.35, metalness: 0.6, transparent: true, opacity: 0 }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  const teeth = useMemo(
    () => Array.from({ length: 9 }, (_, i) => ({ x: (i - 4) * 0.16, len: 0.46 + (Math.random() - 0.5) * 0.14 })),
    []
  )

  useFrame(() => {
    const p = progressRef.current
    if (group.current) {
      group.current.position.y = THREE.MathUtils.lerp(BUNDLE_TOP_Y + 1.1, BUNDLE_TOP_Y - 3.3, p)
      group.current.position.x = Math.sin(p * Math.PI * 2) * 0.15
    }
    // Fades in, peaks mid-scroll, fades out — never load-bearing for the
    // strand transform itself.
    material.opacity = Math.sin(Math.PI * THREE.MathUtils.clamp(p, 0, 1)) * 0.85
  })

  return (
    <group ref={group}>
      <mesh material={material} position={[0, 0, 0.95]}>
        <boxGeometry args={[1.5, 0.07, 0.05]} />
      </mesh>
      {teeth.map((tooth, i) => (
        <mesh key={i} material={material} position={[tooth.x, -tooth.len / 2 - 0.035, 0.95]}>
          <boxGeometry args={[0.028, tooth.len, 0.028]} />
        </mesh>
      ))}
    </group>
  )
}

function HairBundleGroup({ progressRef, strands }: { progressRef: React.MutableRefObject<number>; strands: StrandDef[] }) {
  const group = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame(() => {
    if (!group.current) return
    const targetY = pointer.x * 0.12
    const targetX = -pointer.y * 0.06
    group.current.rotation.y += (targetY - group.current.rotation.y) * 0.05
    group.current.rotation.x += (targetX - group.current.rotation.x) * 0.05
  })

  return (
    <group ref={group}>
      {strands.map((s) => (
        <Strand key={s.id} strand={s} progressRef={progressRef} />
      ))}
      <StylingComb progressRef={progressRef} />
    </group>
  )
}

function HairScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const strands = useMemo(buildStrands, [])
  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 4, 5]} intensity={1.15} color={CREAM} castShadow />
      <directionalLight position={[-3, 1, 3]} intensity={0.5} color={ROSE_GOLD} />
      <StudioEnvironment tint={ROSE_GOLD} wallColor={CHARCOAL_DEEP} />
      <HairBundleGroup progressRef={progressRef} strands={strands} />
    </group>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas, same relative wrapper ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl px-6 md:px-0 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${ROSE_GOLD}55`, background: 'rgba(15,12,11,0.55)', color: ROSE_GOLD, backdropFilter: 'blur(4px)' }}
      >
        <BadgeCheck size={13} />
        Licensed Stylists — Walk-Ins Welcome
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: CREAM, textShadow: '0 2px 24px rgba(15,12,11,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: 'rgba(243,233,222,0.75)', textShadow: '0 2px 12px rgba(15,12,11,0.9)' }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: ROSE_GOLD }}
          className="inline-flex items-center justify-center gap-2 text-[#1A1614] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CREAM}30`, color: CREAM }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          See Our Services
        </a>
      </div>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 40%, rgba(201,139,107,0.16) 0%, transparent 65%), linear-gradient(180deg, ${CHARCOAL_DEEP} 0%, ${CHARCOAL} 60%, ${CHARCOAL_DEEP} 100%)` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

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

  const heroSplit = (minH: string) => (
    <SplitScreen
      palette={PALETTE}
      minHeight={minH}
      visualSide="right"
      copy={<HeroCopy data={data} />}
      visual={
        <PerfShell minHeight="100%" placeholder={<CinematicVisualPlaceholder />}>
          <Canvas camera={{ position: [0, 0.2, 6.4], fov: 40 }} dpr={[1, 1.75]} shadows>
            <HairScene progressRef={progressRef} />
          </Canvas>
        </PerfShell>
      }
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(26,22,20,0.85)', borderColor: 'rgba(243,233,222,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: ROSE_GOLD, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. WebGL scroll-driven strand transformation
          pinned across a tall scroll section: each hair strand straightens
          and glosses up on its own progress window as the user scrolls.
          Under reduced motion, PerfShell never mounts the Canvas, so we skip
          the tall pin section entirely. */}
      {reducedMotion ? (
        heroSplit('100vh')
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '260vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">
            {heroSplit('100%')}
          </div>
        </section>
      )}

      {/* Trust strip — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={PALETTE} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={PALETTE}
        title="Our Services"
        subtitle={`Professional styling for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable
        items={data.benefits}
        palette={PALETTE}
        businessName={data.business_name}
        title={`Why ${data.city} Chooses ${data.business_name}`}
      />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={PALETTE} title="Your Transformation, Step by Step" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={PALETTE} title="Client Love" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={PALETTE} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Ready for Your Transformation?"
        subline={`Serving ${data.city}, ${data.state} — licensed stylists, walk-ins welcome`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(243,233,222,0.4)', borderTop: '1px solid rgba(243,233,222,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
