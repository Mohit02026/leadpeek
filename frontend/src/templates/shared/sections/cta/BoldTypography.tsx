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

// C3 — oversized text treatment, minimal decoration.
export default function BoldTypography({ headline, subline, cta, phone, palette: p, id }: Props) {
  return (
    <section id={id} className="py-24 px-6 text-center" style={{ background: p.pageBg }}>
      <div className="max-w-3xl mx-auto">
        <h2
          style={{ fontFamily: p.displayFont, color: p.text }}
          className="text-4xl md:text-6xl font-bold leading-[1.05] mb-6 tracking-tight"
        >
          {headline}
        </h2>
        <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="mb-10 text-base max-w-lg mx-auto">{subline}</p>
        <a
          href={`tel:${phone}`}
          className="inline-flex items-center gap-2 font-bold px-10 py-4 rounded-full hover:brightness-110 transition-all text-white"
          style={{ background: p.accent }}
        >
          <Phone size={18} />
          {cta}
        </a>
      </div>
    </section>
  )
}
