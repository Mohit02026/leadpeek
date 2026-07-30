import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// P2 — left-to-right connected timeline (dots + line), wraps to a grid on mobile.
export default function HorizontalTimeline({ items, palette: p, title = 'How It Works', id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-16">{title}</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 md:gap-4 relative">
          <div
            className="hidden md:block absolute top-[18px] left-0 right-0 h-px"
            style={{ background: `linear-gradient(90deg, ${p.surfaceBorder}, ${p.accent}55, ${p.surfaceBorder})` }}
          />
          {items.slice(0, 4).map((step, i) => (
            <div key={i} className="relative flex flex-col items-center text-center">
              <div
                style={{ background: p.accent }}
                className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0 relative z-10"
              >
                {i + 1}
              </div>
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="mt-4 text-sm leading-relaxed max-w-[200px]">{step}</p>
            </div>
          ))}
        </div>
        {items.length > 4 && (
          <div className="mt-8 space-y-3 max-w-md mx-auto">
            {items.slice(4).map((step, i) => (
              <div key={i} className="flex items-start gap-3">
                <div style={{ background: p.accent }} className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">{i + 5}</div>
                <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed pt-0.5">{step}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
