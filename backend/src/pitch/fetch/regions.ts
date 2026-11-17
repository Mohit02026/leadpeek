import type { z } from 'zod'
import type { BlockTag } from '../types'

export type Tag = z.infer<typeof BlockTag>
export type Attrs = Record<string, string>

export function parseAttrs(src: string): Attrs {
  const out: Attrs = {}
  for (const m of src.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const key = m[1].toLowerCase()
    if (!(key in out)) out[key] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return out
}

export interface Ctx {
  region: Tag
  strongMain: boolean // inside <main> or role=main: header/footer inference is off
  weakMain: boolean // inside an id-hinted content wrapper
  scoped: boolean // inside article/section/aside: a <header> here is a section header
}

export const ROOT: Ctx = { region: 'main', strongMain: false, weakMain: false, scoped: false }

const NAV_HINT = /^(?:unifiednav\w*|(?:main|site|primary|top|mobile|header)?[-_]?nav(?:bar|igation)?(?:[-_]?(?:more|rendered|menu|list|links?|container|wrapper))?|(?:main|primary|site|header)[-_]menu|navlist)$/i
const HEAD_HINT = /^(?:dm|site|page|main)?-?(?:header|masthead)(?:container|wrapper|resp|section|widget|block)?$|^header[-_](?:section|widget|block)$/i
const FOOT_HINT = /^(?:dm|site|page|main)?-?(?:footer|colophon)(?:container|wrapper|resp|section|sections|widget|block)?$|^footer[-_](?:section|sections|widget|block|copyright\w*|social\w*)$|^(?:info)?footerblock$/i
const MAIN_ID = /^(?:main|main-content|content|dm_content|site_content|primary)$/i
const NOISE = /cookie|consent|gdpr|ccpa|popup|modal-backdrop/i

const tokens = (a: Attrs): string[] => [...(a.id ? [a.id] : []), ...(a.class ?? '').split(/\s+/).filter(Boolean)]

// Cookie banners, hidden elements and similar noise are dropped with their subtree.
export function isNoise(a: Attrs): boolean {
  if ('hidden' in a || /display\s*:\s*none/i.test(a.style ?? '')) return true
  return tokens(a).some(t => NOISE.test(t))
}

function roleRegion(role: string | undefined): Tag | null {
  switch (role?.toLowerCase()) {
    case 'banner': return 'header'
    case 'contentinfo': return 'footer'
    case 'navigation': return 'nav'
    case 'main': return 'main'
    default: return null
  }
}

function tagRegion(name: string, ctx: Ctx): Tag | null {
  if (name === 'nav' || name === 'main') return name
  if ((name === 'header' || name === 'footer') && !ctx.strongMain && !ctx.scoped) return name
  return null
}

function hintRegion(a: Attrs, ctx: Ctx): Tag | null {
  if (ctx.strongMain) return null
  const t = tokens(a)
  if (t.some(x => NAV_HINT.test(x) || /^unifiednav/i.test(x))) return 'nav'
  if (t.some(x => FOOT_HINT.test(x))) return 'footer'
  if (t.some(x => HEAD_HINT.test(x))) return 'header'
  return null
}

// Decide the context for a child element. Precedence: role, tag, class/id hint.
// A nav stays a nav whatever it contains; main wins over inferred header/footer.
export function childCtx(name: string, a: Attrs, parent: Ctx): Ctx {
  const declared = roleRegion(a.role) ?? tagRegion(name, parent) ?? hintRegion(a, parent)
  const weak = !parent.strongMain && !parent.weakMain && parent.region === 'main' && a.id !== undefined && MAIN_ID.test(a.id)
  const scoped = parent.scoped || name === 'article' || name === 'section' || name === 'aside'
  const strong = parent.strongMain || declared === 'main'
  const region: Tag = parent.region === 'nav' ? 'nav' : declared ?? (weak ? 'main' : parent.region)
  return { region, strongMain: strong, weakMain: parent.weakMain || weak, scoped }
}
