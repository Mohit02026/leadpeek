import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Car, Wrench, Hammer, ShieldCheck, Sparkles, ClipboardCheck, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

// Deliberately a hair off Auto Repair's #0F1115 charcoal, built in parallel,
// so the two types never read as visually identical.
const CHARCOAL = '#16181D'
const RED = '#B91C1C'
const CHROME = '#E5E7EB'
const DULL_RED = '#6E3A38' // pre-heal scuffed/oxidized paint tone, never in the shared palette

// Shared section palette — built from this file's own color consts, reused
// across every shared section/hero component call below.
const palette: SectionPalette = {
  accent: RED,
  accent2: CHROME,
  text: CHROME,
  textMuted: `${CHROME}b3`,
  surface: `${CHROME}08`,
  surfaceBorder: `${CHROME}14`,
  pageBg: CHARCOAL,
  displayFont: SERIF,
  bodyFont: SANS,
}

// TR3 Integrated — no separate trust-stat section; these fold directly into
// the hero copy as short badges.
const trustBadges: TrustBadgeDef[] = [
  { label: 'Insurance Approved', icon: ShieldCheck },
  { label: 'Free Estimates', icon: ClipboardCheck },
  { label: 'Lifetime Warranty', icon: Award },
]

const serviceIcons = [Car, Hammer, Wrench, ShieldCheck, Sparkles]

// ─── "The Restoration" — dented panel pops back to shape, dull paint glosses ─
// A car body panel (door/fender section) sits at rest with an irregular,
// organic dent (never a symmetric dimple — several overlapping elliptical
// pits plus one crease line, procedurally blended) and dull, scuffed paint.
// As the user scrolls, a real per-vertex geometry lerp pushes the dent back
// out to the panel's correct convex curvature (not a texture/opacity swap),
// while the material transitions dull-to-glossy with a traveling chrome
// specular sweep. Deliberately no roller/brush/paint-tool prop of any kind —
// this is bodywork/metal restoration, not a painting action (see Painter's
// roller-sweep concept, which this must stay visually distinct from).

const PANEL_WIDTH = 4.4
const PANEL_HEIGHT = 2.7
const PANEL_WSEG = 60
const PANEL_HSEG = 36

/** Shared scroll-progress ref, driven by GSAP ScrollTrigger, read inside useFrame. */
function useScrollProgress(triggerSelector: string) {
  const progress = useRef(0)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (reducedMotion) return
    const el = document.querySelector(triggerSelector)
    if (!el) return
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom top',
      scrub: 0.5,
      onUpdate: (self) => { progress.current = self.progress },
    })
    return () => trigger.kill()
  }, [triggerSelector, reducedMotion])

  return progress
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ─── Procedural irregular dent field (organic, never symmetric) ─────────────

interface DentPit { cx: number; cy: number; rx: number; ry: number; rot: number; depth: number }

function buildPits(width: number, height: number): DentPit[] {
  const pits: DentPit[] = []
  const mainCount = 3 + Math.floor(Math.random() * 2) // 3-4 overlapping pits
  const clusterX = (Math.random() - 0.5) * width * 0.3
  const clusterY = (Math.random() - 0.5) * height * 0.25
  for (let i = 0; i < mainCount; i++) {
    pits.push({
      cx: clusterX + (Math.random() - 0.5) * width * 0.22,
      cy: clusterY + (Math.random() - 0.5) * height * 0.22,
      rx: width * (0.11 + Math.random() * 0.09),
      ry: height * (0.14 + Math.random() * 0.12),
      rot: Math.random() * Math.PI,
      depth: 0.16 + Math.random() * 0.14,
    })
  }
  return pits
}

function pointSegDist(px: number, py: number, a: [number, number], b: [number, number]): number {
  const [ax, ay] = a
  const [bx, by] = b
  const abx = bx - ax
  const aby = by - ay
  const denom = abx * abx + aby * aby || 1
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / denom))
  const cx = ax + t * abx
  const cy = ay + t * aby
  return Math.hypot(px - cx, py - cy)
}

function dentAt(
  x: number, y: number, pits: DentPit[],
  creaseA: [number, number], creaseB: [number, number], creaseWidth: number, creaseDepth: number
): number {
  let d = 0
  for (const p of pits) {
    const dx = x - p.cx
    const dy = y - p.cy
    const cos = Math.cos(p.rot)
    const sin = Math.sin(p.rot)
    const rx = dx * cos + dy * sin
    const ry = -dx * sin + dy * cos
    const norm = (rx * rx) / (p.rx * p.rx) + (ry * ry) / (p.ry * p.ry)
    const g = Math.exp(-norm * 1.6)
    d = Math.max(d, g * p.depth) // max-blend, not sum — keeps overlapping pits reading as one irregular impact zone rather than an unnaturally deep peak
  }
  const distToSeg = pointSegDist(x, y, creaseA, creaseB)
  const creaseG = Math.exp(-(distToSeg * distToSeg) / (2 * creaseWidth * creaseWidth))
  d = Math.max(d, creaseG * creaseDepth)
  // fine scuff-texture noise, tapered so it only reads inside the dent zone
  const noise = (Math.sin(x * 37.1 + 7) * Math.cos(y * 29.7 + 3) + Math.sin(x * 13.3 - y * 19.1)) * 0.008
  d += noise * Math.min(1, d * 6)
  return Math.max(0, d)
}

function buildPanelGeometry(width: number, height: number, wSeg: number, hSeg: number) {
  const geo = new THREE.PlaneGeometry(width, height, wSeg, hSeg)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const count = pos.count
  const baseZ = new Float32Array(count)
  const dentDepth = new Float32Array(count)
  const halfW = width / 2
  const halfH = height / 2

  const pits = buildPits(width, height)
  const creaseAngle = Math.random() * Math.PI * 2
  const creaseLen = Math.min(width, height) * 0.4
  const creaseCenter: [number, number] = [pits[0].cx, pits[0].cy]
  const creaseA: [number, number] = [
    creaseCenter[0] - Math.cos(creaseAngle) * creaseLen * 0.5,
    creaseCenter[1] - Math.sin(creaseAngle) * creaseLen * 0.5,
  ]
  const creaseB: [number, number] = [
    creaseCenter[0] + Math.cos(creaseAngle) * creaseLen * 0.5,
    creaseCenter[1] + Math.sin(creaseAngle) * creaseLen * 0.5,
  ]
  const creaseWidth = Math.min(width, height) * 0.035
  const creaseDepth = 0.1 + Math.random() * 0.05

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    // the panel's correct factory curvature — a gentle convex fender bulge —
    // is the shape the dent heals BACK TO, not a flat plane
    const curve = 0.22 * (1 - (x / halfW) ** 2) * (1 - (y / halfH) ** 2 * 0.4)
    baseZ[i] = curve
    dentDepth[i] = dentAt(x, y, pits, creaseA, creaseB, creaseWidth, creaseDepth)
  }

  return { geo, baseZ, dentDepth }
}

/** The panel mesh — per-vertex z lerps from (baseZ - dentDepth) at rest to
 * baseZ (correct convex curvature) as scroll progresses, a genuine geometry
 * correction rather than a texture or opacity trick. Material lerps in
 * lockstep from dull/scuffed to a rich, glossy clearcoat finish. */
function DentedPanel({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const { geo, baseZ, dentDepth } = useMemo(() => buildPanelGeometry(PANEL_WIDTH, PANEL_HEIGHT, PANEL_WSEG, PANEL_HSEG), [])
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({
      color: DULL_RED, roughness: 0.85, clearcoat: 0.05, clearcoatRoughness: 0.55, metalness: 0.15, side: THREE.DoubleSide,
    }),
    []
  )
  const dullColor = useMemo(() => new THREE.Color(DULL_RED), [])
  const richColor = useMemo(() => new THREE.Color(RED), [])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    const heal = smoothstep(0.08, 0.78, scrollProgress.current)
    const posAttr = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setZ(i, baseZ[i] - dentDepth[i] * (1 - heal))
    }
    posAttr.needsUpdate = true
    geo.computeVertexNormals()

    material.roughness = THREE.MathUtils.lerp(0.85, 0.12, heal)
    material.clearcoat = THREE.MathUtils.lerp(0.05, 1, heal)
    material.clearcoatRoughness = THREE.MathUtils.lerp(0.55, 0.04, heal)
    material.color.copy(scratch.copy(dullColor).lerp(richColor, heal))
  })

  return <mesh ref={meshRef} geometry={geo} material={material} castShadow receiveShadow />
}

/** Dark structural backing behind the panel — sells it as a physical part
 * with real edge thickness, not a floating screen. */
function PanelBacking() {
  return (
    <mesh position={[0, 0, -0.32]} receiveShadow>
      <boxGeometry args={[PANEL_WIDTH + 0.3, PANEL_HEIGHT + 0.3, 0.22]} />
      <meshPhysicalMaterial color="#0c0d10" roughness={0.7} metalness={0.3} />
    </mesh>
  )
}

/** A static chrome trim strip near the lower edge — ordinary automotive
 * bodyline detail, not part of the dent/heal animation. */
function TrimStrip() {
  return (
    <mesh position={[0, -PANEL_HEIGHT / 2 + 0.32, 0.16]} castShadow>
      <boxGeometry args={[PANEL_WIDTH * 0.92, 0.05, 0.045]} />
      <meshPhysicalMaterial color={CHROME} roughness={0.18} metalness={0.9} clearcoat={0.6} />
    </mesh>
  )
}

/** Gentle pointer-driven parallax tilt on the whole panel assembly —
 * independent baseline liveliness, separate from the scroll-driven heal. */
function PanelGroup({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame((_, delta) => {
    if (!group.current) return
    const targetRotY = THREE.MathUtils.clamp(pointer.x * 0.12, -0.15, 0.15)
    const targetRotX = THREE.MathUtils.clamp(-pointer.y * 0.08, -0.1, 0.1)
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, targetRotY, 4, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, targetRotX, 4, delta)
  })

  return (
    <group ref={group}>
      <PanelBacking />
      <DentedPanel scrollProgress={scrollProgress} />
      <TrimStrip />
    </group>
  )
}

/** Traveling chrome specular highlight — a thin bright bar that sweeps once
 * across the panel as the paint reaches its glossy state, purely a function
 * of scroll progress so it scrubs cleanly in both directions. */
function SpecularSweep({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ color: CHROME, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }),
    []
  )

  useFrame(() => {
    const p = scrollProgress.current
    const travel = smoothstep(0.5, 1, p)
    const gate = smoothstep(0.42, 0.58, p)
    const envelope = Math.sin(Math.PI * THREE.MathUtils.clamp(travel, 0, 1))
    material.opacity = envelope * gate * 0.8
    if (mesh.current) {
      mesh.current.position.x = THREE.MathUtils.lerp(-PANEL_WIDTH / 2 - 0.7, PANEL_WIDTH / 2 + 0.7, travel)
    }
  })

  return (
    <mesh ref={mesh} material={material} position={[-PANEL_WIDTH / 2 - 0.7, 0, 0.34]} rotation={[0, 0, Math.PI / 9]}>
      <planeGeometry args={[0.3, 3.3]} />
    </mesh>
  )
}

/** Ambient drifting chrome dust motes — a slow, time-based loop independent
 * of scroll, for baseline liveliness in the studio-lit scene. */
function ChromeDust({ count = 80 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { positions, speeds, drift } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    const drift = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -2.6 + Math.random() * 5.2
      positions[i * 3 + 1] = Math.random() * 3
      positions[i * 3 + 2] = -1.6 + Math.random() * 3.2
      speeds[i] = 0.05 + Math.random() * 0.1
      drift[i] = Math.random() * Math.PI * 2
    }
    return { positions, speeds, drift }
  }, [count])

  const material = useMemo(
    () => new THREE.PointsMaterial({ color: CHROME, size: 0.016, transparent: true, opacity: 0.45, sizeAttenuation: true }),
    []
  )

  useFrame((_, delta) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const idx = i * 3
      arr[idx + 1] += speeds[i] * delta
      drift[i] += delta
      arr[idx] += Math.sin(drift[i]) * delta * 0.05
      if (arr[idx + 1] > 3) arr[idx + 1] = 0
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

function RestorationScene({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 6, 4]} intensity={1.2} color={CHROME} castShadow />
      <StudioEnvironment tint={RED} wallColor="#0d0e12" />
      <PanelGroup scrollProgress={scrollProgress} />
      <SpecularSweep scrollProgress={scrollProgress} />
      <ChromeDust />
    </>
  )
}

// H3 AsymmetricAnchored reads best with left-aligned copy — no more
// text-center/centered-flex here, alignment comes from the hero wrapper.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div style={{ color: CHROME }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${RED}66`, background: `${RED}1a`, color: CHROME }}
      >
        <Wrench size={13} />
        {data.tagline}
      </div>
      <div className="mb-6">
        <Integrated badges={trustBadges} palette={palette} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${CHROME}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: RED }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${CHROME}40`, color: CHROME }}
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
      style={{ background: `radial-gradient(ellipse at 30% 70%, ${RED}1a, transparent 55%), radial-gradient(ellipse at 70% 30%, ${CHROME}14, transparent 60%), ${CHARCOAL}` }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSectionSelector = '#auto-body-shop-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSectionSelector)

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: CHROME }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${CHROME}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: CHROME }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: RED }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL dented-panel-heals-to-glossy scene, asymmetric-anchored composition */}
      <div id="auto-body-shop-cinematic-hero">
        <AsymmetricAnchored
          anchor="bottom-left"
          palette={palette}
          visual={
            <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%">
              <Canvas camera={{ position: [0, 0.3, 6.4], fov: 42 }} dpr={[1, 1.75]} shadows>
                <RestorationScene scrollProgress={scrollProgress} />
              </Canvas>
            </PerfShell>
          }
          copy={<HeroCopy data={data} />}
        />
      </div>

      {/* Services — S5 HorizontalScroll */}
      <HorizontalScroll
        items={data.services}
        icons={serviceIcons}
        palette={palette}
        title="Collision & Bodywork Services"
        subtitle={`Serving ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="From Damage to Done" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Our Customers Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Body Shop Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        headline="Restore It Like New."
        subline={`Free estimates for ${data.city}, ${data.state} — insurance-approved repairs, backed by our lifetime warranty.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CHROME}66`, borderTop: `1px solid ${CHROME}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
