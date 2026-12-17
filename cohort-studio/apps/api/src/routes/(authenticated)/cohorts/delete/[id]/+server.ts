import { deleteRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { enrollments } from '../../../enrollments/schema'
import { cohorts } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-cohorts'),
  run: async ({ state }) => {
    const where = and(eq(cohorts.id, state.id), ...(state.where as SQL[]))
    await getDb().transaction(async (tx) => {
      const [existing] = await tx.select({ id: cohorts.id }).from(cohorts).where(where).limit(1).for('update')
      if (!existing) throw notFound('Cohort not found.')

      const [{ total }] = await tx.select({ total: count() }).from(enrollments).where(eq(enrollments.cohortId, existing.id))
      if (total > 0) {
        throw new HttpError(409, 'COHORT_HAS_ENROLLMENTS', {
          message: 'Remove enrollments linked to this cohort before deleting it.',
        })
      }

      await tx.delete(cohorts).where(where)
    })
  },
})
