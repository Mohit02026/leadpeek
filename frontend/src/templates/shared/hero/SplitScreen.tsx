import type { ReactNode } from 'react'
import type { SectionPalette } from '../sections/types'

interface Props {
  visual: ReactNode
  copy: ReactNode
  palette: SectionPalette
  minHeight?: string
  /** Which side the visual sits on at desktop width. Copy always comes first
   * in DOM order (mobile stacks copy above visual). */
  visualSide?: 'left' | 'right'
}

// H2 — 50/50 split: visual contained to one half, copy in the other.
// NOTE for retrofit: the template's own HeroCopy component must be
// left/center-neutral (not hardcoded `text-center`) for this to look right —
// check and adjust its alignment classes when wiring this in.
export default function SplitScreen({ visual, copy, palette: p, minHeight = '100vh', visualSide = 'right' }: Props) {
  // Copy always comes first in DOM (mobile stacks copy above visual); `order`
  // only reassigns desktop column position.
  return (
    <div className="grid md:grid-cols-2" style={{ minHeight, background: p.pageBg }}>
      <div className={`relative flex items-center justify-center p-8 md:p-14 ${visualSide === 'right' ? 'md:order-1' : 'md:order-2'}`}>
        {copy}
      </div>
      <div className={`relative overflow-hidden ${visualSide === 'right' ? 'md:order-2' : 'md:order-1'}`} style={{ minHeight: '50vh' }}>
        {visual}
      </div>
    </div>
  )
}
