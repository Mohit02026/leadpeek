import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, Scale } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import SplitScreen from '../shared/hero/SplitScreen'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import StepWheel from '../shared/sections/process/StepWheel'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import Accordion from '../shared/sections/faq/Accordion'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const NAVY_LIGHT = '#141F35'
const STEEL = '#232C3F'
const EMERALD = '#1E6B4F'
const EMERALD_DEEP = '#153F30'
const NAVY_BOOK = '#1B2A44'
const BRASS = '#D4AF37'
const SILVER = '#D9DCE2'
const PAPER = '#EDE6D6'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: EMERALD,
  accent2: BRASS,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const TRUST_STATS = [
  { label: 'Years in Practice', target: 18, suffix: '+' },
  { label: 'Clients Served', target: 3400, suffix: '+' },
  { label: 'Returns Filed', target: 12000, suffix: '+' },
  { label: '5-Star Reviews', target: 540, suffix: '+' },
]

// ─── "The Balance" — a 3D balance scale, tipped and uneven, one pan piled with
// a chaotic stack of crumpled receipts/papers. As the user scrolls, the beam
// levels out perfectly while the papers dissolve and reorganize into neat
// stacked ledger blocks on both sides — order and balance restored. Built from
// distinct primitives (base, stand, tilting beam, two pans, papers, ledger
// blocks) rather than a single revolved profile, since a balance scale has two
// sideways-extending arms and is not rotationally symmetric. ────────────────

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

const HALF_LENGTH = 1.7
const FULCRUM_Y = 0.85
const INITIAL_ANGLE = 0.34
const PAN_DROP = 1.05
const PAN_RADIUS = 0.52
const BLOCK_H = 0.125

// ─── Chaotic paper pile — each blob a randomized icosahedron (reads as a
// crumpled receipt/paper wad), varied in size/rotation/position so the pile
// never looks like uniform identical copies. Dissolves in a staggered wave
// (shuffled order, not index order) as the scale levels out. ────────────────

interface PaperCfg {
  id: number
  offsetX: number
  offsetZ: number
  stackY: number
  rotX: number
  rotY: number
  rotZ: number
  scale: number
  stagger: number
}

function usePaperConfigs(count: number): PaperCfg[] {
  return useMemo(() => {
    const staggers = Array.from({ length: count }, (_, i) => i / count).sort(() => Math.random() - 0.5)
    const arr: PaperCfg[] = []
    for (let i = 0; i < count; i++) {
      const r = Math.random() * PAN_RADIUS * 0.6
      const a = Math.random() * Math.PI * 2
      arr.push({
        id: i,
        offsetX: Math.cos(a) * r,
        offsetZ: Math.sin(a) * r,
        stackY: 0.08 + Math.random() * 0.55,
        rotX: Math.random() * Math.PI,
        rotY: Math.random() * Math.PI,
        rotZ: Math.random() * Math.PI,
        scale: 0.55 + Math.random() * 0.5,
        stagger: staggers[i],
      })
    }
    return arr
  }, [count])
}

function PaperBlob({ cfg, progressRef }: { cfg: PaperCfg; progressRef: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const local = THREE.MathUtils.clamp((progressRef.current - cfg.stagger * 0.55) / 0.35, 0, 1)
    const eased = easeInOutCubic(local)
    const s = THREE.MathUtils.lerp(cfg.scale, 0.001, eased)
    m.scale.set(s, s * 0.6, s)
  })
  return (
    <mesh ref={ref} position={[cfg.offsetX, cfg.stackY, cfg.offsetZ]} rotation={[cfg.rotX, cfg.rotY, cfg.rotZ]} castShadow>
      <icosahedronGeometry args={[0.16, 0]} />
      <meshStandardMaterial color={PAPER} roughness={0.85} metalness={0} />
    </mesh>
  )
}

// ─── Ledger blocks — neat stacked "books" that materialize on both pans as
// the scale balances. Deliberately still varied (slight jitter in position/
// rotation/scale per rule) so the "neat" state doesn't read as mechanically
// identical copies, just far more orderly than the chaotic pile. ───────────

interface LedgerCfg {
  id: number
  side: -1 | 1
  slot: number
  offsetX: number
  offsetZ: number
  rotY: number
  scaleJitter: number
  stagger: number
}

function useLedgerConfigs(count: number, side: -1 | 1): LedgerCfg[] {
  return useMemo(() => {
    const arr: LedgerCfg[] = []
    for (let i = 0; i < count; i++) {
      arr.push({
        id: i,
        side,
        slot: i,
        offsetX: (Math.random() - 0.5) * 0.06,
        offsetZ: (Math.random() - 0.5) * 0.06,
        rotY: (Math.random() - 0.5) * 0.12,
        scaleJitter: 0.94 + Math.random() * 0.12,
        stagger: i / count,
      })
    }
    return arr
  }, [count, side])
}

function LedgerBlock({ cfg, progressRef }: { cfg: LedgerCfg; progressRef: React.MutableRefObject<number> }) {
  const groupRef = useRef<THREE.Group>(null)
  const trimRef = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    const g = groupRef.current
    if (!g) return
    const local = THREE.MathUtils.clamp((progressRef.current - 0.15 - cfg.stagger * 0.5) / 0.35, 0, 1)
    const eased = easeInOutCubic(local)
    const s = THREE.MathUtils.lerp(0.001, cfg.scaleJitter, eased)
    g.scale.setScalar(s)
    if (trimRef.current) {
      const mat = trimRef.current.material as THREE.MeshStandardMaterial
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.6 + cfg.id) * 0.15
      mat.emissiveIntensity = THREE.MathUtils.lerp(0, 1.6, eased) * pulse
    }
  })
  return (
    <group ref={groupRef} position={[cfg.offsetX, cfg.slot * BLOCK_H + BLOCK_H / 2, cfg.offsetZ]} rotation={[0, cfg.rotY, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.38, BLOCK_H * 0.92, 0.27]} />
        <meshPhysicalMaterial color={cfg.side < 0 ? EMERALD_DEEP : NAVY_BOOK} roughness={0.4} metalness={0.15} clearcoat={0.3} />
      </mesh>
      <mesh ref={trimRef} position={[0.165, 0, 0]}>
        <boxGeometry args={[0.05, BLOCK_H * 0.96, 0.28]} />
        <meshStandardMaterial color={BRASS} emissive={BRASS} emissiveIntensity={0} toneMapped={false} metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  )
}

// ─── The rig — base, stand, fulcrum, tilting beam, hangers, and two pans ────

function BalanceRig({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const beamRef = useRef<THREE.Group>(null)
  const beamTrimRef = useRef<THREE.Mesh>(null)
  const fulcrumRef = useRef<THREE.Mesh>(null)
  const leftPanRef = useRef<THREE.Group>(null)
  const rightPanRef = useRef<THREE.Group>(null)
  const leftHangerRef = useRef<THREE.Mesh>(null)
  const rightHangerRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)

  const paperConfigs = usePaperConfigs(14)
  const leftLedgers = useLedgerConfigs(4, -1)
  const rightLedgers = useLedgerConfigs(4, 1)

  useFrame((state) => {
    const progress = progressRef.current
    const eased = easeInOutCubic(progress)
    const angle = THREE.MathUtils.lerp(INITIAL_ANGLE, 0, eased)

    if (beamRef.current) beamRef.current.rotation.z = angle

    const leftEndX = -HALF_LENGTH * Math.cos(angle)
    const leftEndY = FULCRUM_Y - HALF_LENGTH * Math.sin(angle)
    const rightEndX = HALF_LENGTH * Math.cos(angle)
    const rightEndY = FULCRUM_Y + HALF_LENGTH * Math.sin(angle)

    leftPanRef.current?.position.set(leftEndX, leftEndY - PAN_DROP, 0)
    rightPanRef.current?.position.set(rightEndX, rightEndY - PAN_DROP, 0)

    if (leftHangerRef.current) {
      leftHangerRef.current.position.set(leftEndX, leftEndY - PAN_DROP / 2, 0)
      leftHangerRef.current.scale.y = PAN_DROP
    }
    if (rightHangerRef.current) {
      rightHangerRef.current.position.set(rightEndX, rightEndY - PAN_DROP / 2, 0)
      rightHangerRef.current.scale.y = PAN_DROP
    }

    const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.4) * 0.12
    if (fulcrumRef.current) {
      const mat = fulcrumRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.2, 2.4, eased) * pulse
    }
    if (beamTrimRef.current) {
      const mat = beamTrimRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.15, 1.5, eased) * pulse
    }
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.3, 1.8, eased)
    }
  })

  return (
    <group>
      {/* base */}
      <mesh position={[0, -1.85, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.85, 0.95, 0.22, 48]} />
        <meshPhysicalMaterial color={NAVY_LIGHT} roughness={0.4} metalness={0.35} clearcoat={0.3} />
      </mesh>
      <mesh ref={ringRef} position={[0, -1.73, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.82, 0.025, 16, 64]} />
        <meshStandardMaterial color={BRASS} emissive={BRASS} emissiveIntensity={0.3} toneMapped={false} metalness={0.7} roughness={0.25} />
      </mesh>

      {/* vertical stand */}
      <mesh position={[0, -0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.085, 0.17, 2.3, 24]} />
        <meshPhysicalMaterial color={EMERALD} roughness={0.35} metalness={0.25} clearcoat={0.4} />
      </mesh>

      {/* fulcrum joint */}
      <mesh ref={fulcrumRef} position={[0, FULCRUM_Y, 0]}>
        <sphereGeometry args={[0.145, 24, 24]} />
        <meshStandardMaterial color={BRASS} emissive={BRASS} emissiveIntensity={0.2} toneMapped={false} metalness={0.75} roughness={0.2} />
      </mesh>

      {/* tilting beam */}
      <group ref={beamRef} position={[0, FULCRUM_Y, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[HALF_LENGTH * 2, 0.09, 0.16]} />
          <meshPhysicalMaterial color={STEEL} roughness={0.35} metalness={0.55} clearcoat={0.3} />
        </mesh>
        <mesh ref={beamTrimRef} position={[0, 0.052, 0]}>
          <boxGeometry args={[HALF_LENGTH * 2 - 0.1, 0.02, 0.17]} />
          <meshStandardMaterial color={BRASS} emissive={BRASS} emissiveIntensity={0.15} toneMapped={false} metalness={0.6} roughness={0.3} />
        </mesh>
      </group>

      {/* hangers */}
      <mesh ref={leftHangerRef}>
        <cylinderGeometry args={[0.025, 0.025, 1, 8]} />
        <meshStandardMaterial color={SILVER} metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh ref={rightHangerRef}>
        <cylinderGeometry args={[0.025, 0.025, 1, 8]} />
        <meshStandardMaterial color={SILVER} metalness={0.6} roughness={0.3} />
      </mesh>

      {/* left pan — the chaotic pile, reorganizing into ledger blocks */}
      <group ref={leftPanRef}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[PAN_RADIUS, PAN_RADIUS * 0.9, 0.1, 32]} />
          <meshPhysicalMaterial color={SILVER} roughness={0.3} metalness={0.55} clearcoat={0.4} />
        </mesh>
        {paperConfigs.map((cfg) => (
          <PaperBlob key={cfg.id} cfg={cfg} progressRef={progressRef} />
        ))}
        {leftLedgers.map((cfg) => (
          <LedgerBlock key={cfg.id} cfg={cfg} progressRef={progressRef} />
        ))}
      </group>

      {/* right pan — starts light, gains its own matching ledger stack */}
      <group ref={rightPanRef}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[PAN_RADIUS, PAN_RADIUS * 0.9, 0.1, 32]} />
          <meshPhysicalMaterial color={SILVER} roughness={0.3} metalness={0.55} clearcoat={0.4} />
        </mesh>
        {rightLedgers.map((cfg) => (
          <LedgerBlock key={cfg.id} cfg={cfg} progressRef={progressRef} />
        ))}
      </group>
    </group>
  )
}

function BalanceScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.12
    const targetX = -pointer.y * 0.06
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[2, 4, 5]} intensity={1.15} color={PAPER} castShadow />
      <directionalLight position={[-4, 1, 3]} intensity={0.5} color={EMERALD} />
      <directionalLight position={[4, -1, 2]} intensity={0.65} color={BRASS} />
      <StudioEnvironment tint={BRASS} wallColor={NAVY_DEEP} />
      <BalanceRig progressRef={progressRef} />
    </group>
  )
}

// ─── Hero copy — left-aligned to sit beside the SplitScreen visual ──────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${BRASS}55`, background: 'rgba(5,8,16,0.55)', color: BRASS, backdropFilter: 'blur(4px)' }}
      >
        <Scale size={13} />
        {data.tagline}
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: TEXT, textShadow: '0 2px 24px rgba(5,8,16,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED, textShadow: '0 2px 12px rgba(5,8,16,0.9)' }} className="text-lg mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: EMERALD }}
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
          Our Services
        </a>
      </div>
      <p style={{ color: TEXT_MUTED, fontFamily: SANS }} className="mt-6 text-xs uppercase tracking-wider">
        Certified &amp; Licensed · Free Consultation · Clear, Transparent Pricing
      </p>
    </div>
  )
}

function CinematicVisualPlaceholder() {
  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        background: `radial-gradient(ellipse 70% 60% at 50% 45%, rgba(212,175,55,0.14) 0%, transparent 65%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)`,
      }}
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
      palette={palette}
      minHeight={minH}
      visualSide="right"
      copy={<HeroCopy data={data} />}
      visual={
        <PerfShell minHeight="100%" placeholder={<CinematicVisualPlaceholder />}>
          <Canvas camera={{ position: [0, 0.1, 7], fov: 40 }} dpr={[1, 1.75]} shadows>
            <BalanceScene progressRef={progressRef} />
          </Canvas>
        </PerfShell>
      }
    />
  )

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,15,30,0.85)', borderColor: 'rgba(236,238,243,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: EMERALD }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H2 SplitScreen. WebGL scroll-driven balance-scale leveling
          pinned across a tall scroll section: the beam tips level as the
          crumpled receipt pile dissolves and neat ledger blocks materialize on
          both pans. Under reduced motion, PerfShell never mounts the Canvas,
          so the tall pin section is skipped entirely. */}
      {reducedMotion ? (
        heroSplit('100vh')
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '260vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">{heroSplit('100%')}</div>
        </section>
      )}

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={TRUST_STATS} palette={palette} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="Services, Itemized"
        subtitle={`Accounting services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        palette={palette}
        headline="Ready for Clarity in Your Finances?"
        subline={`Serving ${data.city}, ${data.state} — free consultation, transparent pricing`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
