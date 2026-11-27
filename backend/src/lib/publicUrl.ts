import net from 'node:net'

// Only public http(s) sites may be crawled: a private or internal host would let a report
// run probe the server's own network.
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal)$/i

function isPrivateIp(host: string): boolean {
  if (net.isIP(host) === 0) return false
  return /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(host)
}

// Addresses that are never a business's own website: mail providers, social and link pages, search and review sites. A report run on one
// of these reads that company's site instead of the client's (a gmail.com run audited Gmail and printed its backlinks as the client's).
// Matched as the host itself or any subdomain; google.com and its short links match only exactly, because sites.google.com pages are real sites.
const NOT_A_SITE = [
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'aol.com',
  'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'zoho.com', 'comcast.net', 'att.net', 'verizon.net', 'sbcglobal.net',
  'facebook.com', 'fb.com', 'instagram.com', 'linkedin.com', 'twitter.com', 'x.com', 'tiktok.com', 'youtube.com', 'pinterest.com',
  'yelp.com', 'tripadvisor.com', 'linktr.ee', 'bit.ly', 'wa.me',
]
const NOT_A_SITE_EXACT = new Set(['google.com', 'maps.google.com', 'mail.google.com', 'g.page', 'goo.gl', 'maps.app.goo.gl', 'search.google.com'])

export function notBusinessSite(host: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, '')
  return NOT_A_SITE_EXACT.has(h) || NOT_A_SITE.some(d => h === d || h.endsWith(`.${d}`))
}

export const NOT_A_SITE_MESSAGE = "That address is a mail, social or link page, not the business website. Enter the business's own website."

export function normalizeUrl(raw: string): URL | null {
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    if (PRIVATE_HOST.test(url.hostname) || isPrivateIp(url.hostname) || !url.hostname.includes('.')) return null
    return url
  } catch {
    return null
  }
}
