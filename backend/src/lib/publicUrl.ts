import net from 'node:net'

// Only public http(s) sites may be crawled: a private or internal host would let a report
// run probe the server's own network.
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal)$/i

function isPrivateIp(host: string): boolean {
  if (net.isIP(host) === 0) return false
  return /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(host)
}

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
