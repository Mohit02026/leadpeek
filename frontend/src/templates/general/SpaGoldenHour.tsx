import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Phone, BadgeCheck, Gift, CalendarClock, Sparkles, Star } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { PerfShell } from '../shared/PerfShell'
import { StudioEnvironment } from '../shared/StudioEnvironment'

// ─── GENERAL TEMPLATE — "Golden Hour" ───────────────────────────────────────
// Third on-demand spa redesign (see GENERAL_TEMPLATES in data/templates.ts).
// Deliberately a different register from the first two: not a "party" effect
// at all — a raw-WebGL liquid mesh-gradient background (the Stripe/Linear
// "premium SaaS" look, hand-rolled sine-noise, no Three.js needed for this
// layer) paired with a slowly rotating cut-glass gem centerpiece
// (meshPhysicalMaterial transmission, via the project's existing
// three/@react-three/fiber stack — same technique family as the Champagne
// Confetti disco ball, different material: glass/transmission vs.
// metal/reflective). Reads as "expensive and mesmerizing" rather than loud.

const DISPLAY = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const IVORY = '#FFF9F0'
const INK = '#2E1F2B'
const AMBER = '#E8A44C'
const ROSE_GOLD = '#D88A73'
const PLUM = '#4A2545'
const GLASS_TINT = '#F3C98A'

const trustBadges = [
  { label: 'Licensed Massage & Esthetic Therapists', icon: BadgeCheck },
  { label: 'Spa Packages & Gift Cards', icon: Gift },
  { label: 'By Appointment Only', icon: CalendarClock },
]

function usePrefersReducedMotionRef() {
  const ref = useRef(false)
  useEffect(() => {
    ref.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])
  return ref
}

function hexToVec3(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
}

// ─── Liquid mesh gradient — raw WebGL (no Three.js scene graph needed for a
// single fullscreen shaded quad; sized via the same ResizeObserver pattern
// used for every Canvas2D layer elsewhere in this template set, so it fills
// the real container exactly rather than a fixed logical box). Color blend
// driven by three overlapping sine-wave fields — smooth, organic, continuous
// motion, genuinely different mechanic from both prior templates' particles. ─

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

float wave(vec2 uv, float freq, float speed, vec2 dir) {
  return sin(dot(uv, dir) * freq + uTime * speed) * 0.5 + 0.5;
}

void main() {
  vec2 uv = vUv;
  uv.x *= uResolution.x / max(uResolution.y, 1.0);
  float n1 = wave(uv, 2.4, 0.30, vec2(1.0, 0.5));
  float n2 = wave(uv, 3.6, -0.21, vec2(-0.6, 1.0));
  float n3 = wave(uv, 1.6, 0.15, vec2(0.4, -0.8));
  vec3 col = mix(uColorA, uColorB, n1);
  col = mix(col, uColorC, clamp(n2 * n3 * 1.5, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function LiquidGradientCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = usePrefersReducedMotionRef()

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return
    const gl = canvas.getContext('webgl')
    if (!gl) return

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC)
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vert || !frag) return
    const program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vert)
    gl.attachShader(program, frag)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)

    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1])
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(program, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uTime = gl.getUniformLocation(program, 'uTime')
    const uResolution = gl.getUniformLocation(program, 'uResolution')
    const uColorA = gl.getUniformLocation(program, 'uColorA')
    const uColorB = gl.getUniformLocation(program, 'uColorB')
    const uColorC = gl.getUniformLocation(program, 'uColorC')

    const [ar, ag, ab] = hexToVec3(PLUM)
    const [br, bg, bb] = hexToVec3(AMBER)
    const [cr, cg, cb] = hexToVec3(ROSE_GOLD)
    gl.uniform3f(uColorA, ar, ag, ab)
    gl.uniform3f(uColorB, br, bg, bb)
    gl.uniform3f(uColorC, cr, cg, cb)

    let w = 0
    let h = 0
    function resize() {
      w = parent!.clientWidth
      h = parent!.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = Math.max(1, Math.round(w * dpr))
      canvas!.height = Math.max(1, Math.round(h * dpr))
      gl!.viewport(0, 0, canvas!.width, canvas!.height)
      gl!.uniform2f(uResolution, canvas!.width, canvas!.height)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(parent)
    resize()

    let raf = 0
    function draw(timeMs: number) {
      gl!.uniform1f(uTime, timeMs / 1000)
      gl!.drawArrays(gl!.TRIANGLES, 0, 6)
      if (!reducedMotion.current) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)

    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
      gl.deleteProgram(program)
      gl.deleteShader(vert)
      gl.deleteShader(frag)
      gl.deleteBuffer(buffer)
    }
  }, [reducedMotion])

  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden="true" />
}

// ─── Cut-glass gem centerpiece — meshPhysicalMaterial transmission (real
// glass refraction, not a transparency hack), slowly rotating on two axes.
// StudioEnvironment supplies reflections/refractions with zero remote HDRI
// dependency, same as the Champagne Confetti disco ball. ─────────────────────

function GemMesh() {
  const meshRef = useRef<THREE.Mesh>(null)
  const geometry = useMemo(() => new THREE.OctahedronGeometry(1.3, 0), [])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.32
      meshRef.current.rotation.x += delta * 0.09
    }
  })

  return (
    <mesh ref={meshRef} geometry={geometry}>
      <meshPhysicalMaterial
        color={GLASS_TINT}
        transmission={1}
        thickness={1.1}
        roughness={0.04}
        ior={1.52}
        envMapIntensity={1.8}
        clearcoat={1}
        clearcoatRoughness={0.05}
      />
    </mesh>
  )
}

function GemLights() {
  const light1 = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (light1.current) light1.current.position.set(Math.cos(t * 0.5) * 3, 1.5, Math.sin(t * 0.5) * 3)
  })
  return (
    <>
      <pointLight ref={light1} color={AMBER} intensity={22} distance={9} />
      <pointLight position={[0, 2, 3]} color="#ffffff" intensity={14} />
    </>
  )
}

function GemScene() {
  return (
    <group>
      <ambientLight intensity={0.4} />
      <StudioEnvironment tint={ROSE_GOLD} wallColor="#2A1730" />
      <GemLights />
      <GemMesh />
    </group>
  )
}

function GemPlaceholder() {
  return (
    <div className="w-full h-full rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.9), ${GLASS_TINT} 55%, ${ROSE_GOLD} 100%)`, opacity: 0.7 }} />
  )
}

function GemVisual() {
  return (
    <div className="w-44 h-44 md:w-56 md:h-56 mx-auto mb-8">
      <PerfShell placeholder={<GemPlaceholder />} minHeight="100%">
        <Canvas camera={{ position: [0, 0, 4.4], fov: 40 }} dpr={[1, 1.75]}>
          <GemScene />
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
          <span key={i} className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: IVORY }}>
            <Icon size={14} />
            {b.label}
          </span>
        )
      })}
    </div>
  )
}

function GlowCta({ href, children, solid = true }: { href: string; children: React.ReactNode; solid?: boolean }) {
  return (
    <a
      href={href}
      style={
        solid
          ? { background: `linear-gradient(135deg, ${AMBER}, ${ROSE_GOLD})`, color: PLUM, boxShadow: `0 8px 30px ${AMBER}55` }
          : { border: `2px solid ${IVORY}55`, color: IVORY }
      }
      className="inline-flex items-center justify-center gap-2 font-bold px-8 py-4 rounded-full text-base transition-transform hover:scale-[1.03]"
    >
      {children}
    </a>
  )
}

function Hero({ data }: { data: PageData }) {
  return (
    <div className="relative overflow-hidden" style={{ minHeight: '100vh', background: PLUM }}>
      <div className="absolute inset-0 opacity-90">
        <LiquidGradientCanvas />
      </div>
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 60%, ${IVORY} 100%)` }} />
      <div className="relative z-10 flex items-center justify-center px-6" style={{ minHeight: '100vh' }}>
        <div className="flex flex-col items-center text-center max-w-2xl">
          <GemVisual />
          <div
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold mb-6"
            style={{ background: 'rgba(255,255,255,0.15)', color: IVORY, border: '1px solid rgba(255,255,255,0.28)' }}
          >
            <Sparkles size={13} />
            {data.tagline || 'Feel Good, Look Good'}
          </div>
          <HeroBadges />
          <h1
            style={{ fontFamily: DISPLAY, color: '#fff', textShadow: `0 4px 24px ${PLUM}aa` }}
            className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6"
          >
            {data.hero.headline}
          </h1>
          <p style={{ fontFamily: SANS, color: IVORY }} className="text-lg mb-10 leading-relaxed opacity-95">
            {data.hero.subheadline}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <GlowCta href={`tel:${data.phone}`}>
              <Phone size={18} />
              {data.hero.cta}
            </GlowCta>
            <GlowCta href="#services" solid={false}>
              Explore Treatments
            </GlowCta>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Services — glass-morphism cards (backdrop-blur), gradient-ring numbers ──

function ServicesBand({ items, city, state }: { items: string[]; city: string; state: string }) {
  return (
    <section id="services" className="py-24 px-6" style={{ background: IVORY }}>
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <p className="text-xs font-bold uppercase tracking-[0.25em] mb-3" style={{ color: ROSE_GOLD, fontFamily: SANS }}>Spa Services</p>
          <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl md:text-4xl font-semibold">Personalized care for {city}, {state}</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.filter(Boolean).map((s, i) => (
            <div
              key={i}
              className="rounded-2xl p-6 border transition-transform duration-200 hover:-translate-y-1"
              style={{ background: 'rgba(255,255,255,0.6)', backdropFilter: 'blur(8px)', borderColor: `${ROSE_GOLD}30` }}
            >
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center mb-4 font-bold text-sm text-white"
                style={{ background: `linear-gradient(135deg, ${AMBER}, ${ROSE_GOLD})` }}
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

// ─── Pull-quote — soft parallax fade, oversized display serif, no shimmer
// (Champagne Confetti already owns that motif — this one leans on scale/blur
// entrance instead, matching the "mesmerizing, not loud" brief). ────────────

function PullQuoteBand({ quote }: { quote: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = ref.current
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { el.classList.add('goldenhour-quote-in'); obs.disconnect() } },
      { threshold: 0.4 }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  return (
    <section className="py-24 px-6" style={{ background: `linear-gradient(135deg, ${PLUM} 0%, #6b3560 100%)` }}>
      <div className="max-w-3xl mx-auto text-center">
        <div ref={ref} className="goldenhour-quote">
          <p style={{ fontFamily: DISPLAY, color: IVORY }} className="text-3xl md:text-5xl italic font-medium leading-snug">
            {quote.replace(/^"|"$/g, '')}
          </p>
        </div>
      </div>
    </section>
  )
}

// ─── Benefits — gradient-ring sparkle bullets ───────────────────────────────

function BenefitsBand({ items, city, businessName }: { items: string[]; city: string; businessName: string }) {
  return (
    <section className="py-24 px-6" style={{ background: '#fff' }}>
      <div className="max-w-4xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-12">
          Why {city} Trusts {businessName}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {items.filter(Boolean).map((b, i) => (
            <div key={i} className="flex items-start gap-3 p-4 rounded-xl" style={{ background: `${AMBER}0f` }}>
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ background: `linear-gradient(135deg, ${AMBER}, ${ROSE_GOLD})` }}
              >
                <Star size={12} color="#fff" fill="#fff" />
              </span>
              <p style={{ color: INK, fontFamily: SANS }} className="text-sm leading-relaxed">{b}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── Process — vertical gradient thread connecting steps ────────────────────

function ProcessBand({ items }: { items: string[] }) {
  return (
    <section className="py-24 px-6" style={{ background: `${ROSE_GOLD}0d` }}>
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-16">Your Visit, Step by Step</h2>
        <div className="relative pl-10">
          <div className="absolute left-[15px] top-2 bottom-2 w-0.5" style={{ background: `linear-gradient(${AMBER}, ${ROSE_GOLD})` }} />
          <div className="space-y-10">
            {items.filter(Boolean).map((step, i) => (
              <div key={i} className="relative">
                <div
                  className="absolute -left-10 w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs"
                  style={{ background: `linear-gradient(135deg, ${AMBER}, ${ROSE_GOLD})` }}
                >
                  {i + 1}
                </div>
                <p style={{ color: INK, fontFamily: SANS }} className="text-sm leading-relaxed pt-1">{step}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

// ─── Testimonials — glass cards over a warm tint band ───────────────────────

function TestimonialsBand({ items }: { items: string[] }) {
  return (
    <section className="py-24 px-6" style={{ background: IVORY }}>
      <div className="max-w-5xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-14">What Our Guests Say</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {items.filter(Boolean).map((t, i) => (
            <div key={i} className="bg-white rounded-2xl p-6 shadow-sm border" style={{ borderColor: `${ROSE_GOLD}25` }}>
              <div className="flex gap-0.5 mb-3">
                {[...Array(5)].map((_, j) => <Star key={j} size={14} fill={AMBER} color={AMBER} />)}
              </div>
              <p style={{ color: INK, fontFamily: SANS }} className="text-sm leading-relaxed italic">{t}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ─── FAQ ─────────────────────────────────────────────────────────────────────

function FaqBand({ items }: { items: PageData['faq'] }) {
  return (
    <section className="py-24 px-6" style={{ background: '#fff' }}>
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: INK }} className="text-3xl font-semibold text-center mb-12">Common Questions</h2>
        <div className="space-y-6">
          {items.map((f, i) => (
            <div key={i} className="pb-6" style={{ borderBottom: i < items.length - 1 ? `1px solid ${ROSE_GOLD}25` : 'none' }}>
              <p style={{ color: ROSE_GOLD, fontFamily: SANS }} className="font-bold text-sm mb-2">{f.q}</p>
              <p style={{ color: 'rgba(46,31,43,0.7)', fontFamily: SANS }} className="text-sm leading-relaxed">{f.a}</p>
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
    <section className="py-20 px-6 text-center" style={{ background: `linear-gradient(135deg, ${PLUM} 0%, #6b3560 100%)` }}>
      <div className="max-w-2xl mx-auto">
        <h2 style={{ fontFamily: DISPLAY, color: '#fff' }} className="text-3xl font-semibold mb-4">Ready to Feel Amazing?</h2>
        <p style={{ color: IVORY, fontFamily: SANS }} className="mb-9 text-sm opacity-90">
          Serving {data.city}, {data.state} — by appointment, gift cards available
        </p>
        <GlowCta href={`tel:${data.phone}`}>
          <Phone size={18} />
          {data.hero.cta}
        </GlowCta>
      </div>
    </section>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function SpaGoldenHour({ data }: { data: PageData }) {
  const heroQuote = data.testimonials.find(Boolean) ?? '"An unforgettable experience — the best spa day of my life."'

  return (
    <div style={{ fontFamily: SANS, background: IVORY, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${IVORY}ee`, borderColor: `${ROSE_GOLD}20` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: `linear-gradient(135deg, ${AMBER}, ${ROSE_GOLD})`, color: PLUM }}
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

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(46,31,43,0.45)', borderTop: `1px solid ${ROSE_GOLD}20` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>

      <style>{`
        .goldenhour-quote {
          opacity: 0;
          transform: scale(0.94);
          filter: blur(6px);
          transition: opacity 1s ease-out, transform 1s ease-out, filter 1s ease-out;
        }
        .goldenhour-quote-in {
          opacity: 1;
          transform: scale(1);
          filter: blur(0);
        }
        @media (prefers-reduced-motion: reduce) {
          .goldenhour-quote { opacity: 1; transform: none; filter: none; transition: none; }
        }
      `}</style>
    </div>
  )
}
