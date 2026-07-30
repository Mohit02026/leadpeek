import { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Phone, Umbrella, ShieldCheck, Home, Car, HeartPulse, Landmark, Users, FileText, Award, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FullBleedCentered from '../shared/hero/FullBleedCentered'
import GridCards from '../shared/sections/services/GridCards'
import Checklist from '../shared/sections/benefits/Checklist'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import Integrated, { type TrustBadgeDef } from '../shared/sections/trust/Integrated'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'
import type { SectionPalette } from '../shared/sections/types'

const DISPLAY = "'Space Grotesk Variable', system-ui, sans-serif"
const SANS = "'InterVariable', system-ui, sans-serif"

const NAVY = '#0A0F1E'
const NAVY_DEEP = '#050810'
const TRUST_BLUE = '#1E3A5F'
const BLUE = '#2563EB'
const SKY = '#60A5FA'
const SILVER = '#D9DCE2'
const TEXT = '#ECEEF3'
const TEXT_MUTED = 'rgba(236,238,243,0.7)'

const palette: SectionPalette = {
  accent: SKY,
  accent2: BLUE,
  text: TEXT,
  textMuted: TEXT_MUTED,
  surface: 'rgba(236,238,243,0.04)',
  surfaceBorder: 'rgba(236,238,243,0.1)',
  pageBg: NAVY,
  displayFont: DISPLAY,
  bodyFont: SANS,
}

const SERVICE_ICONS = [ShieldCheck, Home, Car, HeartPulse, Landmark, Users, FileText, Award]

const TRUST_BADGES: TrustBadgeDef[] = [
  { label: 'Licensed & Bonded', icon: ShieldCheck },
  { label: 'Free, No-Obligation Quote', icon: FileText },
  { label: 'Claims Support 24/7', icon: Clock },
]

// ─── Flat SVG umbrella — the same "Umbrella" story as Cinematic (a furled
// umbrella opens over a small house, then abstract rain deflects off the
// finished dome) told with a genuinely different, zero-WebGL technique: a
// single continuously-looping ambient animation (furl -> open -> hold ->
// furl again), not a scroll-linked scrub. The canopy is a hand-authored fan
// of scalloped wedges rotating open from the hub in unison — a flattened,
// hand-fan analogy of the real umbrella mechanism rather than a literal
// re-projection of the 3D scene — with per-wedge size/notch jitter and
// per-raindrop size/timing jitter so neither reads as identical copies. ────

const HUB = { x: 195, y: 145 }
const WEDGE_COUNT = 7
const BASE_LEN = 165
const BASE_WIDTH = 46
const HOUSE_X = 330
const HOUSE_Y = 300

const LOOP_DURATION = 9
const LOOP_TIMES = [0, 0.42, 0.78, 1]

interface WedgeCfg {
  id: number
  spreadDeg: number
  len: number
  width: number
  notch: number
  stagger: number
}

function useWedgeConfigs(): WedgeCfg[] {
  return useMemo(() => {
    const arr: WedgeCfg[] = []
    for (let i = 0; i < WEDGE_COUNT; i++) {
      const spread = -70 + (i / (WEDGE_COUNT - 1)) * 140
      arr.push({
        id: i,
        spreadDeg: spread,
        len: BASE_LEN * (0.93 + Math.random() * 0.13),
        width: BASE_WIDTH * (0.85 + Math.random() * 0.28),
        notch: 14 + Math.random() * 10,
        stagger: (Math.random() - 0.5) * 0.03,
      })
    }
    return arr
  }, [])
}

interface DropCfg {
  id: number
  x: number
  size: number
  kind: 'drop' | 'hail'
  underCanopy: boolean
  driftX: number
  delayFrac: number
}

function useDropConfigs(): DropCfg[] {
  return useMemo(() => {
    const xs = [-140, -100, -60, -25, 15, 55, 95, 140, 175]
    return xs.map((dx, i) => {
      const x = HUB.x + dx
      const underCanopy = Math.abs(dx) < 118
      return {
        id: i,
        x,
        size: 0.7 + Math.random() * 0.6,
        kind: i % 3 === 0 ? 'hail' : 'drop',
        underCanopy,
        driftX: (dx >= 0 ? 1 : -1) * (18 + Math.random() * 14),
        delayFrac: Math.random() * 0.06,
      }
    })
  }, [])
}

// Approximate canopy surface height (screen y) directly beneath a given
// wedge-space x offset from the hub, once fully open — used so raindrops
// stop at a plausible point on the dome rather than an arbitrary fixed y.
function canopySurfaceY(dxFromHub: number) {
  const t = Math.min(Math.abs(dxFromHub) / 120, 1)
  return HUB.y + 18 + t * 46
}

function UmbrellaHeroIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  const wedges = useWedgeConfigs()
  const drops = useDropConfigs()

  const wedgeTransition = (stagger: number) =>
    reducedMotion ? undefined : { duration: LOOP_DURATION, times: LOOP_TIMES, repeat: Infinity, repeatDelay: 0.4, ease: 'easeInOut' as const, delay: stagger }

  const dropTransition = (delayFrac: number) =>
    reducedMotion ? undefined : { duration: LOOP_DURATION, times: LOOP_TIMES, repeat: Infinity, repeatDelay: 0.4, ease: 'easeInOut' as const, delay: delayFrac * LOOP_DURATION }

  return (
    <svg viewBox="0 0 500 460" className="w-full h-full">
      <defs>
        <filter id="insGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ground */}
      <ellipse cx={250} cy={420} rx={220} ry={22} fill="#0c1526" />

      {/* house */}
      <g>
        <rect x={HOUSE_X - 58} y={HOUSE_Y} width={116} height={100} fill="#D9C9A3" />
        <polygon points={`${HOUSE_X - 68},${HOUSE_Y} ${HOUSE_X},${HOUSE_Y - 52} ${HOUSE_X + 68},${HOUSE_Y}`} fill={TRUST_BLUE} />
        <rect x={HOUSE_X + 22} y={HOUSE_Y - 68} width={14} height={30} fill="#8B5E4A" />
        <rect x={HOUSE_X - 12} y={HOUSE_Y + 55} width={24} height={45} fill="#3B2A22" />
        <rect x={HOUSE_X - 42} y={HOUSE_Y + 28} width={20} height={20} fill={SKY} opacity={0.85} />
        <rect x={HOUSE_X + 22} y={HOUSE_Y + 28} width={20} height={20} fill={SKY} opacity={0.85} />
      </g>

      {/* crook handle + shaft */}
      <path d={`M ${HUB.x - 6},${HUB.y + 4} L ${HUB.x - 9},395 Q ${HUB.x - 9},420 ${HUB.x + 14},418`} stroke={TRUST_BLUE} strokeWidth={9} fill="none" strokeLinecap="round" />

      {/* hub glow */}
      <motion.circle
        cx={HUB.x}
        cy={HUB.y}
        r={7}
        fill={SKY}
        filter="url(#insGlow)"
        initial={reducedMotion ? { opacity: 0.9 } : { opacity: 0.35 }}
        animate={reducedMotion ? undefined : { opacity: [0.35, 0.35, 0.95, 0.35] }}
        transition={reducedMotion ? undefined : { duration: LOOP_DURATION, times: LOOP_TIMES, repeat: Infinity, repeatDelay: 0.4, ease: 'easeInOut' }}
      />

      {/* canopy — fan of scalloped wedges, hinged at the hub */}
      <g transform={`translate(${HUB.x}, ${HUB.y})`}>
        {wedges.map((w) => {
          const halfW = w.width / 2
          const d = `M 0,0 L ${-halfW},${w.len} Q 0,${w.len - w.notch} ${halfW},${w.len} Z`
          const rotateInitial = reducedMotion ? w.spreadDeg : 0
          const rotateAnimate = reducedMotion ? undefined : [0, w.spreadDeg, w.spreadDeg, 0]
          return (
            <motion.g
              key={w.id}
              style={{ transformOrigin: '0px 0px' }}
              initial={{ rotate: rotateInitial }}
              animate={rotateAnimate ? { rotate: rotateAnimate } : undefined}
              transition={wedgeTransition(w.stagger)}
            >
              <path d={d} fill={TRUST_BLUE} stroke={SKY} strokeOpacity={0.35} strokeWidth={1} opacity={0.94} />
            </motion.g>
          )
        })}
      </g>

      {/* finial tip */}
      <rect x={HUB.x - 2.5} y={HUB.y - 14} width={5} height={14} rx={2} fill={SILVER} />

      {/* storm — abstract rain streaks / hail, falling and deflecting off the open canopy */}
      {drops.map((d) => {
        const surfaceY = canopySurfaceY(d.x - HUB.x)
        const restY = d.underCanopy ? surfaceY : 400
        const finalX = d.underCanopy ? d.x + d.driftX : d.x
        const yKeyframes = reducedMotion ? undefined : [-20, restY, restY, -20]
        const xKeyframes = reducedMotion ? undefined : [d.x, d.x, finalX, finalX]
        const opacityKeyframes = reducedMotion ? undefined : [0, 1, d.underCanopy ? 0.15 : 1, 0]

        if (reducedMotion) {
          // Static settled pose: deflected drops rest just past the canopy edge, faded; unprotected ones sit at the ground.
          return (
            <g key={d.id} opacity={d.underCanopy ? 0.25 : 0.7} transform={`translate(${finalX}, ${d.underCanopy ? restY : 400})`}>
              {d.kind === 'drop' ? (
                <ellipse rx={2.6 * d.size} ry={7 * d.size} fill={SKY} />
              ) : (
                <rect x={-3.5 * d.size} y={-3.5 * d.size} width={7 * d.size} height={7 * d.size} rx={1.5} fill="#DCE7F5" transform="rotate(45)" />
              )}
            </g>
          )
        }

        return (
          <motion.g
            key={d.id}
            initial={{ x: d.x, y: -20, opacity: 0 }}
            animate={{ x: xKeyframes, y: yKeyframes, opacity: opacityKeyframes }}
            transition={dropTransition(d.delayFrac)}
          >
            {d.kind === 'drop' ? (
              <ellipse rx={2.6 * d.size} ry={7 * d.size} fill={SKY} />
            ) : (
              <rect x={-3.5 * d.size} y={-3.5 * d.size} width={7 * d.size} height={7 * d.size} rx={1.5} fill="#DCE7F5" transform="rotate(45)" />
            )}
          </motion.g>
        )
      })}
    </svg>
  )
}

function DynamicHeroVisual() {
  const reducedMotion = Boolean(useReducedMotion())
  return (
    <div
      className="relative overflow-hidden w-full h-full min-h-[60vh] flex items-center justify-center"
      style={{ background: `radial-gradient(ellipse at 50% 45%, rgba(96,165,250,0.1), transparent 62%), linear-gradient(180deg, ${NAVY_DEEP} 0%, ${NAVY} 60%, ${NAVY_DEEP} 100%)` }}
    >
      <div className="w-full h-full max-w-2xl">
        <UmbrellaHeroIllustration reducedMotion={reducedMotion} />
      </div>
    </div>
  )
}

// ─── Hero copy — centered on top of the full-bleed illustration ────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: `${SKY}55`, background: 'rgba(5,8,16,0.55)', color: SKY }}
      >
        <Umbrella size={13} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: DISPLAY, color: TEXT }} className="text-4xl md:text-6xl font-semibold leading-[1.05] mb-6">
        {data.hero.headline}
      </h1>
      <p style={{ fontFamily: SANS, color: TEXT_MUTED }} className="text-lg max-w-xl mx-auto mb-8 leading-relaxed">
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
        <a
          href={`tel:${data.phone}`}
          style={{ fontFamily: SANS, background: BLUE }}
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
          View Coverage
        </a>
      </div>
      <Integrated palette={palette} badges={TRUST_BADGES} />
    </div>
  )
}

export default function Dynamic({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: SANS, background: NAVY, color: TEXT }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ background: 'rgba(10,15,30,0.85)', borderColor: 'rgba(236,238,243,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: DISPLAY, color: TEXT }} className="font-semibold text-lg tracking-tight">{data.business_name}</span>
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

      {/* Hero — H1 FullBleedCentered. Flat SVG umbrella fan, continuously
          looping (furl -> open -> hold -> furl again) with rain deflecting
          off it during the hold phase — a genuinely different technique from
          Cinematic's scroll-scrubbed WebGL scene, not a dialed-down copy. */}
      <FullBleedCentered minHeight="85vh" copy={<HeroCopy data={data} />} visual={<DynamicHeroVisual />} />

      {/* Services — S1 GridCards */}
      <GridCards
        id="services"
        items={data.services}
        icons={SERVICE_ICONS}
        palette={palette}
        title="Coverage We Offer"
        subtitle={`Insurance services for ${data.city}, ${data.state}`}
      />

      {/* Benefits — B1 Checklist */}
      <Checklist items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="Getting Covered Is Simple" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Our Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Common Questions" />

      {/* CTA banner — C2 SplitDecorative */}
      <SplitDecorative
        palette={palette}
        headline="Protected, Whatever the Forecast"
        subline={`Serving ${data.city}, ${data.state} — free, no-obligation quote in minutes`}
        cta={data.hero.cta}
        phone={data.phone}
      />

      <footer className="py-8 px-6 text-center text-xs" style={{ color: 'rgba(236,238,243,0.4)', borderTop: '1px solid rgba(236,238,243,0.08)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
