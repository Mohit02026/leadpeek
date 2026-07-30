import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  subtitle?: string
  id?: string
}

// S4 — large display-serif/geometric numbers beside each service, magazine style.
export default function NumberedEditorial({ items, palette: p, title = 'What We Do', subtitle, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-3xl mx-auto">
        <div className="mb-16">
          <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-3xl md:text-4xl font-semibold mb-3">{title}</h2>
          {subtitle && <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm">{subtitle}</p>}
        </div>
        <div>
          {items.map((s, i) => (
            <div key={i} className="flex items-baseline gap-6 py-6 border-b" style={{ borderColor: p.surfaceBorder }}>
              <span
                style={{ fontFamily: p.displayFont, color: `${p.accent}55`, WebkitTextStroke: `1px ${p.accent}` }}
                className="text-4xl md:text-5xl font-bold flex-shrink-0 w-16 tabular-nums"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <p style={{ fontFamily: p.bodyFont, color: p.text }} className="text-lg font-medium leading-relaxed">{s}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
