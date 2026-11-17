import fs from 'node:fs'
import path from 'node:path'

// The two families the Spec uses, the same @fontsource packages v0's theme.ts
// registers, embedded as data URIs so the HTML has no external resources.

interface Face { family: string; weight: number; pkg: string; file: string }

const FACES: Face[] = [
  { family: 'Barlow Condensed', weight: 600, pkg: '@fontsource/barlow-condensed', file: 'barlow-condensed-latin-600-normal.woff2' },
  { family: 'Barlow Condensed', weight: 700, pkg: '@fontsource/barlow-condensed', file: 'barlow-condensed-latin-700-normal.woff2' },
  { family: 'Barlow Condensed', weight: 800, pkg: '@fontsource/barlow-condensed', file: 'barlow-condensed-latin-800-normal.woff2' },
  { family: 'Lato', weight: 400, pkg: '@fontsource/lato', file: 'lato-latin-400-normal.woff2' },
  { family: 'Lato', weight: 700, pkg: '@fontsource/lato', file: 'lato-latin-700-normal.woff2' },
]

function faceCss(f: Face): string {
  const dir = path.join(path.dirname(require.resolve(`${f.pkg}/package.json`)), 'files')
  const b64 = fs.readFileSync(path.join(dir, f.file)).toString('base64')
  return `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:normal;src:url(data:font/woff2;base64,${b64}) format('woff2')}`
}

let cached: string | undefined

export function fontCss(): string {
  cached ??= FACES.map(faceCss).join('\n')
  return cached
}

// Used by the Chrome helper to wait until every face has loaded before printing.
export const FONT_LOADS = FACES.map(f => `${f.weight} 20px "${f.family}"`)
