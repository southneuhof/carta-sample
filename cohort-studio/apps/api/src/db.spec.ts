import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { Client, Pool, type PoolClient } from 'pg'
import { expect, it, vi } from 'vitest'
import { closeDb, getDb } from './db'

async function withTempPglite(run: (dbDir: string) => Promise<void>) {
  const prevUrl = process.env.DATABASE_URL
  const prevNodeEnv = process.env.NODE_ENV
  const root = mkdtempSync(join(tmpdir(), 'carta-pglite-'))
  const dbDir = join(root, 'db')
  await closeDb()
  try {
    await run(dbDir)
  } finally {
    await closeDb()
    if (prevUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = prevUrl
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prevNodeEnv
    rmSync(root, { recursive: true, force: true })
  }
}

it('releases the client after a failed BEGIN and keeps the pool available', async () => {
  const db = getDb()
  const pool = db.$client
  if (!(pool instanceof Pool)) {
    await closeDb()
    return
  }
  const checkedOut = new Set<PoolClient>()
  pool.on('acquire', (client) => checkedOut.add(client))
  pool.on('release', (_error, client) => checkedOut.delete(client))
  const query = vi.spyOn(Client.prototype, 'query')

  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      query.mockRejectedValueOnce(new Error('Injected BEGIN failure'))
      await expect(db.transaction(async () => {
        throw new Error('The transaction body ran')
      })).rejects.toThrow(/begin/i)
      expect(checkedOut.size).toBe(0)
    }
    expect(pool.totalCount).toBe(0)
    expect((await db.execute(sql`select 1 as value`)).rows).toEqual([{ value: 1 }])
  } finally {
    query.mockRestore()
    for (const client of checkedOut) client.release()
    await closeDb()
  }
})

it('refuses embedded PGlite when NODE_ENV is production and allows it otherwise', async () => {
  await withTempPglite(async (dbDir) => {
    process.env.DATABASE_URL = `pglite://${dbDir}`
    process.env.NODE_ENV = 'production'
    expect(() => getDb()).toThrow(/PostgreSQL/i)

    process.env.NODE_ENV = 'test'
    expect((await getDb().execute(sql`select 1 as value`)).rows).toEqual([{ value: 1 }])
  })
})

it('persists committed PGlite writes across closeDb and rolls back failed transactions', async () => {
  await withTempPglite(async (dbDir) => {
    process.env.DATABASE_URL = `pglite://${dbDir}`
    process.env.NODE_ENV = 'test'

    const db = getDb()
    await db.execute(sql`create table pglite_persist_check (id text primary key)`)
    await db.execute(sql`insert into pglite_persist_check (id) values ('committed')`)

    await expect(db.transaction(async (tx) => {
      await tx.execute(sql`insert into pglite_persist_check (id) values ('rolled-back')`)
      throw new Error('Abort transaction')
    })).rejects.toThrow('Abort transaction')

    await closeDb()

    const reopened = getDb()
    const rows = (await reopened.execute(sql`select id from pglite_persist_check order by id`)).rows
    expect(rows).toEqual([{ id: 'committed' }])
  })
})

it('refuses a PGlite directory held by a live process and recovers from a stale lockfile', async () => {
  await withTempPglite(async (dbDir) => {
    process.env.DATABASE_URL = `pglite://${dbDir}`
    process.env.NODE_ENV = 'test'
    const lockPath = `${dbDir}.carta.lock`

    writeFileSync(lockPath, `${process.pid}\n`)
    expect(() => getDb()).toThrow(/in use/i)

    const exited = spawnSync(process.execPath, ['-e', ''])
    expect(exited.pid).toBeGreaterThan(0)
    writeFileSync(lockPath, `${exited.pid}\n`)

    expect((await getDb().execute(sql`select 1 as value`)).rows).toEqual([{ value: 1 }])
    expect(readFileSync(lockPath, 'utf8').trim()).toBe(String(process.pid))

    await closeDb()
    expect(existsSync(lockPath)).toBe(false)
  })
})
