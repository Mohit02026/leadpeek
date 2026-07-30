import type { FaqItem, SectionPalette } from '../types'

interface Props {
  items: FaqItem[]
  palette: SectionPalette
  title?: string
  id?: string
}

// F1 — all questions open, stacked cards.
export default function StaticList({ items, palette: p, title = 'Common Questions', id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-12">{title}</h2>
        <div className="space-y-4">
          {items.map((f, i) => (
            <div key={i} className="rounded-xl p-5 border" style={{ background: p.surface, borderColor: p.surfaceBorder }}>
              <p style={{ color: p.accent, fontFamily: p.bodyFont }} className="font-semibold text-sm mb-2">{f.q}</p>
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
