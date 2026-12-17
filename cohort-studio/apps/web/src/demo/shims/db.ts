import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { invalidateIdentityCache } from '../../../../api/src/identity'

const DEMO_DB_URL = 'idb://cohort-studio-demo-v1'

let client: PGlite | undefined
let db: ReturnType<typeof drizzle> | undefined

export function getPgliteClient(): PGlite {
  if (!client) {
    client = new PGlite(DEMO_DB_URL)
  }
  return client
}

export function getDb() {
  if (!db) {
    db = drizzle({ client: getPgliteClient() })
  }
  return db
}

export type Db = ReturnType<typeof getDb>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type DbOrTx = Db | Tx

export function getDatabaseTarget() {
  return { kind: 'pglite' as const, database: 'cohort-studio-demo', directory: DEMO_DB_URL }
}

export async function closeDb() {
  if (client) {
    await client.close()
    client = undefined
  }
  db = undefined
  invalidateIdentityCache()
}
