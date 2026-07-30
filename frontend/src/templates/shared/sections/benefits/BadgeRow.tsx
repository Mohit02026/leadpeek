import { Sparkles } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// B4 — compact wrapped pill badges.
export default function BadgeRow({ items, palette: p, title, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-16 px-6" style={{ background: `${p.accent}0d`, borderTop: `${p.surfaceBorder} 1px solid`, borderBottom: `${p.surfaceBorder} 1px solid` }}>
      <div className="max-w-4xl mx-auto text-center">
        {title && <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold mb-8">{title}</h2>}
        <div className="flex flex-wrap gap-3 justify-center">
          {items.map((b, i) => (
            <div
              key={i}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 border text-sm font-medium"
              style={{ borderColor: p.surfaceBorder, background: p.surface, color: p.text, fontFamily: p.bodyFont }}
            >
              <Sparkles size={13} color={p.accent} />
              {b}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
