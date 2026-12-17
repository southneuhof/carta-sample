import { create, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { cohorts } from '../../cohorts/schema'
import { courses } from '../../courses/schema'
import { users } from '../../users/schema'
import { cohortSessions, sessionItemSchema } from '../schema'

export const POST = create({
  ...requirePermission('write-sessions'),
  response: z.object({ data: sessionItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      cohortId: string
      sessionDate: string
      startTime: string
      endTime: string
      topic: string
      room: string
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [cohortRow] = await tx
        .select({
          id: cohorts.id,
          code: cohorts.code,
          courseId: courses.id,
          courseTitle: courses.title,
          instructorName: users.name,
        })
        .from(cohorts)
        .innerJoin(courses, eq(courses.id, cohorts.courseId))
        .innerJoin(users, eq(users.id, cohorts.instructorUserId))
        .where(eq(cohorts.id, input.cohortId))
        .limit(1)
      if (!cohortRow) throw notFound('Cohort not found.')

      const [created] = await tx
        .insert(cohortSessions)
        .values({
          cohortId: input.cohortId,
          sessionDate: input.sessionDate,
          startTime: input.startTime,
          endTime: input.endTime,
          topic: input.topic,
          room: input.room,
          status: 'scheduled',
          ...values,
        })
        .returning()

      return {
        ...created,
        cohortCode: cohortRow.code,
        courseId: cohortRow.courseId,
        courseTitle: cohortRow.courseTitle,
        instructorName: cohortRow.instructorName,
      }
    })
  },
})
