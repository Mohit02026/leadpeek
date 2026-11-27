import { Pool, QueryResult, QueryResultRow } from 'pg'

// Lazy singleton — pool is created on first query so dotenv has already run by then
let _pool: Pool | null = null

function getPool(): Pool {
  if (!_pool) {
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
    })
    // An idle connection that dies (the database restarts or fails over) is emitted as an 'error' event; with no listener Node treats it
    // as an uncaught exception and ends the process. The pool drops that connection itself and opens a new one on the next query.
    _pool.on('error', e => { process.stderr.write(`db pool: ${e.message.split('\n')[0].slice(0, 200)}\n`) })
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
