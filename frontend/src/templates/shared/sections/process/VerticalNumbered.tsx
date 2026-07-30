import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// P1 — numbered list, top-to-bottom.
export default function VerticalNumbered({ items, palette: p, title = 'How It Works', id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-4xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-14">{title}</h2>
        <div className="space-y-6">
          {items.map((step, i) => (
            <div key={i} className="flex items-start gap-5">
              <div
                style={{ fontFamily: p.displayFont, background: `linear-gradient(135deg, ${p.accent}, ${p.accent2 ?? p.accent})` }}
                className="w-11 h-11 rounded-full flex items-center justify-center text-white font-semibold text-sm flex-shrink-0"
              >
                {i + 1}
              </div>
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="pt-2.5 text-sm leading-relaxed">{step}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
