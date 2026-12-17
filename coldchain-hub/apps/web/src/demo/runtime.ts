import { DEMO_API_ORIGIN } from './env-polyfill'
import migration0 from '../../../api/drizzle/20260904184526_pale_warhawk/migration.sql?raw'
import migration1 from '../../../api/drizzle/20260916184805_normalize-user-status-codes/migration.sql?raw'
import migration2 from '../../../api/drizzle/20261216221805_coldchain_hub/migration.sql?raw'
import { app } from '../../../api/src/app'
import { seedDatabase } from '../../../api/scripts/seed'
import { clearDemoPersonaEmail, setDemoPersonaEmail } from './shims/auth'
import { closeDb, getPgliteClient } from './shims/db'

const DEMO_SEED_VERSION = 'v2'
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

let fetchInstalled = false

function installFetchBridge() {
  if (fetchInstalled) return
  fetchInstalled = true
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
    const method = (init?.method ?? incoming.method).toUpperCase()
    const body = method === 'GET' || method === 'HEAD'
      ? undefined
      : init?.body !== undefined
        ? init.body
        : await incoming.clone().arrayBuffer()

    const forwarded = new Request(incoming.url, { method, headers, body })
    return app.fetch(forwarded)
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
}

export async function demoSwitchPersona(email: string) {
  setDemoPersonaEmail(email)
  await closeDb()
}

export async function demoReset() {
  const client = getPgliteClient()
  await client.waitReady
  clearDemoPersonaEmail()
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
  await closeDb()
}

export async function bootDemo() {
  installFetchBridge()
  await ensureSeeded()
}
