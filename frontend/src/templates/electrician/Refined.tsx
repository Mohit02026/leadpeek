import { Phone, Zap, ShieldCheck, Clock } from 'lucide-react'
import type { PageData } from '../../components/LandingPage'
import FramedObject from '../shared/hero/FramedObject'
import type { SectionPalette } from '../shared/sections/types'
import BentoGrid from '../shared/sections/services/BentoGrid'
import BadgeRowBenefits from '../shared/sections/benefits/BadgeRow'
import HorizontalTimeline from '../shared/sections/process/HorizontalTimeline'
import MarqueeTicker from '../shared/sections/testimonials/MarqueeTicker'
import StaticList from '../shared/sections/faq/StaticList'
import TrustBadgeRow from '../shared/sections/trust/BadgeRow'
import SplitDecorative from '../shared/sections/cta/SplitDecorative'

const HEAD_FONT = "'Space Grotesk Variable', system-ui, sans-serif"
const BODY_FONT = "'InterVariable', system-ui, sans-serif"

const CHARCOAL = '#0B0F14'
const AMBER = '#F4A300'
const VOLT_BLUE = '#2E5EFF'
const COOL_WHITE = '#E8ECEF'

const palette: SectionPalette = {
  accent: AMBER,
  accent2: VOLT_BLUE,
  text: COOL_WHITE,
  textMuted: 'rgba(232,236,239,0.7)',
  surface: 'rgba(232,236,239,0.03)',
  surfaceBorder: 'rgba(232,236,239,0.10)',
  pageBg: CHARCOAL,
  displayFont: HEAD_FONT,
  bodyFont: BODY_FONT,
}

// ─── Hero visual — quiet ambient glow, no motion loop beyond a slow CSS pulse ─

function AmbientGlowVisual() {
  return (
    <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, #0B0F14 0%, #0E1420 60%, #0B0F14 100%)` }}>
      <style>{`
        @keyframes ambientGlowPulseFramed {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 0.85; }
        }
      `}</style>
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 70% 55% at 50% 35%, rgba(244,163,0,0.22) 0%, transparent 60%), radial-gradient(ellipse 60% 50% at 30% 75%, rgba(46,94,255,0.14) 0%, transparent 60%)`,
          animation: 'ambientGlowPulseFramed 6s ease-in-out infinite',
        }}
      />
    </div>
  )
}

// ─── Hero copy — majority width beside the framed glow visual ────────────

function HeroCopy({ data }: { data: PageData }) {
  return (
    <div className="w-full max-w-xl text-left flex flex-col items-start">
      <div
        className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium mb-8 border"
        style={{ borderColor: 'rgba(244,163,0,0.3)', color: AMBER, backgroundColor: 'rgba(244,163,0,0.08)' }}
      >
        <Zap size={13} strokeWidth={2.5} />
        {data.tagline}
      </div>
      <h1 style={{ fontFamily: HEAD_FONT, color: COOL_WHITE }} className="text-4xl md:text-6xl font-semibold leading-[1.08] mb-6">
        {data.hero.headline}
      </h1>
      <p className="text-lg leading-relaxed max-w-xl mb-10" style={{ color: 'rgba(232,236,239,0.65)' }}>
        {data.hero.subheadline}
      </p>
      <div className="flex flex-col sm:flex-row gap-4">
        <a
          href={`tel:${data.phone}`}
          style={{ backgroundColor: AMBER, color: CHARCOAL }}
          className="font-semibold px-8 py-4 rounded-md text-base hover:brightness-110 transition-all shadow-lg"
        >
          {data.hero.cta}
        </a>
        <a
          href="#services"
          className="font-semibold px-8 py-4 rounded-md text-base border transition-colors"
          style={{ borderColor: 'rgba(232,236,239,0.25)', color: COOL_WHITE }}
        >
          View Services
        </a>
      </div>
    </div>
  )
}

export default function Refined({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: BODY_FONT, backgroundColor: CHARCOAL, color: COOL_WHITE }} className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md border-b" style={{ backgroundColor: 'rgba(11,15,20,0.85)', borderColor: 'rgba(232,236,239,0.08)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span style={{ fontFamily: HEAD_FONT, color: COOL_WHITE }} className="font-semibold text-lg tracking-tight">
            {data.business_name}
          </span>
          <a
            href={`tel:${data.phone}`}
            style={{ backgroundColor: AMBER, color: CHARCOAL }}
            className="font-semibold text-sm px-5 py-2.5 rounded-md hover:brightness-110 transition-all inline-flex items-center gap-2"
          >
            <Phone size={15} strokeWidth={2.5} />
            {data.phone || 'Call Us'}
          </a>
        </div>
      </nav>

      {/* Hero — H4 FramedObject: calm ambient glow contained in a bordered frame, copy beside it */}
      <FramedObject
        palette={palette}
        minHeight="82vh"
        frameSide="right"
        copy={<HeroCopy data={data} />}
        visual={<AmbientGlowVisual />}
      />

      {/* Trust strip — TR2 BadgeRow, adapted from real hardcoded phrases already in this file */}
      <TrustBadgeRow
        badges={[
          { label: 'Licensed Electricians', icon: ShieldCheck },
          { label: 'Ready When You Need Us', icon: Clock },
        ]}
        palette={palette}
      />

      {/* Services — S3 BentoGrid */}
      <BentoGrid
        items={data.services}
        palette={palette}
        icons={[Zap]}
        title="Our Services"
        subtitle={`Licensed electrical work in ${data.city}, ${data.state}`}
        id="services"
      />

      {/* Benefits — B4 BadgeRow */}
      <BadgeRowBenefits items={data.benefits} palette={palette} title={`Why ${data.city} Trusts Us`} />

      {/* Process — P2 HorizontalTimeline */}
      <HorizontalTimeline items={data.process_steps} palette={palette} title="How It Works" />

      {/* Testimonials — T3 MarqueeTicker */}
      <MarqueeTicker items={data.testimonials} palette={palette} title="What Clients Say" />

      {/* FAQ — F1 StaticList */}
      <StaticList items={data.faq} palette={palette} title="Frequently Asked Questions" />

      {/* CTA Banner — C2 SplitDecorative */}
      <SplitDecorative
        headline="Ready to Get Started?"
        subline={`Serving ${data.city}, ${data.state} — licensed electricians ready when you need them.`}
        cta={data.hero.cta}
        phone={data.phone}
        palette={palette}
      />

      <footer className="py-8 px-6 text-center text-xs border-t" style={{ borderColor: 'rgba(232,236,239,0.08)', color: 'rgba(232,236,239,0.4)' }}>
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}
