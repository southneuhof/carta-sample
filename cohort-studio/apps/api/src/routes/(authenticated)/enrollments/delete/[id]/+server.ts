import { deleteRoute, notFound } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { enrollments } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('review-enrollments'),
  run: async ({ state }) => {
    const where = and(eq(enrollments.id, state.id), ...(state.where as SQL[]))
    const deleted = await getDb().delete(enrollments).where(where).returning({ id: enrollments.id })
    if (!deleted[0]) throw notFound('Enrollment not found.')
  },
})
