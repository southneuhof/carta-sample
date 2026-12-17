import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { formatResults, preflight, redactSecrets, setupLocal } from './local-environment.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'carta-local-env-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(join(root, 'package.json'), '{"name":"fixture"}')
  mkdirSync(join(root, 'apps/api/node_modules'), { recursive: true })
  mkdirSync(join(root, 'apps/web'), { recursive: true })
  writeFileSync(join(root, 'apps/api/.env.example'), 'API_PORT=5180\nDATABASE_URL=postgresql://postgres:postgres@localhost:5432/carta\nBETTER_AUTH_SECRET=replace-with-at-least-32-random-characters\nBETTER_AUTH_URL=http://localhost:5180\nAPP_ORIGIN=http://localhost:5181\n')
  writeFileSync(join(root, 'apps/web/.env.example'), 'VITE_API_URL=http://localhost:5180\nWEB_PORT=5181\n')
  writeFileSync(join(root, 'apps/api/.env.test.example'), 'DATABASE_URL=postgresql://postgres:postgres@localhost:5432/carta_api_test\nCARTA_DATABASE_PURPOSE=test\nCARTA_TEST_DATABASE_NAME=carta_api_test\n')
  writeFileSync(join(root, 'apps/api/.env.e2e.example'), 'DATABASE_URL=postgresql://postgres:postgres@localhost:5432/carta_e2e\nCARTA_DATABASE_PURPOSE=e2e\nCARTA_E2E_DATABASE_NAME=carta_e2e\nS3_BUCKET=carta-e2e\n')
  const secret = 'a'.repeat(64)
  const { created } = setupLocal({ root, createSecret: () => secret })
  return { root, created, secret, read: (p) => readFileSync(join(root, p), 'utf8'), check: (needs, probes) => preflight(needs, { root, env: {}, probes }) }
}

test('setup copies templates once, replaces only the API secret, and never overwrites custom files', (t) => {
  const { root, created, secret, read } = fixture(t)
  assert.deepEqual(created.sort(), ['apps/api/.env', 'apps/api/.env.e2e', 'apps/api/.env.test', 'apps/web/.env'])
  for (const path of created) {
    const template = read(`${path}.example`)
    assert.equal(read(path), path === 'apps/api/.env' ? template.replace('replace-with-at-least-32-random-characters', secret) : template)
  }
  writeFileSync(join(root, 'apps/api/.env'), 'API_PORT=5180\nDATABASE_URL=postgresql://custom@localhost:5432/custom\n')
  const before = created.map(read)
  assert.deepEqual(setupLocal({ root }).created, [])
  assert.deepEqual(created.map(read), before)
})

test('unreachable and mismatched database targets give safe corrections without secrets', async (t) => {
  const { root, check } = fixture(t)
  const secretUrl = 'postgresql://admin:s3cret-value@localhost:5432/carta_api_test'
  writeFileSync(join(root, 'apps/api/.env.test'), `DATABASE_URL=${secretUrl}\nCARTA_DATABASE_PURPOSE=test\nCARTA_TEST_DATABASE_NAME=carta_api_test\n`)
  const unavailable = await check(['api', 'web', 'test'], { queryDatabase: async () => { throw new Error(secretUrl) } })
  const { text, failed } = formatResults(unavailable)
  assert.equal(failed, 1)
  assert.ok(!text.includes('s3cret-value'))
  assert.ok(!redactSecrets(`DATABASE_URL=${secretUrl}`).includes('s3cret-value'))
  assert.match(unavailable.results.find((r) => r.status === 'FAIL').correction, /db:migrate:test/)
  const mismatch = await check(['test'], { queryDatabase: async () => 'other-database' })
  assert.equal(mismatch.results.at(-1).status, 'FAIL')
  assert.match(mismatch.results.at(-1).correction, /point apps\/api\/\.env\.test/)
})

test('storage preflight sends a signed HEAD to the E2E bucket and fails on refusal', async (t) => {
  const { root, check } = fixture(t)
  let status = 200
  const requests = []
  const server = createServer((req, res) => {
    requests.push([req.method, req.url, req.headers.authorization])
    res.writeHead(status).end()
  }).listen(0, '127.0.0.1')
  t.after(() => new Promise((done) => server.close(done)))
  await once(server, 'listening')
  const envPath = join(root, 'apps/api/.env')
  writeFileSync(envPath, `${readFileSync(envPath, 'utf8')}S3_ENDPOINT=http://127.0.0.1:${server.address().port}/storage\nS3_BUCKET=carta-dev\nS3_ACCESS_KEY=fixture-key\nS3_SECRET_KEY=fixture-secret\n`)

  assert.equal(formatResults(await check(['storage'])).failed, 0)
  assert.equal(requests.length, 1)
  const [[method, path, auth]] = requests
  assert.equal(method, 'HEAD')
  assert.equal(path, '/storage/carta-e2e')
  assert.match(auth, /^AWS4-HMAC-SHA256 Credential=fixture-key\/\d{8}\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/)

  status = 403
  const denied = await check(['storage'])
  assert.equal(formatResults(denied).failed, 1)
  assert.equal(denied.results.at(-1).check, 'e2e bucket carta-e2e')
})

test('setupLocal and preflight work end to end with embedded PGlite templates without PostgreSQL', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'carta-local-pglite-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(join(root, 'package.json'), '{"name":"fixture"}')
  mkdirSync(join(root, 'apps/api/node_modules'), { recursive: true })
  mkdirSync(join(root, 'apps/web'), { recursive: true })
  writeFileSync(join(root, 'apps/api/.env.example'), 'API_PORT=5180\nDATABASE_URL=pglite://.local/db/dev\nBETTER_AUTH_SECRET=replace-with-at-least-32-random-characters\nBETTER_AUTH_URL=http://localhost:5180\nAPP_ORIGIN=http://localhost:5181\n')
  writeFileSync(join(root, 'apps/web/.env.example'), 'VITE_API_URL=http://localhost:5180\nWEB_PORT=5181\n')
  writeFileSync(join(root, 'apps/api/.env.test.example'), 'DATABASE_URL=pglite://.local/db/test\nCARTA_DATABASE_PURPOSE=test\nCARTA_TEST_DATABASE_NAME=test\n')
  writeFileSync(join(root, 'apps/api/.env.e2e.example'), 'DATABASE_URL=pglite://.local/db/e2e\nCARTA_DATABASE_PURPOSE=e2e\nCARTA_E2E_DATABASE_NAME=e2e\nS3_BUCKET=carta-e2e\n')

  setupLocal({ root, createSecret: () => 'b'.repeat(64) })
  const report = await preflight(['api', 'web', 'test'], { root, env: {} })
  const { text, failed } = formatResults(report)
  assert.equal(failed, 0, text)
  assert.match(text, /PASS api embedded PGlite target/)
  assert.match(text, /PASS test connected embedded PGlite database test/)
})
