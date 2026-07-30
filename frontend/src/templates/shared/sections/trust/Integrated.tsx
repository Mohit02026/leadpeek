import type { SectionPalette, IconComponent } from '../types'

export interface TrustBadgeDef {
  label: string
  icon: IconComponent
}

interface Props {
  badges: TrustBadgeDef[]
  palette: SectionPalette
}

// TR3 — no separate trust section at all; this renders as a compact chip row
// meant to be dropped directly inside a template's HeroCopy component.
export default function Integrated({ badges, palette: p }: Props) {
  if (badges.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2 justify-center mb-8">
      {badges.map(({ label, icon: Icon }, i) => (
        <div
          key={i}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium border"
          style={{ borderColor: `${p.accent}40`, background: `${p.accent}12`, color: p.accent, fontFamily: p.bodyFont }}
        >
          <Icon size={12} />
          {label}
        </div>
      ))}
    </div>
  )
}
