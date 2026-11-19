import dotenv from 'dotenv'
import path from 'node:path'
import pool from '../db/client'

// Read-only: prints a lead's business fields (no credentials) by a fragment of its website or name.
//   npx tsx src/scripts/leadLookup.ts <fragment>
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

async function main(): Promise<void> {
  const q = process.argv[2]
  if (!q) { console.log('usage: leadLookup.ts <fragment>'); process.exit(1) }
  const { rows } = await pool.query(
    'SELECT id, business_name, city, state, category, subcategory, phone, address, rating, review_count, website_url FROM leads WHERE website_url ILIKE $1 OR business_name ILIKE $1 LIMIT 3', [`%${q}%`])
  console.log(JSON.stringify(rows, null, 1))
  await pool.end()
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
