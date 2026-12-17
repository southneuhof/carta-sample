import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, relative, resolve } from 'node:path'
import { setImmediate as immediate, setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs, parseEnv } from 'node:util'

const root = fileURLToPath(new URL('..', import.meta.url))
const apiDir = resolve(root, 'apps/api'), webDir = resolve(root, 'apps/web')
const sizes = { desktop: { width: 1440, height: 900 }, mobile: { width: 375, height: 812 } }
const themes = ['light', 'dark']
const options = Object.fromEntries([
  ...'config routes script out web-url api-url login timeout concurrency viewports'.split(' ').map((n) => [n, { type: 'string' }]),
  ...['start-servers', 'preview', 'skip-captures', 'help'].map((n) => [n, { type: 'boolean' }]),
])
const msg = (e) => (e instanceof Error ? e.message : String(e))
const asList = (v) => (typeof v === 'string' ? [v] : v)
const readEnv = (d) => (existsSync(resolve(d, '.env')) ? parseEnv(readFileSync(resolve(d, '.env'), 'utf8')) : {})
const hostOf = (u) => u.hostname.replace(/^\[|\]$/g, '')
const portOf = (u) => Number(u.port || (u.protocol === 'https:' ? 443 : 80))
const isLocal = (u) => ['127.0.0.1', 'localhost', '::1'].includes(hostOf(u))
const isPosInt = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n > 0 && n <= max
const req = (ok, text) => { if (!ok) throw new Error(text) }

export function isExpectedAnonymousMeConsoleError(text, url, anonymousMe401) {
  return anonymousMe401 && /Failed to load resource: .*status of 401\b/.test(text) && URL.parse(url)?.pathname === '/me'
}

function findDetailRouteParents(routesDir) {
  const parents = new Set()
  if (!existsSync(routesDir)) return parents
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name === 'detail.route.vue' || (entry.name === 'index.route.vue' && dir.endsWith('/detail'))) {
        const segments = relative(routesDir, full).replaceAll('\\', '/').split('/').filter((s) => !(s.startsWith('(') && s.endsWith(')')))
        const paramIndex = segments.findIndex((s) => s.startsWith('[') && s.endsWith(']'))
        if (paramIndex > 0) parents.add(`/${segments.slice(0, paramIndex).join('/')}`)
      }
    }
  }
  walk(routesDir)
  return parents
}

export function readConfig(args, cwd = process.cwd()) {
  let values
  try { ({ values } = parseArgs({ args, options })) } catch (error) {
    throw new Error(`${msg(error)}. Usage: pnpm verify:ui [--config <path>] [--routes name=/path,...] [--script <path>] [--out <dir>] [--login email:password] [--viewports desktop,mobile] [--start-servers] [--preview] [--timeout <ms>] [--concurrency <n>]`)
  }
  if (values.help) return { help: true }
  const cfgPath = values.config && resolve(cwd, values.config)
  const file = cfgPath ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {}
  const [apiEnv, webEnv] = [apiDir, webDir].map(readEnv)
  const webAddress = values['web-url'] ?? file.webUrl
  const webUrl = new URL(webAddress ?? `http://127.0.0.1:${process.env.WEB_PORT ?? webEnv.WEB_PORT ?? 5181}`)
  const apiUrl = new URL(values['api-url'] ?? file.apiUrl ?? process.env.VITE_API_URL ?? webEnv.VITE_API_URL ?? `http://127.0.0.1:${apiEnv.API_PORT ?? 5180}`)
  req([webUrl, apiUrl].every((u) => ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password), 'Use HTTP URLs without credentials.')
  const explicitStart = values['start-servers'] === true || file.startServers === true
  const start = values['start-servers'] ?? file.startServers ?? !webAddress
  const preview = values.preview ?? file.preview
  const timeout = Number(values.timeout ?? file.timeout ?? (start && !preview ? 45_000 : 30_000))
  const concurrency = Number(values.concurrency ?? file.concurrency ?? (start && !preview ? 2 : 4))
  req(isPosInt(timeout, 2_147_483_647) && isPosInt(concurrency), 'Use positive integers for --timeout and --concurrency.')
  const [, email, password] = values.login?.match(/^([^:]+):(.*)$/s) ?? []
  const login = values.login === undefined ? file.login : { email, password }
  const configured = file.routes ?? []
  const input = values.routes?.split(',').map((raw) => {
    const e = raw.trim()
    const match = e.match(/^([^=]+)=(.+)$/)
    const path = match ? match[2] : e
    const name = match ? match[1] : path.replace(/^\/+|\/+$/g, '').replace(/[^a-z\d_-]+/gi, '-') || 'home'
    return { ...configured.find((r) => r.name === name || r.path === path), name, path }
  }) ?? configured
  const viewportList = Array.isArray(file.viewports)
  const defaultViewports = values.viewports?.split(',') ?? (viewportList ? file.viewports : ['desktop'])
  const viewportSizes = viewportList ? sizes : { ...sizes, ...file.viewports }
  const routes = input.map((r) => {
    req(typeof r.name === 'string' && /^[a-z\d][a-z\d_-]*$/i.test(r.name) && r.path?.trim(), 'Each route needs a file-safe name and a path.')
    const url = new URL(r.path, webUrl)
    req(url.origin === webUrl.origin && !url.username && !url.password, `Route ${r.name} must use the web origin.`)
    const viewports = [...new Set(r.viewports ?? defaultViewports)], colorModes = asList(r.themes ?? file.themes ?? ['light']), click = asList(r.click ?? [])
    req(viewports.length && viewports.every((n) => Object.hasOwn(viewportSizes, n)), 'Use configured viewports.')
    req(Array.isArray(colorModes) && colorModes.length && colorModes.every((t) => themes.includes(t)), 'Use light or dark themes.')
    req(Array.isArray(click) && click.every((s) => typeof s === 'string' && s.trim()), `Route ${r.name} needs nonempty click selectors.`)
    req(r.waitTimeout === undefined || isPosInt(r.waitTimeout, 2_147_483_647), `Use an integer from 1 to 2147483647 for waitTimeout on route ${r.name}.`)
    return { ...r, url: url.href, credentials: r.auth === false ? undefined : r.auth === true ? login ?? {} : r.auth ?? login, viewports, themes: [...new Set(colorModes)], click }
  })
  req(new Set(routes.map(({ name }) => name.toLowerCase())).size === routes.length, 'Route names must be unique.')
  const base = cfgPath ? dirname(cfgPath) : cwd
  const resolveConfigured = (p, preferExisting = false) => {
    if (!p) return undefined
    const fromBase = resolve(base, p), fromCwd = resolve(cwd, p)
    if (preferExisting) return existsSync(fromBase) ? fromBase : existsSync(fromCwd) ? fromCwd : fromBase
    return p.startsWith('.local/') ? fromCwd : fromBase
  }
  const script = values.script ? resolve(cwd, values.script) : resolveConfigured(file.script, true)
  const skipCaptures = Boolean(values['skip-captures'] ?? file.skipCaptures ?? false)
  const outDir = values.out ? resolve(cwd, values.out) : file.outDir ? resolveConfigured(file.outDir) : resolve(cwd, '.local/verification/verify-ui')
  req(!skipCaptures || script, 'Use --skip-captures only with a workflow script.')
  req(routes.length || script, 'Give at least one route or a workflow script.')
  return { webUrl, apiUrl, routes, script, skipCaptures, timeout, concurrency, viewportSizes, login, outDir, start, explicitStart, preview }
}

function ownServers(outDir, signal) {
  const tasks = []
  const launch = (name, cmd, args, cwd, vars) => {
    signal.throwIfAborted()
    const log = resolve(outDir, `${name}.log`), fd = openSync(log, 'w')
    try {
      const child = spawn(cmd, args, { cwd, env: { ...process.env, ...vars }, detached: true, stdio: ['ignore', fd, fd] })
      const task = { pid: child.pid, log }
      task.closed = once(child, 'close').then(([code, sig]) => (task.result = sig ?? code), (e) => (task.result = e.message))
      tasks.push(task)
      return task
    } finally { closeSync(fd) }
  }
  const waitReady = async (url, check, start, explicitStart, boot) => {
    let task, deadline = AbortSignal.any([signal, AbortSignal.timeout(45_000)])
    while (!deadline.aborted) {
      req(task?.result === undefined, `Server exited (${task?.result}). See ${task?.log}.`)
      const res = await fetch(check, { redirect: 'manual', signal: AbortSignal.any([deadline, AbortSignal.timeout(1_000)]) }).catch((e) => e.cause)
      await res?.body?.cancel()
      if (res?.status >= 200 && res.status < 400) {
        req(task || !explicitStart || !isLocal(url), `Port ${portOf(url)} is already in use at ${url.origin}. Stop the existing server or omit --start-servers to reuse it.`)
        return
      }
      if (!task && start && isLocal(url) && res?.code === 'ECONNREFUSED') {
        req(url.protocol === 'http:', `Use HTTP to start a server at ${url.origin}.`)
        task = await boot()
        deadline = AbortSignal.any([signal, AbortSignal.timeout(45_000)])
      }
      await delay(200, undefined, { signal })
    }
    throw new Error(`HTTP readiness timed out at ${check}.${task ? ` See ${task.log}.` : ''}`)
  }
  return {
    start: ({ apiUrl, webUrl, start, explicitStart, preview, routes }) => Promise.all([
      (start && isLocal(apiUrl) || routes.some((r) => r.credentials)) && waitReady(apiUrl, new URL('/health', apiUrl), start, explicitStart, async () => {
        const contract = launch('api-contract', process.execPath, ['scripts/ensure-contract.mjs'], apiDir)
        req(await contract.closed === 0, `api-contract failed (${contract.result}). See ${contract.log}.`)
        return launch('api', resolve(apiDir, 'node_modules/.bin/tsx'), ['--env-file-if-exists=.env', 'src/server.ts'], apiDir, { API_PORT: String(portOf(apiUrl)), BETTER_AUTH_URL: apiUrl.origin, APP_ORIGIN: webUrl.origin })
      }),
      waitReady(webUrl, webUrl, start, explicitStart, () => launch('web', process.execPath, [
        'node_modules/vite/bin/vite.js', ...(preview ? ['preview'] : []), '--host', hostOf(webUrl), '--port', String(portOf(webUrl)), '--strictPort',
      ], webDir, { WEB_PORT: String(portOf(webUrl)), VITE_API_URL: apiUrl.origin })),
    ]),
    async close() {
      const alive = () => tasks.filter((t) => t.pid && t.result === undefined)
      for (const sig of ['SIGTERM', 'SIGKILL']) {
        for (const t of alive()) try { process.kill(process.platform === 'win32' ? t.pid : -t.pid, sig) } catch (e) { if (e.code !== 'ESRCH') throw e }
        const end = Date.now() + 2_000
        while (alive().length && Date.now() < end) await delay(50)
      }
      await Promise.all(tasks.map((t) => t.closed))
    },
  }
}

function browserHelpers(browser, { apiUrl, webUrl, timeout, login }) {
  const pages = new WeakMap(), sessions = new Map(), authenticated = new WeakSet(), sheetContexts = new WeakSet()
  const workflowBrowserErrors = [], workflowClientErrors = [], me = new URL('/me', apiUrl).href
  browser.on('context', (ctx) => ctx.on('page', (page) => {
    if (sheetContexts.has(ctx)) return
    const state = { errors: [], clientErrors: [], onFatal: undefined }
    pages.set(page, state)
    const fatal = (err) => { state.errors.push(err); workflowBrowserErrors.push(err); state.onFatal?.(new Error(state.errors.join('\n'))) }
    page.on('pageerror', (e) => fatal(`pageerror: ${e.message}`))
    page.on('console', (e) => {
      if (e.type() === 'error' && !isExpectedAnonymousMeConsoleError(e.text(), e.location().url, e.location().url === me && !authenticated.has(ctx))) fatal(`console.error: ${e.text()}`)
    })
    page.on('response', (res) => {
      const s = res.status(), u = res.url()
      if (s >= 500) fatal(`HTTP ${s}: ${u}`)
      else if (s >= 400 && !(s === 401 && u === me && !authenticated.has(ctx))) { state.clientErrors.push(`HTTP ${s}: ${u}`); workflowClientErrors.push(`HTTP ${s}: ${u}`) }
    })
  }))
  const newContext = async (opts = {}) => {
    const ctx = await browser.newContext({ baseURL: webUrl.href, viewport: sizes.desktop, reducedMotion: 'reduce', ...opts })
    ctx.setDefaultTimeout(timeout)
    return ctx
  }
  const loginContext = ({ email, password } = login ?? {}) => {
    req(typeof email === 'string' && email.trim() && typeof password === 'string' && password, 'Login requires an email and a password.')
    const key = JSON.stringify([email, password])
    if (!sessions.has(key)) sessions.set(key, (async () => {
      const ctx = await newContext()
      authenticated.add(ctx)
      const res = await ctx.request.post(new URL('/api/auth/sign-in/email', apiUrl).href, { data: { email, password }, headers: { Origin: webUrl.origin }, maxRedirects: 0, timeout })
      req(res.ok() && (await res.json()).user, `Sign-in failed (HTTP ${res.status()}).`)
      await res.dispose()
      return ctx
    })())
    return sessions.get(key)
  }
  const assertPageClean = async (page, { allowAlerts = false } = {}) => {
    const { overflow, broken, alerts } = await page.evaluate((checkAlerts) => {
      const visible = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
      const alertTexts = checkAlerts
        ? Array.from(document.querySelectorAll('[role="alert"], [data-sonner-toast][data-type="error"]'))
            .filter(visible)
            .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 240))
            .filter(Boolean)
        : []
      return {
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        broken: Array.from(document.images)
          .filter((i) => i.complete && i.naturalWidth === 0 && visible(i))
          .map((i) => i.currentSrc || i.getAttribute('src') || '(no source)'),
        alerts: [...new Set(alertTexts)],
      }
    }, !allowAlerts)
    const errs = [
      ...(pages.get(page)?.errors ?? []),
      ...(overflow ? ['Horizontal page overflow.'] : []),
      ...(broken.length ? [`Broken images: ${broken.join(', ')}`] : []),
      ...(alerts.length ? [`Visible alert: ${alerts.join(' | ')}`] : []),
    ]
    req(!errs.length, errs.join('\n'))
  }
  return { newContext, loginContext, assertPageClean, authenticated, pages, workflowBrowserErrors, workflowClientErrors, sheetContexts }
}

async function captureRoutes(config, helpers, captures, signal) {
  const queue = config.routes.flatMap((route) => route.viewports.flatMap((viewport) =>
    route.themes.map((theme) => ({ route, result: { route: route.name, viewport, theme } }))))
  captures.push(...queue.map(({ result }) => result))
  const contexts = new Map(), origins = [config.webUrl.origin, config.apiUrl.origin]
  const detailParents = findDetailRouteParents(resolve(webDir, 'src/routes'))
  const followedDetails = new Set()
  const explicitPaths = config.routes.map((r) => new URL(r.url).pathname.replace(/\/+$/, '') || '/')
  const openContext = async (creds, viewport, theme) => {
    const session = creds && await helpers.loginContext(creds)
    const ctx = await helpers.newContext({ storageState: await session?.storageState(), colorScheme: theme, viewport: config.viewportSizes[viewport] })
    if (session) helpers.authenticated.add(ctx)
    try {
      await ctx.addInitScript(({ origin, theme }) => { if (location.origin === origin) try { localStorage.setItem('colorPreference', JSON.stringify(theme)) } catch {} }, { origin: config.webUrl.origin, theme })
      return ctx
    } catch (e) { await ctx.close(); throw e }
  }
  const capture = async (route, result) => {
    const key = JSON.stringify([route.credentials && [route.credentials.email, route.credentials.password], result.theme, result.viewport])
    if (!contexts.has(key)) contexts.set(key, openContext(route.credentials, result.viewport, result.theme))
    const page = await (await contexts.get(key)).newPage(), state = helpers.pages.get(page), pending = new Set()
    let quietSince = Date.now()
    page.on('request', (r) => { if (origins.includes(new URL(r.url()).origin)) pending.add(r) })
    const done = (r) => { if (pending.delete(r)) quietSince = Date.now() }
    page.on('requestfinished', done).on('requestfailed', done)
    const settle = async (since = Date.now()) => {
      quietSince = Math.max(since, quietSince)
      while (pending.size || Date.now() - quietSince < 150) { req(!page.isClosed() && Date.now() - since < config.timeout, 'Local requests did not settle.'); await delay(50, undefined, { signal }) }
    }
    const waitVisible = async (locator) => {
      req(!state.errors.length, state.errors.join('\n'))
      try { await Promise.race([locator.first().waitFor({ state: 'visible', timeout: route.waitTimeout ?? Math.min(config.timeout, 10_000) }), new Promise((_, rej) => { state.onFatal = rej })]) }
      finally { state.onFatal = undefined }
    }
    try {
      const start = Date.now(), res = await page.goto(route.url, { waitUntil: 'domcontentloaded' })
      req(!(res?.status() >= 400), `Navigation failed (HTTP ${res?.status()}).`)
      await settle(start)
      req(!state.errors.length, state.errors.join('\n'))
      const dest = new URL(page.url())
      req(dest.origin === config.webUrl.origin, 'The route redirected to another origin.')
      req(!(route.credentials && dest.pathname === '/auth/login' && new URL(route.url).pathname !== '/auth/login'), 'The route redirected to login.')
      if (route.waitFor) await waitVisible(page.getByText(route.waitFor))
      if (route.selector) await waitVisible(page.locator(route.selector))
      for (const selector of route.click) await page.locator(selector).click()
      if (route.click.length) await settle()
      result.screenshot = `${route.name}-${result.viewport}-${result.theme}.png`
      await page.screenshot({ path: resolve(config.outDir, result.screenshot), fullPage: true })
      await helpers.assertPageClean(page, { allowAlerts: Boolean(route.allowAlerts) })
      const listPath = new URL(route.url).pathname.replace(/\/+$/, '') || '/'
      if (route.followDetail !== false && !followedDetails.has(route.name) && detailParents.has(listPath) && !explicitPaths.some((p) => p.startsWith(`${listPath}/`))) {
        followedDetails.add(route.name)
        const viewLink = page.locator('[aria-label="Row actions"] a[aria-label="View"]').first()
        if ((await viewLink.count()) > 0 && (await viewLink.isVisible())) {
          const detailResult = { route: `${route.name}-detail`, viewport: result.viewport, theme: result.theme }
          captures.push(detailResult)
          try {
            const listRoot = await page.locator('.is-list-view').first().elementHandle()
            await viewLink.click()
            await page.waitForURL((u) => (u.pathname.replace(/\/+$/, '') || '/') !== listPath, { timeout: config.timeout })
            if (listRoot) await listRoot.waitForElementState('hidden', { timeout: config.timeout }).catch(() => {})
            await page.waitForFunction(() => !document.querySelector('[class*="-leave-active"], [class*="-enter-active"]'), undefined, { timeout: config.timeout })
            await settle(Date.now())
            await page.waitForFunction(() => !document.querySelector('[class*="-enter-active"]'), undefined, { timeout: config.timeout })
            req(!state.errors.length, state.errors.join('\n'))
            detailResult.screenshot = `${detailResult.route}-${detailResult.viewport}-${detailResult.theme}.png`
            await page.screenshot({ path: resolve(config.outDir, detailResult.screenshot), fullPage: true })
            await helpers.assertPageClean(page)
            detailResult.ok = true
          } catch (error) {
            Object.assign(detailResult, { ok: false, error: msg(state.clientErrors.length ? new Error([msg(error), ...state.clientErrors].join('\n')) : error) })
          }
        }
      }
    } catch (error) { throw state.clientErrors.length ? new Error([msg(error), ...state.clientErrors].join('\n')) : error }
    finally { await page.close() }
  }
  try {
    const runItem = async ({ route, result }) => {
      try { await capture(route, result); result.ok = true } catch (e) { Object.assign(result, { ok: false, error: msg(e) }) }
    }
    if (config.start && !config.preview && queue.length > 1 && !signal.aborted) {
      await runItem(queue.shift())
    }
    await Promise.all(Array.from({ length: Math.min(config.concurrency, queue.length) }, async () => {
      while (queue.length && !signal.aborted) await runItem(queue.shift())
    }))
  } finally { await Promise.all([...contexts.values()].map((p) => p.then((c) => c.close(), () => {}))) }
}

async function captureContactSheet(browser, outDir, captures, timeout, sheetContexts) {
  const path = resolve(outDir, 'contact-sheet.png')
  const panels = captures.map(({ route, viewport, theme, screenshot }) =>
    `<figure><figcaption>${route} · ${viewport} · ${theme}</figcaption><img src="data:image/png;base64,${readFileSync(resolve(outDir, screenshot)).toString('base64')}"></figure>`).join('')
  const ctx = await browser.newContext({ viewport: { width: sizes.desktop.width, height: 1 } })
  sheetContexts.add(ctx)
  try {
    const page = await ctx.newPage()
    await page.setContent(`<!doctype html><style>body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:16px;background:#e5e7eb;font:18px system-ui}figure{margin:0}figcaption{padding:8px;background:#fff}img{display:block;width:100%}</style>${panels}`, { timeout })
    await page.screenshot({ path, fullPage: true, timeout })
    return path
  } finally { await ctx.close() }
}

async function verify(config) {
  const { outDir, apiUrl, webUrl } = config
  mkdirSync(outDir, { recursive: true })
  const report = { webUrl: webUrl.href, apiUrl: apiUrl.href, captures: [], errors: [] }
  const controller = new AbortController(), { signal } = controller, servers = ownServers(outDir, signal)
  const abort = (e) => controller.abort(e), recordError = (e) => report.errors.push(msg(e))
  process.on('unhandledRejection', abort).on('uncaughtException', abort)
    .on('SIGINT', (e) => abort(`Verification interrupted by ${e}.`)).on('SIGTERM', (e) => abort(`Verification interrupted by ${e}.`))
  const stopped = new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
  let browser, workflowTimer, workflowBrowserErrors, workflowClientErrors
  const work = async () => {
    const { chromium } = createRequire(resolve(webDir, 'package.json'))('@playwright/test')
    browser = chromium.launch({ timeout: config.timeout, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false })
    const [active] = await Promise.all([browser, servers.start(config)])
    signal.throwIfAborted()
    const helpers = browserHelpers(active, config)
    if (!config.skipCaptures) await captureRoutes(config, helpers, report.captures, signal)
    const okCaptures = report.captures.filter((c) => c.ok)
    const sheet = okCaptures.length >= 2 && !signal.aborted
      ? captureContactSheet(active, outDir, okCaptures, config.timeout, helpers.sheetContexts).then((p) => { report.contactSheet = p }) : undefined
    if (!config.script || signal.aborted) return sheet
    report.workflow = { path: config.script, ok: false }
    workflowBrowserErrors = helpers.workflowBrowserErrors; workflowClientErrors = helpers.workflowClientErrors
    workflowBrowserErrors.length = workflowClientErrors.length = 0
    const deadline = Math.min(Math.max(config.timeout * 4, 120_000), 2_147_483_647)
    workflowTimer = setTimeout(() => abort(new Error(`Workflow timed out after ${deadline} ms.`)), deadline)
    const workflow = import(pathToFileURL(config.script).href).then(async ({ default: runWorkflow }) => {
      signal.throwIfAborted()
      const { newContext, loginContext, assertPageClean } = helpers
      await runWorkflow({ browser: active, newContext, loginContext, assertPageClean, webUrl: webUrl.origin, apiUrl: apiUrl.origin, outDir })
      report.workflow.ok = true
    })
    await Promise.all([sheet?.catch(recordError), workflow.catch(recordError).finally(() => clearTimeout(workflowTimer))])
  }
  await Promise.race([work(), stopped]).catch((e) => { recordError(e); abort(e) })
  clearTimeout(workflowTimer)
  for (const res of await Promise.allSettled([servers.close(), browser?.then((b) => b.close(), () => {})])) if (res.status === 'rejected') report.errors.push(msg(res.reason))
  await immediate()
  if (signal.aborted) { const r = msg(signal.reason); if (!report.errors.includes(r)) report.errors.push(r); if (report.workflow) report.workflow.ok = false }
  const browserErrors = [...(workflowBrowserErrors ?? []), ...(workflowClientErrors ?? [])]
  if (!report.workflow?.ok && browserErrors.length) report.browserErrors = browserErrors
  const failedCaptures = report.captures.filter((c) => !c.ok).map(({ route, viewport, theme, error }) => ({ route, viewport, theme, error }))
  report.ok = !failedCaptures.length && !report.errors.length
  const reportPath = resolve(outDir, 'report.json')
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`)
  const summary = JSON.stringify({ ok: report.ok, captures: report.captures.length, failures: failedCaptures.length, workflow: report.workflow?.ok, errors: report.errors, browserErrors: report.browserErrors, report: reportPath, contactSheet: report.contactSheet, failedCaptures: failedCaptures.length ? failedCaptures : undefined })
  await new Promise((done) => process.stdout.write(`${summary}\n`, done))
  process.exit(report.ok ? 0 : 1)
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  try {
    const config = readConfig(process.argv.slice(process.argv[2] === '--' ? 3 : 2))
    if (config.help) console.log(`Usage: pnpm verify:ui ${Object.keys(options).map((n) => `[--${n}${options[n].type === 'string' ? ' <value>' : ''}]`).join(' ')}`)
    else await verify(config)
  } catch (error) { console.error(`verify:ui: ${msg(error)}`); process.exitCode = 1 }
}
