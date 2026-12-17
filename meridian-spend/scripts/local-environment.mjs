#!/usr/bin/env node
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, parseEnv } from 'node:util'
import { acquirePgliteLock, assertDatabaseAllowed, parseDatabaseTarget } from '../apps/api/src/db-target.ts'
import { assertTestTarget, checkE2eTarget } from '../apps/api/scripts/test-target.mjs'
import { headBucket } from '../apps/api/src/storage/s3.ts'
import { checkAppUrls, requiredPort } from './app-ports.mts'

const PROBE_TIMEOUT_MS = 2000
const VALID_NEEDS = ['api', 'web', 'test', 'browser', 'storage']
const SECRETS = new Set(['BETTER_AUTH_SECRET', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'CARTA_ADMIN_PASSWORD', 'DATABASE_URL'])
const PLACEHOLDER = 'replace-with-at-least-32-random-characters'
const SETUP_FILES = ['apps/api/.env', 'apps/web/.env', 'apps/api/.env.test', 'apps/api/.env.e2e']
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const idOf = (t) => (!t ? 'unknown target' : t.kind === 'pglite' ? `pglite:${t.directory}` : `${t.hostname}:${t.port}/${t.database}`)
const fail = (purpose, check, correction) => ({ status: 'FAIL', purpose, check, correction })
const pass = (purpose, check) => ({ status: 'PASS', purpose, check, correction: '-' })
const helpText = `Usage: node scripts/local-environment.mjs <setup|preflight> [--needs ${VALID_NEEDS.join(',')}]\nsetup copies missing local .env files from templates without overwriting.\npreflight checks local configuration and services (default: api,web).`

export function redactSecrets(text) {
  return String(text).split('\n').map((line) => {
    const [name, ...rest] = line.split('=')
    return rest.length && SECRETS.has(name.trim()) ? `${name.trim()}=<redacted>` : line
  }).join('\n')
}

export function parseNeeds(argv) {
  const { values } = parseArgs({ args: argv, options: { needs: { type: 'string', multiple: true }, help: { type: 'boolean', short: 'h' } } })
  if (values.help) return { help: true }
  if (!values.needs?.length) return { needs: ['api', 'web'] }
  const needs = values.needs.flatMap((raw) => raw.split(',').map((p) => p.trim()))
  if (!needs.length || needs.some((v) => !v)) throw new Error(`--needs requires a comma-separated list: ${VALID_NEEDS.join(',')}.`)
  const unknown = needs.filter((v) => !VALID_NEEDS.includes(v))
  if (unknown.length) throw new Error(`Unknown --needs value: ${unknown.join(', ')}. Use only: ${VALID_NEEDS.join(',')}.`)
  if (new Set(needs).size !== needs.length) throw new Error('Duplicate --needs value.')
  return { needs }
}

function readEnvFile(path, label) {
  if (!existsSync(path)) throw new Error(`${label} is missing at ${path}. Run pnpm setup:local, then edit the file.`)
  const cfg = parseEnv(readFileSync(path, 'utf8'))
  for (const [k, v] of Object.entries(cfg)) if (v.includes(PLACEHOLDER)) throw new Error(`${label} still has the template placeholder in ${k}. Replace it before running checks.`)
  return cfg
}

function reqField(cfg, name, label) {
  const val = cfg[name]?.trim()
  if (!val) throw new Error(`${label} must declare ${name}.`)
  return val
}

function checkTestTarget({ apiRoot, env, root }) {
  const path = resolve(apiRoot, '.env.test')
  const configuration = existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}
  const effective = { ...configuration }
  for (const [k, v] of Object.entries(env)) if (v !== undefined) effective[k] = v
  return { target: assertTestTarget({ cwd: apiRoot, env: effective, baseDir: root }), configuration }
}

function checkApplication(need, apiRoot, webRoot, root) {
  const apiPath = resolve(apiRoot, '.env'), webPath = resolve(webRoot, '.env'), isApi = need === 'api'
  if (isApi && !existsSync(resolve(apiRoot, 'node_modules'))) return [fail(need, 'dependencies', 'pnpm install')]
  let cfg
  try { cfg = isApi ? readEnvFile(apiPath, 'apps/api/.env') : readEnvFile(webPath, 'apps/web/.env') }
  catch (e) { return [fail(need, `${need} configuration`, 'pnpm setup:local'), fail(need, `${need} configuration detail`, redactSecrets(e.message))] }
  if (isApi && ['API_PORT', 'DATABASE_URL', 'BETTER_AUTH_URL', 'APP_ORIGIN'].some((k) => !cfg[k]?.trim())) return [fail(need, 'required API values', 'edit apps/api/.env')]
  let dbTarget
  if (isApi) {
    try {
      dbTarget = parseDatabaseTarget(cfg.DATABASE_URL, root)
      assertDatabaseAllowed(dbTarget)
    } catch (e) {
      return [fail(need, 'API database target', redactSecrets(e.message))]
    }
  }
  try {
    const a = isApi ? cfg : readEnvFile(apiPath, 'apps/api/.env'), w = isApi ? readEnvFile(webPath, 'apps/web/.env') : cfg
    checkAppUrls({
      apiPort: requiredPort(reqField(a, 'API_PORT', 'apps/api/.env'), 'API_PORT', 'apps/api/.env'),
      webPort: requiredPort(reqField(w, 'WEB_PORT', 'apps/web/.env'), 'WEB_PORT', 'apps/web/.env'),
      betterAuthUrl: reqField(a, 'BETTER_AUTH_URL', 'apps/api/.env'), appOrigin: reqField(a, 'APP_ORIGIN', 'apps/api/.env'), viteApiUrl: reqField(w, 'VITE_API_URL', 'apps/web/.env'),
    }, apiPath, webPath)
    const results = [pass(need, isApi ? 'dependencies and configuration' : 'web configuration')]
    if (dbTarget?.kind === 'pglite') results.push(pass(need, `embedded PGlite target ${dbTarget.directory}`))
    return results
  } catch (e) { return [fail(need, 'port and URL rules', redactSecrets(e.message))] }
}

async function queryCurrentDb({ connectionString }) {
  const { Pool } = createRequire(resolve(rootDir, 'apps/api/package.json'))('pg')
  const pool = new Pool({ connectionString, connectionTimeoutMillis: PROBE_TIMEOUT_MS })
  try { return (await pool.query('select current_database()')).rows[0]?.current_database } finally { await pool.end() }
}

async function queryPgliteDb({ directory, database }) {
  const releaseLock = acquirePgliteLock(directory)
  let client
  try {
    mkdirSync(dirname(directory), { recursive: true })
    const { PGlite } = createRequire(resolve(rootDir, 'apps/api/package.json'))('@electric-sql/pglite')
    client = new PGlite(directory)
    await client.query('select 1')
    return database
  } finally {
    try {
      await client?.close()
    } finally {
      releaseLock()
    }
  }
}

async function checkDatabase(need, { target, configuration }, probes) {
  const isBrowser = need === 'browser', purpose = isBrowser ? 'e2e' : 'test', results = [pass(need, `${purpose} target ${idOf(target)}`)]
  if (isBrowser) {
    try {
      const exe = await (probes.chromiumExecutable ?? (() => createRequire(resolve(rootDir, 'apps/web/package.json'))('@playwright/test').chromium.executablePath()))()
      if (!exe || !existsSync(exe)) throw new Error('Missing Chromium')
      results.push(pass(need, 'chromium executable present'))
    } catch { return [...results, fail(need, 'chromium executable', 'pnpm exec playwright install chromium')] }
  }
  const isPglite = target.kind === 'pglite'
  const probe = (isBrowser ? probes.queryE2eDatabase : probes.queryDatabase) ?? (isPglite ? queryPgliteDb : queryCurrentDb)
  try {
    const connected = await probe({ connectionString: configuration.DATABASE_URL, ...target })
    const check = isPglite
      ? `connected embedded PGlite ${isBrowser ? 'e2e ' : ''}database ${connected}`
      : `connected ${isBrowser ? 'e2e ' : ''}database ${connected}`
    results.push(connected === target.database ? pass(need, check) : fail(need, check, `point apps/api/.env.${purpose} at ${target.database}`))
  } catch (error) {
    const correction = isPglite
      ? redactSecrets(error instanceof Error ? error.message : `check embedded PGlite directory ${target.directory}`)
      : `create the ${target.database} database; pnpm --filter @southneuhof/api ${isBrowser ? 'e2e:migrate' : 'db:migrate:test'}`
    results.push(fail(need, `${purpose} database ${idOf(target)}`, correction))
  }
  return results
}

async function checkStorage({ bucket, configuration }, probes) {
  const { S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY } = configuration
  if (!S3_ENDPOINT?.trim() || !S3_ACCESS_KEY?.trim() || !S3_SECRET_KEY?.trim()) return [fail('storage', 'e2e storage variables', 'configure S3_ENDPOINT, S3_ACCESS_KEY and S3_SECRET_KEY in apps/api/.env')]
  const endpoint = URL.parse(S3_ENDPOINT)
  if (!endpoint || !['http:', 'https:'].includes(endpoint.protocol)) return [fail('storage', 'e2e storage endpoint', 'set S3_ENDPOINT to an http(s) URL in apps/api/.env')]
  const results = [pass('storage', `e2e storage target ${bucket}`)]
  try {
    if (probes.headBucket) await probes.headBucket({ bucket, endpoint: S3_ENDPOINT })
    else await headBucket({ bucket, endpoint, accessKey: S3_ACCESS_KEY.trim(), secretKey: S3_SECRET_KEY.trim() }, AbortSignal.timeout(PROBE_TIMEOUT_MS))
    results.push(pass('storage', `e2e bucket ${bucket}`))
  } catch { results.push(fail('storage', `e2e bucket ${bucket}`, `create the ${bucket} bucket in the S3 service`)) }
  return results
}

export async function preflight(needs, { root = rootDir, env = process.env, probes = {} } = {}) {
  const results = [], apiRoot = resolve(root, 'apps/api')
  let e2e
  for (const need of needs) {
    if (need === 'api' || need === 'web') { results.push(...checkApplication(need, apiRoot, resolve(root, 'apps/web'), root)); continue }
    let checked
    try { checked = need === 'test' ? checkTestTarget({ apiRoot, env, root }) : (e2e ??= checkE2eTarget({ apiRoot, env, baseDir: root })) } catch (e) {
      results.push(need === 'storage' ? fail(need, 'e2e storage target', 'declare S3_BUCKET in apps/api/.env.e2e') : fail(need, need === 'test' ? 'test target' : 'e2e target', redactSecrets(e.message)))
      continue
    }
    results.push(...(need === 'storage' ? await checkStorage(checked, probes) : await checkDatabase(need, checked, probes)))
  }
  return { needs, results }
}

export const formatResults = ({ needs, results }) => ({
  text: redactSecrets([`SCOPE ${needs.join(',')}`, ...results.map((r) => `${r.status} ${r.purpose} ${r.check} :: ${r.correction}`)].join('\n')),
  failed: results.filter((r) => r.status === 'FAIL').length,
})

export function setupLocal({ root = rootDir, createSecret = () => randomBytes(32).toString('hex') } = {}) {
  if (!['package.json', 'apps/api', 'apps/web'].every((p) => existsSync(resolve(root, p)))) throw new Error('Run pnpm setup:local from the repository root.')
  const created = [], kept = []
  for (const dest of SETUP_FILES) {
    const tplPath = resolve(root, `${dest}.example`), destPath = resolve(root, dest)
    if (!existsSync(tplPath)) throw new Error(`Template is missing: ${dest}.example.`)
    const tpl = readFileSync(tplPath, 'utf8')
    parseEnv(tpl)
    if (existsSync(destPath)) { readEnvFile(destPath, dest); kept.push(dest); continue }
    mkdirSync(dirname(destPath), { recursive: true })
    writeFileSync(destPath, dest === 'apps/api/.env' ? tpl.replaceAll(PLACEHOLDER, createSecret()) : tpl, { flag: 'wx' })
    created.push(dest)
  }
  return { created, kept }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const [op, ...opts] = process.argv.slice(2).filter((arg) => arg !== '--')
  try {
    if (!op || op === '--help' || op === '-h') console.log(helpText)
    else if (op !== 'setup' && op !== 'preflight') throw new Error(`Unknown operation: ${op}. Use setup, preflight, or --help.`)
    else {
      if (op === 'setup') {
        if (opts.length) throw new Error('setup takes no options. Use preflight --needs ... for checks.')
        const { created, kept } = setupLocal()
        for (const f of created) console.log(`CREATED setup ${f}`)
        for (const f of kept) console.log(`KEPT setup ${f} :: edit it directly, setup never overwrites`)
        let usesPglite = false
        try {
          const apiEnv = parseEnv(readFileSync(resolve(rootDir, 'apps/api/.env'), 'utf8'))
          usesPglite = Boolean(apiEnv.DATABASE_URL && parseDatabaseTarget(apiEnv.DATABASE_URL, rootDir).kind === 'pglite')
        } catch {}
        console.log(usesPglite
          ? 'setup configured local .env files with embedded PGlite (no PostgreSQL install required). Chromium and S3 are not checked until you run pnpm module:preflight -- --needs api,web,test,browser,storage.'
          : 'setup does NOT claim PostgreSQL, Chromium, or S3 are ready. Run pnpm module:preflight -- --needs api,web,test,browser,storage.')
      }
      const { needs, help } = parseNeeds(opts)
      if (help) console.log(helpText)
      else {
        const { text, failed } = formatResults(await preflight(needs))
        console.log(text)
        if (failed) { if (op === 'setup') console.log('Next: fix each FAIL correction above, then rerun pnpm setup:local.'); process.exitCode = 1 }
      }
    }
  } catch (e) { console.error(`FAIL ${op === 'setup' ? 'setup' : 'local-environment'} ${redactSecrets(e.message)} :: rerun with --help`); process.exitCode = 1 }
}
