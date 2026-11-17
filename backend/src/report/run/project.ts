import type { RunSession } from './session'

// The OpenSEO project every priced call is made under. Same rule as v0
// (services/seoAudit.ts ensureProject): the existing "LeadPeek" project, found in the
// list_projects text. list_projects is free; it goes through the session so it is
// counted and saved like every other call. No project is created here.

const PROJECT_NAME = 'LeadPeek'
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

export function projectIdFrom(text: string, name = PROJECT_NAME): string | null {
  return new RegExp(`(${UUID.source})\\s+${name}\\b`).exec(text)?.[1] ?? null
}

export async function selectProject(session: RunSession, name = PROJECT_NAME): Promise<string> {
  const { text } = await session.callStructured('list_projects', {})
  const id = projectIdFrom(text, name)
  if (!id) throw new Error(`OpenSEO has no project named ${name}; create it once in OpenSEO or run a v0 report first`)
  session.setProject(id)
  return id
}
