import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { Phone, Sparkles, Droplets, Wind, Home, Leaf, ShieldCheck, BadgeCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { useScrollProgress } from '../shared/useScrollProgress'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#12181A' // deep cool charcoal — also the Canvas clear color, so the WebGL layer reads as one continuous surface with the page, not a boxed embed
const MINT = '#4FD9C4'
const ICE = '#E4F5F0'
const DUST_A = '#4B5250' // dull matte debris/floor tone, deliberately outside the shared palette, same convention as other templates' "before" colors
const DUST_B = '#5E6461'

const palette: SectionPalette = {
  accent: MINT,
  accent2: ICE,
  text: ICE,
  textMuted: `${ICE}b3`,
  surface: `${ICE}0d`,
  surfaceBorder: `${ICE}1a`,
  pageBg: BASE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Bonded & Insured', icon: ShieldCheck },
  { label: 'Eco-Friendly Products Available', icon: Leaf },
  { label: 'Satisfaction Guaranteed', icon: BadgeCheck },
]

const serviceIcons = [Sparkles, Droplets, Wind, Home, Leaf]

// ─── "The Fresh Start" — scattered debris converges into an unseen vacuum
// point while the floor brightens from dull to glossy ──────────────────────
// A floor plane plus a hint of baseboard (never a full modeled room) starts
// dull and matte, scattered with small irregular debris motes — varied
// scaled/rotated boxes, icosahedra, and tetrahedra, never identical copies or
// a grid. As the user scrolls, every mote travels its own fixed straight-line
// path toward a single point positioned just outside the camera's frame (the
// unseen "vacuum nozzle"), shrinking and fading as it nears that point, with
// a short additive-blended streak trailing behind it once it's moving fast.
// Simultaneously the floor's own material lerps roughness/clearcoat from
// dull-matte to a fresh glossy finish (same technique family as Car
// Detailing's paint-gloss lerp, applied to a floor instead of a car body),
// and once mostly clean a faint mint mist drifts gently upward.
//
// Deliberately distinct from Remodeler's "The Remodel": that concept is a
// single fixed wipe-plane whose own position gates discrete material swaps
// on static surfaces — there are no particles anywhere in it. This concept
// has no wipe-plane and no discrete swap gate at all; every surface change
// here is a continuous lerp, and the star of the effect is ~46 individual
// particles each converging toward one shared point, which Remodeler never
// does.

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

type ScrollRef = React.MutableRefObject<number>

// ─── Floor + baseboard hint ───────────────────────────────────────────────

const FLOOR_DULL = '#3D4240'
const FLOOR_GLOSS_WINDOW: [number, number] = [0.42, 0.9]

function CleaningFloor({ scrollProgress }: { scrollProgress: ScrollRef }) {
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: FLOOR_DULL, roughness: 0.95, clearcoat: 0, clearcoatRoughness: 0.8, metalness: 0.02 }),
    []
  )
  const dullC = useMemo(() => new THREE.Color(FLOOR_DULL), [])
  const cleanC = useMemo(() => new THREE.Color(ICE), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const glossT = smoothstep(FLOOR_GLOSS_WINDOW[0], FLOOR_GLOSS_WINDOW[1], scrollProgress.current)
    material.color.copy(scratch.copy(dullC).lerp(cleanC, glossT))
    material.roughness = THREE.MathUtils.lerp(0.95, 0.07, glossT)
    material.clearcoat = THREE.MathUtils.lerp(0, 1, glossT)
    material.clearcoatRoughness = THREE.MathUtils.lerp(0.8, 0.05, glossT)
  })

  return (
    <mesh material={material} position={[0, 0, -3.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[8.4, 6.4]} />
    </mesh>
  )
}

/** A simple raised strip along the back edge — the "hint of baseboard" that
 * suggests a room corner without modeling one; a flat box, no lathe/revolve. */
function Baseboard({ scrollProgress }: { scrollProgress: ScrollRef }) {
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: FLOOR_DULL, roughness: 0.9, metalness: 0.02 }),
    []
  )
  const dullC = useMemo(() => new THREE.Color(FLOOR_DULL), [])
  const cleanC = useMemo(() => new THREE.Color(ICE), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const glossT = smoothstep(FLOOR_GLOSS_WINDOW[0], FLOOR_GLOSS_WINDOW[1], scrollProgress.current)
    material.color.copy(scratch.copy(dullC).lerp(cleanC, glossT))
    material.roughness = THREE.MathUtils.lerp(0.9, 0.22, glossT)
  })

  return (
    <mesh material={material} position={[0, 0.11, -6.37]} receiveShadow castShadow>
      <boxGeometry args={[8.4, 0.22, 0.06]} />
    </mesh>
  )
}

// ─── Debris motes — irregular polyhedra / scaled-rotated boxes, each with its
// own size, scatter position, rotation, and convergence timing ─────────────

// Positioned just past the right edge of the camera's frame — the "vacuum
// nozzle" is implied, never modeled or shown.
const VACUUM_POINT = new THREE.Vector3(6.6, 1.6, -0.6)
const DEBRIS_WINDOW: [number, number] = [0.04, 0.6]

interface DebrisDef {
  shape: 0 | 1 | 2 // 0 box, 1 icosahedron, 2 tetrahedron — shared geometries, unique per-mote transforms
  scale: [number, number, number]
  rot: [number, number, number]
  scatter: [number, number, number]
  delay: number
  color: string
}

function buildDebrisField(count: number): DebrisDef[] {
  const defs: DebrisDef[] = []
  for (let i = 0; i < count; i++) {
    const shape = Math.floor(Math.random() * 3) as 0 | 1 | 2
    const s = 0.045 + Math.random() * 0.07
    defs.push({
      shape,
      scale: [s * (0.7 + Math.random() * 0.6), s * (0.5 + Math.random() * 0.7), s * (0.7 + Math.random() * 0.6)],
      rot: [Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI],
      scatter: [-3.4 + Math.random() * 6.2, 0.02 + Math.random() * 0.05, -5.6 + Math.random() * 5.2],
      delay: Math.random() * 0.65,
      color: Math.random() < 0.5 ? DUST_A : DUST_B,
    })
  }
  return defs
}

/** One debris mote: drifts in a fixed straight line toward VACUUM_POINT,
 * shrinking and fading near the end, with a short additive streak trailing
 * behind it while it's moving fastest. A scroll-scrubbed procedural
 * transform, not a physics sim, but genuinely per-mote in shape/size/timing. */
function DebrisMote({ def, scrollProgress }: { def: DebrisDef; scrollProgress: ScrollRef }) {
  const mesh = useRef<THREE.Mesh>(null)
  const trail = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.92, transparent: true, opacity: 1 }),
    [def.color]
  )
  const trailMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: ICE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false, depthWrite: false }),
    []
  )
  const scatterVec = useMemo(() => new THREE.Vector3(...def.scatter), [def.scatter])
  const dir = useMemo(() => new THREE.Vector3().subVectors(VACUUM_POINT, scatterVec).normalize(), [scatterVec])
  const trailRotY = useMemo(() => Math.atan2(dir.x, dir.z), [dir])
  const scratchPos = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const windowP = smoothstep(DEBRIS_WINDOW[0], DEBRIS_WINDOW[1], scrollProgress.current)
    const phase = THREE.MathUtils.clamp((windowP - def.delay * 0.7) / (1 - def.delay * 0.7), 0, 1)
    const eased = smoothstep(0, 1, phase)
    scratchPos.copy(scatterVec).lerp(VACUUM_POINT, eased)
    const shrink = 1 - smoothstep(0.55, 1, phase) * 0.97
    const fade = 1 - smoothstep(0.72, 1, phase)

    if (mesh.current) {
      mesh.current.position.copy(scratchPos)
      mesh.current.scale.set(def.scale[0] * shrink, def.scale[1] * shrink, def.scale[2] * shrink)
    }
    material.opacity = fade

    const trailEnvelope = smoothstep(0.18, 0.5, phase) * (1 - smoothstep(0.82, 1, phase))
    trailMaterial.opacity = trailEnvelope * 0.55
    if (trail.current) {
      trail.current.position.copy(scratchPos).addScaledVector(dir, -0.14 * (0.4 + trailEnvelope))
      trail.current.scale.set(1, 1, 0.15 + trailEnvelope * 0.9)
    }
  })

  return (
    <>
      <mesh ref={mesh} material={material} rotation={def.rot}>
        {def.shape === 0 && <boxGeometry args={[1, 1, 1]} />}
        {def.shape === 1 && <icosahedronGeometry args={[0.6, 0]} />}
        {def.shape === 2 && <tetrahedronGeometry args={[0.65, 0]} />}
      </mesh>
      <mesh ref={trail} material={trailMaterial} rotation={[0, trailRotY, 0]}>
        <boxGeometry args={[0.012, 0.012, 1]} />
      </mesh>
    </>
  )
}

/** Faint mint mist wisps — a slow, time-based upward drift, gated to only
 * become visible once the floor has mostly turned glossy. Additive-blended
 * points, layered on top of (not driving) the scroll-scrubbed floor lerp. */
function MintMist({ scrollProgress, count = 22 }: { scrollProgress: ScrollRef; count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const yTop = 2.1
  const { positions, speeds, drift } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const drift = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -1.6 + Math.random() * 3.2
      positions[i * 3 + 1] = Math.random() * yTop
      positions[i * 3 + 2] = -4.2 + Math.random() * 3.2
      speeds[i] = 0.05 + Math.random() * 0.07
      drift[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, drift }
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: ICE, size: 0.05, transparent: true, opacity: 0, sizeAttenuation: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    []
  )

  useFrame((_, delta) => {
    if (!ref.current) return
    const appearT = smoothstep(0.62, 0.88, scrollProgress.current)
    material.opacity = 0.45 * appearT
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      arr[idx + 1] += speeds[i] * delta
      drift[i] += delta
      arr[idx] += Math.sin(drift[i]) * delta * 0.03
      if (arr[idx + 1] > yTop) arr[idx + 1] = 0
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} material={material}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
    </points>
  )
}

function CleaningScene({ scrollProgress }: { scrollProgress: ScrollRef }) {
  const debris = useMemo(() => buildDebrisField(46), [])
  return (
    <>
      {/* Same color as the page background — the canvas reads as one
          continuous surface, never a boxed embed. */}
      <color attach="background" args={[BASE]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[3.5, 6, 4]} intensity={1.25} color={ICE} castShadow />
      <StudioEnvironment tint={MINT} wallColor="#0d1113" />
      <CleaningFloor scrollProgress={scrollProgress} />
      <Baseboard scrollProgress={scrollProgress} />
      {debris.map((d, i) => <DebrisMote key={i} def={d} scrollProgress={scrollProgress} />)}
      <MintMist scrollProgress={scrollProgress} />
    </>
  )
}

// ─── Bespoke centered hero — full-bleed visual, centered copy, blended edges ─

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(ellipse 60% 50% at 50% 42%, ${MINT}14, transparent 60%), ${BASE}` }}
    />
  )
}

function GlowShapes() {
  return (
    <>
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 560, height: 560, left: '4%', top: '52%', background: `radial-gradient(circle, ${MINT}26, transparent 70%)`, filter: 'blur(70px)' }}
      />
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 460, height: 460, right: '2%', top: '18%', background: `radial-gradient(circle, ${ICE}1f, transparent 70%)`, filter: 'blur(60px)' }}
      />
      {/* Overflows past the hero's own bottom edge into the section below —
          ties the hero into the rest of the page instead of reading as a
          boxed section. */}
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ width: 640, height: 640, left: '32%', bottom: '-260px', background: `radial-gradient(circle, ${MINT}22, transparent 70%)`, filter: 'blur(80px)' }}
      />
    </>
  )
}

/** Primary CTA with a subtle, continuously-looping conic-gradient border
 * beam — pure CSS, no new dependency. */
function BeamCta({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="housecleaning-cta-beam inline-flex">
      <span
        className="inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 text-base font-semibold housecleaning-cta-beam-inner"
        style={{ fontFamily: SANS, background: MINT, color: BASE }}
      >
        {children}
      </span>
    </a>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative flex flex-col items-center text-center max-w-2xl px-6" style={{ color: ICE }}>
      {/* Soft centered scrim behind the text block for readability — no hard-edged box */}
      <div
        className="absolute -inset-x-10 -inset-y-8 -z-10 pointer-events-none"
        style={{ background: `radial-gradient(ellipse 70% 65% at 50% 50%, ${BASE}b3, transparent 72%)` }}
      />
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${MINT}66`, background: `${MINT}1a`, color: ICE }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1
        style={{ fontFamily: DISPLAY, textShadow: `0 2px 24px ${BASE}` }}
        className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${ICE}c9`, textShadow: `0 1px 16px ${BASE}` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 items-center">
        <BeamCta href={`tel:${data.phone}`}>
          <Phone size={18} />
          {data.hero.cta}
        </BeamCta>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${ICE}40`, color: ICE }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Our Services
        </a>
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#house-cleaning-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: BASE, color: ICE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}cc`, borderColor: `${ICE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: ICE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: MINT, color: BASE }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — bespoke centered, full-bleed WebGL debris-converges-to-vacuum-point
          scene; no shared hero wrapper. Canvas + placeholder sit in their own
          layer, hero copy is a DOM sibling placed AFTER that layer within this
          same relative section. */}
      <section id="house-cleaning-cinematic-hero" className="relative" style={{ minHeight: '100vh' }}>
        <div className="absolute inset-0 overflow-hidden">
          <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
            <Canvas
              camera={{ position: [0.4, 3.0, 6.6], fov: 42 }}
              dpr={[1, 1.75]}
              shadows
              onCreated={({ camera }) => camera.lookAt(0, 0, -1.6)}
            >
              <CleaningScene scrollProgress={scrollProgress} />
            </Canvas>
          </PerfShell>
        </div>
        <GlowShapes />
        <div className="relative z-10 min-h-screen flex items-center justify-center">
          <HeroCopy data={data} />
        </div>
      </section>

      {/* Trust — TR2 BadgeRow */}
      <BadgeRow badges={trustBadges} palette={palette} />

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Cleaning Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable
        items={data.benefits}
        palette={palette}
        businessName={data.business_name}
        title={`Why ${data.city} Chooses ${data.business_name}`}
      />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Our Cleaning Process" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Cleaning Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Come Home To Clean."
        subline={`Bonded & insured cleaning for ${data.city}, ${data.state} — eco-friendly products available, satisfaction guaranteed.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${ICE}66`, borderTop: `1px solid ${ICE}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>

      <style>{`
        .housecleaning-cta-beam {
          position: relative;
          border-radius: 9999px;
          padding: 2px;
          overflow: hidden;
        }
        .housecleaning-cta-beam::before {
          content: '';
          position: absolute;
          inset: -45%;
          background: conic-gradient(from 0deg, ${MINT}, ${ICE} 30%, transparent 55%, ${MINT} 100%);
          animation: housecleaning-cta-spin 5s linear infinite;
          z-index: 0;
        }
        .housecleaning-cta-beam-inner {
          position: relative;
          z-index: 1;
        }
        @keyframes housecleaning-cta-spin {
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .housecleaning-cta-beam::before { animation: none; }
        }
      `}</style>
    </div>
  )
}
