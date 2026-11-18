import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { LocalRenderer } from '../qa/localRenderer'
import { RenderReport } from '../qa/renderTypes'
import type { Renderer, Shot, ShotOptions } from '../qa/renderTypes'

// Trial only (card C7). The trial runner is resumable: it stops at every pending
// handoff answer and replays everything before it on the next run. Render timing can
// differ slightly between runs, which would change the failure text, the repair prompt
// and its cache key. So each page's RenderReport is stored by the hash of its HTML and
// replayed; a page is rendered once. `renders` counts the real renders of this run.

export class CachingRenderer implements Renderer {
  private local: LocalRenderer | null = null
  renders = 0
  hits = 0
  renderMs = 0
  shots = 0

  constructor(private readonly dir: string) { fs.mkdirSync(dir, { recursive: true }) }

  async render(html: string): Promise<RenderReport> {
    const file = path.join(this.dir, `${createHash('sha256').update(html).digest('hex')}.json`)
    if (fs.existsSync(file)) {
      this.hits++
      return RenderReport.parse(JSON.parse(fs.readFileSync(file, 'utf8')))
    }
    this.local ??= new LocalRenderer()
    const report = await this.local.render(html)
    this.renders++
    this.renderMs += report.ms
    fs.writeFileSync(file, JSON.stringify(report))
    return report
  }

  // C7b: the vision review hashes its screenshots into the prompt key, and a re-captured PNG
  // differs by a few pixels (image decode timing), so shots are stored per page and size too.
  async screenshot(html: string, o: ShotOptions): Promise<Shot> {
    const key = createHash('sha256').update(`${html}\n${o.width}x${o.height}:${o.scheme ?? 'light'}:${o.fullPage ? 'full' : ''}${o.scrollTo ?? ''}`).digest('hex')
    const file = path.join(this.dir, `${key}.png`)
    if (fs.existsSync(file)) {
      this.hits++
      return { mediaType: 'image/png', base64: fs.readFileSync(file).toString('base64') }
    }
    this.local ??= new LocalRenderer()
    const shot = await this.local.screenshot(html, o)
    this.shots++
    fs.writeFileSync(file, Buffer.from(shot.base64, 'base64'))
    return shot
  }

  close(): void {
    this.local?.close()
    this.local = null
  }
}
