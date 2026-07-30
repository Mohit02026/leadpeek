import { Phone } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  headline: string
  subline: string
  cta: string
  phone: string
  palette: SectionPalette
  id?: string
}

// C1 — centered gradient band.
export default function CenteredBand({ headline, subline, cta, phone, palette: p, id }: Props) {
  return (
    <section id={id} className="py-20 px-6" style={{ background: `linear-gradient(120deg, ${p.accent}, ${p.accent2 ?? p.accent})` }}>
      <div className="max-w-2xl mx-auto text-center">
        <h2 style={{ fontFamily: p.displayFont, color: p.pageBg }} className="text-2xl md:text-3xl font-semibold mb-4">{headline}</h2>
        <p style={{ color: `${p.pageBg}cc`, fontFamily: p.bodyFont }} className="mb-8 text-sm">{subline}</p>
        <a
          href={`tel:${phone}`}
          className="inline-flex items-center gap-2 font-bold px-10 py-4 rounded-full hover:brightness-110 transition-all"
          style={{ background: p.pageBg, color: p.accent }}
        >
          <Phone size={18} />
          {cta}
        </a>
      </div>
    </section>
  )
}
