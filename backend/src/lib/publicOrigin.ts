// Pages are served from this same app, so a public link is just this app's
// own origin — no separate static host.
export function getPublicOrigin(): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
  return process.env.CORS_ORIGIN ?? 'http://localhost:5173'
}
