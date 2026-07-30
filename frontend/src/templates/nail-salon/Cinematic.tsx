import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Sparkles, Gem, Droplet, Paintbrush, Layers, ShieldCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import GridCards from '../shared/sections/services/GridCards'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INK = '#14121A'
const BERRY = '#D0355C'
const CHAMPAGNE = '#E8C99B'
const TEXT = '#F5EFE6'
const BARE = '#B9AE9C' // unpolished/raw-mineral tone — deliberately not a skin tone, reads as "uncoated gem"
const PEDESTAL = '#0A0910'

const palette: SectionPalette = {
  accent: BERRY,
  accent2: CHAMPAGNE,
  text: TEXT,
  textMuted: `${TEXT}b3`,
  surface: `${CHAMPAGNE}0d`,
  surfaceBorder: `${TEXT}14`,
  pageBg: INK,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sparkles, Gem, Droplet, Paintbrush, Layers, ShieldCheck]

// ─── "The Polish" — an abstract faceted nail-gem rises through lacquer and
// locks in a glossy top-coat as the user scrolls ───────────────────────────
// Deliberately NOT a LatheGeometry revolve: a nail's cross-section (a flat
// almond/rounded-rectangle profile) is not rotationally symmetric around a
// single axis the way a real fingernail curves in two directions at once —
// a lathe would only ever produce a round bead/vase, never a nail-like
// silhouette. Instead this is a hand-authored 2D almond/gem outline
// (tip → belly → base, mirrored left/right) extruded with a beveled edge for
// a faceted, jewel-like read. No finger, hand, or human figure anywhere —
// the geometry is the abstract gem form only.
//
// The three scroll stages:
//  1. bare/matte  — a neutral, uncoated mineral-toned base coat.
//  2. rising fill — a lacquer-berry coat rises from base to tip. This is a
//     genuine moving boundary (a clipping plane whose constant tracks a
//     0→1 fill value), not an opacity fade — a thin champagne "meniscus"
//     ring and drifting shimmer particles track the boundary to sell the
//     liquid-rising read. Direction and color semantics are the inverse of
//     Dentist's top-down grime-clip whitening sweep (that one clips AWAY a
//     stain from the top; this one clips IN a colored liquid from the base).
//  3. glossy top-coat — once filled, a roughness/clearcoat material lerp
//     plus a traveling champagne specular ring sweeping base→tip locks in
//     the shine (same idiom as Auto Detailing's wax sweep, but layered on
//     top of a fill boundary that detailing's pure-lerp sweep never has).

const TIP_Y = 1.3
const BELLY_Y = -0.15
const BASE_Y = -1.3
const BASE_DIP_Y = -1.42
const BELLY_WIDTH = 0.62
const BASE_WIDTH = 0.5
const THICKNESS = 0.34

const FILL_MIN_Y = BASE_DIP_Y - 0.03
const FILL_MAX_Y = TIP_Y + 0.05

// Rough enclosing half-width at a given height — used only for the cosmetic
// meniscus-ring / sweep-ring radius (not collision geometry), so a piecewise
// envelope tracing the widest point near each height is enough to keep the
// ring hugging the silhouette as it travels.
const WIDTH_ENVELOPE: Array<[number, number]> = [
  [BASE_DIP_Y, 0.02],
  [BASE_Y, BASE_WIDTH],
  [-0.7, 0.58],
  [BELLY_Y, BELLY_WIDTH],
  [0.35, 0.5],
  [0.85, 0.3],
  [TIP_Y, 0.02],
]

function widthAtY(y: number): number {
  for (let i = 0; i < WIDTH_ENVELOPE.length - 1; i++) {
    const [yA, wA] = WIDTH_ENVELOPE[i]
    const [yB, wB] = WIDTH_ENVELOPE[i + 1]
    if (y >= yA && y <= yB) {
      const t = (y - yA) / (yB - yA || 1)
      return wA + (wB - wA) * t
    }
  }
  return 0.1
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function useNailGemGeometry() {
  return useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(0, TIP_Y)
    // tip → belly (right)
    shape.bezierCurveTo(0.42, TIP_Y - 0.35, BELLY_WIDTH, BELLY_Y + 0.55, BELLY_WIDTH, BELLY_Y)
    // belly → base corner (right)
    shape.bezierCurveTo(BELLY_WIDTH, BASE_Y + 0.55, BASE_WIDTH, BASE_Y + 0.15, BASE_WIDTH, BASE_Y)
    // base corner (right) → base corner (left), dipping to the rounded base
    shape.bezierCurveTo(BASE_WIDTH * 0.55, BASE_DIP_Y, -BASE_WIDTH * 0.55, BASE_DIP_Y, -BASE_WIDTH, BASE_Y)
    // base corner (left) → belly (left)
    shape.bezierCurveTo(-BASE_WIDTH, BASE_Y + 0.55, -BELLY_WIDTH, BASE_Y + 0.55, -BELLY_WIDTH, BELLY_Y)
    // belly (left) → tip
    shape.bezierCurveTo(-BELLY_WIDTH, BELLY_Y + 0.55, -0.42, TIP_Y - 0.35, 0, TIP_Y)
    shape.closePath()

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: THICKNESS,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 2,
      curveSegments: 24,
    })
    geometry.translate(0, 0, -THICKNESS / 2)
    geometry.computeVertexNormals()
    return geometry
  }, [])
}

// ─── Reveal group: matte base + lacquer layer split by a rising clip plane ──

function RevealNailGem({ progressRef }: { progressRef: { current: number } }) {
  const geometry = useNailGemGeometry()
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), FILL_MIN_Y), [])
  const matteMaterial = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: BARE, roughness: 0.82, metalness: 0, clearcoat: 0.04, flatShading: true }),
    []
  )
  const lacquerMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: BERRY,
        roughness: 0.72,
        metalness: 0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.5,
        flatShading: true,
        clippingPlanes: [plane],
      }),
    [plane]
  )

  const groupRef = useRef<THREE.Group>(null)
  const meniscusRef = useRef<THREE.Mesh>(null)
  const meniscusGlowRef = useRef<THREE.Mesh>(null)
  const sweepRef = useRef<THREE.Mesh>(null)
  const sweepGlowRef = useRef<THREE.Mesh>(null)
  const sparkleRef = useRef<THREE.Points>(null)

  const sparkleCount = 60
  const { basePositions, angleOffsets, driftJitter, heightJitter } = useMemo(() => {
    const basePositions = new Float32Array(sparkleCount * 3)
    const angleOffsets = new Float32Array(sparkleCount)
    const driftJitter = new Float32Array(sparkleCount)
    const heightJitter = new Float32Array(sparkleCount)
    for (let i = 0; i < sparkleCount; i++) {
      angleOffsets[i] = Math.random() * Math.PI * 2
      driftJitter[i] = 0.75 + Math.random() * 0.5
      heightJitter[i] = Math.random() * 0.5
    }
    return { basePositions, angleOffsets, driftJitter, heightJitter }
  }, [])

  const sparkleMaterial = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: CHAMPAGNE,
        size: 0.026,
        transparent: true,
        opacity: 0,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  )

  useFrame((state, delta) => {
    const progress = progressRef.current
    // Stage windows along the scroll: bare (0–0.04), rising fill (0.04–0.56),
    // glossy top-coat lock-in (0.56–0.97).
    const fillT = smoothstep(0.04, 0.56, progress)
    const glossT = smoothstep(0.56, 0.97, progress)

    const fillY = THREE.MathUtils.lerp(FILL_MIN_Y, FILL_MAX_Y, fillT)
    plane.constant = fillY

    lacquerMaterial.roughness = THREE.MathUtils.lerp(0.72, 0.05, glossT)
    lacquerMaterial.clearcoat = THREE.MathUtils.lerp(0.12, 1, glossT)
    lacquerMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.5, 0.035, glossT)

    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.16
    }

    // Meniscus ring — rides the rising fill boundary, twinkling while active.
    if (meniscusRef.current && meniscusGlowRef.current) {
      const w = widthAtY(THREE.MathUtils.clamp(fillY, BASE_DIP_Y, TIP_Y)) + 0.05
      meniscusRef.current.position.y = fillY
      meniscusGlowRef.current.position.y = fillY
      meniscusRef.current.scale.setScalar(w / 0.4)
      meniscusGlowRef.current.scale.setScalar((w / 0.4) * 1.6)
      const twinkle = 0.55 + 0.35 * Math.sin(state.clock.elapsedTime * 3)
      const active = fillT > 0.015 && fillT < 0.985 ? 1 : 0.1
      ;(meniscusRef.current.material as THREE.MeshBasicMaterial).opacity = twinkle * active
      ;(meniscusGlowRef.current.material as THREE.MeshBasicMaterial).opacity = 0.28 * active
    }

    // Shimmer particles cluster just below the rising boundary.
    if (sparkleRef.current) {
      const arr = sparkleRef.current.geometry.attributes.position.array as Float32Array
      const t = state.clock.elapsedTime
      const active = fillT > 0.015 && fillT < 0.985 ? 1 : 0
      for (let i = 0; i < sparkleCount; i++) {
        const y = fillY - heightJitter[i]
        const r = widthAtY(THREE.MathUtils.clamp(y, BASE_DIP_Y, TIP_Y)) * driftJitter[i] + 0.04
        const angle = angleOffsets[i] + t * 0.3
        arr[i * 3] = Math.cos(angle) * r
        arr[i * 3 + 1] = y + Math.sin(t * 2 + i) * 0.015
        arr[i * 3 + 2] = Math.sin(angle) * r
      }
      sparkleRef.current.geometry.attributes.position.needsUpdate = true
      ;(sparkleRef.current.material as THREE.PointsMaterial).opacity = 0.75 * active
    }

    // Glossy top-coat specular sweep — travels base→tip once the fill has
    // locked in, a traveling highlight layered on top of the material lerp.
    if (sweepRef.current && sweepGlowRef.current) {
      const travel = smoothstep(0, 1, glossT)
      const sweepY = THREE.MathUtils.lerp(BASE_Y - 0.1, TIP_Y + 0.1, travel)
      const w2 = widthAtY(THREE.MathUtils.clamp(sweepY, BASE_DIP_Y, TIP_Y)) + 0.07
      sweepRef.current.position.y = sweepY
      sweepGlowRef.current.position.y = sweepY
      sweepRef.current.scale.setScalar(w2 / 0.4)
      sweepGlowRef.current.scale.setScalar((w2 / 0.4) * 1.6)
      const envelope = Math.sin(Math.PI * THREE.MathUtils.clamp(travel, 0.001, 0.999))
      const active = glossT > 0.02 && glossT < 0.98 ? 1 : 0
      ;(sweepRef.current.material as THREE.MeshBasicMaterial).opacity = envelope * 0.9 * active
      ;(sweepGlowRef.current.material as THREE.MeshBasicMaterial).opacity = envelope * 0.3 * active
    }
  })

  return (
    <group ref={groupRef}>
      <mesh geometry={geometry} material={matteMaterial} castShadow receiveShadow />
      <mesh geometry={geometry} material={lacquerMaterial} scale={1.004} castShadow />

      {/* Meniscus ring — champagne liquid-line indicator at the fill boundary */}
      <mesh ref={meniscusRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.4, 0.018, 10, 40]} />
        <meshBasicMaterial color={CHAMPAGNE} transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={meniscusGlowRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.4, 0.045, 10, 40]} />
        <meshBasicMaterial color={BERRY} transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* Glossy top-coat specular sweep ring */}
      <mesh ref={sweepRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.4, 0.016, 10, 40]} />
        <meshBasicMaterial color={CHAMPAGNE} transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={sweepGlowRef} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.4, 0.04, 10, 40]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      <points ref={sparkleRef} material={sparkleMaterial}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[basePositions, 3]} />
        </bufferGeometry>
      </points>
    </group>
  )
}

function Pedestal() {
  return (
    <group position={[0, -1.72, 0]}>
      <mesh receiveShadow>
        <cylinderGeometry args={[0.85, 1.05, 0.2, 48]} />
        <meshPhysicalMaterial color={PEDESTAL} roughness={0.25} metalness={0.5} clearcoat={0.4} />
      </mesh>
      <mesh position={[0, 0.105, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.86, 0.007, 8, 64]} />
        <meshBasicMaterial color={BERRY} toneMapped={false} />
      </mesh>
    </group>
  )
}

function GemScene({ progressRef }: { progressRef: { current: number } }) {
  return (
    <>
      <ambientLight intensity={0.42} />
      <directionalLight position={[2.2, 4, 3]} intensity={1.25} color={TEXT} castShadow />
      <directionalLight position={[-2.5, 1, -3]} intensity={0.5} color={BERRY} />
      <StudioEnvironment tint={BERRY} wallColor="#0c0a10" />
      <Pedestal />
      <RevealNailGem progressRef={progressRef} />
    </>
  )
}

/** Shared scroll-progress ref, driven by GSAP ScrollTrigger, read inside useFrame. */
function useScrollProgress(triggerSelector: string) {
  const progress = useRef(0)

  useEffect(() => {
    const el = document.querySelector(triggerSelector)
    if (!el) return
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom top',
      scrub: 0.5,
      onUpdate: (self) => {
        progress.current = self.progress
      },
    })
    return () => trigger.kill()
  }, [triggerSelector])

  return progress
}

// ─── Hero copy (rendered as the anchored copy block of AsymmetricAnchored) ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: TEXT }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BERRY}66`, background: `${BERRY}1a`, color: TEXT }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${TEXT}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BERRY }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${TEXT}40`, color: TEXT }}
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${BERRY}22, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHAMPAGNE}18, transparent 60%), ${INK}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#nail-salon-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: INK, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INK}cc`, borderColor: `${TEXT}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BERRY }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL nail-gem rises through lacquer and locks in a glossy
          top-coat, asymmetric-anchored composition */}
      <div id="nail-salon-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.1, 4.4], fov: 38 }} dpr={[1, 1.75]} shadows gl={{ localClippingEnabled: true }}>
                <GemScene progressRef={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Trust — TR1 CounterStrip */}
      <CounterStrip
        palette={palette}
        stats={[
          { label: 'Years Serving Clients', target: 9, suffix: '+' },
          { label: 'Manicures & Pedicures', target: 15000, suffix: '+' },
          { label: '5-Star Reviews', target: 600, suffix: '+' },
          { label: 'Polish Shades In Stock', target: 150, suffix: '+' },
        ]}
      />

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={palette}
        title="Our Services"
        subtitle={`Gel, dip powder, and acrylic options for ${data.city}, ${data.state} — walk-ins welcome`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Chooses Us`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="Your Visit, Step by Step" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Nail Care Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Your Next Manicure Awaits"
        subline={`Sanitized, single-use tools for every guest — serving ${data.city}, ${data.state}. Walk-ins welcome.`}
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
