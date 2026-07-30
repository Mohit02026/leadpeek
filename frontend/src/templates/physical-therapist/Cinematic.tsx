import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Phone, ShieldCheck, BadgeCheck, Activity, HeartPulse, Dumbbell, ClipboardCheck, Sparkles, CalendarClock, Users, Award } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell, usePrefersReducedMotion } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'
import type { SectionPalette } from '../shared/sections/types'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import BadgeRowBenefits from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import GridCards from '../shared/sections/testimonials/GridCards'
import StaticList from '../shared/sections/faq/StaticList'
import TrustBadgeRow from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'

gsap.registerPlugin(ScrollTrigger)

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0C1A2E'
const NAVY_DEEP = '#080F1C'
const THERA_BLUE = '#0369A1'
const SKY = '#7DD3FC'
const SILVER = '#E8EAED'
const CLOUD = 'rgba(232,236,239,0.75)'

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ─── Shoulder/arm rig — a shoulder-abduction lift, resting at the side ──────
// through to raised overhead, tracked by a widening protractor arc.
//
// Three.js is Y-up. The rig's rest artwork (upper arm, elbow, forearm, hand)
// hangs straight down from the shoulder pivot along local -Y. Rotating the
// whole assembly about +Z by an angle theta (radians, standard CCW-positive
// convention) sweeps: theta=0 -> straight down (-Y, "resting at the side"),
// theta=PI/2 -> horizontal (+X, "arm out to the side"), theta=PI -> straight
// up (+Y, "raised overhead"). Rotating the unit-down vector (0,-1) by theta
// CCW gives offset (sin(theta), -cos(theta)) — that is the same formula used
// below for the arc/tip-marker math so the glowing wedge and the arm agree
// on direction. NOTE: the SVG files (Dynamic/Refined) use Y-DOWN, where the
// sign on the vertical term flips — see the coordinate-system comment there;
// the formula is deliberately re-derived per file rather than copy-pasted.

const SHOULDER_R = 0.34
const UPPER_ARM_LEN = 1.15
const UPPER_ARM_TOP_R = 0.24
const UPPER_ARM_BOTTOM_R = 0.16
const ELBOW_R = 0.17
const FOREARM_LEN = 1.0
const FOREARM_TOP_R = 0.15
const FOREARM_BOTTOM_R = 0.095
const HAND_R = 0.13
const ARC_INNER_R = 1.35
const ARC_OUTER_R = 1.55
const REST_THETA = 0
const RAISED_THETA = Math.PI

function ArmRig({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const pivotRef = useRef<THREE.Group>(null)
  const forearmTiltRef = useRef<THREE.Group>(null)

  useFrame(() => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(progressRef.current, 0, 1))
    const theta = THREE.MathUtils.lerp(REST_THETA, RAISED_THETA, eased)
    if (pivotRef.current) pivotRef.current.rotation.z = theta
    // Elbow softens slightly as the arm approaches full extension overhead —
    // near-straight at rest, a touch straighter still at full raise.
    if (forearmTiltRef.current) {
      forearmTiltRef.current.rotation.z = THREE.MathUtils.lerp(0.22, 0.08, eased)
    }
  })

  return (
    <group>
      {/* Torso stub — abstract, not a full figure — gives the shoulder a body to hinge from */}
      <mesh position={[-0.2, -0.75, -0.35]} scale={[0.62, 0.85, 0.5]}>
        <sphereGeometry args={[0.62, 24, 20]} />
        <meshPhysicalMaterial color="#16263d" metalness={0.3} roughness={0.55} clearcoat={0.3} />
      </mesh>

      {/* Shoulder ball-socket — fixed, does not rotate with the limb */}
      <mesh position={[0, 0, 0]} castShadow>
        <sphereGeometry args={[SHOULDER_R, 24, 20]} />
        <meshPhysicalMaterial color={SILVER} metalness={0.55} roughness={0.2} clearcoat={0.6} clearcoatRoughness={0.2} />
      </mesh>

      {/* Rotating limb assembly, pivoting at the shoulder */}
      <group ref={pivotRef}>
        <mesh position={[0, -UPPER_ARM_LEN / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[UPPER_ARM_TOP_R, UPPER_ARM_BOTTOM_R, UPPER_ARM_LEN, 20]} />
          <meshPhysicalMaterial color={SILVER} metalness={0.5} roughness={0.25} clearcoat={0.5} clearcoatRoughness={0.2} />
        </mesh>

        <group position={[0, -UPPER_ARM_LEN, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[ELBOW_R, 20, 16]} />
            <meshPhysicalMaterial color={SILVER} metalness={0.5} roughness={0.25} clearcoat={0.5} />
          </mesh>

          <group ref={forearmTiltRef}>
            <mesh position={[0, -FOREARM_LEN / 2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[FOREARM_TOP_R, FOREARM_BOTTOM_R, FOREARM_LEN, 18]} />
              <meshPhysicalMaterial color={SILVER} metalness={0.45} roughness={0.3} clearcoat={0.45} />
            </mesh>
            <mesh position={[0, -FOREARM_LEN - HAND_R * 0.4, 0]} scale={[0.85, 1.15, 0.85]} castShadow>
              <sphereGeometry args={[HAND_R, 16, 14]} />
              <meshPhysicalMaterial color={SILVER} metalness={0.4} roughness={0.35} clearcoat={0.4} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

// ─── Protractor arc — dim full-range track plus a glowing fill wedge that ──
// widens as the arm's range of motion improves, with a traveling tip marker.

function RangeArc({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const fillRef = useRef<THREE.Mesh>(null)
  const tipRef = useRef<THREE.Mesh>(null)
  const lastDegRef = useRef(-1)

  const buildGeometry = (thetaLength: number) =>
    new THREE.RingGeometry(ARC_INNER_R, ARC_OUTER_R, 48, 1, -Math.PI / 2, Math.max(thetaLength, 0.001))

  useFrame((state) => {
    const eased = easeInOutCubic(THREE.MathUtils.clamp(progressRef.current, 0, 1))
    const deg = Math.round(eased * 180)
    // Regenerate the fill geometry only on whole-degree change — keeps the
    // wedge visually continuous without allocating a new geometry every frame.
    if (deg !== lastDegRef.current && fillRef.current) {
      lastDegRef.current = deg
      const thetaLength = THREE.MathUtils.degToRad(deg)
      const old = fillRef.current.geometry
      fillRef.current.geometry = buildGeometry(thetaLength)
      old.dispose()
    }
    if (tipRef.current) {
      const thetaLength = THREE.MathUtils.degToRad(deg)
      const absoluteAngle = -Math.PI / 2 + thetaLength
      const r = (ARC_INNER_R + ARC_OUTER_R) / 2
      tipRef.current.position.set(Math.cos(absoluteAngle) * r, Math.sin(absoluteAngle) * r, -0.08)
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.25
      tipRef.current.scale.setScalar(pulse)
    }
  })

  return (
    <group>
      {/* dim full-range reference track */}
      <mesh position={[0, 0, -0.12]}>
        <ringGeometry args={[ARC_INNER_R, ARC_OUTER_R, 48, 1, -Math.PI / 2, Math.PI]} />
        <meshBasicMaterial color={THERA_BLUE} transparent opacity={0.16} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* protractor tick marks at 0/45/90/135/180 degrees of range */}
      {[0, 45, 90, 135, 180].map((deg) => {
        const rad = -Math.PI / 2 + THREE.MathUtils.degToRad(deg)
        const rMid = (ARC_INNER_R + ARC_OUTER_R) / 2
        return (
          <mesh
            key={deg}
            position={[Math.cos(rad) * rMid, Math.sin(rad) * rMid, -0.1]}
            rotation={[0, 0, rad]}
          >
            <planeGeometry args={[ARC_OUTER_R - ARC_INNER_R + 0.06, 0.012]} />
            <meshBasicMaterial color={SILVER} transparent opacity={0.35} toneMapped={false} />
          </mesh>
        )
      })}
      {/* glowing fill wedge — the "range restored" indicator */}
      <mesh ref={fillRef} position={[0, 0, -0.1]}>
        <ringGeometry args={[ARC_INNER_R, ARC_OUTER_R, 48, 1, -Math.PI / 2, 0.001]} />
        <meshStandardMaterial color={SKY} emissive={SKY} emissiveIntensity={2.1} transparent opacity={0.9} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* traveling tip marker */}
      <mesh ref={tipRef}>
        <sphereGeometry args={[0.055, 16, 16]} />
        <meshStandardMaterial color={SKY} emissive={SKY} emissiveIntensity={3} toneMapped={false} />
      </mesh>
    </group>
  )
}

function RehabScene({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const { pointer } = useThree()
  const outerRef = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!outerRef.current) return
    const targetY = pointer.x * 0.14
    const targetX = -pointer.y * 0.07
    outerRef.current.rotation.y += (targetY - outerRef.current.rotation.y) * 0.05
    outerRef.current.rotation.x += (targetX - outerRef.current.rotation.x) * 0.05
  })

  return (
    <group ref={outerRef} position={[0, -0.15, 0]}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[2, 4, 5]} intensity={1.1} color={SILVER} castShadow />
      <directionalLight position={[-4, 1, 2]} intensity={0.5} color={THERA_BLUE} />
      <directionalLight position={[4, -1, 3]} intensity={0.7} color={SKY} />
      <StudioEnvironment tint={SKY} wallColor={NAVY} />
      <RangeArc progressRef={progressRef} />
      <ArmRig progressRef={progressRef} />
    </group>
  )
}

// ─── Climbing range-of-motion percentage, reads alongside the widening arc ──

function useRangePercent(progressRef: React.MutableRefObject<number>, from = 62, to = 94) {
  const [value, setValue] = useState(from)
  useEffect(() => {
    let raf: number
    const tick = () => {
      const eased = easeInOutCubic(THREE.MathUtils.clamp(progressRef.current, 0, 1))
      setValue(Math.round(THREE.MathUtils.lerp(from, to, eased)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [progressRef, from, to])
  return value
}

function RangeCounter({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const value = useRangePercent(progressRef)
  return (
    <div className="absolute top-6 right-6 md:top-10 md:right-10 z-10 pointer-events-none text-right">
      <div
        style={{ fontFamily: DISPLAY, color: SKY, textShadow: `0 0 24px ${SKY}66` }}
        className="text-4xl md:text-6xl font-bold tabular-nums leading-none"
      >
        {value}%
      </div>
      <div style={{ fontFamily: SANS, color: CLOUD }} className="text-xs uppercase tracking-wider mt-2">
        Range of Motion Restored
      </div>
    </div>
  )
}

// ─── Hero copy — DOM sibling placed AFTER the Canvas, same relative wrapper ──

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SKY}55`, background: 'rgba(8,15,28,0.55)', color: SKY, backdropFilter: 'blur(4px)' }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Certified Physical Therapists
      </div>
      <h1
        style={{ fontFamily: DISPLAY, color: SILVER, textShadow: '0 2px 24px rgba(8,15,28,0.9)' }}
        className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
      >
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CLOUD, textShadow: '0 2px 12px rgba(8,15,28,0.9)' }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: SKY }}
          className="inline-flex items-center justify-center gap-2 text-[#0C1A2E] font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SILVER}30`, color: SILVER }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Programs
        </a>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs" style={{ fontFamily: SANS, color: 'rgba(232,236,239,0.65)' }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} color={SKY} /> Personalized Recovery Plans</span>
        <span className="inline-flex items-center gap-1.5"><ClipboardCheck size={13} color={SKY} /> Most Insurance Accepted</span>
      </div>
    </div>
  )
}

function CinematicHeroPlaceholder({ data }: { data: PageData }) {
  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden"
      style={{ background: `radial-gradient(ellipse 70% 60% at 50% 45%, rgba(125,211,252,0.12) 0%, transparent 65%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    >
      <HeroCopy data={data} />
    </div>
  )
}

// ─── Shared section palette — reused across every below-the-fold component ──

const SECTION_PALETTE: SectionPalette = {
  accent: SKY,
  accent2: THERA_BLUE,
  text: SILVER,
  textMuted: CLOUD,
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Activity, Dumbbell, HeartPulse, ClipboardCheck, ShieldCheck, Sparkles]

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

  const heroCanvas = (
    <div className="relative w-full h-full">
      <Canvas camera={{ position: [0, 0, 7], fov: 42 }} dpr={[1, 1.75]} shadows>
        <RehabScene progressRef={progressRef} />
      </Canvas>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="pointer-events-auto">
          <HeroCopy data={data} />
        </div>
      </div>
      <RangeCounter progressRef={progressRef} />
    </div>
  )

  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(12,26,46,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SKY, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — WebGL scroll-driven shoulder abduction lift. Pinned across a tall
          scroll section so the arm sweeps from resting at the side to raised
          overhead while a glowing protractor arc widens beside it and a percent
          counter climbs. Under reduced motion, PerfShell never mounts the
          Canvas, so we skip the tall pin section entirely and render a normal hero. */}
      {reducedMotion ? (
        <PerfShell placeholder={<CinematicHeroPlaceholder data={data} />} minHeight="100vh">
          {heroCanvas}
        </PerfShell>
      ) : (
        <section ref={sectionRef} className="relative" style={{ height: '320vh' }}>
          <div className="sticky top-0 h-screen w-full overflow-hidden">
            <PerfShell placeholder={<CinematicHeroPlaceholder data={data} />} minHeight="100vh">
              {heroCanvas}
            </PerfShell>
          </div>
        </section>
      )}

      {/* Trust badges — same real figures as before, now as icon+label badges */}
      <TrustBadgeRow
        palette={SECTION_PALETTE}
        badges={[
          { label: '14+ Years in Practice', icon: CalendarClock },
          { label: '6,200+ Patients Treated', icon: Users },
          { label: '540+ 5-Star Reviews', icon: BadgeCheck },
          { label: '25+ Insurance Plans Accepted', icon: Award },
        ]}
      />

      {/* Services */}
      <HorizontalScroll
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={SECTION_PALETTE}
        title="Recovery Plans Built Around You"
        subtitle={`Physical therapy services for ${data.city}, ${data.state}`}
      />

      {/* Benefits */}
      <BadgeRowBenefits items={data.benefits} palette={SECTION_PALETTE} title={`Why ${data.city} Trusts Our Care`} />

      {/* Process */}
      <HorizontalTimeline items={data.process_steps} palette={SECTION_PALETTE} title="Your Path to Recovery" />

      {/* Testimonials */}
      <GridCards items={data.testimonials} palette={SECTION_PALETTE} title="What Patients Say" />

      {/* FAQ */}
      <StaticList items={data.faq} palette={SECTION_PALETTE} title="Common Questions" />

      {/* CTA banner */}
      <CenteredBand
        headline="Ready to Move Without Limits?"
        subline={`Serving ${data.city}, ${data.state} — personalized recovery plans, most insurance accepted`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={SECTION_PALETTE}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(232,236,239,0.4)', borderTop: '1px solid rgba(232,236,239,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
