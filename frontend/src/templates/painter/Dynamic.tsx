import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, Paintbrush, ShieldCheck, Star, CheckCircle2, Palette, SprayCan } from 'lucide-react'
import type { ReactNode } from 'react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import StatBlocks from '../shared/sections/benefits/StatBlocks'
import VerticalNumbered from '../shared/sections/process/VerticalNumbered'
import SplitFeatured from '../shared/sections/testimonials/SplitFeatured'
import StaticList from '../shared/sections/faq/StaticList'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const CREAM = '#F5F1EA'
const INK = '#1A1A1A'
const GREEN = '#2D6A4F'

const palette: SectionPalette = {
  accent: GREEN,
  text: INK,
  textMuted: `${INK}cc`,
  surface: `${INK}05`,
  surfaceBorder: `${INK}14`,
  pageBg: CREAM,
  displayFont: SERIF,
  bodyFont: SANS,
}


const trustBadges: TrustBadgeDef[] = [
  { label: '16+ Years Experience', icon: Paintbrush },
  { label: '340+ 5-Star Reviews', icon: Star },
  { label: '1,200+ Projects Completed', icon: CheckCircle2 },
  { label: '100% Satisfaction Guarantee', icon: ShieldCheck },
]

const serviceIcons = [Paintbrush, SprayCan, ShieldCheck, CheckCircle2]

// ─── Roller-path hero: flat SVG wall painted in a serpentine sweep ───────────
//
// Three horizontal rows are revealed left-to-right, top-to-bottom, one after
// another, by animating a set of clip-path rects under a moving roller icon.
// This mirrors the Cinematic tier's segmented wall-color-reveal concept but
// executed as pure 2D SVG/Framer Motion — no WebGL.

const ROWS = 3
const COLS = 10
const WALL_X = 40
const WALL_Y = 30
const WALL_W = 620
const WALL_H = 340
const ROW_H = WALL_H / ROWS
const COL_W = WALL_W / COLS
const ROW_DURATION = 2.6 // seconds to sweep one row
const ROW_PAUSE = 0.35 // brief pause at row end before dropping to next row
const CYCLE_DURATION = ROWS * (ROW_DURATION + ROW_PAUSE) + 1.2 // + hold before reset

function RollerWallHero() {
  const reducedMotion = useReducedMotion()

  if (reducedMotion) {
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <svg viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
          <rect x={WALL_X} y={WALL_Y} width={WALL_W} height={WALL_H} rx={6} fill={CREAM} stroke={`${INK}1a`} />
          <rect x={WALL_X} y={WALL_Y} width={WALL_W / 2} height={WALL_H} fill={GREEN} />
          <line x1={WALL_X + WALL_W / 2} y1={WALL_Y} x2={WALL_X + WALL_W / 2} y2={WALL_Y + WALL_H} stroke={`${INK}22`} strokeWidth={1} />
          <rect x={WALL_X} y={WALL_Y + WALL_H} width={WALL_W} height={14} fill="#F7F7F4" stroke={`${INK}14`} />
        </svg>
      </div>
    )
  }

  // build a per-row timeline: row i sweeps during [i*(ROW_DURATION+ROW_PAUSE), ...]
  const rowStart = (row: number) => row * (ROW_DURATION + ROW_PAUSE)

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <svg viewBox="0 0 700 400" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
        <defs>
          <clipPath id="wallClip">
            <rect x={WALL_X} y={WALL_Y} width={WALL_W} height={WALL_H} rx={6} />
          </clipPath>
        </defs>

        {/* base primer wall */}
        <rect x={WALL_X} y={WALL_Y} width={WALL_W} height={WALL_H} rx={6} fill={CREAM} stroke={`${INK}1a`} />

        {/* painted-segment reveal, clipped to wall bounds */}
        <g clipPath="url(#wallClip)">
          {Array.from({ length: ROWS }).map((_, row) =>
            Array.from({ length: COLS }).map((_, col) => {
              const segX = WALL_X + col * COL_W
              const segRevealTime = rowStart(row) + (col / COLS) * ROW_DURATION
              return (
                <motion.rect
                  key={`${row}-${col}`}
                  x={segX}
                  y={WALL_Y + row * ROW_H}
                  width={COL_W * 1.02}
                  height={ROW_H}
                  fill={GREEN}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0, 1, 1, 0] }}
                  transition={{
                    duration: CYCLE_DURATION,
                    repeat: Infinity,
                    ease: 'linear',
                    times: [
                      0,
                      segRevealTime / CYCLE_DURATION,
                      Math.min((segRevealTime + 0.15) / CYCLE_DURATION, 0.999),
                      Math.min((rowStart(ROWS) + 1.0) / CYCLE_DURATION, 0.9995),
                      1,
                    ],
                  }}
                />
              )
            })
          )}
        </g>

        {/* wall border redraw on top of segments */}
        <rect x={WALL_X} y={WALL_Y} width={WALL_W} height={WALL_H} rx={6} fill="none" stroke={`${INK}1a`} strokeWidth={1} />

        {/* baseboard trim */}
        <rect x={WALL_X} y={WALL_Y + WALL_H} width={WALL_W} height={14} fill="#F7F7F4" stroke={`${INK}14`} />

        {/* roller icon travelling the serpentine path */}
        <motion.g
          initial={{ x: WALL_X - COL_W / 2, y: WALL_Y + ROW_H / 2 }}
          animate={{
            x: [
              WALL_X - COL_W / 2,
              WALL_X + WALL_W + COL_W / 2,
              WALL_X + WALL_W + COL_W / 2,
              WALL_X - COL_W / 2,
              WALL_X - COL_W / 2,
              WALL_X + WALL_W + COL_W / 2,
              WALL_X - COL_W / 2,
            ],
            y: [
              WALL_Y + ROW_H / 2,
              WALL_Y + ROW_H / 2,
              WALL_Y + ROW_H * 1.5,
              WALL_Y + ROW_H * 1.5,
              WALL_Y + ROW_H * 2.5,
              WALL_Y + ROW_H * 2.5,
              WALL_Y + ROW_H / 2,
            ],
          }}
          transition={{
            duration: CYCLE_DURATION,
            repeat: Infinity,
            ease: 'linear',
            times: [
              0,
              ROW_DURATION / CYCLE_DURATION,
              (ROW_DURATION + ROW_PAUSE) / CYCLE_DURATION,
              (2 * ROW_DURATION + ROW_PAUSE) / CYCLE_DURATION,
              (2 * ROW_DURATION + 2 * ROW_PAUSE) / CYCLE_DURATION,
              (3 * ROW_DURATION + 2 * ROW_PAUSE) / CYCLE_DURATION,
              1,
            ],
          }}
        >
          {/* handle line */}
          <line x1={0} y1={-26} x2={10} y2={-6} stroke="#4a4a4a" strokeWidth={3} strokeLinecap="round" />
          <line x1={10} y1={-6} x2={10} y2={-20} stroke="#2a2a2a" strokeWidth={3} strokeLinecap="round" />
          {/* roller drum */}
          <rect x={-14} y={-8} width={28} height={16} rx={7} fill={GREEN} stroke="#1f4d3a" strokeWidth={1.5} />
          <circle cx={-14} cy={0} r={2.5} fill="#8a8a8a" />
          <circle cx={14} cy={0} r={2.5} fill="#8a8a8a" />
        </motion.g>
      </svg>
    </div>
  )
}

function DynamicHeroVisual() {
  return (
    <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${CREAM}, #e8e0d0)` }}>
      <RollerWallHero />
    </div>
  )
}

// H2 SplitScreen reads best with left/center-neutral copy — no more
// text-center/mx-auto here, the wrapper's own column handles positioning.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="max-w-lg" style={{ color: INK }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${GREEN}55`, background: `${GREEN}14`, color: GREEN }}
      >
        <Palette size={13} />
        {data.tagline}
        <Paintbrush size={13} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-5xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${INK}b3` }} className="text-lg mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GREEN }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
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

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

/** Section-level scroll reveal, kept as a thin wrapper around shared components
 * so Dynamic tier still gets its own scroll choreography without touching the
 * shared library's internals. */
function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.2 })
  const reducedMotion = useReducedMotion() ?? false
  return (
    <motion.div
      ref={ref}
      initial={reducedMotion ? undefined : 'hidden'}
      animate={reducedMotion ? undefined : inView ? 'visible' : 'hidden'}
      variants={fadeUp}
    >
      {children}
    </motion.div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CREAM, color: INK }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}cc`, borderColor: `${INK}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: INK }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GREEN }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — flat SVG wall with a looping serpentine roller-paint reveal, split-screen composition */}
      <SplitScreen
        palette={palette}
        visualSide="right"
        visual={<DynamicHeroVisual />}
        copy={<HeroCopy data={data} />}
      />

      {/* Trust — TR2 BadgeRow */}
      <Reveal>
        <BadgeRow badges={trustBadges} palette={palette} />
      </Reveal>

      {/* Services — S5 HorizontalScroll */}
      <Reveal>
        <HorizontalScroll
          items={data.services}
          palette={palette}
          icons={serviceIcons}
          title="Color, Delivered"
          subtitle={`Painting services for ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B2 StatBlocks */}
      <Reveal>
        <StatBlocks items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />
      </Reveal>

      {/* Process — P1 VerticalNumbered */}
      <Reveal>
        <VerticalNumbered items={data.process_steps} palette={palette} />
      </Reveal>

      {/* Testimonials — T4 SplitFeatured */}
      <Reveal>
        <SplitFeatured items={data.testimonials} palette={palette} />
      </Reveal>

      {/* FAQ — F1 StaticList */}
      <Reveal>
        <StaticList items={data.faq} palette={palette} />
      </Reveal>

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Transform Your Space?"
        subline={`Serving ${data.city}, ${data.state} — free color consultation, call now`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${INK}66`, borderTop: `1px solid ${INK}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
