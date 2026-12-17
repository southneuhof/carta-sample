import { sql } from 'drizzle-orm'
import { getDatabaseTarget, getDb } from '../src/db'

function requiredE2eValue(name: 'CARTA_DATABASE_PURPOSE' | 'CARTA_E2E_DATABASE_NAME' | 'S3_BUCKET') {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`E2E config requires ${name}. Set it in apps/api/.env.e2e.`)
  return value
}

export function assertE2eStorageTarget(bucket: string | undefined = process.env.S3_BUCKET): asserts bucket is string {
  if (bucket !== requiredE2eValue('S3_BUCKET')) throw new Error('E2E storage guard refused the configured bucket.')
}

export async function assertConnectedE2eTarget() {
  if (requiredE2eValue('CARTA_DATABASE_PURPOSE') !== 'e2e') throw new Error('E2E database guard requires CARTA_DATABASE_PURPOSE=e2e.')
  const expected = requiredE2eValue('CARTA_E2E_DATABASE_NAME')
  assertE2eStorageTarget()
  const target = getDatabaseTarget()
  if (target.kind === 'pglite') {
    if (target.database !== expected) throw new Error('E2E database guard refused the configured database.')
    await getDb().execute(sql`select 1`)
    return
  }
  const result = await getDb().execute(sql`select current_database() as database_name`)
  const connected = (result.rows[0] as { database_name?: unknown } | undefined)?.database_name
  if (typeof connected !== 'string' || !connected) throw new Error('Could not read the connected database name.')
  if (connected !== expected) throw new Error('E2E database guard refused the connected database.')
}
