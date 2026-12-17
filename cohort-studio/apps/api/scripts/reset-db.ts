import { pathToFileURL } from 'node:url'
import { sql } from 'drizzle-orm'
import { closeDb, getDb } from '../src/db'
import { assertConnectedE2eTarget } from './e2e-target'

export async function resetDatabase(e2e = false) {
  try {
    if (e2e) await assertConnectedE2eTarget()
    await getDb().execute(sql.raw(`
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
    `))
    await getDb().execute(sql.raw('drop schema if exists drizzle cascade'))
  } finally {
    await closeDb()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await resetDatabase(process.argv.includes('--e2e'))
}
