import { DeleteObjectsCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

// Object storage for pitch runs (Railway bucket, S3 compatible): screenshots of the live site that the model looks at,
// run records and the finished pages. Railway buckets have no expiry rules, so purgeOlderThan() is the retention.
// Keys: runs/<runId>/..., inputs/<host>/...   Env (referenced from the bucket in Railway): PITCH_S3_ENDPOINT, PITCH_S3_BUCKET,
// PITCH_S3_REGION, PITCH_S3_ACCESS_KEY_ID, PITCH_S3_SECRET_ACCESS_KEY.

let client: S3Client | null = null
const env = (k: string): string => process.env[`PITCH_S3_${k}`] ?? ''

export const storeConfigured = (): boolean => Boolean(env('ENDPOINT') && env('BUCKET') && env('ACCESS_KEY_ID') && env('SECRET_ACCESS_KEY'))

function s3(): S3Client {
  if (!storeConfigured()) throw new Error('pitch storage is not configured (PITCH_S3_* variables)')
  return (client ??= new S3Client({ endpoint: env('ENDPOINT'), region: env('REGION') || 'auto', credentials: { accessKeyId: env('ACCESS_KEY_ID'), secretAccessKey: env('SECRET_ACCESS_KEY') } }))
}

export async function putObject(key: string, body: Buffer | string, contentType: string): Promise<void> {
  await s3().send(new PutObjectCommand({ Bucket: env('BUCKET'), Key: key, Body: body, ContentType: contentType }))
}

// null when the key does not exist; any other failure throws.
export async function getObject(key: string): Promise<Buffer | null> {
  try {
    const res = await s3().send(new GetObjectCommand({ Bucket: env('BUCKET'), Key: key }))
    return Buffer.from(await (res.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray())
  } catch (e) {
    if ((e as { name?: string }).name === 'NoSuchKey') return null
    throw e
  }
}

export interface StoredObject { key: string; modified: Date; size: number }

export async function listObjects(prefix: string): Promise<StoredObject[]> {
  const out: StoredObject[] = []
  let token: string | undefined
  do {
    const res = await s3().send(new ListObjectsV2Command({ Bucket: env('BUCKET'), Prefix: prefix, ContinuationToken: token }))
    for (const o of res.Contents ?? []) if (o.Key && o.LastModified) out.push({ key: o.Key, modified: o.LastModified, size: o.Size ?? 0 })
    token = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (token)
  return out
}

// Deletes everything under the prefix that is older than the given number of days. Returns how many objects were removed.
export async function purgeOlderThan(prefix: string, days: number): Promise<number> {
  const cutoff = Date.now() - days * 86_400_000
  const old = (await listObjects(prefix)).filter(o => o.modified.getTime() < cutoff)
  for (let i = 0; i < old.length; i += 1000) {
    await s3().send(new DeleteObjectsCommand({ Bucket: env('BUCKET'), Delete: { Objects: old.slice(i, i + 1000).map(o => ({ Key: o.key })), Quiet: true } }))
  }
  return old.length
}
