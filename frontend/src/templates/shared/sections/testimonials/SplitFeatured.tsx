import { Star } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// T4 — alternating full-width quote rows, avatar-initial circle + quote.
export default function SplitFeatured({ items, palette: p, title = 'What Customers Say', id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-20 px-6" style={{ background: `${p.text}05`, borderTop: `1px solid ${p.surfaceBorder}`, borderBottom: `1px solid ${p.surfaceBorder}` }}>
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-12">{title}</h2>
        <div className="space-y-8">
          {items.map((t, i) => {
            const flip = i % 2 === 1
            return (
              <div key={i} className={`flex items-start gap-5 ${flip ? 'flex-row-reverse text-right' : ''}`}>
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 font-semibold"
                  style={{ background: `${p.accent}22`, color: p.accent, fontFamily: p.displayFont }}
                >
                  {String.fromCharCode(65 + (i % 26))}
                </div>
                <div className={flip ? 'flex flex-col items-end' : ''}>
                  <div className="flex gap-0.5 mb-2">{[...Array(5)].map((_, j) => <Star key={j} size={12} fill={p.accent} color={p.accent} />)}</div>
                  <p style={{ color: p.text, fontFamily: p.bodyFont }} className="text-base leading-relaxed italic">{t}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
