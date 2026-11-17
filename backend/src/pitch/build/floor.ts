import type { Facts } from '../types'
import { addressView, phoneDisplay, phoneHref, photos } from './facts'
import { rootTag } from './fragment'
import type { Part, Row } from './types'

// Deterministic floor version of one section, used when the builder's copy
// still fails validation after a rebuild. Facts values only, verbatim; styled
// by the page's base CSS (no section CSS, so it is kit-lint clean by
// construction).

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const list = (items: string[]): string => items.length ? `<ul class="floor-list">${items.map(i => `<li>${i}</li>`).join('')}</ul>` : ''

function contactLines(f: Facts): string[] {
  const phone = phoneDisplay(f), href = phoneHref(f), addr = addressView(f)
  return [
    ...(phone && href ? [`<a href="${href}">${esc(phone)}</a>`] : []),
    ...(f.email ? [`<a href="mailto:${esc(f.email.value)}">${esc(f.email.value)}</a>`] : []),
    ...(addr ? [esc(addr.display)] : []),
    ...f.hours.map(h => esc(h.value)),
  ]
}

function body(row: Row, f: Facts, lines: string[]): string {
  const name = esc(f.business.name.value)
  switch (row.kind) {
    case 'hero': return `<h1>${name}</h1>${f.tagline ? `<p>${esc(f.tagline.value)}</p>` : ''}${list(contactLines(f).slice(0, 1))}`
    case 'services': return `<h2>Services</h2>${list(f.services.map(s => s.value.url ? `<a href="${esc(s.value.url)}">${esc(s.value.name)}</a>` : esc(s.value.name)))}`
    case 'areas': return `<h2>Areas served</h2>${list(f.areas.map(a => esc(a.value)))}`
    case 'reviews': return `<h2>Reviews</h2>${f.reviews.slice(0, 6).map(r => `<blockquote><p>${esc(r.value.text)}</p><footer>${esc(r.value.author)}</footer></blockquote>`).join('')}`
    case 'gallery': return `<h2>Photos</h2>${photos(f).filter(p => p.role === 'supporting').map(p => `<img src="${esc(p.url)}" alt="${esc(p.alt)}"${p.width ? ` width="${p.width}"` : ''}${p.height ? ` height="${p.height}"` : ''} loading="lazy">`).join('')}`
    case 'proof': return `<h2>${name}</h2>${list([...(f.rating?.quote ? [esc(f.rating.quote)] : []), ...lines.map(esc)])}`
    case 'contact': return `<h2>Contact</h2>${list(contactLines(f))}`
    case 'footer': return `<p>${name}</p>${list(contactLines(f))}`
    case 'header': return `<p>${name}</p>${list(contactLines(f).slice(0, 1))}`
    default: return `<h2>${name}</h2>${lines.length ? lines.map(l => `<p>${esc(l)}</p>`).join('') : f.tagline ? `<p>${esc(f.tagline.value)}</p>` : ''}`
  }
}

export function floorPart(row: Row, f: Facts, lines: string[]): Part {
  const tag = rootTag(row)
  const html = `<${tag} id="${row.id}" data-section="${row.kind}" data-ledger="${row.ledgerRows.join(' ')}" data-floor="true"><div class="wrap">${body(row, f, lines)}</div></${tag}>`
  return { row, html, css: '', floor: true }
}
