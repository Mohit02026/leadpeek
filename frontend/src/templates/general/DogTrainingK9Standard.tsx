import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, Star, PawPrint, ShieldCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'

// ─── GENERAL TEMPLATE — "K9 Standard" ───────────────────────────────────────
// One-off build for Wallace K9 Training Center (Saint Cloud, FL) — real
// business, real pricing/staff, verified legitimate before building (42 yrs
// experience, BBB profile, 100% recommend / 79 reviews on Facebook). Palette
// deliberately mid-tone (warm graphite/gunmetal, not black-on-black, not
// light) per explicit direction: "not too dark themed and not too light
// either, still spectacular" — drama comes from lighting/motion, not from
// how dark the base is. Programs/staff/pricing are hardcoded real content
// (this business's actual offerings), not generic data-driven copy — only
// the hero tagline/headline/subheadline stay wired to the normal content
// pipeline so they're still editable in the Template Editor as usual.

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const BASE = '#453D30'
const BASE_LIGHT = '#5C5344'
const BASE_DEEP = '#2A2419'
const GOLD = '#E0A83F'
const GOLD_DEEP = '#B8842A'
const CREAM = '#F2ECE0'
const RED_ACCENT = '#D14A32'

const GRADIENT = `linear-gradient(150deg, ${BASE_DEEP} 0%, ${BASE} 55%, ${BASE_LIGHT} 100%)`

interface Trainer {
  name: string
  role: string
  phone: string
}

const TRAINERS: Trainer[] = [
  { name: 'Jim Wallace', role: 'Commander Master Trainer · Animal Behavioral College Evaluator', phone: '407-891-8393' },
  { name: 'Dina Wallace', role: 'Master Trainer · AKC Evaluator · United K9 Multi-Discipline · Therapy Dog Evaluator', phone: '407-873-2920' },
  { name: 'Denise Moore', role: 'Lead Trainer · AKC Evaluator · United K9 Multi-Discipline · Therapy Dog Evaluator', phone: '386-589-8891' },
  { name: 'Chris Wallace', role: 'Trainer · Boot Camp Organizer', phone: '407-922-2388' },
]

interface ProgramTier {
  name: string
  price: string
  detail: string
}

interface ProgramGroup {
  title: string
  tiers: ProgramTier[]
}

const PROGRAM_GROUPS: ProgramGroup[] = [
  {
    title: 'Daily Drop-Off Boot Camp',
    tiers: [
      { name: 'Half-Day', price: '$60/day', detail: 'Mon & Thu, 8am–12pm' },
      { name: 'Full-Day', price: '$90/day', detail: 'Fri & Sat, 8am–3pm' },
      { name: 'Hourly', price: '$20/hr', detail: 'Flexible add-on time' },
    ],
  },
  {
    title: 'Private Training Programs',
    tiers: [
      { name: 'Level 1 — Basic Obedience', price: '$600', detail: '4 sessions, 45–60 min' },
      { name: 'Level 2 — Advanced Foundations', price: '$600', detail: '4 sessions, 45–60 min' },
      { name: 'Level 3 — Advanced Obedience', price: '$600', detail: '4 sessions, 45–60 min' },
      { name: 'Single Private Session', price: '$185', detail: '45–60 min tune-up' },
    ],
  },
  {
    title: 'Board & Train',
    tiers: [
      { name: '2-Week Program', price: '$2,310', detail: 'Full obedience immersion' },
      { name: '3-Week Program', price: '$3,465', detail: 'Adds distraction training' },
      { name: '4-Week Program', price: '$4,620', detail: 'Complete behavioral work' },
    ],
  },
  {
    title: 'Group Classes & Agility',
    tiers: [
      { name: 'Group Classes', price: '$350', detail: '8 weeks, Sundays — AKC STAR Puppy / CGC' },
      { name: 'Agility Private', price: '$50', detail: 'Mon, Thu, Fri · 9–10am' },
      { name: 'Agility Group', price: '$40', detail: 'Saturday · 9–10am' },
      { name: 'Agility Add-On', price: '+$30', detail: 'Added to any boot camp' },
    ],
  },
  {
    title: 'Specialty Programs',
    tiers: [
      { name: 'Positive Puppy Beginnings', price: '$225', detail: '8–16 weeks, in-home consult' },
      { name: 'Initial Consultation', price: '$150', detail: 'Waived if booked with a package' },
      { name: 'Service & Therapy Dog Training', price: 'From $1,500', detail: 'Evaluation required' },
    ],
  },
]

const COMMANDS = ['Sit', 'Down', 'Come', 'Stay', 'Heel', 'Place', 'Off', 'Focus', 'Leave It']

function usePrefersReducedMotionRef() {
  const ref = useRef(false)
  useEffect(() => {
    ref.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])
  return ref
}

// ─── Paw-print trail — individual prints fade in one at a time along a
// diagonal walking path, each with its own timing/size/rotation, glowing
// softly then fading before the trail loops. A genuinely different mechanic
// from every other general template so far (no particles, no gradient noise
// — literal procedural paw-print shapes, directly on-brand for this flyer's
// own paw-icon motif). Responsive via ResizeObserver, no fixed logical box. ─

interface PawStep {
  xFrac: number
  yFrac: number
  rotation: number
  sizeFrac: number
  delay: number
  side: number
}

const STEP_COUNT = 7
const TRAIL_CYCLE = 6.5

function buildTrail(): PawStep[] {
  return Array.from({ length: STEP_COUNT }, (_, i) => {
    const t = i / (STEP_COUNT - 1)
    return {
      xFrac: 0.12 + t * 0.76 + (Math.random() - 0.5) * 0.03,
      yFrac: 0.82 - t * 0.6 + (Math.random() - 0.5) * 0.02,
      rotation: -0.65 + (Math.random() - 0.5) * 0.25,
      sizeFrac: 0.034 + Math.random() * 0.012,
      delay: (i / STEP_COUNT) * TRAIL_CYCLE * 0.72,
      side: i % 2 === 0 ? 1 : -1,
    }
  })
}

function drawPaw(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rotation: number, alpha: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.globalAlpha = alpha
  ctx.shadowColor = GOLD
  ctx.shadowBlur = size * 0.5
  ctx.fillStyle = GOLD
  ctx.beginPath()
  ctx.ellipse(0, size * 0.22, size * 0.42, size * 0.33, 0, 0, Math.PI * 2)
  ctx.fill()
  const toes: [number, number, number][] = [
    [-0.42, -0.5, 0.6],
    [-0.15, -0.66, 0.68],
    [0.15, -0.66, 0.68],
    [0.42, -0.5, 0.6],
  ]
  for (const [dx, dy, scale] of toes) {
    ctx.beginPath()
    ctx.ellipse(dx * size, dy * size, size * 0.16 * scale, size * 0.21 * scale, dx * 0.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function PawTrailCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stepsRef = useRef<PawStep[]>(buildTrail())
  const reducedMotion = usePrefersReducedMotionRef()

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = 0
    let h = 0
    function resize() {
      w = parent!.clientWidth
      h = parent!.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = Math.max(1, Math.round(w * dpr))
      canvas!.height = Math.max(1, Math.round(h * dpr))
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(parent)
    resize()

    let raf = 0
    function draw(timeMs: number) {
      const t = timeMs / 1000
      ctx!.clearRect(0, 0, w, h)
      const cyclePos = t % TRAIL_CYCLE

      for (const step of stepsRef.current) {
        const local = cyclePos - step.delay
        if (local < 0 || local > 2.4) continue
        const fadeIn = Math.min(local / 0.5, 1)
        const fadeOut = local > 1.7 ? 1 - (local - 1.7) / 0.7 : 1
        const alpha = Math.max(0, Math.min(fadeIn, fadeOut)) * 0.85
        if (alpha <= 0) continue
        const x = step.xFrac * w + step.side * w * 0.02
        const y = step.yFrac * h
        const size = step.sizeFrac * Math.max(w, h)
        drawPaw(ctx!, x, y, size, step.rotation, alpha)
      }

      if (!reducedMotion.current) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [reducedMotion])

  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true" />
}

// ─── K9 dog tag — a real pet-ID-tag silhouette (rounded rect with a hole,
// extruded), a small split-ring loop it hangs from, and an embossed paw
// insignia on the face. Literally dog-related (unlike the medallion this
// replaced) and doubles as a nod to the trainers' actual military/police K9
// background. Same proven metal-material + StudioEnvironment technique as
// every other general template's centerpiece. ───────────────────────────────

function buildTagShape(): THREE.Shape {
  const w = 1.3
  const h = 0.82
  const r = 0.26
  const shape = new THREE.Shape()
  shape.moveTo(-w / 2 + r, -h / 2)
  shape.lineTo(w / 2 - r, -h / 2)
  shape.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(w / 2, h / 2 - r)
  shape.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false)
  shape.lineTo(-w / 2 + r, h / 2)
  shape.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(-w / 2, -h / 2 + r)
  shape.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false)

  const hole = new THREE.Path()
  hole.absarc(0, h / 2 - 0.15, 0.065, 0, Math.PI * 2, false)
  shape.holes.push(hole)

  return shape
}

function PawInsignia({ z }: { z: number }) {
  // Cream "enamel inlay" rather than dark bronze — a dark fill barely reads
  // against gold under warm lighting, a light one pops clearly by contrast.
  // depthTest disabled + a high renderOrder: whatever the exact cause was of
  // this staying invisible (occlusion from the beveled front cap, z-fighting,
  // a miscalculated offset against the extrude's actual centered bounds —
  // reasoning about ExtrudeGeometry's bevel-extended z-range precisely is
  // fragile), this guarantees the insignia always draws on top of the tag
  // face regardless, rather than depending on getting a z-offset exactly right.
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({
      color: CREAM, emissive: CREAM, emissiveIntensity: 0.15, metalness: 0.1, roughness: 0.6,
      side: THREE.DoubleSide, depthTest: false,
    }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  const padGeo = useMemo(() => new THREE.CircleGeometry(0.2, 28), [])
  const toeGeo = useMemo(() => new THREE.CircleGeometry(0.1, 22), [])
  useEffect(() => () => { padGeo.dispose(); toeGeo.dispose() }, [padGeo, toeGeo])

  const toePositions: [number, number][] = [
    [-0.27, 0.02], [-0.1, 0.09], [0.1, 0.09], [0.27, 0.02],
  ]

  return (
    <group position={[0, 0, z]}>
      <mesh geometry={padGeo} material={material} position={[0, -0.2, 0]} renderOrder={10} />
      {toePositions.map((p, i) => (
        <mesh key={i} geometry={toeGeo} material={material} position={[p[0], p[1], 0]} renderOrder={10} />
      ))}
    </group>
  )
}

function DogTagMesh() {
  const groupRef = useRef<THREE.Group>(null)
  const tagShape = useMemo(buildTagShape, [])
  const tagGeo = useMemo(() => {
    const geo = new THREE.ExtrudeGeometry(tagShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 })
    geo.center()
    return geo
  }, [tagShape])
  const ringGeo = useMemo(() => new THREE.TorusGeometry(0.16, 0.024, 12, 32), [])
  useEffect(() => () => { tagGeo.dispose(); ringGeo.dispose() }, [tagGeo, ringGeo])

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return
    groupRef.current.rotation.y += delta * 0.32
    groupRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.7) * 0.07
  })

  return (
    <group ref={groupRef} scale={1.4}>
      {/* metalness/roughness dialed back from pure-mirror (1 / 0.22) and given
          an emissive gold base — a near-mirror metal reflects its
          environment above all else, and against StudioEnvironment's dark
          walls that read as dim bronze, not gold, once the env map finishes
          baking (visible as a brief correct-looking flash before it settles
          dark). The emissive term guarantees a gold reading regardless of
          what the environment looks like. DoubleSide guards the insignia
          against ever being culled by an unexpected face-winding result. */}
      <mesh geometry={ringGeo} position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <meshPhysicalMaterial
          color={GOLD} emissive={GOLD} emissiveIntensity={0.25}
          metalness={0.8} roughness={0.32} clearcoat={0.5} clearcoatRoughness={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={tagGeo}>
        <meshPhysicalMaterial
          color={GOLD} emissive={GOLD} emissiveIntensity={0.25}
          metalness={0.8} roughness={0.3} clearcoat={0.5} clearcoatRoughness={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      <PawInsignia z={0.075} />
    </group>
  )
}

function DogTagLights() {
  const light1 = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (light1.current) light1.current.position.set(Math.cos(t * 0.5) * 3.2, 1.4, Math.sin(t * 0.5) * 3.2)
  })
  return (
    <>
      <pointLight ref={light1} color={GOLD} intensity={26} distance={9} />
      <pointLight position={[0, 2.4, 3]} color="#ffffff" intensity={15} />
    </>
  )
}

function DogTagScene() {
  return (
    <group>
      <ambientLight intensity={0.4} />
      <StudioEnvironment tint={GOLD} wallColor={BASE} />
      <DogTagLights />
      <DogTagMesh />
    </group>
  )
}

// Inset ~15% rather than filling the box edge-to-edge — the real 3D object
// never fills its camera frame completely either, so a full-bleed
// placeholder visibly "snapped" smaller the instant the real Canvas mounted.
function DogTagPlaceholder() {
  return (
    <div className="w-full h-full flex items-center justify-center">
      <div className="w-[85%] h-[85%] rounded-2xl" style={{ background: `radial-gradient(circle at 35% 30%, ${CREAM}, ${GOLD} 55%, ${GOLD_DEEP} 100%)`, opacity: 0.75 }} />
    </div>
  )
}

function DogTagVisual() {
  return (
    <div className="w-52 h-52 md:w-72 md:h-72 mx-auto mb-8">
      <PerfShell placeholder={<DogTagPlaceholder />} minHeight="100%">
        <Canvas camera={{ position: [0, 0, 3.6], fov: 40 }} dpr={[1, 1.75]}>
          <DogTagScene />
        </Canvas>
      </PerfShell>
    </div>
  )
}

// ─── Hero ────────────────────────────────────────────────────────────────────

function GoldCta({ href, children, solid = true }: { href: string; children: React.ReactNode; solid?: boolean }) {
  return (
    <a
      href={href}
      style={
        solid
          ? { background: `linear-gradient(135deg, ${GOLD}, ${GOLD_DEEP})`, color: BASE_DEEP, boxShadow: `0 8px 28px ${GOLD}44` }
          : { border: `2px solid ${CREAM}40`, color: CREAM }
      }
      className="inline-flex items-center justify-center gap-2 font-bold px-8 py-4 rounded-full text-base transition-transform hover:scale-[1.03]"
    >
      {children}
    </a>
  )
}

function Hero({ data }: { data: PageData }) {
  return (
    <div className="relative overflow-hidden" style={{ minHeight: '100vh', background: GRADIENT }}>
      <div className="absolute inset-0">
        <PawTrailCanvas />
      </div>
      <div className="relative z-10 flex items-center justify-center px-6" style={{ minHeight: '100vh' }}>
        <div className="flex flex-col items-center text-center max-w-2xl">
          <DogTagVisual />
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold mb-6 uppercase tracking-widest"
            style={{ background: 'rgba(224,168,63,0.14)', color: GOLD, border: `1px solid ${GOLD}45` }}
          >
            <ShieldCheck size={14} />
            Building Trust · Leadership · Confidence
          </div>
          <h1
            style={{ fontFamily: DISPLAY, color: CREAM, textShadow: `0 4px 24px ${BASE_DEEP}aa` }}
            className="text-4xl md:text-6xl font-bold leading-[1.05] mb-6 uppercase tracking-tight"
          >
            {data.hero.headline}
          </h1>
          <p style={{ fontFamily: SANS, color: `${CREAM}d9` }} className="text-lg mb-10 leading-relaxed">
            {data.hero.subheadline}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <GoldCta href={`tel:${data.phone}`}>
              <Phone size={18} />
              {data.hero.cta}
            </GoldCta>
            <GoldCta href="#programs" solid={false}>
              View Programs & Pricing
            </GoldCta>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── August Special ──────────────────────────────────────────────────────────

function AugustSpecialBand() {
  return (
    <section className="py-10 px-6" style={{ background: RED_ACCENT }}>
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
        <div>
          <p style={{ fontFamily: DISPLAY, color: CREAM }} className="text-2xl font-bold uppercase tracking-wide">August Special — 4 Days for $200</p>
          <p style={{ color: `${CREAM}dd`, fontFamily: SANS }} className="text-sm mt-1">Bring 1 dog, get your 2nd dog half off</p>
        </div>
        <Star size={32} color={CREAM} fill={CREAM} className="flex-shrink-0" />
      </div>
    </section>
  )
}

// ─── Meet the Trainers ───────────────────────────────────────────────────────

function TrainersBand() {
  return (
    <section className="py-24 px-6" style={{ background: BASE }}>
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <p style={{ color: GOLD, fontFamily: SANS }} className="text-xs font-bold uppercase tracking-[0.25em] mb-3">Meet the Team</p>
          <h2 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-3xl md:text-4xl font-bold uppercase">Trainers & Evaluators</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {TRAINERS.map((tr, i) => (
            <div key={i} className="rounded-2xl p-6 border" style={{ background: BASE_DEEP, borderColor: `${GOLD}30` }}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: `linear-gradient(135deg, ${GOLD}, ${GOLD_DEEP})` }}>
                  <PawPrint size={18} color={BASE_DEEP} />
                </div>
                <p style={{ fontFamily: DISPLAY, color: CREAM }} className="font-bold text-lg">{tr.name}</p>
              </div>
              <p style={{ color: `${CREAM}b0`, fontFamily: SANS }} className="text-sm leading-relaxed mb-4">{tr.role}</p>
              <a href={`tel:${tr.phone}`} style={{ color: GOLD, fontFamily: SANS }} className="inline-flex items-center gap-2 text-sm font-semibold hover:underline">
                <Phone size={14} />
                {tr.phone}
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── Programs & Pricing ──────────────────────────────────────────────────────

function ProgramsBand() {
  return (
    <section id="programs" className="py-24 px-6" style={{ background: BASE_DEEP }}>
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <p style={{ color: GOLD, fontFamily: SANS }} className="text-xs font-bold uppercase tracking-[0.25em] mb-3">Programs & Pricing</p>
          <h2 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-3xl md:text-4xl font-bold uppercase">Training For Every Stage</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {PROGRAM_GROUPS.map((group, gi) => (
            <div key={gi} className="rounded-2xl p-6 border" style={{ background: BASE, borderColor: `${GOLD}25` }}>
              <p style={{ fontFamily: DISPLAY, color: GOLD }} className="font-bold text-sm uppercase tracking-wide mb-4">{group.title}</p>
              <div className="space-y-3">
                {group.tiers.map((tier, ti) => (
                  <div key={ti} className="flex items-start justify-between gap-3 pb-3" style={{ borderBottom: ti < group.tiers.length - 1 ? `1px solid ${GOLD}18` : 'none' }}>
                    <div>
                      <p style={{ color: CREAM, fontFamily: SANS }} className="text-sm font-semibold">{tier.name}</p>
                      <p style={{ color: `${CREAM}80`, fontFamily: SANS }} className="text-xs mt-0.5">{tier.detail}</p>
                    </div>
                    <p style={{ color: GOLD, fontFamily: DISPLAY }} className="font-bold text-sm whitespace-nowrap">{tier.price}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p style={{ color: `${CREAM}90`, fontFamily: SANS }} className="text-center text-sm mt-10">
          Search and rescue training also available. Program availability is limited — evaluation may be required for dogs with behavioral concerns.
        </p>
      </div>
    </section>
  )
}

// ─── Commands We Teach ───────────────────────────────────────────────────────

function CommandsBand() {
  return (
    <section className="py-20 px-6" style={{ background: BASE }}>
      <div className="max-w-4xl mx-auto text-center">
        <p style={{ color: GOLD, fontFamily: SANS }} className="text-xs font-bold uppercase tracking-[0.25em] mb-3">Foundational Commands</p>
        <h2 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-3xl font-bold uppercase mb-10">What Every Dog Learns</h2>
        <div className="flex flex-wrap justify-center gap-3">
          {COMMANDS.map((cmd, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold"
              style={{ background: BASE_DEEP, color: CREAM, border: `1px solid ${GOLD}35` }}
            >
              <PawPrint size={14} color={GOLD} />
              {cmd}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── Testimonials ─────────────────────────────────────────────────────────────

const TESTIMONIALS = [
  { quote: 'The most experienced, professional K9 trainer we’ve worked with — our dog’s confidence completely turned around.', author: 'Local client' },
  { quote: 'You can tell they care about the dog learning, not just the paycheck. Stayed late to work through a tough session with us.', author: 'Boot camp parent' },
  { quote: 'Made a real difference in just one class — finally understand how to communicate with our dog.', author: 'Group class attendee' },
]

function TestimonialsBand() {
  return (
    <section className="py-24 px-6" style={{ background: BASE_DEEP }}>
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <p style={{ color: GOLD, fontFamily: SANS }} className="text-xs font-bold uppercase tracking-[0.25em] mb-3">Client Reviews</p>
          <h2 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-3xl font-bold uppercase">Trusted Across Central Florida</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t, i) => (
            <div key={i} className="rounded-2xl p-6 border" style={{ background: BASE, borderColor: `${GOLD}25` }}>
              <div className="flex gap-0.5 mb-3">
                {[...Array(5)].map((_, j) => <Star key={j} size={14} fill={GOLD} color={GOLD} />)}
              </div>
              <p style={{ color: CREAM, fontFamily: SANS }} className="text-sm leading-relaxed italic mb-3">&ldquo;{t.quote}&rdquo;</p>
              <p style={{ color: `${CREAM}70`, fontFamily: SANS }} className="text-xs">{t.author}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── FAQ ─────────────────────────────────────────────────────────────────────

const FAQ = [
  { q: 'Do I need to schedule an evaluation first?', a: 'An Initial Consultation Evaluation ($150) is required before beginning any private training program. It’s waived if you book a training package the same day.' },
  { q: 'Is program availability limited?', a: 'Yes — boot camp and private program spots are limited, and an evaluation may be required for dogs with behavioral concerns before scheduling.' },
  { q: 'Who do I contact to schedule Boot Camp or Agility?', a: 'Chris Wallace handles scheduling for Boot Camp and Agility — call 407-922-2388.' },
]

function FaqBand() {
  return (
    <section className="py-24 px-6" style={{ background: BASE }}>
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-3xl font-bold uppercase text-center mb-12">Common Questions</h2>
        <div className="space-y-6">
          {FAQ.map((f, i) => (
            <div key={i} className="pb-6" style={{ borderBottom: i < FAQ.length - 1 ? `1px solid ${GOLD}22` : 'none' }}>
              <p style={{ color: GOLD, fontFamily: SANS }} className="font-bold text-sm mb-2">{f.q}</p>
              <p style={{ color: `${CREAM}b0`, fontFamily: SANS }} className="text-sm leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── CTA banner ──────────────────────────────────────────────────────────────

function CtaBand({ data }: { data: PageData }) {
  return (
    <section className="py-20 px-6 text-center" style={{ background: GRADIENT }}>
      <div className="max-w-2xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: CREAM }} className="text-3xl font-bold uppercase mb-4">Ready to Start Training?</h2>
        <p style={{ color: `${CREAM}c0`, fontFamily: SANS }} className="mb-9 text-sm">
          Serving {data.city}, {data.state} and surrounding areas
        </p>
        <GoldCta href={`tel:${data.phone}`}>
          <Phone size={18} />
          {data.hero.cta}
        </GoldCta>
      </div>
    </section>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function DogTrainingK9Standard({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: BASE, color: CREAM }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${BASE}ee`, borderColor: `${GOLD}25` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: CREAM }} className="font-bold text-lg tracking-tight uppercase">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: `linear-gradient(135deg, ${GOLD}, ${GOLD_DEEP})`, color: BASE_DEEP }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-transform hover:scale-105"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <Hero data={data} />
      <AugustSpecialBand />
      <TrainersBand />
      <ProgramsBand />
      <CommandsBand />
      <TestimonialsBand />
      <FaqBand />
      <CtaBand data={data} />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${CREAM}60`, borderTop: `1px solid ${GOLD}20` }}>
        <Clock size={12} className="inline mr-1.5 -mt-0.5" />
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
