#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { fileURLToPath } from 'node:url'
import { parseDatabaseTarget } from '../src/db-target.ts'

function resolveBaseDir(rootDir, baseDir) {
  if (baseDir) return baseDir
  const resolved = resolve(rootDir)
  return basename(resolved) === 'api' && basename(dirname(resolved)) === 'apps' ? resolve(resolved, '../..') : resolved
}

export function databaseIdentity(value, baseDir) {
  return parseDatabaseTarget(value, baseDir)
}

function validateTarget(rootDir, env, { file, purpose, dbNameKey, required, missingMessage, requireEnvMatch, baseDir }) {
  const path = resolve(rootDir, file)
  if (!existsSync(path)) throw new Error(missingMessage)
  const effectiveBaseDir = resolveBaseDir(rootDir, baseDir)
  const developmentPath = resolve(rootDir, '.env')
  const development = existsSync(developmentPath) ? parseEnv(readFileSync(developmentPath, 'utf8')) : {}
  const overrides = parseEnv(readFileSync(path, 'utf8'))
  const label = file === '.env.test' ? '.env.test' : `apps/api/${file}`
  for (const key of required) {
    if (!overrides[key]?.trim()) throw new Error(`${label} must explicitly declare ${key}.`)
    if ((requireEnvMatch || env[key] !== undefined) && env[key] !== overrides[key]) {
      throw new Error(`The effective ${key} differs from ${label}. Remove the inherited override or set it to the intended ${purpose} value.`)
    }
  }
  if (overrides.CARTA_DATABASE_PURPOSE !== purpose) throw new Error(`CARTA_DATABASE_PURPOSE must be ${purpose}.`)
  const target = databaseIdentity(overrides.DATABASE_URL, effectiveBaseDir)
  if (target.database !== overrides[dbNameKey] || ['postgres', 'template0', 'template1'].includes(target.database)) {
    throw new Error(`The ${purpose} database must match ${dbNameKey} and must not be a PostgreSQL administrative database.`)
  }
  if (development.DATABASE_URL && databaseIdentity(development.DATABASE_URL, effectiveBaseDir).key === target.key) {
    throw new Error(`The ${purpose} target must be distinct from the development database in .env.`)
  }
  return { target, development, overrides }
}

function publicTargetSummary(target) {
  return target.kind === 'pglite'
    ? { kind: 'pglite', directory: target.directory, database: target.database }
    : { hostname: target.hostname, port: target.port, database: target.database }
}

export function assertTestTarget({ cwd = process.cwd(), env = process.env, baseDir } = {}) {
  const { target } = validateTarget(cwd, env, {
    file: '.env.test',
    purpose: 'test',
    dbNameKey: 'CARTA_TEST_DATABASE_NAME',
    required: ['DATABASE_URL', 'CARTA_DATABASE_PURPOSE', 'CARTA_TEST_DATABASE_NAME'],
    missingMessage: 'API tests require .env.test; copy .env.test.example and configure an isolated test database.',
    requireEnvMatch: true,
    baseDir,
  })
  return { purpose: 'test', ...publicTargetSummary(target) }
}

export function checkE2eTarget({ apiRoot = process.cwd(), env = process.env, baseDir } = {}) {
  const { target, development, overrides } = validateTarget(apiRoot, env, {
    file: '.env.e2e',
    purpose: 'e2e',
    dbNameKey: 'CARTA_E2E_DATABASE_NAME',
    required: ['DATABASE_URL', 'CARTA_DATABASE_PURPOSE', 'CARTA_E2E_DATABASE_NAME', 'S3_BUCKET'],
    missingMessage: 'apps/api/.env.e2e is missing. Run pnpm setup:local, then edit the file.',
    requireEnvMatch: false,
    baseDir,
  })
  return { target, bucket: overrides.S3_BUCKET, configuration: { ...development, ...overrides } }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('Usage: node --env-file-if-exists=.env --env-file=.env.test --import tsx scripts/test-target.mjs [--reset | --seed]\n       node --env-file-if-exists=.env --env-file=.env.e2e scripts/test-target.mjs --e2e\nChecks the test or E2E database target before a write.')
  } else {
    try {
      const args = process.argv.slice(2)
      if (args.length === 1 && args[0] === '--e2e') {
        const { target } = checkE2eTarget()
        console.log(JSON.stringify({ status: 'VALID', scope: 'e2e-configuration', ...publicTargetSummary(target) }))
      } else {
        const target = assertTestTarget()
        console.log(JSON.stringify({ status: 'VALID', scope: 'test-configuration', ...target }))
      }
      if (args.length === 1 && args[0] === '--reset') {
        const { resetDatabase } = await import('./reset-db.ts')
        await resetDatabase()
      } else if (args.length === 1 && args[0] === '--seed') {
        const { seedDatabase } = await import('./seed.ts')
        const { closeDb } = await import('../src/db.ts')
        try {
          await seedDatabase()
        } finally {
          await closeDb()
        }
      } else if (args.length && !(args.length === 1 && args[0] === '--e2e')) throw new Error('Use --reset, --seed, or --e2e.')
    } catch (error) {
      console.error(`test-target: ${error.message}`)
      process.exitCode = 1
    }
  }
}
