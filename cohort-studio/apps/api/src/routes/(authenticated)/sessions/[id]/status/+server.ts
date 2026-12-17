import { defineRoute, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { cohorts } from '../../../cohorts/schema'
import { courses } from '../../../courses/schema'
import { users } from '../../../users/schema'
import { cohortSessions, sessionItemSchema, sessionStatusChangeSchema } from '../../schema'

const paramsSchema = z.object({
  id: z.string().trim().min(1),
})

export const POST = defineRoute({
  ...requirePermission('write-sessions'),
  params: paramsSchema,
  input: sessionStatusChangeSchema,
  response: z.object({ data: sessionItemSchema }),
  action: async ({ params, input, c, identity }) => {
    const { userId } = await requireOrgIdentity({ c, identity })
    const now = new Date().toISOString()

    const updated = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(cohortSessions)
        .where(eq(cohortSessions.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Session not found.')

      const [row] = await tx
        .update(cohortSessions)
        .set({
          status: input.status,
          updatedByUserId: userId,
          updatedAt: now,
        })
        .where(eq(cohortSessions.id, params.id))
        .returning()

      const [cohortRow] = await tx
        .select({
          code: cohorts.code,
          courseId: courses.id,
          courseTitle: courses.title,
          instructorName: users.name,
        })
        .from(cohorts)
        .innerJoin(courses, eq(courses.id, cohorts.courseId))
        .innerJoin(users, eq(users.id, cohorts.instructorUserId))
        .where(eq(cohorts.id, row.cohortId))
        .limit(1)
      if (!cohortRow) throw notFound('Cohort not found.')

      return {
        ...row,
        cohortCode: cohortRow.code,
        courseId: cohortRow.courseId,
        courseTitle: cohortRow.courseTitle,
        instructorName: cohortRow.instructorName,
      }
    })

    return { data: updated }
  },
})
