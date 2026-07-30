import { ShieldCheck } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// B1 — 2-col checklist with icons.
export default function Checklist({ items, palette: p, title, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-20 px-6" style={{ background: `${p.accent}0d`, borderTop: `${p.surfaceBorder} 1px solid`, borderBottom: `${p.surfaceBorder} 1px solid` }}>
      <div className="max-w-4xl mx-auto">
        {title && <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-10">{title}</h2>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {items.map((b, i) => (
            <div key={i} className="flex items-start gap-3">
              <ShieldCheck size={18} className="flex-shrink-0 mt-0.5" color={p.accent} />
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed">{b}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
