import { deleteRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { cohorts } from '../../../cohorts/schema'
import { courses } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-courses'),
  run: async ({ state }) => {
    const where = and(eq(courses.id, state.id), ...(state.where as SQL[]))
    await getDb().transaction(async (tx) => {
      const [existing] = await tx.select({ id: courses.id }).from(courses).where(where).limit(1).for('update')
      if (!existing) throw notFound('Course not found.')

      const [{ total }] = await tx.select({ total: count() }).from(cohorts).where(eq(cohorts.courseId, existing.id))
      if (total > 0) {
        throw new HttpError(409, 'COURSE_HAS_COHORTS', {
          message: 'Remove or reassign cohorts linked to this course before deleting it.',
        })
      }

      await tx.delete(courses).where(where)
    })
  },
})
