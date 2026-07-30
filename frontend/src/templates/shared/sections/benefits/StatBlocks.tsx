import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// B2 — bold, oversized statement blocks (no fabricated numbers — real benefit
// copy given outsized typographic weight instead of a numeric stat).
export default function StatBlocks({ items, palette: p, title, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-20 px-6" style={{ background: `${p.accent}0d`, borderTop: `${p.surfaceBorder} 1px solid`, borderBottom: `${p.surfaceBorder} 1px solid` }}>
      <div className="max-w-5xl mx-auto">
        {title && <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-12">{title}</h2>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
          {items.map((b, i) => (
            <div key={i} className="pl-6 border-l-2" style={{ borderColor: p.accent }}>
              <p style={{ fontFamily: p.displayFont, color: p.text }} className="text-xl md:text-2xl font-semibold leading-snug">{b}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
