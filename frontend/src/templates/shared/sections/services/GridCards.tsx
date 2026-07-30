import type { SectionPalette, IconComponent } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  icons?: IconComponent[]
  title?: string
  subtitle?: string
  id?: string
}

// S1 — icon + text cards in a responsive grid.
export default function GridCards({ items, palette: p, icons, title = 'What We Do', subtitle, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-3xl md:text-4xl font-semibold mb-3">{title}</h2>
          {subtitle && <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm">{subtitle}</p>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((s, i) => {
            const Icon = icons?.[i % icons.length]
            return (
              <div key={i} className="rounded-2xl p-6 border transition-colors" style={{ background: p.surface, borderColor: p.surfaceBorder }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4" style={{ background: `${p.accent}22` }}>
                  {Icon ? <Icon size={18} color={p.accent} /> : (
                    <span style={{ fontFamily: p.displayFont, color: p.accent }} className="text-sm font-bold">{i + 1}</span>
                  )}
                </div>
                <p style={{ fontFamily: p.bodyFont, color: p.text }} className="text-sm leading-relaxed font-medium">{s}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
