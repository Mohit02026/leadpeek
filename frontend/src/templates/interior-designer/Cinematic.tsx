import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import { Phone, Sparkles, Sofa, Palette, Ruler, Lightbulb, PenTool, Home, ShieldCheck, Layers, CalendarCheck } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { useScrollProgress } from '../shared/useScrollProgress'
import BentoGrid from '../shared/sections/services/BentoGrid'
import Checklist from '../shared/sections/benefits/Checklist'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#1B1714'
const TERRACOTTA = '#C06B4A'
const SAGE = '#DCE0C8'
// Third swatch tone — deliberately outside the shared 3-color palette (same
// convention as Spa's STONE_A/STONE_B, Car Detailing's GRIME): a warm walnut
// used only for the third floating fabric-swatch panel so it reads as a real
// material sample, not page chrome.
const WALNUT = '#8A6F4B'

const PALETTE: SectionPalette = {
  accent: TERRACOTTA,
  accent2: SAGE,
  text: SAGE,
  textMuted: 'rgba(220,224,200,0.65)',
  surface: 'rgba(220,224,200,0.04)',
  surfaceBorder: 'rgba(220,224,200,0.12)',
  pageBg: CHARCOAL,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: 'Licensed & Insured Design Team', icon: ShieldCheck },
  { label: 'Full-Service — Concept to Install', icon: Layers },
  { label: 'Free Initial Consultation', icon: CalendarCheck },
]

const serviceIcons = [Sofa, Palette, Ruler, Lightbulb, PenTool, Home]

// ─── "The Space" — a real vintage sofa (Poly Haven "Sofa 01", CC0, its own
// PBR diffuse/normal/ARM textures loaded via useGLTF and kept — never
// discarded for a solid color, the opposite instruction from Car Detailing)
// sits in a room whose mood transforms on scroll: a cold, sparse, desaturated
// "before" warms into a rich, styled "after" — directional/ambient light
// color+intensity lerp warm, the sofa's own material gains warmth (a
// color-tint + roughness + sheen lerp layered on TOP of its real maps, never
// replacing them), a soft rounded-rect area rug fades/scales in on the floor,
// and 3 individually-colored/sized/timed/directioned "fabric swatch" panels
// drift into frame near the sofa like a designer presenting options. Rug and
// swatches are hand-built ShapeGeometry/ExtrudeGeometry — never
// THREE.LatheGeometry (hard rule 6; that restriction doesn't apply to the
// sofa mesh itself, which is pre-made glTF geometry we didn't construct).
// Bespoke centered hero per this build's design direction: no shared hero
// wrapper — the Canvas is a full-bleed absolute layer with the SAME clear
// color as the page background (no visible canvas "box"), hero copy is
// centered over it as a DOM sibling AFTER the canvas, 3 blurred glow shapes
// bleed past the hero's own bottom edge, and the CTA gets a looping
// conic-gradient border beam. ──────────────────────────────────────────────

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ─── Real sofa asset — measured bounds from the glTF's own accessor min/max,
// not guessed. Y-up, real-world meters: ~1.57m wide, ~0.8m tall, ~0.66m deep,
// base already sitting at y≈0. ──────────────────────────────────────────────

const SOFA_URL = '/models/interior-designer/Sofa_01_1k.gltf'
useGLTF.preload(SOFA_URL)

const COLD_TINT = new THREE.Color('#9BA6A8')
const WARM_TINT = new THREE.Color('#FFF3E1')
const COLD_SHEEN = new THREE.Color('#7C8A8C')
const WARM_SHEEN = new THREE.Color(TERRACOTTA)

/** Loads the real sofa mesh and keeps its actual diffuse/normal/ARM maps —
 * swapped onto a MeshPhysicalMaterial (carrying the loaded maps over) only so
 * we get `sheen` for the "after" fabric richness. `metalness` is left at the
 * glTF's own factor default (1, driven entirely by the ARM map's blue
 * channel) — only color tint, roughness, envMapIntensity and sheen are
 * art-directed on top, per the assignment's explicit allowance. */
function ArtDirectedSofa({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const { scene, materials } = useGLTF(SOFA_URL)
  const cloned = useMemo(() => scene.clone(true), [scene])
  const orig = materials['Sofa_01'] as THREE.MeshStandardMaterial | undefined

  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: orig?.map ?? null,
        normalMap: orig?.normalMap ?? null,
        metalnessMap: orig?.metalnessMap ?? null,
        roughnessMap: orig?.roughnessMap ?? null,
        metalness: 1,
        roughness: 0.95,
        envMapIntensity: 0.35,
        sheen: 0,
        sheenColor: COLD_SHEEN.clone(),
        sheenRoughness: 0.85,
        color: COLD_TINT.clone(),
      }),
    [orig]
  )
  useEffect(() => () => material.dispose(), [material])

  useEffect(() => {
    cloned.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = material
        child.castShadow = true
        child.receiveShadow = true
      }
    })
  }, [cloned, material])

  useFrame(() => {
    const t = smoothstep(0.05, 0.85, scrollProgress.current)
    material.color.copy(COLD_TINT).lerp(WARM_TINT, t)
    material.roughness = THREE.MathUtils.lerp(0.95, 0.68, t)
    material.envMapIntensity = THREE.MathUtils.lerp(0.35, 1.15, t)
    material.sheen = THREE.MathUtils.lerp(0, 0.55, t)
    material.sheenColor.copy(COLD_SHEEN).lerp(WARM_SHEEN, t)
    material.sheenRoughness = THREE.MathUtils.lerp(0.85, 0.45, t)
  })

  return <primitive object={cloned} />
}

// ─── Rounded-rect shape builder — shared by the rug (flat ShapeGeometry) and
// the swatch panels (thin ExtrudeGeometry cards). Never a Lathe/revolve. ────

function buildRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  shape.moveTo(x + r, y)
  shape.lineTo(x + w - r, y)
  shape.quadraticCurveTo(x + w, y, x + w, y + r)
  shape.lineTo(x + w, y + h - r)
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  shape.lineTo(x + r, y + h)
  shape.quadraticCurveTo(x, y + h, x, y + h - r)
  shape.lineTo(x, y + r)
  shape.quadraticCurveTo(x, y, x + r, y)
  return shape
}

const RUG_GEOMETRY = new THREE.ShapeGeometry(buildRoundedRectShape(2.3, 1.6, 0.4), 24)

/** Soft rounded area rug — fades and scales in on the floor under/in front of
 * the sofa during the back half of the transform, never a perfect circle and
 * never revolved geometry. */
function Rug({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: SAGE, roughness: 0.95, transparent: true, opacity: 0, depthWrite: false }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  useFrame(() => {
    const t = smoothstep(0.4, 0.82, scrollProgress.current)
    material.opacity = t * 0.85
    if (meshRef.current) meshRef.current.scale.setScalar(THREE.MathUtils.lerp(0.45, 1, t))
  })

  return <mesh ref={meshRef} geometry={RUG_GEOMETRY} material={material} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.0015, 0.42]} />
}

// ─── Fabric swatch panels — 3 individually colored/sized/timed panels that
// drift in from 3 DIFFERENT directions (above / from the side / from below-
// front) and settle near the sofa, like a designer presenting options. Never
// identical copies (hard rule 5). ───────────────────────────────────────────

interface SwatchDef {
  color: string
  width: number
  height: number
  finalPos: [number, number, number]
  fromOffset: [number, number, number]
  finalRotY: number
  start: number
  window: number
  idleFreq: number
  idlePhase: number
}

const SWATCH_DEFS: SwatchDef[] = [
  { color: TERRACOTTA, width: 0.17, height: 0.23, finalPos: [0.98, 0.58, 0.18], fromOffset: [0, 0.65, 0], finalRotY: 0.18, start: 0.5, window: 0.22, idleFreq: 0.6, idlePhase: 0.4 },
  { color: SAGE, width: 0.15, height: 0.2, finalPos: [1.08, 0.36, -0.08], fromOffset: [0.75, 0, 0], finalRotY: -0.12, start: 0.62, window: 0.22, idleFreq: 0.5, idlePhase: 2.1 },
  { color: WALNUT, width: 0.13, height: 0.18, finalPos: [0.86, 0.2, 0.34], fromOffset: [0, -0.3, 0.6], finalRotY: 0.32, start: 0.74, window: 0.22, idleFreq: 0.72, idlePhase: 4.0 },
]

function buildSwatchGeometry(w: number, h: number): THREE.BufferGeometry {
  const shape = buildRoundedRectShape(w, h, Math.min(w, h) * 0.16)
  return new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false })
}

function SwatchPanel({ def, scrollProgress }: { def: SwatchDef; scrollProgress: React.MutableRefObject<number> }) {
  const meshRef = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => buildSwatchGeometry(def.width, def.height), [def])
  useEffect(() => () => geometry.dispose(), [geometry])
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: def.color, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, transparent: true, opacity: 0 }),
    [def.color]
  )
  useEffect(() => () => material.dispose(), [material])

  useFrame((state) => {
    const eased = smoothstep(def.start, def.start + def.window, scrollProgress.current)
    material.opacity = eased * 0.97
    const t = state.clock.elapsedTime
    const idle = Math.sin(t * def.idleFreq + def.idlePhase) * 0.015 * eased
    if (meshRef.current) {
      meshRef.current.position.set(
        THREE.MathUtils.lerp(def.finalPos[0] + def.fromOffset[0], def.finalPos[0], eased),
        THREE.MathUtils.lerp(def.finalPos[1] + def.fromOffset[1], def.finalPos[1], eased) + idle,
        THREE.MathUtils.lerp(def.finalPos[2] + def.fromOffset[2], def.finalPos[2], eased)
      )
      meshRef.current.rotation.y = def.finalRotY + (1 - eased) * 0.8
      meshRef.current.rotation.x = (1 - eased) * 0.3
      meshRef.current.scale.setScalar(THREE.MathUtils.lerp(0.5, 1, eased))
    }
  })

  return <mesh ref={meshRef} geometry={geometry} material={material} castShadow />
}

// ─── Room shell — floor + back wall, both lerping cold→warm alongside the
// sofa's own material. ──────────────────────────────────────────────────────

const FLOOR_COLD = new THREE.Color('#3C3B3A')
const FLOOR_WARM = new THREE.Color('#5B4735')
const WALL_COLD = new THREE.Color('#242322')
const WALL_WARM = new THREE.Color('#362A20')

function RoomFloor({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: FLOOR_COLD.clone(), roughness: 0.96 }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(() => {
    const t = smoothstep(0.05, 0.85, scrollProgress.current)
    material.color.copy(FLOOR_COLD).lerp(FLOOR_WARM, t)
  })
  return (
    <mesh position={[0, -0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={material} receiveShadow>
      <planeGeometry args={[9, 9]} />
    </mesh>
  )
}

function RoomBackWall({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: WALL_COLD.clone(), roughness: 0.98 }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(() => {
    const t = smoothstep(0.05, 0.85, scrollProgress.current)
    material.color.copy(WALL_COLD).lerp(WALL_WARM, t)
  })
  return (
    <mesh position={[0, 1.4, -1.9]} material={material} receiveShadow>
      <planeGeometry args={[7, 3.6]} />
    </mesh>
  )
}

// ─── Lighting — cool neutral directional + ambient warm into a rich designer
// color temperature; a warm point light (the "styled" accent lamp) fades in
// only in the back half. ────────────────────────────────────────────────────

const LIGHT_COLD = new THREE.Color('#AFC2CC')
const LIGHT_WARM = new THREE.Color('#FFC98A')
const AMBIENT_COLD = new THREE.Color('#8A9296')
const AMBIENT_WARM = new THREE.Color('#F0D6B0')

function RoomLighting({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const key = useRef<THREE.DirectionalLight>(null)
  const amb = useRef<THREE.AmbientLight>(null)
  const warmFill = useRef<THREE.PointLight>(null)

  useFrame(() => {
    const t = smoothstep(0.05, 0.85, scrollProgress.current)
    if (key.current) {
      key.current.color.copy(LIGHT_COLD).lerp(LIGHT_WARM, t)
      key.current.intensity = THREE.MathUtils.lerp(0.9, 1.35, t)
    }
    if (amb.current) {
      amb.current.color.copy(AMBIENT_COLD).lerp(AMBIENT_WARM, t)
      amb.current.intensity = THREE.MathUtils.lerp(0.4, 0.6, t)
    }
    if (warmFill.current) {
      warmFill.current.intensity = THREE.MathUtils.lerp(0, 0.9, smoothstep(0.5, 0.95, scrollProgress.current))
    }
  })

  return (
    <>
      <ambientLight ref={amb} intensity={0.4} />
      <directionalLight ref={key} position={[2.5, 4, 3.5]} intensity={0.9} castShadow />
      <pointLight ref={warmFill} position={[1.2, 1.3, 0.8]} intensity={0} color={TERRACOTTA} distance={4} decay={2} />
    </>
  )
}

/** Sofa + rug + swatches grouped together for gentle pointer parallax,
 * independent of the scroll-driven mood transform. */
function SceneGroup({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  const group = useRef<THREE.Group>(null)
  const { pointer } = useThree()

  useFrame((_, delta) => {
    if (!group.current) return
    const targetY = THREE.MathUtils.clamp(pointer.x * 0.12, -0.15, 0.15)
    const targetX = THREE.MathUtils.clamp(-pointer.y * 0.05, -0.08, 0.08)
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, targetY, 4, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, targetX, 4, delta)
  })

  return (
    <group ref={group}>
      <Suspense fallback={null}>
        <ArtDirectedSofa scrollProgress={scrollProgress} />
      </Suspense>
      <Rug scrollProgress={scrollProgress} />
      {SWATCH_DEFS.map((def, i) => (
        <SwatchPanel key={i} def={def} scrollProgress={scrollProgress} />
      ))}
    </group>
  )
}

function DesignScene({ scrollProgress }: { scrollProgress: React.MutableRefObject<number> }) {
  return (
    <>
      {/* Same clear color as the page background so the canvas reads as one
          continuous surface, never a "video embedded in a page" box. */}
      <color attach="background" args={[CHARCOAL]} />
      <RoomLighting scrollProgress={scrollProgress} />
      <StudioEnvironment tint={TERRACOTTA} wallColor="#15120f" />
      <RoomBackWall scrollProgress={scrollProgress} />
      <RoomFloor scrollProgress={scrollProgress} />
      <SceneGroup scrollProgress={scrollProgress} />
    </>
  )
}

// ─── Animated gradient-border "beam" CTA — pure CSS conic-gradient rotating
// behind a solid inner pill, no new dependency, subtle and continuous. ──────

function BeamCTA({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="intdes-cine-beam inline-flex items-center rounded-full">
      <span
        className="intdes-cine-beam-inner inline-flex items-center justify-center gap-2 rounded-full px-8 py-4 font-semibold text-base"
        style={{ fontFamily: SANS, background: TERRACOTTA, color: CHARCOAL }}
      >
        <Phone size={18} />
        {label}
      </span>
      <style>{`
        .intdes-cine-beam { position: relative; padding: 2px; isolation: isolate; overflow: hidden; }
        .intdes-cine-beam::before {
          content: '';
          position: absolute;
          inset: -60%;
          background: conic-gradient(from 0deg, transparent 0deg, ${SAGE} 35deg, transparent 90deg, transparent 210deg, ${TERRACOTTA} 255deg, transparent 300deg, transparent 360deg);
          animation: intdes-cine-beam-spin 5.5s linear infinite;
        }
        .intdes-cine-beam-inner { position: relative; z-index: 1; box-shadow: 0 8px 24px ${CHARCOAL}66; }
        @keyframes intdes-cine-beam-spin { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .intdes-cine-beam::before { animation: none; }
        }
      `}</style>
    </a>
  )
}

// ─── Hero copy — centered, DOM sibling AFTER the Canvas within the same
// relative wrapper (no shared hero wrapper component used for this build). ─

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative max-w-2xl flex flex-col items-center text-center" style={{ color: SAGE }}>
      {/* No backing scrim/box of any kind — per explicit direction, nothing
          should read as "text boxed over the visual." Legibility comes
          entirely from a two-layer text-shadow (a tight dark edge + a
          softer ambient glow) on each text element instead, so the copy
          always sits directly on the real background with no separate
          shape to go out of sync with it. */}
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-5 border"
        style={{ borderColor: `${TERRACOTTA}66`, background: `${TERRACOTTA}22`, color: SAGE, fontFamily: SANS }}
      >
        <Sparkles size={13} color={TERRACOTTA} />
        {data.tagline || 'Design That Feels Like Home'}
      </div>
      <Integrated badges={trustBadges} palette={PALETTE} />
      <h1
        style={{ fontFamily: DISPLAY, textShadow: `0 1px 3px ${CHARCOAL}, 0 4px 32px ${CHARCOAL}f0` }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6 mt-1"
      >
        {data.hero.headline}
      </h1>
      <p
        style={{ fontFamily: SANS, color: 'rgba(220,224,200,0.88)', textShadow: `0 1px 2px ${CHARCOAL}, 0 2px 16px ${CHARCOAL}f0` }}
        className="text-lg mb-10 leading-relaxed max-w-xl"
      >
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <BeamCTA href={`tel:${data.phone}`} label={data.hero.cta} />
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SAGE}33`, color: SAGE }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          View Our Work
        </a>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder() {
  return (
    <div
      className="absolute inset-0"
      style={{
        background: `radial-gradient(ellipse 70% 60% at 50% 55%, ${TERRACOTTA}22, transparent 60%), radial-gradient(ellipse 55% 40% at 30% 82%, ${SAGE}16, transparent 65%), ${CHARCOAL}`,
      }}
    />
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Cinematic({ data }: { data: PageData }) {
  const heroSelector = '#interior-designer-cinematic-hero'
  const scrollProgress = useScrollProgress(heroSelector)

  return (
    <div style={{ fontFamily: SANS, background: CHARCOAL, color: SAGE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CHARCOAL}cc`, borderColor: `${SAGE}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SAGE }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: TERRACOTTA, color: CHARCOAL }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — bespoke, centered, full-bleed WebGL room scene. Not using a
          shared hero wrapper: the Canvas is an absolute inset-0 layer, glow
          shapes bleed past the hero's own bottom edge into the section below,
          and the hero copy is a DOM sibling placed after the canvas. */}
      <div id="interior-designer-cinematic-hero" className="relative min-h-screen">
        <PerfShell placeholder={<CinematicHeroPlaceholder />} minHeight="100%" className="absolute inset-0">
          <Canvas camera={{ position: [0, 0.7, 4.3], fov: 34 }} dpr={[1, 1.75]} shadows>
            <DesignScene scrollProgress={scrollProgress} />
          </Canvas>
        </PerfShell>

        {/* Soft blurred glow shapes overflowing past the hero's bottom edge */}
        <div
          className="absolute rounded-full pointer-events-none"
          style={{ width: 520, height: 420, left: '-8%', bottom: '-70px', background: `radial-gradient(circle, ${TERRACOTTA}33, transparent 70%)`, filter: 'blur(70px)' }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{ width: 380, height: 320, right: '-6%', bottom: '-90px', background: `radial-gradient(circle, ${SAGE}26, transparent 70%)`, filter: 'blur(60px)' }}
        />
        <div
          className="absolute rounded-full pointer-events-none"
          style={{ width: 300, height: 260, left: '40%', bottom: '-110px', background: `radial-gradient(circle, ${WALNUT}2e, transparent 70%)`, filter: 'blur(55px)' }}
        />

        {/* Centered hero copy */}
        <div className="absolute inset-0 flex items-center justify-center px-6">
          <HeroCopy data={data} />
        </div>
      </div>

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        icons={serviceIcons}
        palette={PALETTE}
        title="Our Design Services"
        subtitle={`Bespoke interiors for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={PALETTE} title={`Why ${data.city} Chooses ${data.business_name}`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={PALETTE} title="Our Design Process" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={PALETTE} title="What Clients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={PALETTE} title="Design Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        headline="Ready to Transform Your Space?"
        subline={`Serving ${data.city}, ${data.state} — free initial consultation, concept through install`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(220,224,200,0.4)', borderTop: '1px solid rgba(220,224,200,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
