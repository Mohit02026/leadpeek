import path from 'node:path'
import React from 'react'
import { Font, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

// Visual language matched to the reference report: alternating navy and pale
// pages, condensed bold headlines, gold letter-spaced labels. Built with
// createElement (no JSX) so the backend tsconfig stays untouched.
export const h = React.createElement

export const C = {
  navy: '#0B1F3A',
  navyLight: '#12294A',
  pale: '#F1E8E8',
  white: '#FFFFFF',
  gold: '#BC8F3D',
  red: '#B3281F',
  redSoft: '#5A2A33',
  green: '#1E7A5C',
  blue: '#1D4E8F',
  ink: '#1B2A41',
  mutedOnNavy: '#9AA8BD',
  mutedOnPale: '#5B6677',
  border: '#D8CDCD',
}

function fontFile(pkg: string, file: string): string {
  return path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files', file)
}

Font.register({
  family: 'Barlow',
  fonts: [
    { src: fontFile('@fontsource/barlow-condensed', 'barlow-condensed-latin-600-normal.woff'), fontWeight: 600 },
    { src: fontFile('@fontsource/barlow-condensed', 'barlow-condensed-latin-700-normal.woff'), fontWeight: 700 },
    { src: fontFile('@fontsource/barlow-condensed', 'barlow-condensed-latin-800-normal.woff'), fontWeight: 800 },
  ],
})
Font.register({
  family: 'Lato',
  fonts: [
    { src: fontFile('@fontsource/lato', 'lato-latin-400-normal.woff'), fontWeight: 400 },
    { src: fontFile('@fontsource/lato', 'lato-latin-700-normal.woff'), fontWeight: 700 },
    { src: fontFile('@fontsource/lato', 'lato-latin-400-italic.woff'), fontWeight: 400, fontStyle: 'italic' },
  ],
})
// Domains and URLs must never be split mid-word across lines.
Font.registerHyphenationCallback(word => [word])

export const s = StyleSheet.create({
  page: { padding: 44, paddingBottom: 70, fontFamily: 'Lato', fontSize: 9.5 },
  kicker: { fontFamily: 'Lato', fontWeight: 700, fontSize: 7, letterSpacing: 2.4, color: C.gold, marginBottom: 12 },
  h1: { fontFamily: 'Barlow', fontWeight: 800, fontSize: 36, lineHeight: 0.98, textTransform: 'uppercase' },
  h3: { fontFamily: 'Barlow', fontWeight: 700, fontSize: 14, textTransform: 'uppercase' },
  body: { fontFamily: 'Lato', fontSize: 9, lineHeight: 1.45 },
  label: { fontFamily: 'Lato', fontWeight: 700, fontSize: 6.5, letterSpacing: 1.8, color: C.gold },
  footer: { position: 'absolute', left: 44, right: 44, bottom: 28, flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, borderTopWidth: 0.6 },
  footerText: { fontSize: 6.5, lineHeight: 1.4 },
})

export interface Shell {
  bg: string
  fg: string
  muted: string
  rule: string
}

export const NAVY_SHELL: Shell = { bg: C.navy, fg: C.white, muted: C.mutedOnNavy, rule: '#2D4263' }
export const PALE_SHELL: Shell = { bg: C.pale, fg: C.navy, muted: C.mutedOnPale, rule: C.border }

export function pageOf(shell: Shell, source: string, children: React.ReactNode[]) {
  return h(Page, { size: 'LETTER', style: [s.page, { backgroundColor: shell.bg, color: shell.fg }] },
    ...children,
    h(View, { style: [s.footer, { borderTopColor: shell.rule }], fixed: true },
      h(Text, { style: [s.footerText, { color: shell.muted, width: 380 }] }, source),
      h(Text, { style: [s.footerText, { color: shell.muted }], render: ({ pageNumber }: { pageNumber: number }) => `Exchange Four · ${pageNumber}` })))
}

export function heading(shell: Shell, kicker: string, lines: string[]) {
  return h(View, { style: { marginBottom: 16 } },
    h(Text, { style: s.kicker }, kicker.toUpperCase()),
    ...lines.map((l, i) => h(Text, { key: i, style: [s.h1, { color: shell.fg, fontSize: 30 }] }, l)))
}

export function pill(text: string, tone: 'good' | 'mid' | 'bad') {
  const bg = tone === 'good' ? '#14523F' : tone === 'mid' ? '#5E4A1E' : C.redSoft
  const fg = tone === 'good' ? '#7FE0B8' : tone === 'mid' ? '#E8C16A' : '#F2A3A3'
  return h(View, { style: { backgroundColor: bg, borderRadius: 8, paddingVertical: 3, paddingHorizontal: 7, alignSelf: 'flex-start' } },
    h(Text, { style: { color: fg, fontFamily: 'Lato', fontWeight: 700, fontSize: 6.5, letterSpacing: 0.6 } }, text))
}
