import type { LucideIcon } from 'lucide-react'

// Every section variant that takes an icon prop uses lucide-react's own
// `LucideIcon` type directly rather than a narrower hand-rolled
// `ComponentType<{size?,color?}>` — the latter is structurally incompatible
// with lucide's `ForwardRefExoticComponent` + `propTypes` validator map (a
// real TS quirk, not a runtime mismatch), which forced awkward
// `as unknown as ...` casts at every call site. Importing the real type here
// once removes the need for that entirely.
export type IconComponent = LucideIcon

// Shared contract for every section-variant component. Each template passes its
// own palette/fonts so a shared STRUCTURE still reads as visually bespoke per
// business type — only the layout is shared, not the identity.
export interface SectionPalette {
  /** Primary accent — buttons, active states, key highlights */
  accent: string
  /** Secondary accent for two-tone effects; falls back to `accent` if omitted */
  accent2?: string
  /** Primary text color (on the section's own background) */
  text: string
  /** Muted/secondary text color */
  textMuted: string
  /** Card/panel background color */
  surface: string
  /** Border color for cards/panels */
  surfaceBorder: string
  /** Page background color (used for gradients/edges within a section) */
  pageBg: string
  displayFont: string
  bodyFont: string
}

export interface FaqItem {
  q: string
  a: string
}
