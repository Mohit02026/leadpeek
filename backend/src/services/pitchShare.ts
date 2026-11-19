import { randomBytes } from 'node:crypto'
import { getObject, putObject } from '../lib/pitchStore'

// Expiring share links and the version list for the one-shot pages. Both are small JSON records in the bucket, so a link has a
// known expiry, can be listed and revoked, and the public URL is an unguessable id that only works while its record is valid.
//   links/<linkId>.json       one link
//   pages/<runId>/links.json  every link made for a run (what the screen lists)
//   leads/<leadId>/versions.json, leads/<leadId>/latest.json   versions of a lead's page and the run in progress

export interface ShareLink { id: string; runId: string; createdAt: string; expiresAt: string; revokedAt?: string; createdBy: string }
export interface VersionEntry { runId: string; version: number; createdAt: string; host: string; modelUsd: number; apifyUsd: number; defects: number; seoFailures: number }

const read = async <T>(key: string, fallback: T): Promise<T> => { const b = await getObject(key); return b ? (JSON.parse(b.toString('utf8')) as T) : fallback }
const write = (key: string, v: unknown): Promise<void> => putObject(key, JSON.stringify(v, null, 1), 'application/json')
export const isId = (s: string): boolean => /^[0-9a-f-]{36}$/.test(s)
const isLinkId = (s: string): boolean => /^[A-Za-z0-9_-]{20,40}$/.test(s)

export async function createLink(runId: string, minutes: number, by: string): Promise<ShareLink> {
  const now = Date.now()
  const link: ShareLink = { id: randomBytes(18).toString('base64url'), runId, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + minutes * 60_000).toISOString(), createdBy: by }
  await write(`links/${link.id}.json`, link)
  await write(`pages/${runId}/links.json`, [link, ...(await read<ShareLink[]>(`pages/${runId}/links.json`, []))])
  return link
}

export const listLinks = (runId: string): Promise<ShareLink[]> => read<ShareLink[]>(`pages/${runId}/links.json`, [])

export async function revokeLink(runId: string, linkId: string): Promise<boolean> {
  const all = await listLinks(runId)
  const link = all.find(l => l.id === linkId)
  if (!link || !isLinkId(linkId)) return false
  link.revokedAt ??= new Date().toISOString()
  await write(`links/${linkId}.json`, link)
  await write(`pages/${runId}/links.json`, all)
  return true
}

// The run a public link points at, or null when the link is unknown, revoked or past its expiry.
export async function resolveLink(linkId: string): Promise<string | null> {
  if (!isLinkId(linkId)) return null
  const link = await read<ShareLink | null>(`links/${linkId}.json`, null)
  return link && !link.revokedAt && Date.parse(link.expiresAt) > Date.now() ? link.runId : null
}

export const listVersions = (leadId: string): Promise<VersionEntry[]> => read<VersionEntry[]>(`leads/${leadId}/versions.json`, [])
export async function addVersion(leadId: string, e: Omit<VersionEntry, 'version'>): Promise<VersionEntry> {
  const all = await listVersions(leadId)
  const entry = { ...e, version: all.length + 1 }
  await write(`leads/${leadId}/versions.json`, [entry, ...all])
  return entry
}
export const setLatest = (leadId: string, runId: string): Promise<void> => write(`leads/${leadId}/latest.json`, { runId })
export const getLatest = async (leadId: string): Promise<string | null> => (await read<{ runId?: string }>(`leads/${leadId}/latest.json`, {})).runId ?? null
