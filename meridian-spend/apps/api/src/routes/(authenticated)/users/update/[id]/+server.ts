import { update } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { invalidateIdentityCache, requirePermission } from '../../../../../identity'
import { sessions } from '../../../../auth/schema'
import { users } from '../../schema'
import type { Scope } from './$types'

export const PATCH = update<Scope>({
  ...requirePermission('update-users'),
  run: async ({ state }) => {
    const { id, input, values } = state
    const where = and(eq(users.id, id), ...state.where as SQL[])
    const updated = await getDb().transaction(async (tx) => {
      const [found] = await tx.select({ statusCode: users.statusCode }).from(users).where(where).limit(1).for('update')
      if (!found) return undefined
      const [saved] = await tx.update(users).set({ ...input, ...values }).where(where).returning()
      if (saved && found.statusCode === 'active' && saved.statusCode !== 'active') {
        await tx.delete(sessions).where(eq(sessions.userId, id))
      }
      return saved
    })
    invalidateIdentityCache(id)
    return updated
  },
})
