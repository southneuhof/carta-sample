import { spawn } from 'node:child_process'
import { appendFileSync, closeSync, openSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, stripVTControlCharacters } from 'node:util'

export const root = fileURLToPath(new URL('..', import.meta.url))
export const apiDir = resolve(root, 'apps/api')
export const webDir = resolve(root, 'apps/web')
export const apiFilter = ['--filter', '@southneuhof/api']
export const webFilter = ['--filter', '@southneuhof/framework-web']
const pnpmNoise = /^\s*\[?(?:ELIFECYCLE|ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL)\b/

export function failureTail(raw, limit = 35) {
  const lines = stripVTControlCharacters(raw).trimEnd().split('\n')
  const end = lines.findLastIndex((line) => line.trim() && !pnpmNoise.test(line)) + 1
  return lines.slice(Math.max(0, end - limit), end).filter((line) => !pnpmNoise.test(line)).join('\n')
}

export function runExec(cmd, args, { cwd = root, log, append = false, env = process.env } = {}) {
  const fd = log ? openSync(log, append ? 'a' : 'w') : undefined
  let child
  try { child = spawn(cmd, args, { cwd, env, stdio: fd !== undefined ? ['ignore', fd, fd] : ['ignore', 'pipe', 'pipe'] }) }
  finally { if (fd !== undefined) closeSync(fd) }
  const chunks = []
  if (!log) for (const s of [child.stdout, child.stderr]) s.on('data', (c) => chunks.push(c))
  return new Promise((done) => {
    let error
    child.once('error', (reason) => { error = reason })
    child.once('close', (status, signal) => {
      const note = error?.message ?? (signal ? `Terminated by ${signal}.` : '')
      if (note && log) appendFileSync(log, `\n${note}\n`)
      else if (note) chunks.push(Buffer.from(`\n${note}\n`))
      done({ code: status ?? 1, output: log ? '' : Buffer.concat(chunks).toString('utf8') })
    })
  })
}

export function runPnpm(args, options = {}) {
  return runExec('pnpm', args, options)
}

async function runTimed(name, fn) {
  const start = performance.now()
  const { code, output } = await fn()
  const seconds = ((performance.now() - start) / 1000).toFixed(1)
  if (code === 0) console.log(`[pass ${seconds}s] ${name}`)
  else console.error(`[fail ${seconds}s] ${name}\n${failureTail(output)}`)
  return code
}

async function main() {
  const rawArgs = process.argv.slice(2)
  const { values: { generate, db, 'skip-db': skipDb } } = parseArgs({
    args: rawArgs[0] === '--' ? rawArgs.slice(1) : rawArgs,
    options: { generate: { type: 'string' }, db: { type: 'boolean' }, 'skip-db': { type: 'boolean' } },
  })
  if (generate !== undefined && !generate.trim()) throw new Error('Give a nonempty name for --generate.')

  const tsxBin = join(apiDir, 'node_modules/.bin/tsx')
  const drizzleBin = join(apiDir, 'node_modules/.bin/drizzle-kit')

  if (generate) {
    const code = await runTimed('db:generate', () => runExec(drizzleBin, ['generate', '--name', generate], { cwd: apiDir }))
    if (code !== 0) { process.exitCode = code; return }
  }

  if (!skipDb && (db || generate)) {
    const [devCode, testCode] = await Promise.all([
      (async () => {
        const m = await runTimed('db:migrate', () => runExec(process.execPath, ['--env-file-if-exists=.env', 'scripts/migrate.mjs'], { cwd: apiDir }))
        if (m !== 0) return m
        return runTimed('db:seed', () => runExec(tsxBin, ['--env-file-if-exists=.env', 'scripts/seed.ts'], { cwd: apiDir }))
      })(),
      (async () => {
        const m = await runTimed('db:migrate:test', () => runExec(process.execPath, ['--env-file-if-exists=.env', '--env-file=.env.test', 'scripts/migrate.mjs', '--test'], { cwd: apiDir }))
        if (m !== 0) return m
        return runTimed('db:seed:test', () => runExec(tsxBin, ['--env-file-if-exists=.env', '--env-file=.env.test', 'scripts/test-target.mjs', '--seed'], { cwd: apiDir }))
      })(),
    ])
    if (devCode !== 0 || testCode !== 0) { process.exitCode = devCode || testCode; return }
  }

  const contractCode = await runTimed('contract:build', () => runExec(process.execPath, ['scripts/ensure-contract.mjs'], { cwd: apiDir }))
  if (contractCode !== 0) { process.exitCode = contractCode; return }

  const [syncCode, routesCode] = await Promise.all([
    runTimed('api:sync', () => runExec(process.execPath, ['scripts/sync-api-contract.mjs'], { cwd: webDir })),
    runTimed('routes:generate', () => runExec(process.execPath, ['scripts/generate-route-types.mjs'], { cwd: webDir })),
  ])
  if (syncCode !== 0 || routesCode !== 0) process.exitCode = syncCode || routesCode
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  try { await main() } catch (error) { console.error(`module:sync: ${error.message}`); process.exitCode = 1 }
}
