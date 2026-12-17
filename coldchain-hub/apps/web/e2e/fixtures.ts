import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'dotenv'
import { test as base, expect, type Page, type TestInfo } from '@playwright/test'

const repoRoot = resolve(__dirname, '../../..')
const apiRoot = resolve(__dirname, '../../api')
const knownSecrets = new Set<string>()

export function requiredE2eValue(name: 'E2E_API_URL' | 'E2E_WEB_URL'): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is missing. Start tests through Playwright so apps/api/.env and apps/web/.env supply it.`)
  return value
}

function localCredentials() {
  const env = parse(readFileSync(resolve(apiRoot, '.env')))
  const email = env.CARTA_ADMIN_EMAIL
  const password = env.CARTA_ADMIN_PASSWORD
  if (!email || !password) throw new Error('The local administrator credentials are missing in apps/api/.env.')
  knownSecrets.add(email)
  knownSecrets.add(password)
  return { email, password }
}

async function login(page: Page) {
  const { email, password } = localCredentials()
  const apiUrl = requiredE2eValue('E2E_API_URL')
  await expect.poll(async () => (await page.request.get(`${apiUrl}/health`)).ok(), { timeout: 30_000 }).toBe(true)
  await page.goto('/auth/login')
  await page.getByRole('textbox').first().fill(email)
  await page.locator('input[type="password"]').fill(password)
  await page.getByRole('button', { name: 'Login', exact: true }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/auth/login'))
}

function attachDiagnostics(page: Page, testInfo: TestInfo) {
  const values = { console: [] as string[], pageErrors: [] as string[], requests: [] as object[], responses: [] as object[] }
  const cleanText = (value: string) => {
    for (const secret of knownSecrets) value = value.replaceAll(secret, '[redacted]')
    return value.slice(0, 1_000)
  }
  const cleanUrl = (value: string) => {
    const url = new URL(value)
    return url.pathname.startsWith('/api/auth/') ? `${url.origin}/api/auth/[omitted]` : `${url.origin}${url.pathname}`
  }
  const onConsole = (message: { type(): string; text(): string }) => {
    if ((message.type() === 'warning' || message.type() === 'error') && values.console.length < 100) values.console.push(cleanText(message.text()))
  }
  const onPageError = (error: Error) => {
    if (values.pageErrors.length < 100) values.pageErrors.push(cleanText(error.message))
  }
  const onRequestFailed = (request: { method(): string; url(): string; failure(): null | { errorText: string } }) => {
    if (values.requests.length < 100) values.requests.push({ method: request.method(), url: cleanUrl(request.url()), error: cleanText(request.failure()?.errorText ?? 'unknown') })
  }
  const onResponse = (response: { status(): number; url(): string; request(): { method(): string } }) => {
    if (response.status() >= 400 && values.responses.length < 100) values.responses.push({ method: response.request().method(), url: cleanUrl(response.url()), status: response.status() })
  }
  page.on('console', onConsole)
  page.on('pageerror', onPageError)
  page.on('requestfailed', onRequestFailed)
  page.on('response', onResponse)
  return async () => {
    page.off('console', onConsole)
    page.off('pageerror', onPageError)
    page.off('requestfailed', onRequestFailed)
    page.off('response', onResponse)
    if (testInfo.status !== testInfo.expectedStatus) {
      await testInfo.attach('diagnostics.json', { body: Buffer.from(JSON.stringify(values, null, 2)), contentType: 'application/json' }).catch(() => undefined)
    }
  }
}

export const test = base.extend<{ authenticatedPage: Page; e2eState: void; failureDiagnostics: void }>({
  e2eState: [
    async ({ browserName: _browserName }, use) => {
      execFileSync('pnpm', ['--filter', '@southneuhof/api', 'e2e:prepare'], { cwd: repoRoot, stdio: 'inherit', env: process.env })
      await use()
    },
    { auto: true },
  ],
  failureDiagnostics: [
    async ({ page }, use, testInfo) => {
      const finish = attachDiagnostics(page, testInfo)
      try {
        await use()
      } finally {
        await finish()
      }
    },
    { auto: true },
  ],
  authenticatedPage: async ({ page }, use) => {
    await login(page)
    await use(page)
  },
})

export { expect }
