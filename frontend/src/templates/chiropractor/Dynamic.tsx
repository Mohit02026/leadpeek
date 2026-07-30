import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Phone, ShieldCheck, BadgeCheck, Activity, HeartPulse, Bone, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import AsymmetricAnchored from '../shared/hero/AsymmetricAnchored'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BoldTypography from '../shared/sections/cta/BoldTypography'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0C1A2E'
const NAVY_DEEP = '#080F1C'
const TENSION = '#F97316'
const CALM = '#06B6D4'
const SILVER = '#E8EAED'
const CLOUD = 'rgba(232,236,239,0.75)'

const palette: SectionPalette = {
  accent: CALM,
  accent2: TENSION,
  text: SILVER,
  textMuted: 'rgba(232,236,239,0.75)',
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Bone, Activity, HeartPulse, ShieldCheck, Sparkles, BadgeCheck]

const TRUST_STATS = [
  { label: 'Years in Practice', target: 16, suffix: '+' },
  { label: 'Patients Treated', target: 8400, suffix: '+' },
  { label: '5-Star Reviews', target: 720, suffix: '+' },
  { label: 'Insurance Plans Accepted', target: 30, suffix: '+' },
]

// ─── Flat SVG hero — a spine silhouette whose segments straighten one-by-one,
// tension dots fading from amber/red to a calm cyan (and fading out) as each
// vertebra locks into alignment. Pure SVG/CSS + Framer Motion, zero WebGL. ────

const VERTEBRA_COUNT = 9
const VIEW_W = 1000
const VIEW_H = 480
const CENTER_X = 500

interface Vertebra {
  y: number
  offsetX: number
  delay: number
  rx: number
  ry: number
}

// SVG y increases downward, so i=0 (t=0, smallest y) is the TOP of the
// illustration — cervical, smallest in real anatomy — and i=VERTEBRA_COUNT-1
// (t=1, largest y) is the BOTTOM — lumbar, largest. Tapering size plus a
// genuine double-curve (S-shape, not a single sine hump) is what makes this
// read as a spine instead of a column of identical pills.
function buildVertebrae(): Vertebra[] {
  const list: Vertebra[] = []
  for (let i = 0; i < VERTEBRA_COUNT; i++) {
    const t = i / (VERTEBRA_COUNT - 1)
    const y = 50 + t * (VIEW_H - 100)
    const offsetX = Math.sin(t * Math.PI * 2 + 0.15) * 56 * (1 - t * 0.35)
    const delay = t * 2.2
    const rx = 26 + t * 16
    const ry = rx * 0.5
    list.push({ y, offsetX, delay, rx, ry })
  }
  return list
}

function VertebraSegment({ v, reducedMotion }: { v: Vertebra; reducedMotion: boolean }) {
  const { y, offsetX, delay, rx, ry } = v
  const restX = CENTER_X + offsetX
  const alignedX = CENTER_X

  if (reducedMotion) {
    return (
      <g>
        <ellipse cx={alignedX} cy={y} rx={rx} ry={ry} fill={SILVER} opacity={0.92} />
        <circle cx={alignedX} cy={y} r={ry * 0.47} fill={CALM} opacity={0.5} />
      </g>
    )
  }

  return (
    <motion.g
      initial={{ x: restX - alignedX }}
      animate={{ x: [restX - alignedX, restX - alignedX, 0, 0] }}
      transition={{ duration: 5, times: [0, 0.15, 0.75, 1], delay, repeat: Infinity, repeatDelay: 0.8, ease: 'easeInOut' }}
    >
      <ellipse cx={alignedX} cy={y} rx={rx} ry={ry} fill={SILVER} opacity={0.94} />
      <motion.circle
        cx={alignedX}
        cy={y}
        r={ry * 0.47}
        initial={{ fill: TENSION, opacity: 1 }}
        animate={{ fill: [TENSION, TENSION, CALM, CALM], opacity: [1, 1, 0.9, 0.18] }}
        transition={{ duration: 5, times: [0, 0.15, 0.75, 1], delay, repeat: Infinity, repeatDelay: 0.8, ease: 'easeInOut' }}
        style={{ filter: `drop-shadow(0 0 6px ${CALM})` }}
      />
    </motion.g>
  )
}

function SpineHeroIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const vertebrae = useMemo(buildVertebrae, [])

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full"
    >
      <defs>
        <radialGradient id="spineGlow" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor={CALM} stopOpacity={0.14} />
          <stop offset="100%" stopColor={CALM} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="url(#spineGlow)" />
      {/* faint static spinal-canal guideline */}
      <line x1={CENTER_X} y1={40} x2={CENTER_X} y2={VIEW_H - 40} stroke={SILVER} strokeOpacity={0.12} strokeWidth={2} strokeDasharray="2 8" />
      {vertebrae.map((v, i) => (
        <VertebraSegment key={i} v={v} reducedMotion={reducedMotion} />
      ))}
    </svg>
  )
}

function DynamicHero({ data }: { data: PageData }) {
  const prefersReducedMotion = useReducedMotion()
  const [reducedMotionQuery, setReducedMotionQuery] = useState(false)

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotionQuery(mql.matches)
    const handler = (e: MediaQueryListEvent) => setReducedMotionQuery(e.matches)
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [])

  const reducedMotion = Boolean(prefersReducedMotion) || reducedMotionQuery

  return (
    <AsymmetricAnchored
      palette={palette}
      anchor="bottom-left"
      minHeight="85vh"
      visual={
        <div
          className="relative w-full h-full"
          style={{ background: `linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 55%, ${NAVY_DEEP} 100%)` }}
        >
          <SpineHeroIllustration reducedMotion={reducedMotion} />
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${CALM}55`, background: 'rgba(8,15,28,0.55)', color: CALM }}
      >
        <BadgeCheck size={13} />
        Licensed &amp; Board-Certified Chiropractic Care
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: SILVER }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: CLOUD }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: CALM }}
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
          Explore Treatments
        </a>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: SILVER }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(12,26,46,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: SILVER }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: CALM, color: NAVY }}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — asymmetric-anchored: flat SVG illustration fills the frame,
          copy anchored bottom-left. Vertebrae straighten in a staggered wave,
          tension dots fade amber → cyan and out. */}
      <DynamicHero data={data} />

      {/* Trust strip — TR1 CounterStrip */}
      <CounterStrip stats={TRUST_STATS} palette={palette} />

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        palette={palette}
        icons={SERVICE_ICONS}
        title="Care That Realigns You"
        subtitle={`Chiropractic treatments for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P1 VerticalNumbered */}
      <VerticalNumbered items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T4 SplitFeatured */}
      <SplitFeatured items={data.testimonials} palette={palette} title="What Patients Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA — C3 BoldTypography */}
      <BoldTypography
        headline="Ready to Feel Aligned Again?"
        subline={`Serving ${data.city}, ${data.state} — most insurance plans accepted, call now`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(232,236,239,0.4)', borderTop: '1px solid rgba(232,236,239,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
