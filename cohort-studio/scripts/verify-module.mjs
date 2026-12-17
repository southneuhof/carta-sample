import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs, stripVTControlCharacters } from 'node:util'
import { apiDir, failureTail, root, runExec, webDir } from './module-sync.mjs'

const options = {
  scope: { type: 'string', default: 'all' },
  'api-test': { type: 'string' }, 'skip-api-test': { type: 'boolean' },
  'web-test': { type: 'string' }, 'skip-web-unit': { type: 'boolean' },
  concurrency: { type: 'string' }, fast: { type: 'boolean' }, 'fail-fast': { type: 'boolean' }, help: { type: 'boolean' },
}
const nativeWarning = /^\s*\d+:\d+\s+warning\s+Review this native control against DESIGN\.md#controls-and-values\b.*vue\/no-restricted-syntax(?:-review)?\s*$/

function resolveScope(scope) {
  if (['all', 'web', 'api'].includes(scope)) return scope
  if (scope !== 'changed') throw new Error('Give all, web, api, or changed for --scope.')
  const git = (...args) => spawnSync('git', args, { encoding: 'utf8' })
  const status = git('status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames')
  if (status.status !== 0) return 'all'
  const paths = status.stdout.split('\0').filter(Boolean).map((entry) => entry.slice(3))
  for (const base of ['@{upstream}', 'origin/main', 'main']) {
    const diff = git('diff', '--name-only', '--no-renames', '-z', `${base}...HEAD`, '--')
    if (diff.status === 0) { paths.push(...diff.stdout.split('\0').filter(Boolean)); break }
  }
  if (!paths.length) return 'all'
  return paths.every((p) => p.startsWith('apps/web/')) ? 'web' : paths.every((p) => p.startsWith('apps/api/')) ? 'api' : 'all'
}

function resolveConcurrency(raw) {
  if (raw === undefined) { const cpus = availableParallelism(); return Math.min(cpus, 3, Math.max(2, Math.floor(cpus / 2))) }
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1 || String(parsed) !== raw.trim()) throw new Error('Give a positive integer for --concurrency.')
  return parsed
}

async function runGroup(commands, { log, env }) {
  const outputs = await Promise.all(commands.map(([cmd, args, cwd, extraEnv]) =>
    runExec(cmd, args, { cwd, env: extraEnv ? { ...env, ...extraEnv } : env })))
  writeFileSync(log, outputs.map((r) => r.output).filter(Boolean).join('\n'))
  return { code: outputs.find((r) => r.code !== 0)?.code ?? 0 }
}

async function runSequence(commands, { log, env }) {
  const parts = []
  let code = 0
  for (const [cmd, args, cwd, extraEnv] of commands) {
    const res = await runExec(cmd, args, { cwd, env: extraEnv ? { ...env, ...extraEnv } : env })
    if (res.output) parts.push(res.output)
    if (res.code !== 0) { code = res.code; break }
  }
  writeFileSync(log, parts.join('\n'))
  return { code }
}

async function main() {
  const { values } = parseArgs({ args: process.argv.slice(process.argv[2] === '--' ? 3 : 2), options })
  if (values.help) return console.log('Usage: pnpm verify:module [--scope <all|web|api|changed>] [--api-test <path> | --skip-api-test] [--web-test <path> | --skip-web-unit] [--concurrency <n>] [--fast] [--fail-fast]')
  if ((values['api-test'] !== undefined && (values['skip-api-test'] || !values['api-test'].trim())) ||
      (values['web-test'] !== undefined && (values['skip-web-unit'] || !values['web-test'].trim()))) {
    throw new Error('Give a nonempty focused test path or skip the suite.')
  }
  const concurrency = resolveConcurrency(values.concurrency)
  const scope = resolveScope(values.scope), verifyApi = scope !== 'web', verifyWeb = scope !== 'api'
  const outDir = resolve('.local/verification/verify-module')
  mkdirSync(outDir, { recursive: true })
  const env = { ...process.env, NODE_COMPILE_CACHE: process.env.NODE_COMPILE_CACHE ?? resolve('.local/cache/verify-module-node') }

  const contract = await runExec(process.execPath, ['scripts/ensure-contract.mjs'], { cwd: apiDir, env })
  if (contract.code !== 0) {
    console.error(`[fail] ensure-contract\n${failureTail(contract.output)}`)
    process.exitCode = contract.code
    return
  }

  let failed = false
  const runStep = async (step) => {
    if (!step.run || (values['fail-fast'] && failed)) return { name: step.name, status: 'SKIP', log: '-' }
    const log = `${step.name}.log`, path = resolve(outDir, log), start = performance.now()
    console.log(`[start] ${step.name}`)
    const { code } = await step.run(path)
    console.log(`[${code ? 'fail' : 'pass'} ${((performance.now() - start) / 1000).toFixed(1)}s] ${step.name}`)
    if (code) failed = true
    const output = code || step.name === 'web-lint' ? stripVTControlCharacters(readFileSync(path, 'utf8')) : ''
    const detail = step.name === 'web-lint' ? `; native-control warnings: ${output.split('\n').filter((l) => nativeWarning.test(l)).length}` : ''
    return { name: step.name, status: code ? `FAIL (${code})${detail}` : `PASS${detail}`, log, code, output }
  }

  const apiTsx = join(apiDir, 'node_modules/.bin/tsx')
  const apiTsc = join(apiDir, 'node_modules/.bin/tsc')
  const apiOxlint = join(apiDir, 'node_modules/.bin/oxlint')
  const webOxlint = join(webDir, 'node_modules/.bin/oxlint')
  const webOxfmt = join(webDir, 'node_modules/.bin/oxfmt')
  const webVitest = join(webDir, 'node_modules/.bin/vitest')
  const skipApiTest = values['skip-api-test'] || (values.fast && values['api-test'] === undefined)
  const skipWebUnit = values['skip-web-unit'] || (values.fast && values['web-test'] === undefined)

  const apiBuild = {
    name: 'api-build',
    run: verifyApi && ((log) => runGroup([
      [apiTsx, ['scripts/build-production.ts'], apiDir],
      [apiTsc, ['-p', 'tsconfig.json', '--noEmit', '--singleThreaded', '--incremental', '--tsBuildInfoFile', 'node_modules/.cache/tsc-api.tsbuildinfo'], apiDir],
    ], { log, env })),
  }
  const apiLint = {
    name: 'api-lint',
    run: verifyApi && ((log) => runExec(apiOxlint, ['src', 'scripts'], { cwd: apiDir, log, env })),
  }
  const apiTest = {
    name: 'api-test',
    run: verifyApi && !skipApiTest && ((log) => runSequence([
      [process.execPath, ['--env-file-if-exists=.env', '--env-file=.env.test', 'scripts/migrate.mjs', '--test'], apiDir],
      [process.execPath, ['--env-file-if-exists=.env', '--env-file=.env.test', './node_modules/vitest/vitest.mjs', 'run', ...(values['api-test'] ? [values['api-test']] : [])], apiDir],
    ], { log, env })),
  }
  const webTypes = {
    name: 'web-type-check',
    run: verifyWeb && ((log) => runExec(process.execPath, ['scripts/type-check.mjs'], { cwd: webDir, log, env })),
  }
  const webLint = {
    name: 'web-lint',
    run: verifyWeb && ((log) => runGroup([
      [webOxlint, ['.', '--ignore-path', '../../.gitignore'], webDir],
      [process.execPath, ['scripts/check-templates.mjs'], webDir],
      [webOxfmt, ['--check', '**/*.{vue,js,jsx,cjs,mjs,ts,tsx,cts,mts}'], webDir],
    ], { log, env })),
  }
  const webUnit = {
    name: 'web-unit',
    run: verifyWeb && !skipWebUnit && ((log) => runSequence([
      [process.execPath, ['scripts/sync-api-contract.mjs'], webDir],
      [process.execPath, ['scripts/generate-route-types.mjs'], webDir],
      [webVitest, ['run', '--root', 'src/', ...(values['web-test'] ? [values['web-test']] : [])], webDir, { NODE_ENV: 'test' }],
    ], { log, env })),
  }
  const surface = {
    name: 'surface-architecture',
    run: verifyWeb && ((log) => runGroup([
      [process.execPath, ['scripts/check-surface-architecture.mjs'], root],
      [process.execPath, ['scripts/generate-framework-catalog.mjs', '--check'], root],
    ], { log, env })),
  }

  const checks = [webTypes, apiBuild, apiTest, webUnit, webLint, surface, apiLint]
  const results = new Array(checks.length)
  let next = 0
  let apiBuildResult
  const apiBuildDone = verifyApi ? runStep(apiBuild).then((r) => (apiBuildResult = r)) : Promise.resolve(undefined)

  await Promise.all(Array.from({ length: Math.min(concurrency, checks.length) }, async () => {
    while (next < checks.length) {
      const i = next++, step = checks[i]
      if (step === apiBuild) results[i] = verifyApi ? await apiBuildDone : { name: 'api-build', status: 'SKIP', log: '-' }
      else if (step === apiTest) {
        await apiBuildDone
        results[i] = apiBuildResult?.code ? { name: 'api-test', status: 'SKIP', log: '-' } : await runStep(step)
      } else results[i] = await runStep(step)
    }
  }))

  console.log(`\nLogs: ${outDir}\n`)
  const width = Math.max(...results.map(({ status }) => status.length), 'Result'.length) + 2
  console.log(`${'Step'.padEnd(22)}${'Result'.padEnd(width)}Log`)
  for (const { name, status, log } of results) console.log(`${name.padEnd(22)}${status.padEnd(width)}${log}`)
  for (const { name, code, output } of results) if (code) { console.log(`\n${name} (last 35 lines)\n${failureTail(output)}`); process.exitCode = 1 }
}

try { await main() } catch (error) { console.error(`verify:module: ${error.message}`); process.exitCode = 1 }
