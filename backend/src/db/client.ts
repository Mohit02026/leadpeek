import { Pool, QueryResult, QueryResultRow } from 'pg'

// Lazy singleton — pool is created on first query so dotenv has already run by then
let _pool: Pool | null = null

function getPool(): Pool {
  if (!_pool) {
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    })
  }
  return _pool
}

const pool = {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResult<T>> {
    return getPool().query<T>(text, values)
  },
  end(): Promise<void> {
    return _pool ? _pool.end() : Promise.resolve()
  },
}

export default pool
