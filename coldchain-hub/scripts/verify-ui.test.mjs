import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { isExpectedAnonymousMeConsoleError } from './verify-ui.mjs'

const exec = promisify(execFile)

async function runUi(t, config, serve) {
  const cwd = mkdtempSync(join(tmpdir(), 'verify-ui-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const server = createServer(serve).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const webUrl = `http://127.0.0.1:${server.address().port}`, configPath = join(cwd, 'config.json')
  writeFileSync(configPath, JSON.stringify({ webUrl, apiUrl: webUrl, outDir: 'out', ...config }))
  const run = async (...args) => {
    const { stdout, code } = await exec(process.execPath, [fileURLToPath(new URL('./verify-ui.mjs', import.meta.url)), '--config', configPath, ...args], { timeout: 15_000 })
      .catch((e) => { if (e.code !== 1 || !e.stdout) throw e; return e })
    const summary = JSON.parse(stdout)
    if (summary.errors.some((e) => e.includes("Executable doesn't exist at"))) { t.skip('Playwright Chromium is not installed.'); return }
    assert.equal(code ?? 0, summary.ok ? 0 : 1)
    return summary
  }
  return { cwd, webUrl, run }
}

test('filters the browser error for anonymous /me HTTP 401 only', () => {
  const error = 'Failed to load resource: the server responded with a status of 401 (Unauthorized)'
  assert.ok(isExpectedAnonymousMeConsoleError(error, 'http://localhost/me', true))
  assert.ok(!isExpectedAnonymousMeConsoleError(error, 'http://localhost/me', false))
  assert.ok(!isExpectedAnonymousMeConsoleError(error, 'http://localhost/users', true))
  assert.ok(!isExpectedAnonymousMeConsoleError('Application error 401', 'http://localhost/me', true))
})

test('reports fatal HTTP 500 during navigation and interrupts pending waits on pageerror', async (t) => {
  const { webUrl, run } = await runUi(t, { timeout: 10_000, routes: [{ name: 'load', path: '/load', waitFor: 'Ready' }, { name: 'mount', path: '/mount', waitFor: 'Ready', waitTimeout: 30_000 }] }, (req, res) => {
    res.setHeader('Content-Type', 'text/html')
    if (req.url === '/load') res.end('<script src="/broken.js"></script>')
    else if (req.url === '/broken.js') res.writeHead(500).end()
    else if (req.url === '/mount') res.end('<script>setTimeout(() => { throw new Error("Mount failed") }, 300)</script>')
    else res.end('Ready')
  })
  const summary = await run()
  if (!summary) return
  assert.equal(summary.failures, 2)
  assert.ok(summary.failedCaptures[0].error.includes(`HTTP 500: ${webUrl}/broken.js`))
  assert.equal(summary.failedCaptures[1].error, 'pageerror: Mount failed')
})

test('reports 4xx and closed-page browser diagnostics on failure and honors --skip-captures', async (t) => {
  const requests = []
  const { cwd, webUrl, run } = await runUi(t, { routes: [{ name: 'ready', path: '/ready', waitFor: 'Ready' }, { name: 'forbidden', path: '/forbidden', waitFor: 'Never', waitTimeout: 1000 }] }, (req, res) => {
    requests.push(req.url)
    if (req.url === '/capture-error') res.writeHead(403).end()
    else if (req.url === '/api/auth/sign-in') res.writeHead(404).end()
    else if (req.url === '/me') res.writeHead(401).end()
    else if (req.url === '/forbidden') res.writeHead(200, { 'Content-Type': 'text/html' }).end('<p>Loading</p><script>fetch("/capture-error")</script>')
    else res.writeHead(200, { 'Content-Type': 'text/html' }).end('<p>Ready</p>')
  })
  writeFileSync(join(cwd, 'fail.mjs'), `export default async ({ newContext, webUrl }) => {
    const ctx = await newContext(); const page = await ctx.newPage()
    await page.goto(webUrl); await page.evaluate(() => Promise.all([fetch('/me'), fetch('/api/auth/sign-in')]))
    await page.setContent('<script>throw new Error("Mount boom")</script>'); await ctx.close()
    throw new Error('Workflow failed')
  }`)
  const failing = await run('--script', join(cwd, 'fail.mjs'))
  if (!failing) return
  assert.deepEqual(failing.errors, ['Workflow failed'])
  assert.equal(failing.workflow, false)
  assert.ok(failing.browserErrors.includes(`HTTP 404: ${webUrl}/api/auth/sign-in`))
  assert.ok(failing.browserErrors.includes('pageerror: Mount boom'))
  assert.equal(failing.failures, 1)
  assert.ok(failing.failedCaptures[0].error.includes(`HTTP 403: ${webUrl}/capture-error`))

  requests.length = 0
  writeFileSync(join(cwd, 'ok.mjs'), 'export default async () => {}')
  const skipped = await run('--skip-captures', '--script', join(cwd, 'ok.mjs'), '--out', join(cwd, 'out2'))
  assert.equal(skipped.ok, true)
  assert.equal(skipped.captures, 0)
  assert.ok(!requests.includes('/ready'))
  assert.deepEqual(readdirSync(join(cwd, 'out2')), ['report.json'])
})

test('detects visible broken images and ignores hidden or zero-sized images', async (t) => {
  const broken = 'data:image/png;base64,AAAA'
  const { run } = await runUi(t, { routes: [{ name: 'plain', path: '/plain' }, { name: 'broken', path: '/broken' }] }, (req, res) => {
    res.setHeader('Content-Type', 'text/html')
    res.end(`<img src="${broken}" ${req.url === '/broken' ? '' : 'hidden'}><img src="${broken}" width="0" height="0">`)
  })
  const summary = await run()
  if (!summary) return
  assert.equal(summary.failures, 1)
  assert.deepEqual(summary.failedCaptures, [{ route: 'broken', viewport: 'desktop', theme: 'light', error: `Broken images: ${broken}` }])
})

test('fails fast when --start-servers targets a local port that is already in use', async (t) => {
  const { webUrl, run } = await runUi(t, { routes: [{ name: 'plain', path: '/plain' }] }, (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' }).end('<p>Ready</p>')
  })
  const summary = await run('--start-servers')
  if (!summary) return
  assert.equal(summary.ok, false)
  assert.ok(summary.errors.some((e) => e.includes(`already in use at ${webUrl}`)))
})

test('fails on visible alert banners and ignores hidden or allowed alerts', async (t) => {
  const { run } = await runUi(t, {
    routes: [
      { name: 'hidden', path: '/hidden' },
      { name: 'allowed', path: '/allowed', allowAlerts: true },
      { name: 'broken', path: '/broken' },
    ],
  }, (req, res) => {
    res.setHeader('Content-Type', 'text/html')
    if (req.url === '/hidden') res.end('<p role="alert" hidden>Hidden alert</p><p>Ready</p>')
    else res.end('<p role="alert">Invalid server response</p>')
  })
  const summary = await run()
  if (!summary) return
  assert.equal(summary.failures, 1)
  assert.deepEqual(summary.failedCaptures, [{ route: 'broken', viewport: 'desktop', theme: 'light', error: 'Visible alert: Invalid server response' }])
})
