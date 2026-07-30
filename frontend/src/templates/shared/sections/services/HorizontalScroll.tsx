import type { SectionPalette, IconComponent } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  icons?: IconComponent[]
  title?: string
  subtitle?: string
  id?: string
}

// S5 — horizontally snap-scrolling card row.
export default function HorizontalScroll({ items, palette: p, icons, title = 'What We Do', subtitle, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24">
      <div className="max-w-6xl mx-auto px-6">
        <div className="mb-10">
          <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-3xl md:text-4xl font-semibold mb-3">{title}</h2>
          {subtitle && <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm">{subtitle}</p>}
        </div>
      </div>
      <div className="flex gap-5 overflow-x-auto px-6 pb-4 snap-x snap-mandatory scrollbar-hide" style={{ scrollbarWidth: 'none' }}>
        {items.map((s, i) => {
          const Icon = icons?.[i % icons.length]
          return (
            <div
              key={i}
              className="rounded-2xl p-6 border flex-shrink-0 snap-start"
              style={{ background: p.surface, borderColor: p.surfaceBorder, width: 260 }}
            >
              <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4" style={{ background: `${p.accent}22` }}>
                {Icon ? <Icon size={18} color={p.accent} /> : (
                  <span style={{ fontFamily: p.displayFont, color: p.accent }} className="text-sm font-bold">{i + 1}</span>
                )}
              </div>
              <p style={{ fontFamily: p.bodyFont, color: p.text }} className="text-sm leading-relaxed font-medium">{s}</p>
            </div>
          )
        })}
        <div className="flex-shrink-0 w-2" />
      </div>
    </section>
  )
}
