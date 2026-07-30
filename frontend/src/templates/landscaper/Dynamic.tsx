import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Phone, Sprout, Droplets, ShieldCheck, CheckCircle2, Leaf, Sparkles } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import type { SectionPalette } from '../shared/sections/types'
import CounterStrip from '../shared/sections/trust/CounterStrip'
import AlternatingRows from '../shared/sections/services/AlternatingRows'
import BenefitsBadgeRow from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import TwoColumnSplit from '../shared/sections/faq/TwoColumnSplit'
import BoldTypography from '../shared/sections/cta/BoldTypography'

const SERIF = "'Fraunces Variable', Georgia, serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const SOIL = '#3D2817'
const GRASS = '#3A7D44'
const IRRIGATION = '#4A90D9'
const CREAM = '#F5F0E6'

const palette: SectionPalette = {
  accent: GRASS,
  accent2: IRRIGATION,
  text: SOIL,
  textMuted: `${SOIL}99`,
  surface: `${SOIL}08`,
  surfaceBorder: `${SOIL}14`,
  pageBg: CREAM,
  displayFont: SERIF,
  bodyFont: SANS,
}

const SERVICE_ICONS = [Sprout, Droplets, ShieldCheck, CheckCircle2, Leaf, Sparkles]

// ─── Flat SVG hero — a field of grass blades growing in a left-to-right wave ──

const BLADE_COUNT = 26
const VIEW_W = 1000
const VIEW_H = 420
const GROUND_Y = 400

interface Blade {
  x: number
  height: number
  width: number
  tilt: number
  color: string
  delay: number
}

function buildBlades(): Blade[] {
  const blades: Blade[] = []
  for (let i = 0; i < BLADE_COUNT; i++) {
    const t = i / (BLADE_COUNT - 1)
    const x = 20 + t * (VIEW_W - 40) + (Math.random() - 0.5) * 14
    const height = 70 + Math.random() * 90
    const width = 5 + Math.random() * 4
    const tilt = (Math.random() - 0.5) * 14
    const color = i % 3 === 0 ? '#2E5E33' : GRASS
    // stagger driven by horizontal position so growth reads as a sweep
    const delay = t * 1.1 + Math.random() * 0.12
    blades.push({ x, height, width, tilt, color, delay })
  }
  return blades
}

function GrassBlade({ blade, reducedMotion }: { blade: Blade; reducedMotion: boolean }) {
  const { x, height, width, tilt, color, delay } = blade
  const tipX = x + Math.sin((tilt * Math.PI) / 180) * height * 0.35

  const path = `M ${x - width / 2} ${GROUND_Y} Q ${x + tilt} ${GROUND_Y - height * 0.55} ${tipX} ${GROUND_Y - height} Q ${x - tilt} ${GROUND_Y - height * 0.55} ${x + width / 2} ${GROUND_Y}`

  if (reducedMotion) {
    return <path d={path} fill={color} opacity={0.92} />
  }

  return (
    <motion.path
      d={path}
      fill={color}
      style={{ transformOrigin: `${x}px ${GROUND_Y}px` }}
      initial={{ scaleY: 0, opacity: 0.4 }}
      animate={{ scaleY: [0, 1, 1, 0], opacity: [0.4, 0.95, 0.95, 0.4] }}
      transition={{
        duration: 5,
        times: [0, 0.25, 0.8, 1],
        delay,
        repeat: Infinity,
        repeatDelay: 0.6,
        ease: 'easeInOut',
      }}
    />
  )
}

function Flower({ x, y, delay, color, reducedMotion }: { x: number; y: number; delay: number; color: string; reducedMotion: boolean }) {
  const petals = [0, 72, 144, 216, 288]
  const content = (
    <g>
      <line x1={x} y1={y} x2={x} y2={y + 26} stroke={GRASS} strokeWidth={2.5} strokeLinecap="round" />
      {petals.map((angle) => (
        <circle
          key={angle}
          cx={x + Math.cos((angle * Math.PI) / 180) * 7}
          cy={y + Math.sin((angle * Math.PI) / 180) * 7}
          r={5.5}
          fill={color}
        />
      ))}
      <circle cx={x} cy={y} r={4} fill="#F2C14E" />
    </g>
  )

  if (reducedMotion) return content

  return (
    <motion.g
      style={{ transformOrigin: `${x}px ${y + 13}px` }}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: [0, 1.15, 1, 1, 0], opacity: [0, 1, 1, 1, 0] }}
      transition={{
        duration: 5,
        times: [0, 0.35, 0.45, 0.85, 1],
        delay,
        repeat: Infinity,
        repeatDelay: 0.6,
        ease: 'easeOut',
      }}
    >
      {content}
    </motion.g>
  )
}

function Sprinkler({ reducedMotion }: { reducedMotion: boolean }) {
  const baseX = 110
  const baseY = GROUND_Y

  const droplets = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => ({
        angle: -70 + i * 20,
        delay: i * 0.22,
      })),
    []
  )

  return (
    <g>
      {/* base post */}
      <rect x={baseX - 3} y={baseY - 46} width={6} height={46} rx={3} fill="#5a5a52" />
      {/* rotating head */}
      {reducedMotion ? (
        <g transform={`translate(${baseX}, ${baseY - 50})`}>
          <rect x={-14} y={-5} width={28} height={10} rx={4} fill="#7a7a70" />
        </g>
      ) : (
        <motion.g
          style={{ transformOrigin: `${baseX}px ${baseY - 50}px` }}
          animate={{ rotate: [-35, 35, -35] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <g transform={`translate(${baseX}, ${baseY - 50})`}>
            <rect x={-14} y={-5} width={28} height={10} rx={4} fill="#7a7a70" />
          </g>
        </motion.g>
      )}

      {/* droplets arcing outward */}
      {!reducedMotion &&
        droplets.map((d, i) => {
          const rad = (d.angle * Math.PI) / 180
          const dx = Math.cos(rad) * 90
          const dy = -Math.abs(Math.sin(rad) * 60) - 20
          return (
            <motion.circle
              key={i}
              cx={baseX}
              cy={baseY - 50}
              r={4}
              fill={IRRIGATION}
              initial={{ opacity: 0 }}
              animate={{
                cx: [baseX, baseX + dx * 0.5, baseX + dx],
                cy: [baseY - 50, baseY - 50 + dy, baseY - 20],
                opacity: [0, 0.9, 0],
              }}
              transition={{
                duration: 1.6,
                delay: d.delay,
                repeat: Infinity,
                repeatDelay: 1.2,
                ease: 'easeOut',
              }}
            />
          )
        })}
    </g>
  )
}

function GrowingLawnHero({ reducedMotion }: { reducedMotion: boolean }) {
  const blades = useMemo(buildBlades, [])

  const flowers = useMemo(
    () => [
      { x: 340, y: GROUND_Y - 6, color: '#E8B4D8', delay: 0.9 },
      { x: 640, y: GROUND_Y - 4, color: '#F2C14E', delay: 1.4 },
      { x: 820, y: GROUND_Y - 8, color: '#E85D4E', delay: 1.7 },
    ],
    []
  )

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 w-full h-full"
    >
      <defs>
        <linearGradient id="soilGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={SOIL} stopOpacity={0} />
          <stop offset="100%" stopColor={SOIL} stopOpacity={0.9} />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="url(#soilGradient)" />
      <rect x={0} y={GROUND_Y} width={VIEW_W} height={VIEW_H - GROUND_Y} fill={SOIL} />
      <Sprinkler reducedMotion={reducedMotion} />
      {blades.map((b, i) => (
        <GrassBlade key={i} blade={b} reducedMotion={reducedMotion} />
      ))}
      {flowers.map((f, i) => (
        <Flower key={i} x={f.x} y={f.y} delay={f.delay} color={f.color} reducedMotion={reducedMotion} />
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
    <div
      className="relative overflow-hidden min-h-[85vh] flex items-center"
      style={{ background: `linear-gradient(180deg, ${CREAM} 0%, ${CREAM} 55%, ${SOIL}22 100%)` }}
    >
      <GrowingLawnHero reducedMotion={reducedMotion} />
      <div className="relative z-10 w-full">
        <HeroCopy data={data} />
      </div>
    </div>
  )
}

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-3xl mx-auto px-6 text-center" style={{ color: SOIL }}>
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${GRASS}55`, background: `${GRASS}18`, color: SOIL }}
      >
        <Sprout size={13} color={GRASS} />
        {data.tagline}
        <Droplets size={13} color={IRRIGATION} />
      </div>
      <h1 style={{ fontFamily: SERIF }} className="text-4xl md:text-6xl font-medium leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: `${SOIL}b3` }} className="text-lg max-w-xl mx-auto mb-10 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: GRASS }}
          className="inline-flex items-center justify-center gap-2 text-white font-semibold px-8 py-4 rounded-full text-base hover:brightness-110 transition-all shadow-lg"
        >
          <Phone size={18} />
          {data.hero.cta}
        </a>
        <a
          href="#services"
          style={{ fontFamily: SANS, borderColor: `${SOIL}30`, color: SOIL }}
          className="border font-semibold px-8 py-4 rounded-full text-base hover:bg-black/5 transition-colors"
        >
          Explore Services
        </a>
      </div>
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: CREAM, color: SOIL }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: `${CREAM}cc`, borderColor: `${SOIL}14` }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: SERIF, color: SOIL }} className="font-medium text-lg tracking-tight">{data.business_name}</span>
          <a
            href={`tel:${data.phone}`}
            style={{ background: GRASS }}
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2 rounded-full transition-all hover:brightness-110"
          >
            <Phone size={14} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — flat SVG illustration: grass blades grow in a staggered left-to-right wave, sprinkler sweeps and sprays */}
      <DynamicHero data={data} />

      {/* Trust strip — TR1 CounterStrip (same stats this type has always shown) */}
      <CounterStrip
        palette={palette}
        stats={[
          { label: 'Years Experience', target: 14, suffix: '+' },
          { label: 'Yards Transformed', target: 2400, suffix: '+' },
          { label: '5-Star Reviews', target: 510, suffix: '+' },
          { label: 'Satisfaction Guarantee', target: 100, suffix: '%' },
        ]}
      />

      {/* Services — S2 AlternatingRows */}
      <AlternatingRows
        id="services"
        items={data.services}
        palette={palette}
        icons={SERVICE_ICONS}
        title="Grown With Care"
        subtitle={`Landscaping services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B4 BadgeRow */}
      <BenefitsBadgeRow items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Customers Say" />

      {/* FAQ — F3 TwoColumnSplit */}
      <TwoColumnSplit items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C3 BoldTypography */}
      <BoldTypography
        palette={palette}
        headline="Ready for a Yard You'll Love?"
        subline={`Serving ${data.city}, ${data.state} — free estimate, call now`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: `${SOIL}80`, borderTop: `1px solid ${SOIL}14` }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
