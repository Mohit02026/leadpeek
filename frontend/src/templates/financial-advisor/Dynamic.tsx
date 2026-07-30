import { useRef } from 'react'
import { motion, useInView, useReducedMotion, type Variants } from 'framer-motion'
import { Phone, Coins, Award, Users, Landmark, ShieldCheck, PiggyBank, TrendingUp, Sprout } from 'lucide-react'
import type { ReactNode } from 'react'
import type { PageData } from '../../components/LandingPage'
import SplitScreen from '../shared/hero/SplitScreen'
import HorizontalScroll from '../shared/sections/services/HorizontalScroll'
import ComparisonTable from '../shared/sections/benefits/ComparisonTable'
import ConnectedCards from '../shared/sections/process/ConnectedCards'
import GridCards from '../shared/sections/testimonials/GridCards'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BadgeRow, { type TrustBadgeDef } from '../shared/sections/trust/BadgeRow'
import CenteredBand from '../shared/sections/cta/CenteredBand'
import type { SectionPalette } from '../shared/sections/types'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const EMERALD = '#064E3B'
const MINT = '#6EE7B7'
const GOLD = '#D4AF37'
const BARK = '#1D3327'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: MINT,
  accent2: EMERALD,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: SERIF,
  bodyFont: SANS,
}

const trustBadges: TrustBadgeDef[] = [
  { label: '22+ Years Guiding Clients', icon: Award },
  { label: '1,900+ Clients Served', icon: Users },
  { label: '$180M+ Client Assets Guided', icon: Landmark },
  { label: 'Fiduciary, Licensed Advisor', icon: ShieldCheck },
]

const serviceIcons = [PiggyBank, TrendingUp, Landmark, ShieldCheck, Sprout]

// ─── Flat SVG "Growth" hero — the same coin-to-tree story as Cinematic (roots
// push into the soil from a coin pile while a trunk rises and branches
// unfurl leaves) told with a genuinely different, zero-WebGL technique: hand
// authored stroke paths that draw themselves in via `pathLength` (not a 3D
// mesh scaling along its own length), looping continuously (grow → hold →
// retract → regrow) rather than scroll-linked. Every coin/root/branch/leaf
// is a distinct, hand-placed shape with its own size/rotation/position — no
// repeated identical copies in a neat pattern. ──────────────────────────────

const LOOP_DURATION = 11
const REPEAT_DELAY = 0.5
const EASE = 'easeInOut' as const

interface CoinDef { cx: number; cy: number; rx: number; ry: number; rot: number; mint: boolean }

const COINS: CoinDef[] = [
  { cx: 250, cy: 416, rx: 27, ry: 10, rot: 4, mint: false },
  { cx: 230, cy: 412, rx: 24, ry: 9, rot: -8, mint: false },
  { cx: 272, cy: 410, rx: 25, ry: 9, rot: 10, mint: true },
  { cx: 245, cy: 400, rx: 23, ry: 8.5, rot: -4, mint: false },
  { cx: 262, cy: 396, rx: 22, ry: 8, rot: 14, mint: false },
  { cx: 238, cy: 390, rx: 20, ry: 7.5, rot: -12, mint: true },
  { cx: 255, cy: 382, rx: 19, ry: 7, rot: 6, mint: false },
  { cx: 216, cy: 414, rx: 22, ry: 8, rot: -18, mint: false },
  { cx: 284, cy: 416, rx: 21, ry: 8, rot: 20, mint: false },
  { cx: 248, cy: 372, rx: 16, ry: 6, rot: -2, mint: true },
]

const ROOTS = [
  'M 250,412 Q 225,445 185,468',
  'M 250,412 Q 278,448 315,472',
  'M 250,412 Q 232,452 205,492',
  'M 250,412 Q 268,452 292,490',
  'M 250,412 Q 248,458 252,502',
  'M 250,412 Q 205,438 165,448',
]

const TRUNK = 'M 250,408 C 246,350 254,290 249,150'

const BRANCHES = [
  'M 250,340 Q 205,325 165,300',
  'M 248,305 Q 300,290 345,262',
  'M 252,270 Q 200,245 155,215',
  'M 249,235 Q 312,218 358,185',
  'M 251,200 Q 218,168 190,130',
  'M 248,175 Q 298,148 335,105',
  'M 250,150 Q 250,115 252,75',
]

interface LeafDef { cx: number; cy: number; rx: number; ry: number; rot: number; mint: boolean; branch: number }

const LEAVES: LeafDef[] = [
  { branch: 0, cx: 165, cy: 300, rx: 14, ry: 7, rot: 20, mint: true },
  { branch: 0, cx: 185, cy: 313, rx: 12, ry: 6, rot: -10, mint: false },
  { branch: 0, cx: 145, cy: 292, rx: 11, ry: 5, rot: 35, mint: false },
  { branch: 1, cx: 345, cy: 262, rx: 13, ry: 6.5, rot: -15, mint: false },
  { branch: 1, cx: 322, cy: 278, rx: 12, ry: 6, rot: 12, mint: true },
  { branch: 1, cx: 360, cy: 248, rx: 10, ry: 5, rot: -30, mint: false },
  { branch: 2, cx: 155, cy: 215, rx: 14, ry: 7, rot: 8, mint: false },
  { branch: 2, cx: 178, cy: 232, rx: 11, ry: 5.5, rot: -22, mint: true },
  { branch: 2, cx: 135, cy: 205, rx: 10, ry: 5, rot: 18, mint: false },
  { branch: 3, cx: 358, cy: 185, rx: 13, ry: 6.5, rot: 25, mint: false },
  { branch: 3, cx: 332, cy: 202, rx: 12, ry: 6, rot: -8, mint: false },
  { branch: 3, cx: 375, cy: 168, rx: 10, ry: 5, rot: 15, mint: true },
  { branch: 4, cx: 190, cy: 130, rx: 13, ry: 6.5, rot: -18, mint: true },
  { branch: 4, cx: 208, cy: 150, rx: 11, ry: 5.5, rot: 22, mint: false },
  { branch: 4, cx: 172, cy: 115, rx: 10, ry: 5, rot: -6, mint: false },
  { branch: 5, cx: 335, cy: 105, rx: 13, ry: 6.5, rot: 12, mint: false },
  { branch: 5, cx: 312, cy: 125, rx: 11, ry: 5.5, rot: -25, mint: true },
  { branch: 5, cx: 352, cy: 88, rx: 10, ry: 5, rot: 20, mint: false },
  { branch: 6, cx: 252, cy: 75, rx: 13, ry: 6.5, rot: 5, mint: true },
  { branch: 6, cx: 250, cy: 100, rx: 11, ry: 5.5, rot: -14, mint: false },
  { branch: 6, cx: 268, cy: 68, rx: 10, ry: 5, rot: 24, mint: false },
]

function GrowthHeroIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const rootTransition = reducedMotion ? undefined : { duration: LOOP_DURATION, times: [0, 0.28, 0.72, 0.85, 1], repeat: Infinity, repeatDelay: REPEAT_DELAY, ease: EASE }
  const trunkTransition = reducedMotion ? undefined : { duration: LOOP_DURATION, times: [0, 0.08, 0.4, 0.78, 0.9, 1], repeat: Infinity, repeatDelay: REPEAT_DELAY, ease: EASE }
  const branchTransition = reducedMotion ? undefined : { duration: LOOP_DURATION, times: [0, 0.35, 0.62, 0.78, 0.9, 1], repeat: Infinity, repeatDelay: REPEAT_DELAY, ease: EASE }
  const leafTransition = reducedMotion ? undefined : { duration: LOOP_DURATION, times: [0, 0.58, 0.72, 0.84, 0.94, 1], repeat: Infinity, repeatDelay: REPEAT_DELAY, ease: EASE }

  const rootAnimate = reducedMotion ? undefined : { pathLength: [0, 1, 1, 0, 0] }
  const trunkAnimate = reducedMotion ? undefined : { pathLength: [0, 0, 1, 1, 0, 0] }
  const branchAnimate = reducedMotion ? undefined : { pathLength: [0, 0, 1, 1, 0, 0] }
  const leafAnimate = reducedMotion ? undefined : { scale: [0, 0, 1, 1, 0, 0], opacity: [0, 0, 1, 1, 0, 0] }

  const rootInitial = reducedMotion ? { pathLength: 1 } : { pathLength: 0 }
  const trunkInitial = reducedMotion ? { pathLength: 1 } : { pathLength: 0 }
  const branchInitial = reducedMotion ? { pathLength: 1 } : { pathLength: 0 }
  const leafInitial = reducedMotion ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }

  return (
    <svg viewBox="0 0 500 520" className="w-full h-full">
      <defs>
        <filter id="faGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* soil */}
      <ellipse cx={250} cy={430} rx={190} ry={26} fill={NAVY_DEEP} opacity={0.7} />

      {/* roots — stroke draws itself downward/outward into the soil */}
      {ROOTS.map((d, i) => (
        <motion.path
          key={i}
          d={d}
          fill="none"
          stroke={BARK}
          strokeWidth={4 - i * 0.2}
          strokeLinecap="round"
          initial={rootInitial}
          animate={rootAnimate}
          transition={rootTransition}
        />
      ))}

      {/* trunk — rises from the same point the roots grow down from */}
      <motion.path
        d={TRUNK}
        fill="none"
        stroke={BARK}
        strokeWidth={14}
        strokeLinecap="round"
        initial={trunkInitial}
        animate={trunkAnimate}
        transition={trunkTransition}
      />

      {/* branches — non-uniform angles/lengths radiating from the trunk */}
      {BRANCHES.map((d, i) => (
        <motion.path
          key={i}
          d={d}
          fill="none"
          stroke={BARK}
          strokeWidth={7 - i * 0.4}
          strokeLinecap="round"
          initial={branchInitial}
          animate={branchAnimate}
          transition={branchTransition}
        />
      ))}

      {/* leaves — flattened ellipses unfurling at branch tips */}
      {LEAVES.map((l, i) => (
        <motion.ellipse
          key={i}
          cx={l.cx}
          cy={l.cy}
          rx={l.rx}
          ry={l.ry}
          fill={l.mint ? MINT : EMERALD}
          transform={`rotate(${l.rot} ${l.cx} ${l.cy})`}
          style={{ transformOrigin: `${l.cx}px ${l.cy}px` }}
          initial={leafInitial}
          animate={leafAnimate}
          transition={leafTransition}
        />
      ))}

      {/* coins — the financial seed, always present */}
      {COINS.map((c, i) => (
        <g key={i}>
          <ellipse cx={c.cx} cy={c.cy} rx={c.rx} ry={c.ry} fill={c.mint ? '#BFE8D4' : GOLD} transform={`rotate(${c.rot} ${c.cx} ${c.cy})`} stroke="#00000022" strokeWidth={1} />
          <ellipse cx={c.cx} cy={c.cy} rx={c.rx * 0.55} ry={c.ry * 0.5} fill="none" stroke={c.mint ? MINT : '#F2D97A'} strokeWidth={0.75} opacity={0.7} transform={`rotate(${c.rot} ${c.cx} ${c.cy})`} />
        </g>
      ))}

      {/* seed glow ring, ambient — independent of the growth cycle */}
      <motion.ellipse
        cx={250}
        cy={422}
        rx={62}
        ry={16}
        fill="none"
        stroke={MINT}
        strokeWidth={2}
        filter="url(#faGlow)"
        initial={{ opacity: 0.35 }}
        animate={reducedMotion ? undefined : { opacity: [0.35, 0.75, 0.35] }}
        transition={reducedMotion ? undefined : { duration: 4.5, repeat: Infinity, ease: EASE }}
      />
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = Boolean(useReducedMotion())
  return (
    <div
      className="relative overflow-hidden w-full h-full min-h-[55vh] flex items-center justify-center"
      style={{ background: `radial-gradient(ellipse at 50% 55%, rgba(110,231,183,0.1), transparent 62%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    >
      <div className="w-full h-full max-w-lg">
        <GrowthHeroIllustration reducedMotion={reducedMotion} />
      </div>
    </div>
  )
}

// H2 SplitScreen — copy left-aligned to sit beside the visual half.
function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-xl text-left">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${MINT}55`, background: 'rgba(5,8,16,0.55)', color: MINT }}
      >
        <Coins size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: SERIF, color: TEXT }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg mb-8 leading-relaxed">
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
        Fiduciary Standard · Licensed Advisor · Free Consultation
      </p>
    </div>
  )
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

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
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,15,30,0.85)', borderColor: 'rgba(236,238,243,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: TEXT }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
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

      {/* Hero — H2 SplitScreen. Flat SVG "Growth" scene, continuously looping
          (roots + trunk draw in, branches follow, leaves unfurl, hold, then
          retract and regrow) — a genuinely different technique from
          Cinematic's scroll-scrubbed WebGL scene, not a dialed-down copy. */}
      <SplitScreen palette={palette} visualSide="right" minHeight="85vh" visual={<DynamicHeroVisual />} copy={<HeroCopy data={data} />} />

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
          title="Planning, Rooted in Care"
          subtitle={`Financial advisory services for ${data.city}, ${data.state}`}
          id="services"
        />
      </Reveal>

      {/* Benefits — B3 ComparisonTable */}
      <Reveal>
        <ComparisonTable items={data.benefits} palette={palette} businessName={data.business_name} title={`Why ${data.city} Chooses ${data.business_name}`} />
      </Reveal>

      {/* Process — P4 ConnectedCards */}
      <Reveal>
        <ConnectedCards items={data.process_steps} palette={palette} title="How We Work Together" />
      </Reveal>

      {/* Testimonials — T1 GridCards */}
      <Reveal>
        <GridCards items={data.testimonials} palette={palette} title="What Clients Say" />
      </Reveal>

      {/* FAQ — F3 TwoColumnSplit */}
      <Reveal>
        <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />
      </Reveal>

      {/* CTA banner — C1 CenteredBand */}
      <CenteredBand
        palette={palette}
        headline="Ready to Grow Your Financial Future?"
        subline={`Serving ${data.city}, ${data.state} — free consultation, no obligation`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
