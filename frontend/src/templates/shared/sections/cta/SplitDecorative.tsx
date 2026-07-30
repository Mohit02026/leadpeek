import { Phone, Sparkles } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  headline: string
  subline: string
  cta: string
  phone: string
  palette: SectionPalette
  id?: string
}

// C2 — left text / right decorative icon-grid shape.
export default function SplitDecorative({ headline, subline, cta, phone, palette: p, id }: Props) {
  return (
    <section id={id} className="py-20 px-6" style={{ background: p.surface, borderTop: `1px solid ${p.surfaceBorder}` }}>
      <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-[1.4fr,1fr] gap-10 items-center">
        <div>
          <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold mb-4">{headline}</h2>
          <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="mb-8 text-sm max-w-md">{subline}</p>
          <a
            href={`tel:${phone}`}
            className="inline-flex items-center gap-2 font-bold px-8 py-4 rounded-full hover:brightness-110 transition-all text-white"
            style={{ background: p.accent }}
          >
            <Phone size={18} />
            {cta}
          </a>
        </div>
        <div className="hidden md:grid grid-cols-3 gap-3">
          {[...Array(9)].map((_, i) => (
            <div
              key={i}
              className="aspect-square rounded-xl flex items-center justify-center"
              style={{ background: `${p.accent}${i % 3 === 1 ? '2a' : '12'}` }}
            >
              {i % 3 === 1 && <Sparkles size={16} color={p.accent} />}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
