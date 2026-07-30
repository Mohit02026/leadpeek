import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, BadgeCheck, Gift, CalendarClock, Star } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'

// ─── GENERAL TEMPLATE — "Champagne Confetti" ────────────────────────────────
// Second on-demand spa redesign attempt (see GENERAL_TEMPLATES in
// data/templates.ts). First attempt ("Bubbles & Light") landed too soft,
// with weak animation and section layouts recycled from the shared library —
// this one is a from-scratch bespoke build addressing all three: saturated
// coral/gold gradient (not pale), a continuous falling-confetti/sequin
// shimmer animation (not slow drifting bubbles), and every section hand-built
// for this template rather than importing shared/sections components.

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CREAM = '#FFF3E9'
const CREAM_TEXT = '#FFF8F1'
const INK = '#2B1810'
const CORAL = '#FF4D6D'
const CORAL_DEEP = '#E8395A'
const GOLD = '#E8A93F'
const BAND_PINK = '#FFE1E8'

const GRADIENT = `linear-gradient(135deg, ${CORAL_DEEP} 0%, ${CORAL} 45%, ${GOLD} 100%)`

const trustBadges = [
  { label: 'Licensed Massage & Esthetic Therapists', icon: BadgeCheck },
  { label: 'Spa Packages & Gift Cards', icon: Gift },
  { label: 'By Appointment Only', icon: CalendarClock },
]

// Ref-based variant for the Canvas2D loop below — needs a value it can read
// inside a requestAnimationFrame callback without re-subscribing the effect.
// The WebGL disco ball further down mounts through PerfShell instead, which
// already refuses to activate under prefers-reduced-motion — no separate
// check needed there.
function useReducedMotionRef() {
  const ref = useRef(false)
  useEffect(() => {
    ref.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])
  return ref
}

// ─── Confetti/sequin field — every piece gets its own randomized size, fall
// speed, sway amplitude/frequency/phase, spin speed, color mix (coral/gold/
// cream) and shimmer-glint phase. Falls continuously top to bottom, wrapping
// back to the top — a genuinely different mechanic from the bubbles-rising
// idea (hard rule: no repeat of a mechanic already used elsewhere in this
// template set). Canvas2D only, sized via ResizeObserver against the real
// container — no fixed logical drawing box, no ctx.scale (StrictMode-safe
// via ctx.setTransform). ─────────────────────────────────────────────────────

interface Confetto {
  xFrac: number
  size: number
  fallSpeed: number
  fallOffset: number
  swayAmp: number
  swayFreq: number
  swayPhase: number
  spinSpeed: number
  spinPhase: number
  colorMix: number
  shimmerFreq: number
  shimmerPhase: number
}

const CONFETTI_COUNT = 34

function buildConfetti(): Confetto[] {
  return Array.from({ length: CONFETTI_COUNT }, () => ({
    xFrac: Math.random(),
    size: 5 + Math.random() * 9,
    fallSpeed: 0.05 + Math.random() * 0.09,
    fallOffset: Math.random(),
    swayAmp: 14 + Math.random() * 30,
    swayFreq: 0.2 + Math.random() * 0.5,
    swayPhase: Math.random() * Math.PI * 2,
    spinSpeed: 0.6 + Math.random() * 2.2,
    spinPhase: Math.random() * Math.PI * 2,
    colorMix: Math.random(),
    shimmerFreq: 1.2 + Math.random() * 1.8,
    shimmerPhase: Math.random() * Math.PI * 2,
  }))
}

function confettoColor(mix: number): string {
  if (mix < 0.34) return GOLD
  if (mix < 0.67) return '#fff'
  return CORAL
}

// ─── Champagne fizz — sparse, fast, small bubbles rising behind the confetti,
// purely a background texture layer (the literal "champagne" half of the
// name — the confetti alone read as too flat/simple on its own). ────────────

interface Fizz {
  xFrac: number
  size: number
  speed: number
  riseOffset: number
  swayAmp: number
  swayFreq: number
  swayPhase: number
  opacity: number
}

const FIZZ_COUNT = 44

function buildFizz(): Fizz[] {
  return Array.from({ length: FIZZ_COUNT }, () => ({
    xFrac: Math.random(),
    size: 1.5 + Math.random() * 3.5,
    speed: 0.09 + Math.random() * 0.16,
    riseOffset: Math.random(),
    swayAmp: 4 + Math.random() * 10,
    swayFreq: 0.4 + Math.random() * 0.8,
    swayPhase: Math.random() * Math.PI * 2,
    opacity: 0.25 + Math.random() * 0.4,
  }))
}

// ─── Confetti cannon — the actual "cool animation": every few seconds a
// burst of particles launches from alternating bottom corners with real
// gravity-arc physics (velocity integrated per-frame, not a phase formula),
// tumbling and fading as they fly. A pooled array of reusable slots (same
// pattern as the pool-based ripple field elsewhere in this template set) so
// overlapping bursts each get independent particles instead of one shared
// state resetting. ───────────────────────────────────────────────────────────

interface BurstParticle {
  active: boolean
  x: number
  y: number
  vx: number
  vy: number
  age: number
  maxLife: number
  size: number
  rot: number
  rotSpeed: number
  colorMix: number
}

const BURST_POOL_SIZE = 160
const BURST_INTERVAL = 2.6
const PARTICLES_PER_BURST = 24
const GRAVITY = 260

function buildBurstPool(): BurstParticle[] {
  return Array.from({ length: BURST_POOL_SIZE }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, maxLife: 0, size: 0, rot: 0, rotSpeed: 0, colorMix: 0,
  }))
}

function fireBurst(pool: BurstParticle[], originX: number, h: number, aimSign: number) {
  let fired = 0
  for (const p of pool) {
    if (p.active || fired >= PARTICLES_PER_BURST) continue
    const angle = -Math.PI / 2 + aimSign * (0.25 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.3
    const speed = 260 + Math.random() * 220
    p.active = true
    p.x = originX
    p.y = h + 10
    p.vx = Math.cos(angle) * speed
    p.vy = Math.sin(angle) * speed
    p.age = 0
    p.maxLife = 1.6 + Math.random() * 0.8
    p.size = 5 + Math.random() * 8
    p.rot = Math.random() * Math.PI * 2
    p.rotSpeed = (Math.random() - 0.5) * 8
    p.colorMix = Math.random()
    fired++
  }
}

function drawSpotlights(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const r = Math.max(w, h) * 0.5
  const x1 = w * (0.5 + 0.3 * Math.sin(t * 0.15))
  const y1 = h * (0.32 + 0.16 * Math.cos(t * 0.11))
  const g1 = ctx.createRadialGradient(x1, y1, 0, x1, y1, r * 0.85)
  g1.addColorStop(0, 'rgba(255,255,255,0.16)')
  g1.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g1
  ctx.fillRect(0, 0, w, h)

  const x2 = w * (0.5 + 0.32 * Math.cos(t * 0.09 + 2.1))
  const y2 = h * (0.62 + 0.2 * Math.sin(t * 0.13 + 1))
  const g2 = ctx.createRadialGradient(x2, y2, 0, x2, y2, r * 0.75)
  g2.addColorStop(0, 'rgba(232,169,63,0.22)')
  g2.addColorStop(1, 'rgba(232,169,63,0)')
  ctx.fillStyle = g2
  ctx.fillRect(0, 0, w, h)
}

function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const piecesRef = useRef<Confetto[]>(buildConfetti())
  const fizzRef = useRef<Fizz[]>(buildFizz())
  const burstPoolRef = useRef<BurstParticle[]>(buildBurstPool())
  const lastBurstIndexRef = useRef(-1)
  const lastFrameTimeRef = useRef<number | null>(null)
  const reducedMotion = useReducedMotionRef()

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
      const last = lastFrameTimeRef.current
      const dt = last === null ? 0 : Math.min((timeMs - last) / 1000, 0.05)
      lastFrameTimeRef.current = timeMs

      ctx!.clearRect(0, 0, w, h)
      drawSpotlights(ctx!, w, h, t)

      // Champagne fizz — small rising bubbles, background layer
      for (const f of fizzRef.current) {
        const cycle = (f.riseOffset + t * f.speed) % 1
        const y = h + f.size * 2 - cycle * (h + f.size * 4)
        const x = f.xFrac * w + Math.sin(t * f.swayFreq + f.swayPhase) * f.swayAmp
        ctx!.globalAlpha = f.opacity
        ctx!.fillStyle = '#fff'
        ctx!.beginPath()
        ctx!.arc(x, y, f.size, 0, Math.PI * 2)
        ctx!.fill()
      }
      ctx!.globalAlpha = 1

      // Ambient falling confetti — continuous background drift
      for (const p of piecesRef.current) {
        const cycle = (p.fallOffset + t * p.fallSpeed) % 1
        const y = -p.size * 2 + cycle * (h + p.size * 4)
        const x = p.xFrac * w + Math.sin(t * p.swayFreq + p.swayPhase) * p.swayAmp
        const rot = t * p.spinSpeed + p.spinPhase
        const glint = 0.5 + 0.4 * Math.sin(t * p.shimmerFreq + p.shimmerPhase)

        ctx!.save()
        ctx!.translate(x, y)
        ctx!.rotate(rot)
        ctx!.globalAlpha = glint
        ctx!.fillStyle = confettoColor(p.colorMix)
        ctx!.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64)
        ctx!.restore()
      }

      // Confetti cannon — periodic gravity-arc bursts, the main "wow" beat
      const burstIndex = Math.floor(t / BURST_INTERVAL)
      if (burstIndex !== lastBurstIndexRef.current) {
        lastBurstIndexRef.current = burstIndex
        const fromLeft = burstIndex % 2 === 0
        fireBurst(burstPoolRef.current, fromLeft ? w * 0.08 : w * 0.92, h, fromLeft ? 1 : -1)
      }
      for (const b of burstPoolRef.current) {
        if (!b.active) continue
        b.age += dt
        if (b.age >= b.maxLife) { b.active = false; continue }
        b.vy += GRAVITY * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.rot += b.rotSpeed * dt
        const lifeT = b.age / b.maxLife
        const alpha = lifeT < 0.75 ? 1 : 1 - (lifeT - 0.75) / 0.25

        ctx!.save()
        ctx!.translate(b.x, b.y)
        ctx!.rotate(b.rot)
        ctx!.globalAlpha = Math.max(0, alpha)
        ctx!.fillStyle = confettoColor(b.colorMix)
        ctx!.fillRect(-b.size / 2, -b.size * 0.32, b.size, b.size * 0.64)
        ctx!.restore()
      }
      ctx!.globalAlpha = 1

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

// ─── Disco ball — the actual centerpiece requested after "too simple" 2D-only
// feedback: a real 3D faceted mirror ball (WebGL, via the project's existing
// three/@react-three/fiber stack — same tier of sophistication as the
// Cinematic templates, just applied to a one-off general build). Colored
// point lights orbit it independently of its own rotation, so light glints
// sweep across the facets continuously rather than just spinning uniformly
// lit. Reflections come from StudioEnvironment (locally-baked, no remote HDRI
// fetch — network-dependency-free per this codebase's established pattern).
// Deliberately NOT using @react-three/postprocessing Bloom — flagged as an
// unstable dependency in this project; the sparkle reads fine from real
// specular highlights + orbiting lights alone. ──────────────────────────────

function DiscoBallMesh() {
  const meshRef = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1.4, 2)
    geo.computeVertexNormals()
    return geo
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.4
  })

  return (
    <mesh ref={meshRef} geometry={geometry}>
      <meshPhysicalMaterial color="#ffffff" metalness={1} roughness={0.18} flatShading clearcoat={0.4} clearcoatRoughness={0.5} />
    </mesh>
  )
}

function DiscoLights() {
  const light1 = useRef<THREE.PointLight>(null)
  const light2 = useRef<THREE.PointLight>(null)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (light1.current) light1.current.position.set(Math.cos(t * 0.6) * 3.4, 1.2 + Math.sin(t * 0.5) * 0.6, Math.sin(t * 0.6) * 3.4)
    if (light2.current) light2.current.position.set(Math.cos(t * 0.42 + 2.3) * 3, -0.8, Math.sin(t * 0.42 + 2.3) * 3)
  })

  return (
    <>
      <pointLight ref={light1} color={CORAL} intensity={28} distance={9} />
      <pointLight ref={light2} color={GOLD} intensity={24} distance={9} />
      <pointLight position={[0, 2.5, 3]} color="#ffffff" intensity={16} />
    </>
  )
}

function DiscoScene() {
  return (
    <group>
      <ambientLight intensity={0.35} />
      <StudioEnvironment tint={GOLD} wallColor="#3A0F1E" />
      <DiscoLights />
      <DiscoBallMesh />
    </group>
  )
}

function DiscoBallPlaceholder() {
  return (
    <div className="w-full h-full rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.9), ${GOLD} 55%, ${CORAL_DEEP} 100%)` }} />
  )
}

function DiscoBallVisual() {
  return (
    <div className="w-48 h-48 md:w-60 md:h-60 mx-auto mb-8">
      <PerfShell placeholder={<DiscoBallPlaceholder />} minHeight="100%">
        <Canvas camera={{ position: [0, 0, 4.6], fov: 40 }} dpr={[1, 1.75]}>
          <DiscoScene />
        </Canvas>
      </PerfShell>
    </div>
  )
}

// ─── Hero ────────────────────────────────────────────────────────────────────

function HeroBadges() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mb-7">
      {trustBadges.map((b, i) => {
        const Icon = b.icon
        return (
          <span key={i} className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: CREAM_TEXT }}>
            <Icon size={14} />
            {b.label}
          </span>
        )
      })}
    </div>
  )
}

function ShimmerCta({ href, children, solid = true }: { href: string; children: React.ReactNode; solid?: boolean }) {
  return (
    <a
      href={href}
      className={solid ? 'spaconfetti-shimmer-cta' : ''}
      style={
        solid
          ? { background: '#fff', color: CORAL_DEEP }
          : { border: `2px solid ${CREAM_TEXT}55`, color: CREAM_TEXT }
      }
    >
      <span className="relative z-10 inline-flex items-center justify-center gap-2 font-bold px-8 py-4 rounded-full text-base">
        {children}
      </span>
    </a>
  )
}

function Hero({ data }: { data: PageData }) {
  return (
    <div className="relative overflow-hidden" style={{ minHeight: '100vh', background: GRADIENT }}>
      <div className="absolute inset-0">
        <ConfettiCanvas />
      </div>
      <div className="relative z-10 flex items-center justify-center px-6" style={{ minHeight: '100vh' }}>
        <div className="flex flex-col items-center text-center max-w-2xl">
          <DiscoBallVisual />
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold mb-6"
            style={{ background: 'rgba(255,255,255,0.18)', color: CREAM_TEXT, border: '1px solid rgba(255,255,255,0.3)' }}
          >
            <Star size={13} fill={GOLD} color={GOLD} />
            {data.tagline || 'Feel Good, Look Good'}
          </div>
          <HeroBadges />
          <h1
            style={{ fontFamily: DISPLAY, color: '#fff', textShadow: `0 4px 24px ${CORAL_DEEP}88` }}
            className="text-4xl md:text-6xl font-bold leading-[1.05] mb-6"
          >
            {data.hero.headline}
          </h1>
          <p style={{ fontFamily: SANS, color: CREAM_TEXT }} className="text-lg mb-10 leading-relaxed opacity-95">
            {data.hero.subheadline}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <ShimmerCta href={`tel:${data.phone}`}>
              <Phone size={18} />
              {data.hero.cta}
            </ShimmerCta>
            <ShimmerCta href="#services" solid={false}>
              Explore Treatments
            </ShimmerCta>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Services — scattered-tilt cards, alternating coral/gold accent edge ────

const CARD_TILTS = [-2.2, 1.8, -1.2, 2.6, -3, 1.4, -1.8, 2.2, -2.6, 1.2]

function ServicesBand({ items, city, state }: { items: string[]; city: string; state: string }) {
  return (
    <section id="services" className="py-24 px-6" style={{ background: CREAM }}>
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <p className="text-xs font-bold uppercase tracking-[0.25em] mb-3" style={{ color: CORAL_DEEP, fontFamily: SANS }}>Spa Services</p>
          <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl md:text-4xl font-semibold">Personalized care for {city}, {state}</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.filter(Boolean).map((s, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl p-6 shadow-sm hover:-translate-y-1 transition-transform duration-200"
              style={{
                borderLeft: `5px solid ${i % 2 === 0 ? CORAL : GOLD}`,
                transform: `rotate(${CARD_TILTS[i % CARD_TILTS.length]}deg)`,
              }}
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center mb-4 font-bold text-sm"
                style={{ background: i % 2 === 0 ? `${CORAL}1a` : `${GOLD}22`, color: i % 2 === 0 ? CORAL_DEEP : '#9C6B12' }}
              >
                {i + 1}
              </div>
              <p style={{ color: INK, fontFamily: SANS }} className="text-sm leading-relaxed font-medium">{s}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── Pull-quote — oversized script-style text with a shimmer-sweep gradient
// clip, over a full-bleed gradient band. The template's signature "wow" beat. ─

function PullQuoteBand({ quote }: { quote: string }) {
  return (
    <section className="relative py-24 px-6 overflow-hidden" style={{ background: GRADIENT }}>
      <div
        aria-hidden="true"
        style={{ fontFamily: DISPLAY, color: 'rgba(255,255,255,0.12)' }}
        className="absolute -top-6 left-1/2 -translate-x-1/2 text-[220px] font-bold select-none leading-none"
      >
        &ldquo;
      </div>
      <div className="relative max-w-3xl mx-auto text-center">
        <p
          className="spaconfetti-shimmer-text text-3xl md:text-5xl italic font-semibold leading-snug"
          style={{ fontFamily: DISPLAY }}
        >
          {quote.replace(/^"|"$/g, '')}
        </p>
      </div>
    </section>
  )
}

// ─── Benefits — spark-bullet list ────────────────────────────────────────────

function SparkIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <path d="M12 2 L14.2 9.5 L22 12 L14.2 14.5 L12 22 L9.8 14.5 L2 12 L9.8 9.5 Z" fill={GOLD} />
    </svg>
  )
}

function BenefitsBand({ items, city, businessName }: { items: string[]; city: string; businessName: string }) {
  return (
    <section className="py-24 px-6" style={{ background: '#fff' }}>
      <div className="max-w-4xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-12">
          Why {city} Trusts {businessName}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {items.filter(Boolean).map((b, i) => (
            <div key={i} className="flex items-start gap-3 p-4 rounded-xl" style={{ background: BAND_PINK }}>
              <SparkIcon />
              <p style={{ color: INK, fontFamily: SANS }} className="text-sm leading-relaxed">{b}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── Process — connected-node horizontal steps ──────────────────────────────

function ProcessBand({ items }: { items: string[] }) {
  return (
    <section className="py-24 px-6" style={{ background: BAND_PINK }}>
      <div className="max-w-5xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-16">Your Visit, Step by Step</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 relative">
          {items.filter(Boolean).map((step, i) => (
            <div key={i} className="text-center relative">
              <div
                className="w-12 h-12 rounded-full text-white font-bold text-lg flex items-center justify-center mx-auto mb-4"
                style={{ background: GRADIENT }}
              >
                {i + 1}
              </div>
              <p style={{ color: INK, fontFamily: SANS }} className="text-sm leading-relaxed">{step}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── Testimonials — scattered-tilt cards with gold star rows ────────────────

function TestimonialsBand({ items }: { items: string[] }) {
  return (
    <section className="py-24 px-6" style={{ background: CREAM }}>
      <div className="max-w-5xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-14">What Our Guests Say</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {items.filter(Boolean).map((t, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl p-6 shadow-sm"
              style={{ transform: `rotate(${CARD_TILTS[(i + 3) % CARD_TILTS.length]}deg)` }}
            >
              <div className="flex gap-0.5 mb-3">
                {[...Array(5)].map((_, j) => <Star key={j} size={14} fill={GOLD} color={GOLD} />)}
              </div>
              <p style={{ color: INK, fontFamily: SANS }} className="text-sm leading-relaxed italic">{t}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── FAQ — minimal static list ───────────────────────────────────────────────

function FaqBand({ items }: { items: PageData['faq'] }) {
  return (
    <section className="py-24 px-6" style={{ background: '#fff' }}>
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-12">Common Questions</h2>
        <div className="space-y-6">
          {items.map((f, i) => (
            <div key={i} className="pb-6" style={{ borderBottom: i < items.length - 1 ? `1px solid ${BAND_PINK}` : 'none' }}>
              <p style={{ color: CORAL_DEEP, fontFamily: SANS }} className="font-bold text-sm mb-2">{f.q}</p>
              <p style={{ color: 'rgba(43,24,16,0.7)', fontFamily: SANS }} className="text-sm leading-relaxed">{f.a}</p>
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
        <h2 style={{ fontFamily: DISPLAY, color: '#fff' }} className="text-3xl font-bold mb-4">Ready to Feel Amazing?</h2>
        <p style={{ color: CREAM_TEXT, fontFamily: SANS }} className="mb-9 text-sm opacity-90">
          Serving {data.city}, {data.state} — by appointment, gift cards available
        </p>
        <ShimmerCta href={`tel:${data.phone}`}>
          <Phone size={18} />
          {data.hero.cta}
        </ShimmerCta>
      </div>
    </section>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function SpaChampagneConfetti({ data }: { data: PageData }) {
  const heroQuote = data.testimonials.find(Boolean) ?? '"An unforgettable experience — the best spa day of my life."'

  return (
    <div style={{ fontFamily: SANS, background: CREAM, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}ee`, borderColor: `${INK}12` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GRADIENT, color: '#fff' }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-transform hover:scale-105"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      <Hero data={data} />
      <ServicesBand items={data.services} city={data.city} state={data.state} />
      <PullQuoteBand quote={heroQuote} />
      <BenefitsBand items={data.benefits} city={data.city} businessName={data.business_name} />
      <ProcessBand items={data.process_steps} />
      <TestimonialsBand items={data.testimonials} />
      <FaqBand items={data.faq} />
      <CtaBand data={data} />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(43,24,16,0.45)', borderTop: `1px solid ${INK}12` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>

      <style>{`
        .spaconfetti-shimmer-cta {
          position: relative;
          display: inline-flex;
          border-radius: 9999px;
          overflow: hidden;
          isolation: isolate;
        }
        .spaconfetti-shimmer-cta::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.55) 50%, transparent 70%);
          background-size: 220% 100%;
          animation: spaconfetti-sweep 2.8s ease-in-out infinite;
          z-index: 1;
          pointer-events: none;
        }
        @keyframes spaconfetti-sweep {
          0% { background-position: 150% 0; }
          100% { background-position: -50% 0; }
        }
        .spaconfetti-shimmer-text {
          background: linear-gradient(90deg, ${INK} 0%, ${INK} 35%, ${GOLD} 50%, ${INK} 65%, ${INK} 100%);
          background-size: 250% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: spaconfetti-text-sweep 4.5s linear infinite;
        }
        @keyframes spaconfetti-text-sweep {
          from { background-position: 200% 0; }
          to { background-position: -50% 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .spaconfetti-shimmer-cta::after { animation: none; }
          .spaconfetti-shimmer-text { animation: none; background-position: 0 0; }
        }
      `}</style>
    </div>
  )
}
