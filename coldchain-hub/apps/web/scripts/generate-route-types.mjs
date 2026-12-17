import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative, resolve } from 'node:path'
import process from 'node:process'

const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const root = resolve(process.argv[2] ?? appRoot)
const optionsPath = resolve(appRoot, 'src/router/file-routing.ts')
const navigationPath = resolve(root, 'src/manifest/index.ts')
const declaration = resolve(root, 'src/route-map.d.ts')
const cachePath = resolve(root, 'node_modules/.cache/carta-route-types.sha256')

async function readIfPresent(path) {
  return readFile(path, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
}

function routeInputHash() {
  const hash = createHash('sha256')
  const walk = (dir, predicate) => {
    if (!existsSync(dir)) return
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full, predicate)
      else if (predicate(entry.name)) {
        hash.update(relative(root, full)).update('\0').update(readFileSync(full)).update('\0')
      }
    }
  }
  walk(resolve(root, 'src/routes'), (name) => name.endsWith('.route.vue') || name.endsWith('.layout.vue'))
  walk(resolve(root, 'src/manifest'), (name) => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !name.endsWith('.test.ts'))
  for (const file of [optionsPath, fileURLToPath(import.meta.url)]) {
    if (existsSync(file)) hash.update(relative(appRoot, file)).update('\0').update(readFileSync(file)).update('\0')
  }
  return hash.digest('hex')
}

const hash = routeInputHash()
if (existsSync(declaration) && (await readIfPresent(cachePath))?.trim() === hash) {
  process.exit(0)
}

const [{ runnerImport }, { createRoutesContext, resolveOptions }] = await Promise.all([import('vite'), import('vue-router/unplugin')])
const { module } = await runnerImport(optionsPath, { root: appRoot, configFile: false, envDir: false })
const { module: manifest } = await runnerImport(navigationPath, { root: appRoot, configFile: false, envDir: false })
const options = module.fileRouteOptions(manifest.navigation)
const suffix = `.${randomUUID()}.tmp`
const temporary = declaration + suffix
const context = createRoutesContext(resolveOptions({ ...options, dts: temporary, root, watch: false }))

try {
  await context.scanPages(false)
  const next = await readFile(temporary, 'utf8')
  const previous = await readIfPresent(declaration)
  if (next !== previous) await rename(temporary, declaration)
  await mkdir(dirname(cachePath), { recursive: true })
  await writeFile(cachePath, `${hash}\n`)
} finally {
  await rm(temporary, { force: true })
}
