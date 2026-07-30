import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// P3 — steps arranged circularly around a center hub (desktop); stacks to a
// simple numbered list on narrow viewports since circular layouts don't
// survive small screens.
export default function StepWheel({ items, palette: p, title = 'How It Works', id }: Props) {
  if (items.length === 0) return null
  const n = items.length
  const radius = 42 // percent of container
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-14">{title}</h2>

        {/* Desktop: circular wheel */}
        <div className="hidden md:block relative mx-auto" style={{ width: 480, height: 480 }}>
          <div
            className="absolute inset-0 rounded-full border"
            style={{ borderColor: p.surfaceBorder, margin: '15%' }}
          />
          <div
            className="absolute rounded-full flex items-center justify-center text-center px-6"
            style={{ inset: '32%', background: `${p.accent}18`, border: `1px solid ${p.accent}40` }}
          >
            <span style={{ fontFamily: p.displayFont, color: p.accent }} className="text-sm font-semibold">Your Journey</span>
          </div>
          {items.map((step, i) => {
            const angle = (i / n) * Math.PI * 2 - Math.PI / 2
            const x = 50 + radius * Math.cos(angle)
            const y = 50 + radius * Math.sin(angle)
            return (
              <div
                key={i}
                className="absolute flex flex-col items-center text-center"
                style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', width: 140 }}
              >
                <div style={{ background: p.accent }} className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-semibold mb-2">{i + 1}</div>
                <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-xs leading-relaxed">{step}</p>
              </div>
            )
          })}
        </div>

        {/* Mobile: simple stacked list */}
        <div className="md:hidden space-y-5">
          {items.map((step, i) => (
            <div key={i} className="flex items-start gap-4">
              <div style={{ background: p.accent }} className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">{i + 1}</div>
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed pt-1">{step}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
