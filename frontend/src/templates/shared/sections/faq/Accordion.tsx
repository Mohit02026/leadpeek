import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { FaqItem, SectionPalette } from '../types'

interface Props {
  items: FaqItem[]
  palette: SectionPalette
  title?: string
  id?: string
}

// F2 — click-to-expand, one open at a time.
export default function Accordion({ items, palette: p, title = 'Common Questions', id }: Props) {
  const [open, setOpen] = useState(0)
  if (items.length === 0) return null
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-3xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-12">{title}</h2>
        <div className="space-y-3">
          {items.map((f, i) => {
            const isOpen = open === i
            return (
              <div key={i} className="rounded-xl border overflow-hidden" style={{ background: p.surface, borderColor: p.surfaceBorder }}>
                <button
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  className="w-full flex items-center justify-between gap-4 p-5 text-left cursor-pointer"
                >
                  <span style={{ color: p.text, fontFamily: p.bodyFont }} className="font-semibold text-sm">{f.q}</span>
                  <ChevronDown
                    size={16}
                    color={p.accent}
                    style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease', flexShrink: 0 }}
                  />
                </button>
                <div style={{ maxHeight: isOpen ? 200 : 0, transition: 'max-height 0.25s ease' }} className="overflow-hidden">
                  <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed px-5 pb-5">{f.a}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
