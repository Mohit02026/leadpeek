import { useEffect, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import { Phone, Sparkles, ShieldCheck, CheckCircle2, Clock, Eye } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import FramedObject from '../shared/hero/FramedObject'
import type { SectionPalette } from '../shared/sections/types'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import Accordion from '../shared/sections/faq/Accordion'
import Integrated from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const INDIGO = '#0B1126'
const STEEL = '#1E3A8A'
const SKY = '#93C5FD'
const FROST = '#EAF0FF'
const PUPIL = '#040611'

// Shared palette reused across every below-the-fold section component so the
// generic layouts still read as this template's own identity.
const palette: SectionPalette = {
  accent: STEEL,
  accent2: SKY,
  text: FROST,
  textMuted: `${FROST}99`,
  surface: `${FROST}08`,
  surfaceBorder: `${FROST}14`,
  pageBg: INDIGO,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

// ─── SVG eye reveal — flat vector illustration, no WebGL ────────────────────
// This is a genuinely different technique from the Cinematic tier's WebGL
// depth-of-field pass: instead of a real lens-blur render, a CSS `filter:
// blur()` transition is looped on the whole illustration (ambient, not
// scroll-linked), independently designed for SVG's Y-down coordinate space
// rather than reusing any 3D position/size formula from Cinematic.tsx.

function EyeIllustration({ blurred }: { blurred: boolean }) {
  return (
    <svg viewBox="0 0 200 130" className="w-full h-full overflow-visible">
      <defs>
        <linearGradient id="opt-dyn-sclera" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor={FROST} />
        </linearGradient>
        <radialGradient id="opt-dyn-iris" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor={SKY} />
          <stop offset="65%" stopColor={STEEL} />
          <stop offset="100%" stopColor="#132456" />
        </radialGradient>
      </defs>

      {/* Almond eye outline */}
      <path
        d="M6 65 C 40 15, 160 15, 194 65 C 160 115, 40 115, 6 65 Z"
        fill="url(#opt-dyn-sclera)"
        stroke={`${INDIGO}22`}
        strokeWidth="1.5"
      />
      {/* Iris */}
      <circle cx="100" cy="65" r="32" fill="url(#opt-dyn-iris)" />
      <circle cx="100" cy="65" r="32" fill="none" stroke={SKY} strokeWidth="1" opacity="0.6" />
      {/* Pupil */}
      <circle cx="100" cy="65" r="13" fill={PUPIL} />
      {/* Catchlight */}
      <circle cx="90" cy="54" r="6" fill="#FFFFFF" opacity="0.85" />
      {/* Upper lid line for a touch of shape without any lathe/revolve trick —
          this is a flat SVG stroke, not a 3D geometry construction */}
      <path d="M10 63 C 44 22, 156 22, 190 63" fill="none" stroke={`${INDIGO}33`} strokeWidth="2" />
      <g style={{ filter: blurred ? 'blur(7px)' : 'blur(0px)', transition: 'filter 1.8s ease-in-out' }}>
        <circle cx="100" cy="65" r="46" fill="none" stroke={SKY} strokeWidth="0.75" opacity="0.35" />
      </g>
    </svg>
  )
}

function FocusLoop() {
  const reducedMotion = usePrefersReducedMotion()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inView = useInView(wrapperRef, { once: true, amount: 0.4 })
  const [blurred, setBlurred] = useState(true)

  useEffect(() => {
    if (!inView || reducedMotion) {
      if (reducedMotion) setBlurred(false)
      return
    }
    let cancelled = false
    let timer: number
    const loop = (nextBlurred: boolean) => {
      if (cancelled) return
      setBlurred(nextBlurred)
      timer = window.setTimeout(() => loop(!nextBlurred), nextBlurred ? 1900 : 2600)
    }
    loop(true)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [inView, reducedMotion])

  return (
    <div ref={wrapperRef} className="relative w-full max-w-md mx-auto aspect-[200/130]">
      {/* Ambient bokeh dots behind the eye — blur/sharpen in the same loop so
          the "uncorrected → corrected vision" story reads clearly */}
      <BokehBackdrop blurred={blurred} />
      <div className="relative z-10 w-full h-full drop-shadow-2xl">
        <EyeIllustration blurred={blurred} />
      </div>
    </div>
  )
}

function BokehBackdrop({ blurred }: { blurred: boolean }) {
  const dots = [
    { left: '8%', top: '15%', size: 22, color: SKY },
    { left: '85%', top: '20%', size: 16, color: STEEL },
    { left: '15%', top: '78%', size: 18, color: STEEL },
    { left: '90%', top: '72%', size: 24, color: SKY },
    { left: '50%', top: '5%', size: 14, color: SKY },
    { left: '48%', top: '92%', size: 16, color: STEEL },
  ]
  return (
    <div className="absolute inset-0 pointer-events-none">
      {dots.map((d, i) => (
        <span
          key={i}
          className="absolute rounded-full"
          style={{
            left: d.left,
            top: d.top,
            width: d.size,
            height: d.size,
            background: d.color,
            opacity: 0.55,
            filter: blurred ? 'blur(6px)' : 'blur(1px)',
            transition: 'filter 1.8s ease-in-out',
          }}
        />
      ))}
    </div>
  )
}

// ─── Hero visual — atmosphere backdrop + the SVG eye illustration, sized to
// fill FramedObject's bounded frame instead of the old full-bleed section ───

function HeroVisual() {
  return (
    <div
      className="relative w-full h-full flex items-center justify-center p-6"
      style={{ background: `radial-gradient(ellipse at 25% 30%, ${STEEL}26, transparent 60%), radial-gradient(ellipse at 75% 70%, ${SKY}17, transparent 60%), ${INDIGO}` }}
    >
      <FocusLoop />
    </div>
  )
}

// ─── Hero copy (DOM sibling, rendered beside the framed visual) ─────────────
// NOTE: left-aligned (not centered) now that it sits next to FramedObject's
// bounded viewfinder instead of floating over a full-bleed scene.

function HeroCopy({ data }: { data: PageData }) {
  const trustBadges = [
    { label: 'Licensed optometrist', icon: ShieldCheck },
    { label: 'Same-day exams available', icon: Clock },
    { label: 'Most insurance accepted', icon: CheckCircle2 },
  ]
  return (
    <div className="text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${STEEL}70`, background: `${STEEL}22`, color: SKY }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-bold leading-[1.05] mb-6 tracking-tight">{data.hero.headline}</h1>
      <p style={{ color: `${FROST}b3` }} className="text-lg mb-7 leading-relaxed">{data.hero.subheadline}</p>
      <Integrated badges={trustBadges} palette={palette} />
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ background: STEEL }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ borderColor: `${FROST}40`, color: FROST }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: INDIGO, color: FROST }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${INDIGO}cc`, borderColor: `${FROST}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: FROST }} className="font-bold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: STEEL }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — SVG blur-loop reveal, composed inside a bounded viewfinder
          frame beside left-aligned copy */}
      <FramedObject palette={palette} visual={<HeroVisual />} copy={<HeroCopy data={data} />} />

      {/* Services */}
      <AlternatingRows
        items={data.services}
        palette={palette}
        icons={[Eye, ShieldCheck, Sparkles, CheckCircle2]}
        title="Clarity, Care & Confidence"
        subtitle={`Eye care services for ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits */}
      <ComparisonTable
        items={data.benefits}
        palette={palette}
        businessName={data.business_name}
        title={`Why ${data.city} Trusts Us`}
      />

      {/* Process */}
      <StepWheel items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Patients Say" />

      {/* FAQ */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner */}
      <SplitDecorative
        headline="See Life More Clearly"
        subline={`Serving ${data.city}, ${data.state} — licensed optometrist, same-day exams`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${FROST}66`, borderTop: `1px solid ${FROST}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
