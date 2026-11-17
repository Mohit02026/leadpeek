import { createServer, Server } from 'http'
import { readFileSync } from 'fs'
import { join } from 'path'
import type { AddressInfo } from 'net'
import type { Interaction } from '../index'

// A minimal host page with the stub token block, the same skeleton publishing uses.
// Blank space above and below the fragment gives scroll-driven effects room to move.
function hostPage(tokens: string, snippet: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>host</title>
<style>${tokens}
*{box-sizing:border-box}html{scroll-behavior:auto}
body{margin:0;background:var(--c-bg);color:var(--c-text);font-family:var(--font-body);font-size:var(--size-body)}
.host-pad{height:100vh}</style></head><body>
<div class="host-pad"></div><main>${snippet}</main><div class="host-pad"></div></body></html>`
}

export interface HostServer { origin: string; close: () => void }

export function startHost(items: Interaction[], tokenFile = '_tokens.css'): Promise<HostServer> {
  const tokens = readFileSync(join(__dirname, '..', tokenFile), 'utf8')
  const byId = new Map(items.map((i) => [i.id, i]))
  const server: Server = createServer((req, res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return }
    const item = byId.get((req.url ?? '').replace(/^\/host\//, '').split('?')[0])
    if (!item) { res.writeHead(404); res.end('not found'); return }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(hostPage(tokens, item.snippet))
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ origin: `http://127.0.0.1:${port}`, close: () => server.close() })
    })
  })
}
