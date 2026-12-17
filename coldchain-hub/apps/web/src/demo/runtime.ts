import { DEMO_API_ORIGIN } from './env-polyfill'
import migration0 from '../../../api/drizzle/20260904184526_pale_warhawk/migration.sql?raw'
import migration1 from '../../../api/drizzle/20260916184805_normalize-user-status-codes/migration.sql?raw'
import migration2 from '../../../api/drizzle/20261216221805_coldchain_hub/migration.sql?raw'
import { app } from '../../../api/src/app'
import { seedDatabase } from '../../../api/scripts/seed'
import { closeDb, getPgliteClient } from './shims/db'

const COOKIE_STORAGE_KEY = 'coldchain-demo-cookies-v1'
const DEMO_SEED_VERSION = 'v1'
const DEMO_PASSWORD = 'demo-password'
const MIGRATIONS = [migration0, migration1, migration2]

export interface DemoAccount {
  label: string
  role: string
  email: string
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { label: 'Admin', role: 'Administrator', email: 'admin@example.com' },
  { label: 'Diego', role: 'Facility Technician', email: 'diego.ramos@coldchain.local' },
  { label: 'Maya', role: 'Compliance Inspector', email: 'maya.chen@coldchain.local' },
  { label: 'Priya', role: 'Response Coordinator', email: 'priya.patel@coldchain.local' },
]

const cookieJar = new Map<string, string>()

function loadCookies() {
  try {
    const raw = localStorage.getItem(COOKIE_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, string>
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') cookieJar.set(k, v)
    }
  } catch {}
}

function saveCookies() {
  try {
    localStorage.setItem(COOKIE_STORAGE_KEY, JSON.stringify(Object.fromEntries(cookieJar.entries())))
  } catch {}
}

function clearCookies() {
  cookieJar.clear()
  try {
    localStorage.removeItem(COOKIE_STORAGE_KEY)
  } catch {}
}

function cookieHeader(): string {
  return [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
}

function extractSetCookies(headers: Headers): string[] {
  const withGetSet = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof withGetSet.getSetCookie === 'function') {
    const list = withGetSet.getSetCookie()
    if (list.length > 0) return list
  }
  const single = headers.get('set-cookie')
  return single ? [single] : []
}

function applySetCookiesList(list: string[]) {
  let changed = false
  for (const raw of list) {
    const parts = raw.split(';').map((part) => part.trim())
    const pair = parts[0]
    if (!pair) continue
    const eq = pair.indexOf('=')
    if (eq <= 0) continue
    const name = pair.slice(0, eq).trim()
    const value = pair.slice(eq + 1).trim()
    const expired = parts.some((part) => /^max-age=0$/i.test(part) || /^expires=Thu, 01 Jan 1970/i.test(part))
    if (!value || expired) {
      cookieJar.delete(name)
    } else {
      cookieJar.set(name, value)
    }
    changed = true
  }
  if (changed) saveCookies()
}

let fetchInstalled = false
let activeSetCookieCapture: string[] | null = null

function installSetCookieCapture() {
  const origAppend = Headers.prototype.append
  const origSet = Headers.prototype.set
  Headers.prototype.append = function (name: string, value: string) {
    if (activeSetCookieCapture && name.toLowerCase() === 'set-cookie') {
      activeSetCookieCapture.push(String(value))
    }
    return origAppend.call(this, name, value)
  }
  Headers.prototype.set = function (name: string, value: string) {
    if (activeSetCookieCapture && name.toLowerCase() === 'set-cookie') {
      activeSetCookieCapture.push(String(value))
    }
    return origSet.call(this, name, value)
  }
}

function installFetchBridge() {
  if (fetchInstalled) return
  fetchInstalled = true
  installSetCookieCapture()
  loadCookies()
  const nativeFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.startsWith(DEMO_API_ORIGIN)) {
      return nativeFetch(input, init)
    }
    const incoming = input instanceof Request ? input : new Request(url, init)
    const headers = new Headers(incoming.headers)
    if (init?.headers) {
      new Headers(init.headers).forEach((v, k) => headers.set(k, v))
    }
    const cookie = cookieHeader()
    if (cookie) headers.set('cookie', cookie)
    if (!headers.has('origin')) headers.set('origin', globalThis.location.origin)

    const method = (init?.method ?? incoming.method).toUpperCase()
    const body = method === 'GET' || method === 'HEAD'
      ? undefined
      : init?.body !== undefined
        ? init.body
        : await incoming.clone().arrayBuffer()

    const forwarded = new Request(incoming.url, { method, headers, body })
    Object.defineProperty(forwarded, 'headers', { value: headers, configurable: true })
    const captured: string[] = []
    const prevCapture = activeSetCookieCapture
    activeSetCookieCapture = captured
    let response: Response
    try {
      response = await app.fetch(forwarded)
    } finally {
      activeSetCookieCapture = prevCapture
    }
    applySetCookiesList([...extractSetCookies(response.headers), ...captured])
    return response
  }
}

async function applyMigrationsAndSeed() {
  const client = getPgliteClient()
  for (const migrationSql of MIGRATIONS) {
    await client.exec(migrationSql)
  }
  await seedDatabase(false)
  await client.exec(`
    create table if not exists _carta_demo_meta (
      key text primary key,
      value text not null
    );
    insert into _carta_demo_meta (key, value)
    values ('seed_version', '${DEMO_SEED_VERSION}')
    on conflict (key) do update set value = excluded.value;
  `)
}

async function ensureSeeded() {
  const client = getPgliteClient()
  await client.waitReady
  const metaCheck = await client.query<{ exists: boolean }>(
    `select exists (select 1 from pg_tables where schemaname = 'public' and tablename = '_carta_demo_meta') as exists`,
  )
  if (metaCheck.rows[0]?.exists) {
    const version = await client.query<{ value: string }>(
      `select value from _carta_demo_meta where key = 'seed_version' limit 1`,
    )
    if (version.rows[0]?.value === DEMO_SEED_VERSION) return
  }
  await applyMigrationsAndSeed()
}

export async function demoSignIn(email: string) {
  clearCookies()
  const response = await globalThis.fetch(`${DEMO_API_ORIGIN}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  })
  if (!response.ok) {
    throw new Error(`Demo sign-in failed for ${email} (HTTP ${response.status}).`)
  }
}

export async function demoReset() {
  const client = getPgliteClient()
  await client.waitReady
  clearCookies()
  await client.exec(`
    do $$
    declare
      table_name text;
      enum_name text;
    begin
      for table_name in (select tablename from pg_tables where schemaname = 'public') loop
        execute format('drop table if exists public.%I cascade', table_name);
      end loop;
      for enum_name in (select typname from pg_type where typnamespace = 'public'::regnamespace and typtype = 'e') loop
        execute format('drop type if exists public.%I cascade', enum_name);
      end loop;
    end $$;
    drop schema if exists drizzle cascade;
  `)
  await applyMigrationsAndSeed()
  await demoSignIn('admin@example.com')
  await closeDb()
}

export async function bootDemo() {
  installFetchBridge()
  await ensureSeeded()
  if (cookieJar.size === 0 && !globalThis.location.pathname.startsWith('/auth/login') && !globalThis.location.pathname.startsWith('/report-alarm')) {
    await demoSignIn('admin@example.com')
  }
}
