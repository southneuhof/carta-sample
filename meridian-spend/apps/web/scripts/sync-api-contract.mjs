import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import process from 'node:process'

const webRoot = fileURLToPath(new URL('../', import.meta.url))
const config = JSON.parse(readFileSync(resolve(webRoot, 'carta.api.json'), 'utf8'))
const source = process.env.CARTA_OPENAPI_SOURCE ?? config.source
const remote = /^https?:\/\//i.test(source)
export const localContractPath = remote ? undefined : resolve(webRoot, source)
const defaultContractPath = resolve(webRoot, '../api/.carta/openapi.json')
const ensureContractPath = resolve(webRoot, '../api/scripts/ensure-contract.mjs')
const cachePath = resolve(webRoot, 'node_modules/.cache/carta-api-sync.sha256')
const schemaPath = resolve(webRoot, 'src/api/schema.d.ts')
const metadataPath = resolve(webRoot, 'src/api/meta.ts')

async function readIfPresent(path) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return undefined
  }
}

async function readContract() {
  if (!localContractPath) {
    const response = await fetch(source)
    if (!response.ok) throw new Error(`OpenAPI source ${source} returned HTTP ${response.status}.`)
    return response.text()
  }

  if (localContractPath === defaultContractPath && existsSync(ensureContractPath)) {
    const { ensureApiContract } = await import(pathToFileURL(ensureContractPath).href)
    ensureApiContract()
  }
  const content = await readIfPresent(localContractPath)
  if (content === undefined) throw new Error(`OpenAPI contract was not found at ${localContractPath}. Set the source in carta.api.json or CARTA_OPENAPI_SOURCE.`)
  return content
}

async function writeIfChanged(path, content) {
  if ((await readIfPresent(path)) === content) return
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, content)
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

function contractMetadata(document) {
  const permissions = {}
  const bodies = {}
  const records = {}

  function follow(ref) {
    if (!ref.startsWith('#/')) throw new Error(`Bundle external OpenAPI references before syncing: ${ref}`)
    const target = decodeURIComponent(ref.slice(2))
      .split('/')
      .reduce((node, key) => node?.[key.replaceAll('~1', '/').replaceAll('~0', '~')], document)
    if (target === undefined) throw new Error(`OpenAPI reference was not found: ${ref}`)
    return target
  }

  function dereference(node) {
    return node?.$ref ? follow(node.$ref) : node
  }

  function jsonSchema(schema) {
    if (typeof schema === 'boolean') return schema
    const definitions = {}
    const names = new Map()
    function rewrite(node) {
      if (Array.isArray(node)) return node.map(rewrite)
      if (node === null || typeof node !== 'object') return node
      return Object.fromEntries(
        Object.entries(node).map(([key, value]) => {
          if (key !== '$ref') return [key, rewrite(value)]
          if (!names.has(value)) {
            const name = `schema${names.size}`
            names.set(value, name)
            definitions[name] = rewrite(follow(value))
          }
          return [key, `#/$defs/${names.get(value)}`]
        })
      )
    }

    const result = rewrite(schema)
    return names.size ? { ...result, $defs: { ...result.$defs, ...definitions } } : result
  }

  for (const [path, pathItem] of Object.entries(document.paths)) {
    const item = dereference(pathItem)
    for (const method of ['get', 'post', 'patch', 'put', 'delete', 'options', 'head', 'trace']) {
      const operation = item[method]
      if (!operation) continue
      const key = `${method.toUpperCase()} ${path}`
      if (typeof operation['x-permission'] === 'string') permissions[key] = operation['x-permission']
      const body = dereference(operation.requestBody)?.content?.['application/json']?.schema
      if (body !== undefined) bodies[key] = jsonSchema(body)

      for (const status of Object.keys(operation.responses ?? {})
        .filter((code) => /^2(?:\d\d|XX)$/.test(code))
        .sort()) {
        const response = dereference(operation.responses[status])
        const schema = dereference(response.content?.['application/json']?.schema)
        const data = dereference(schema?.properties?.data)
        const record = data?.type === 'array' ? data.items : data
        if (record === undefined) continue
        records[key] = jsonSchema(record)
        break
      }
    }
  }

  return (
    [
      `export const operationPermissions = ${JSON.stringify(permissions, null, 2)} as const`,
      `export const operationBodySchemas = ${JSON.stringify(bodies, null, 2)}`,
      `export const operationRecordSchemas = ${JSON.stringify(records, null, 2)}`,
    ].join('\n\n') + '\n'
  )
}

export async function syncApiContract() {
  let document
  let hash
  try {
    const content = await readContract()
    hash = createHash('sha256')
      .update(content)
      .update(await readFile(import.meta.filename))
      .digest('hex')
    if (hash === (await readIfPresent(cachePath)) && existsSync(schemaPath) && existsSync(metadataPath)) return
    document = JSON.parse(content)
  } catch (error) {
    throw new Error(`Could not load OpenAPI from ${source}. ${error.stderr || error.message}`, { cause: error })
  }
  if (!/^3\.1\.\d+$/.test(document.openapi) || !document.paths) throw new Error(`Expected an OpenAPI 3.1 document with paths from ${source}.`)

  const metadata = contractMetadata(document)
  const { default: openapiTS, astToString } = await import('openapi-typescript')
  const schema = astToString(await openapiTS(document), { formatOptions: { removeComments: true } })
  await writeIfChanged(schemaPath, schema)
  await writeIfChanged(metadataPath, metadata)
  await writeIfChanged(cachePath, hash)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncApiContract().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
