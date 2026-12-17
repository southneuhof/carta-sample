import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { assertTestTarget } from './test-target.mjs'

const apiRoot = fileURLToPath(new URL('../', import.meta.url))

export async function runMigrations({ test = false, connectionString = process.env.DATABASE_URL } = {}) {
  if (test) assertTestTarget({ cwd: apiRoot })
  if (!connectionString) throw new Error('DATABASE_URL is required.')
  const pool = new Pool({ connectionString })
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder: join(apiRoot, 'drizzle') })
  } finally {
    await pool.end()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runMigrations({ test: process.argv.includes('--test') })
}
