import type { SectionPalette, IconComponent } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  icons?: IconComponent[]
  title?: string
  subtitle?: string
  id?: string
}

// S3 — asymmetric bento grid: first item is a large featured tile, the rest
// are smaller tiles filling around it.
export default function BentoGrid({ items, palette: p, icons, title = 'What We Do', subtitle, id }: Props) {
  if (items.length === 0) return null
  const [first, ...rest] = items
  const FirstIcon = icons?.[0]
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-3xl md:text-4xl font-semibold mb-3">{title}</h2>
          {subtitle && <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm">{subtitle}</p>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div
            className="md:col-span-2 md:row-span-2 rounded-2xl p-8 border flex flex-col justify-between min-h-[220px]"
            style={{ background: `linear-gradient(135deg, ${p.accent}1a, ${p.surface})`, borderColor: p.surfaceBorder }}
          >
            <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-6" style={{ background: `${p.accent}2a` }}>
              {FirstIcon ? <FirstIcon size={22} color={p.accent} /> : (
                <span style={{ fontFamily: p.displayFont, color: p.accent }} className="text-lg font-bold">1</span>
              )}
            </div>
            <p style={{ fontFamily: p.bodyFont, color: p.text }} className="text-xl font-semibold leading-snug">{first}</p>
          </div>
          {rest.map((s, i) => {
            const Icon = icons?.[(i + 1) % icons.length]
            return (
              <div key={i} className="rounded-2xl p-6 border" style={{ background: p.surface, borderColor: p.surfaceBorder }}>
                <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-4" style={{ background: `${p.accent}22` }}>
                  {Icon ? <Icon size={16} color={p.accent} /> : (
                    <span style={{ fontFamily: p.displayFont, color: p.accent }} className="text-xs font-bold">{i + 2}</span>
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
