import { z } from 'zod'

// Parses the builder's tagged-text reply:
//   <audit>
//   - "(919) 792-8682" <- phone
//   - "Acupuncture" <- services
//   </audit>
//   <page_title>...</page_title> <meta_description>...</meta_description>   (hero call only)
//   <shared_css>...</shared_css>                                             (hero call only)
//   <block id="hero"> <section id="hero">...</section> <style>#hero ...</style> </block>
//   <notes>...</notes>
// The HTML is carried raw (no JSON escaping); zod validates the parsed shape.

export const AuditItem = z.object({ text: z.string().min(1), key: z.string().min(1) }).strict()
export type AuditItem = z.infer<typeof AuditItem>

export const BlockOut = z.object({ id: z.string().min(1), html: z.string().min(20), css: z.string() }).strict()
export type BlockOut = z.infer<typeof BlockOut>

export const Reply = z.object({
  audit: z.array(AuditItem),
  blocks: z.array(BlockOut).min(1),
  notes: z.string(),
  title: z.string().optional(),
  meta: z.string().optional(),
  sharedCss: z.string().optional(),
}).strict()
export type Reply = z.infer<typeof Reply>

export class ReplyFormatError extends Error {
  constructor(message: string) { super(message); this.name = 'ReplyFormatError' }
}

const tag = (text: string, name: string): string | undefined =>
  new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i').exec(text)?.[1].trim()

function auditItems(text: string | undefined): AuditItem[] {
  if (!text) return []
  const out: AuditItem[] = []
  for (const line of text.split('\n')) {
    const m = /^\s*[-*]\s*"(.+)"\s*(?:<-|←|=>|->)\s*(.+?)\s*$/.exec(line)
    if (m) out.push({ text: m[1], key: m[2] })
  }
  return out
}

function block(id: string, body: string): BlockOut {
  const css = [...body.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1].trim()).join('\n')
  const html = body.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').trim()
  return { id, html, css }
}

function blocks(text: string): BlockOut[] {
  return [...text.matchAll(/<block\s+id="([a-z0-9-]+)"\s*>([\s\S]*?)<\/block>/gi)].map(m => block(m[1], m[2]))
}

export function parseReply(text: string): Reply {
  const raw = {
    audit: auditItems(tag(text, 'audit')),
    blocks: blocks(text),
    notes: tag(text, 'notes') ?? '',
    title: tag(text, 'page_title'),
    meta: tag(text, 'meta_description'),
    sharedCss: tag(text, 'shared_css'),
  }
  const r = Reply.safeParse(Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined)))
  if (!r.success) throw new ReplyFormatError(`reply not in the tagged format: ${r.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  if (!/<audit>/i.test(text)) throw new ReplyFormatError('reply has no <audit> block before the HTML')
  return r.data
}
