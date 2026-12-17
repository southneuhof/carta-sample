import { sql } from 'drizzle-orm'
import { Client, type PoolClient } from 'pg'
import { expect, it, vi } from 'vitest'
import { closeDb, getDb } from './db'

it('releases the client after a failed BEGIN and keeps the pool available', async () => {
  const db = getDb()
  const pool = db.$client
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
