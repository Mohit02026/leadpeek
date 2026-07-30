import { motion, useReducedMotion } from 'framer-motion'
import { Phone, ShieldCheck, Star, BadgeCheck, Leaf, Clock, Bug } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import type { SectionPalette } from '../shared/sections/types'
import FramedObject from '../shared/hero/FramedObject'
import BentoGrid from '../shared/sections/services/BentoGrid'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import StepWheel from '../shared/sections/process/StepWheel'
import TestimonialGridCards from '../shared/sections/testimonials/GridCards'
import Accordion from '../shared/sections/faq/Accordion'
import TrustBadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const OFFWHITE = '#F7F7F5'
const SHIELD = '#2FBF8F'
const INK = '#1A1A1A'
const ACCENT_TEXT = '#1a8f6b'

const palette: SectionPalette = {
  accent: ACCENT_TEXT,
  accent2: SHIELD,
  text: INK,
  textMuted: `${INK}99`,
  surface: `${INK}05`,
  surfaceBorder: `${INK}12`,
  pageBg: OFFWHITE,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [ShieldCheck, Leaf, Bug, BadgeCheck, Clock]

const TRUST_BADGES: TrustBadgeDef[] = [
  { label: 'Licensed & Insured', icon: BadgeCheck },
  { label: '5,200+ Homes Protected', icon: ShieldCheck },
  { label: '640+ 5-Star Reviews', icon: Star },
  { label: '24-Hour Response', icon: Clock },
]

// ─── Flat SVG house + pulsing shield ring hero ───────────────────────────────
// Genuinely different execution from Cinematic's WebGL dome: a hand-built SVG
// illustration, no Three.js/WebGL anywhere in this file.

const RING_RADIUS = 150
const CENTER_X = 250
const CENTER_Y = 250

interface PestDef {
  id: number
  startAngle: number
  delay: number
  duration: number
}

const PESTS: PestDef[] = [
  { id: 0, startAngle: 25, delay: 0, duration: 5.5 },
  { id: 1, startAngle: 155, delay: 1.8, duration: 6.2 },
  { id: 2, startAngle: 260, delay: 3.4, duration: 5.8 },
]

/** Abstract pest: a small dark capsule, never a detailed/realistic bug. */
function AbstractPestDot({ pest, reducedMotion }: { pest: PestDef; reducedMotion: boolean }) {
  const outerRadius = 230
  const startX = CENTER_X + Math.cos((pest.startAngle * Math.PI) / 180) * outerRadius
  const startY = CENTER_Y + Math.sin((pest.startAngle * Math.PI) / 180) * outerRadius
  const endX = CENTER_X + Math.cos((pest.startAngle * Math.PI) / 180) * (RING_RADIUS + 2)
  const endY = CENTER_Y + Math.sin((pest.startAngle * Math.PI) / 180) * (RING_RADIUS + 2)

  if (reducedMotion) return null

  return (
    <motion.ellipse
      cx={startX}
      cy={startY}
      rx={5}
      ry={2.6}
      fill={INK}
      opacity={0}
      transform={`rotate(${pest.startAngle + 180}, ${startX}, ${startY})`}
      animate={{
        cx: [startX, endX],
        cy: [startY, endY],
        opacity: [0, 0.55, 0.55, 0],
        scale: [1, 1, 1, 0.3],
      }}
      transition={{
        duration: pest.duration,
        delay: pest.delay,
        repeat: Infinity,
        repeatDelay: 1.2,
        ease: 'easeIn',
        times: [0, 0.6, 0.85, 1],
      }}
    />
  )
}

function ShieldHeroIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div className="relative w-full h-full">
      <svg viewBox="0 0 500 500" className="w-full h-full">
        <defs>
          <filter id="ringGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* pulsing shield ring */}
        <motion.circle
          cx={CENTER_X}
          cy={CENTER_Y}
          r={RING_RADIUS}
          fill="none"
          stroke={SHIELD}
          strokeWidth={2.5}
          filter="url(#ringGlow)"
          animate={
            reducedMotion
              ? undefined
              : { scale: [1, 1.035, 1], opacity: [0.55, 0.9, 0.55] }
          }
          transition={
            reducedMotion ? undefined : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
          }
          style={{ transformOrigin: `${CENTER_X}px ${CENTER_Y}px`, opacity: reducedMotion ? 0.7 : undefined }}
        />
        {/* faint secondary ring for depth */}
        <circle cx={CENTER_X} cy={CENTER_Y} r={RING_RADIUS - 14} fill="none" stroke={SHIELD} strokeOpacity={0.18} strokeWidth={1} />

        {/* abstract pests dissolving at the ring boundary */}
        {PESTS.map((p) => (
          <AbstractPestDot key={p.id} pest={p} reducedMotion={!!reducedMotion} />
        ))}

        {/* house silhouette — box + triangle roof, minimal geometric style */}
        <g>
          <rect x={CENTER_X - 70} y={CENTER_Y - 10} width={140} height={100} rx={4} fill={OFFWHITE} stroke={INK} strokeWidth={2.5} />
          <path
            d={`M ${CENTER_X - 88} ${CENTER_Y - 8} L ${CENTER_X} ${CENTER_Y - 78} L ${CENTER_X + 88} ${CENTER_Y - 8} Z`}
            fill="#e4e4df"
            stroke={INK}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <rect x={CENTER_X - 18} y={CENTER_Y + 46} width={36} height={44} rx={2} fill={INK} />
          <rect x={CENTER_X - 46} y={CENTER_Y + 14} width={26} height={26} rx={2} fill={SHIELD} fillOpacity={0.55} stroke={INK} strokeWidth={1.5} />
          <rect x={CENTER_X + 20} y={CENTER_Y + 14} width={26} height={26} rx={2} fill={SHIELD} fillOpacity={0.55} stroke={INK} strokeWidth={1.5} />
        </g>
      </svg>
    </div>
  )
}

// ─── Hero copy — left-aligned to sit beside the FramedObject visual ─────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left" style={{ color: INK }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SHIELD}55`, background: `${SHIELD}14`, color: ACCENT_TEXT }}
      >
        <ShieldCheck size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${INK}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: SHIELD }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-105 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${INK}30`, color: INK }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-black/5 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  const reducedMotion = useReducedMotion()

  return (
    <div style={{ fontFamily: SANS, background: OFFWHITE, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${OFFWHITE}cc`, borderColor: `${INK}12` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: SHIELD }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-105"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H4 FramedObject: flat SVG house + pulsing shield ring contained
          in a bordered window, copy flowing beside it (unchanged illustration) */}
      <FramedObject
        palette={palette}
        minHeight="100vh"
        frameSide="right"
        copy={<HeroCopy data={data} />}
        visual={
          <div
            className="w-full h-full flex items-center justify-center"
            style={{ background: `radial-gradient(ellipse at 50% 55%, ${SHIELD}22, transparent 60%), ${OFFWHITE}` }}
          >
            <ShieldHeroIllustration reducedMotion={!!reducedMotion} />
          </div>
        }
      />

      {/* Trust strip — TR2 BadgeRow (icon + label, adapted from the same numeric stats) */}
      <TrustBadgeRow badges={TRUST_BADGES} palette={palette} />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        id="services"
        items={data.services}
        palette={palette}
        icons={SERVICE_ICONS}
        title="Protection, Perimeter to Pantry"
        subtitle={`Pest control services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B3 ComparisonTable */}
      <ComparisonTable
        items={data.benefits}
        palette={palette}
        businessName={data.business_name}
        title={`Why ${data.city} Trusts Us`}
      />

      {/* Process — P3 StepWheel */}
      <StepWheel items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T1 GridCards */}
      <TestimonialGridCards items={data.testimonials} palette={palette} title="What Homeowners Say" />

      {/* FAQ — F2 Accordion */}
      <Accordion items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        palette={palette}
        headline="Ready for a Protected Home?"
        subline={`Serving ${data.city}, ${data.state} — free inspection, fast scheduling`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${INK}66`, borderTop: `1px solid ${INK}12` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
