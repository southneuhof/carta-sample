import { detail, notFound } from '@southneuhof/sprindle'
import { and, count, eq, inArray } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { cohorts } from '../../../cohorts/schema'
import { courseItemSchema, courses, syllabusModules } from '../../schema'

export const GET = detail({
  ...requirePermission('read-courses'),
  response: z.object({ data: courseItemSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db.select().from(courses).where(eq(courses.id, state.id)).limit(1)
    if (!row) throw notFound('Course not found.')

    const [[moduleCountRow], [activeCohortCountRow]] = await Promise.all([
      db.select({ total: count() }).from(syllabusModules).where(eq(syllabusModules.courseId, row.id)),
      db
        .select({ total: count() })
        .from(cohorts)
        .where(and(eq(cohorts.courseId, row.id), inArray(cohorts.status, ['planned', 'open', 'in_progress']))),
    ])

    return {
      ...row,
      moduleCount: moduleCountRow.total,
      activeCohortCount: activeCohortCountRow.total,
    }
  },
})
