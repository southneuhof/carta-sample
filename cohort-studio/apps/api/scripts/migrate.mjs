import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { acquirePgliteLock, assertDatabaseAllowed, parseDatabaseTarget } from '../src/db-target.ts'
import { assertTestTarget, checkE2eTarget } from './test-target.mjs'

const apiRoot = fileURLToPath(new URL('../', import.meta.url))
const loadModule = createRequire(import.meta.url)

export async function runMigrations({ test = false, e2e = false, connectionString = process.env.DATABASE_URL } = {}) {
  if (test && e2e) throw new Error('Use either --test or --e2e, not both.')
  if (test) assertTestTarget({ cwd: apiRoot })
  if (e2e) checkE2eTarget({ apiRoot })
  if (!connectionString) throw new Error('DATABASE_URL is required.')
  const target = parseDatabaseTarget(connectionString)
  assertDatabaseAllowed(target)
  const migrationsFolder = join(apiRoot, 'drizzle')
  if (target.kind === 'pglite') {
    const releaseLock = acquirePgliteLock(target.directory)
    let client
    try {
      mkdirSync(dirname(target.directory), { recursive: true })
      const { PGlite } = loadModule('@electric-sql/pglite')
      const { drizzle: drizzlePglite } = loadModule('drizzle-orm/pglite')
      const { migrate: migratePglite } = loadModule('drizzle-orm/pglite/migrator')
      client = new PGlite(target.directory)
      await migratePglite(drizzlePglite({ client }), { migrationsFolder })
    } finally {
      try {
        await client?.close()
      } finally {
        releaseLock()
      }
    }
    return
  }
  const pool = new Pool({ connectionString: target.connectionString })
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder })
  } finally {
    await pool.end()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runMigrations({ test: process.argv.includes('--test'), e2e: process.argv.includes('--e2e') })
}
