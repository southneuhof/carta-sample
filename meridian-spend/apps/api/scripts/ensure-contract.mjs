import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const apiRoot = fileURLToPath(new URL('../', import.meta.url))
const sprindleSrc = resolve(apiRoot, '../../packages/sprindle/src')
const cachePath = join(apiRoot, 'node_modules/.cache/carta-contract.sha256')
const routesOutput = join(apiRoot, '.sprindle/routes.ts')
const openapiOutput = join(apiRoot, '.carta/openapi.json')
const tsxBin = join(apiRoot, 'node_modules/.bin/tsx')

function walkFiles(dir, predicate, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === '__tests__') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, predicate, out)
    else if (entry.isFile() && predicate(entry.name)) out.push(full)
  }
  return out
}

function computeHash() {
  const hash = createHash('sha256')
  const isApiSource = (name) => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !name.endsWith('.test.ts') && name !== '$types.d.ts'
  const files = [
    ...walkFiles(join(apiRoot, 'src'), isApiSource),
    ...[join(apiRoot, 'scripts/build-contract.ts')].filter(existsSync),
    ...walkFiles(sprindleSrc, (name) => name.endsWith('.ts') && !name.endsWith('.spec.ts')),
  ]
  for (const file of files) {
    hash.update(relative(apiRoot, file)).update('\0').update(readFileSync(file)).update('\0')
  }
  return hash.digest('hex')
}

export function ensureApiContract({ force = false } = {}) {
  const hash = computeHash()
  if (!force && existsSync(routesOutput) && existsSync(openapiOutput) && existsSync(cachePath) && readFileSync(cachePath, 'utf8').trim() === hash) {
    return false
  }
  const result = spawnSync(tsxBin, ['scripts/build-contract.ts'], { cwd: apiRoot, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
  mkdirSync(dirname(cachePath), { recursive: true })
  writeFileSync(cachePath, `${hash}\n`)
  return true
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ensureApiContract({ force: process.argv.includes('--force') })
}
