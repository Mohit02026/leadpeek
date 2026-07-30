import { useEffect, useRef } from 'react'
import { motion, useInView, useAnimationControls } from 'framer-motion'
import { Phone, Sparkles, ShieldCheck, CheckCircle2, Smile } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import { usePrefersReducedMotion } from '../shared/PerfShell'
import SplitScreen from '../shared/hero/SplitScreen'
import Integrated from '../shared/sections/trust/Integrated'
import NumberedEditorial from '../shared/sections/services/NumberedEditorial'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import FeaturedCarousel from '../shared/sections/testimonials/FeaturedCarousel'
import StaticList from '../shared/sections/faq/StaticList'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0B1220'
const PORCELAIN = '#F7F5F2'
const BLUE = '#0EA5E9'
const CYAN = '#7DD3FC'
const STAIN = '#C9A66B'

const palette: SectionPalette = {
  accent: BLUE,
  accent2: CYAN,
  text: PORCELAIN,
  textMuted: `${PORCELAIN}b3`,
  surface: `${PORCELAIN}08`,
  surfaceBorder: `${PORCELAIN}14`,
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const TRUST_BADGES = [
  { label: 'Gentle, painless care', icon: Smile },
  { label: 'Licensed & certified', icon: ShieldCheck },
  { label: 'Most insurance accepted', icon: CheckCircle2 },
]

// ─── SVG tooth reveal — flat vector illustration, no WebGL ───────────────────
// A single tooth path is filled twice: a "stained" layer underneath, and a
// "polished" layer on top clipped by an animated rect that sweeps top-to-bottom
// in a loop, echoing the Cinematic tier's clip-plane reveal with pure SVG/CSS.

const TOOTH_PATH =
  'M50 4c-11 0-16 6-22 6-7 0-11-5-16-3-6 2-8 9-7 17 1 9 5 16 6 26 1 11-2 19 1 30 2 9 7 17 14 17 8 0 9-13 12-13 3 0 4 13 12 13 7 0 12-8 14-17 3-11 0-19 1-30 1-10 5-17 6-26 1-8-1-15-7-17-5-2-9 3-16 3-6 0-11-6-22-6z'

function ToothSweep() {
  const reducedMotion = usePrefersReducedMotion()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const inView = useInView(wrapperRef, { once: true, amount: 0.4 })
  const controls = useAnimationControls()
  const sweepId = 'dentist-dynamic-tooth-clip'

  useEffect(() => {
    if (!inView) return
    if (reducedMotion) {
      controls.set({ y: '100%' })
      return
    }
    controls.start({
      y: ['0%', '112%'],
      transition: { duration: 2.6, ease: 'easeInOut', repeat: Infinity, repeatDelay: 1.8 },
    })
  }, [inView, reducedMotion, controls])

  return (
    <div ref={wrapperRef} className="relative w-72 h-72 md:w-96 md:h-96 mx-auto">
      <svg viewBox="0 0 100 130" className="w-full h-full drop-shadow-2xl">
        <defs>
          <clipPath id={sweepId}>
            <path d={TOOTH_PATH} />
          </clipPath>
          <linearGradient id="dentist-porcelain-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor={PORCELAIN} />
            <stop offset="100%" stopColor="#E4E0D8" />
          </linearGradient>
          <linearGradient id="dentist-stain-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DDBE86" />
            <stop offset="55%" stopColor={STAIN} />
            <stop offset="100%" stopColor="#A8875A" />
          </linearGradient>
          <linearGradient id="dentist-sheen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CYAN} stopOpacity="0" />
            <stop offset="45%" stopColor={CYAN} stopOpacity="0.9" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="65%" stopColor={CYAN} stopOpacity="0.9" />
            <stop offset="100%" stopColor={CYAN} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* stained base layer, always visible */}
        <path d={TOOTH_PATH} fill="url(#dentist-stain-fill)" />

        {/* polished layer, revealed top-down behind the moving sweep */}
        <g clipPath={`url(#${sweepId})`}>
          <motion.rect x="-10" y="-20" width="120" height="150" fill="url(#dentist-porcelain-fill)" initial={{ y: '-100%' }} animate={controls} />
        </g>

        {/* moving sheen band, follows the reveal edge */}
        <g clipPath={`url(#${sweepId})`}>
          <motion.rect
            x="-10"
            y="-20"
            width="120"
            height="10"
            fill="url(#dentist-sheen)"
            initial={{ y: '-100%' }}
            animate={reducedMotion ? { y: '112%' } : controls}
            style={{ mixBlendMode: 'screen' }}
          />
        </g>

        <path d={TOOTH_PATH} fill="none" stroke={`${NAVY}22`} strokeWidth="1" />
      </svg>

      {!reducedMotion && <SparkleTrail active={inView} />}
    </div>
  )
}

function SparkleTrail({ active }: { active: boolean }) {
  const sparkles = [
    { left: '30%', delay: 0 },
    { left: '55%', delay: 0.5 },
    { left: '42%', delay: 1.1 },
    { left: '65%', delay: 1.7 },
    { left: '38%', delay: 2.3 },
  ]
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {sparkles.map((s, i) => (
        <motion.span
          key={i}
          className="absolute"
          style={{ left: s.left, top: '8%' }}
          initial={{ opacity: 0, y: 0 }}
          animate={active ? { opacity: [0, 1, 0], y: [0, 260] } : { opacity: 0 }}
          transition={{ duration: 2.6, delay: s.delay, repeat: Infinity, repeatDelay: 1.8, ease: 'easeInOut' }}
        >
          <Sparkles size={14} color={CYAN} />
        </motion.span>
      ))}
    </div>
  )
}

// ─── Hero copy (rendered as the `copy` half of the SplitScreen hero) ────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-6 border"
        style={{ borderColor: `${BLUE}55`, background: `${BLUE}14`, color: BLUE }}
      >
        <Sparkles size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY }} className="text-4xl md:text-5xl font-bold leading-[1.05] mb-6 tracking-tight">{data.hero.headline}</h1>
      <p style={{ color: `${PORCELAIN}b3` }} className="text-lg max-w-xl mb-7 leading-relaxed">{data.hero.subheadline}</p>
      <Integrated palette={palette} badges={TRUST_BADGES} />
      <div className="flex flex-col sm:flex-row gap-4 justify-start">
        <a
          href={`tel:${data.phone}`}
          style={{ background: BLUE }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ borderColor: `${PORCELAIN}40`, color: PORCELAIN }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

function DentistHero({ data }: { data: PageData }) {
  return (
    <SplitScreen
      palette={palette}
      minHeight="85vh"
      visualSide="right"
      visual={
        <div className="relative w-full h-full">
          <div
            className="absolute inset-0"
            style={{ background: `radial-gradient(ellipse at 25% 30%, ${BLUE}1f, transparent 60%), radial-gradient(ellipse at 75% 70%, ${CYAN}17, transparent 60%)` }}
          />
          <div className="relative h-full flex items-center justify-center p-8">
            <ToothSweep />
          </div>
        </div>
      }
      copy={<HeroCopy data={data} />}
    />
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: PORCELAIN }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${NAVY}cc`, borderColor: `${PORCELAIN}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: PORCELAIN }} className="font-bold text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: BLUE }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — split screen: copy on the left, SVG tooth sweep on the right */}
      <DentistHero data={data} />

      {/* Services — S4 NumberedEditorial */}
      <NumberedEditorial
        id="services"
        items={data.services}
        palette={palette}
        title="Care Worth Smiling About"
        subtitle={`Dental services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B2 StatBlocks */}
      <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P4 ConnectedCards */}
      <ConnectedCards items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T2 FeaturedCarousel */}
      <FeaturedCarousel items={data.testimonials} palette={palette} title="What Patients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Love Your Smile?"
        subline={`Serving ${data.city}, ${data.state} — gentle, painless care`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${PORCELAIN}66`, borderTop: `1px solid ${PORCELAIN}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
