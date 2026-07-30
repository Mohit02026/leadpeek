import { ArrowRight } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// P4 — cards with arrow connectors between them, wraps to a grid.
export default function ConnectedCards({ items, palette: p, title = 'How It Works', id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-14">{title}</h2>
        <div className="flex flex-wrap justify-center gap-3">
          {items.map((step, i) => (
            <div key={i} className="flex items-center gap-3">
              <div
                className="rounded-2xl p-5 border w-52 flex flex-col gap-3"
                style={{ background: p.surface, borderColor: p.surfaceBorder }}
              >
                <div style={{ background: p.accent }} className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold">{i + 1}</div>
                <p style={{ color: p.text, fontFamily: p.bodyFont }} className="text-sm leading-relaxed">{step}</p>
              </div>
              {i < items.length - 1 && <ArrowRight size={20} color={p.textMuted} className="hidden md:block flex-shrink-0" opacity={0.5} />}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
