import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { invalidateIdentityCache } from './identity'

let pool: Pool | undefined
let db: ReturnType<typeof drizzle> | undefined

export function getDb() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required.')

  if (!db) {
    const clientPool = new Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 15_000,
      allowExitOnIdle: true,
    })
    clientPool.on('error', (error) => { console.error(error) })
    db = drizzle({ client: clientPool })
    db.transaction = async (run, config) => {
      const client = await clientPool.connect()
      let callbackFailed = false
      let callbackError: unknown
      let releaseError: Error | undefined
      try {
        return await drizzle({ client }).transaction(async (tx) => {
          try {
            return await run(tx)
          } catch (error) {
            callbackFailed = true
            callbackError = error
            throw error
          }
        }, config)
      } catch (error) {
        if (!callbackFailed || error !== callbackError) {
          releaseError = error instanceof Error ? error : new Error('Database transaction failed.', { cause: error })
        }
        throw error
      } finally {
        client.release(releaseError)
      }
    }
    pool = clientPool
  }
  return db
}

export type Db = ReturnType<typeof getDb>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type DbOrTx = Db | Tx

export async function closeDb() {
  await pool?.end()
  pool = undefined
  db = undefined
  invalidateIdentityCache()
}
