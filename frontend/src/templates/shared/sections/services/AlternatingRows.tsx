import type { SectionPalette, IconComponent } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  icons?: IconComponent[]
  title?: string
  subtitle?: string
  id?: string
}

// S2 — zigzag left-right feature rows, icon/number badge alternating sides.
export default function AlternatingRows({ items, palette: p, icons, title = 'What We Do', subtitle, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-16">
          <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-3xl md:text-4xl font-semibold mb-3">{title}</h2>
          {subtitle && <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm">{subtitle}</p>}
        </div>
        <div className="space-y-8">
          {items.map((s, i) => {
            const Icon = icons?.[i % icons.length]
            const flip = i % 2 === 1
            return (
              <div key={i} className={`flex items-center gap-6 ${flip ? 'flex-row-reverse' : ''}`}>
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0"
                  style={{ background: `linear-gradient(135deg, ${p.accent}33, ${(p.accent2 ?? p.accent)}18)`, border: `1px solid ${p.surfaceBorder}` }}
                >
                  {Icon ? <Icon size={24} color={p.accent} /> : (
                    <span style={{ fontFamily: p.displayFont, color: p.accent }} className="text-lg font-bold">{i + 1}</span>
                  )}
                </div>
                <div className="flex-1 h-px" style={{ background: p.surfaceBorder }} />
                <p style={{ fontFamily: p.bodyFont, color: p.text }} className={`text-base font-medium max-w-md ${flip ? 'text-right' : ''}`}>{s}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
