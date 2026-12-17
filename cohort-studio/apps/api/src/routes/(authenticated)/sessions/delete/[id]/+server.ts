import { deleteRoute, notFound } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { cohortSessions } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-sessions'),
  run: async ({ state }) => {
    const where = and(eq(cohortSessions.id, state.id), ...(state.where as SQL[]))
    const deleted = await getDb().delete(cohortSessions).where(where).returning({ id: cohortSessions.id })
    if (!deleted[0]) throw notFound('Session not found.')
  },
})
