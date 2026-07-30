import type { SectionPalette, IconComponent } from '../types'

export interface TrustBadgeDef {
  label: string
  icon: IconComponent
}

interface Props {
  badges: TrustBadgeDef[]
  palette: SectionPalette
  id?: string
}

// TR2 — icon + label badges, no numbers.
export default function BadgeRow({ badges, palette: p, id }: Props) {
  if (badges.length === 0) return null
  return (
    <section id={id} className="py-8 px-6 border-y" style={{ borderColor: p.surfaceBorder }}>
      <div className="max-w-4xl mx-auto flex flex-wrap gap-x-8 gap-y-3 justify-center">
        {badges.map(({ label, icon: Icon }, i) => (
          <div key={i} className="flex items-center gap-2">
            <Icon size={16} color={p.accent} />
            <span style={{ fontFamily: p.bodyFont, color: p.textMuted }} className="text-sm font-medium">{label}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
