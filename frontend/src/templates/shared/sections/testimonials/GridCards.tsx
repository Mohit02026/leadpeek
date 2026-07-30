import { Star } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// T1 — 3-col grid of quote cards.
export default function GridCards({ items, palette: p, title = 'What Customers Say', id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-20 px-6" style={{ background: `${p.text}05`, borderTop: `1px solid ${p.surfaceBorder}`, borderBottom: `1px solid ${p.surfaceBorder}` }}>
      <div className="max-w-4xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-10">{title}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {items.map((t, i) => (
            <div key={i} className="rounded-2xl p-5 border" style={{ background: p.surface, borderColor: p.surfaceBorder }}>
              <div className="flex gap-0.5 mb-3">{[...Array(5)].map((_, j) => <Star key={j} size={13} fill={p.accent} color={p.accent} />)}</div>
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed italic">{t}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
