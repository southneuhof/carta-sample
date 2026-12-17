import { notFound, update, validationError } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { cohorts } from '../../../cohorts/schema'
import { courses } from '../../../courses/schema'
import { users } from '../../../users/schema'
import { cohortSessions, sessionItemSchema } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-sessions'),
  response: z.object({ data: sessionItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      cohortId?: string
      sessionDate?: string
      startTime?: string
      endTime?: string
      topic?: string
      room?: string
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(cohortSessions)
        .where(eq(cohortSessions.id, state.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Session not found.')

      const nextStartTime = input.startTime ?? existing.startTime
      const nextEndTime = input.endTime ?? existing.endTime
      if (nextEndTime <= nextStartTime) {
        throw validationError('End time must be after start time.')
      }

      const nextCohortId = input.cohortId ?? existing.cohortId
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
        .where(eq(cohorts.id, nextCohortId))
        .limit(1)
      if (!cohortRow) throw notFound('Cohort not found.')

      const [updated] = await tx
        .update(cohortSessions)
        .set({
          ...(input.cohortId !== undefined ? { cohortId: input.cohortId } : {}),
          ...(input.sessionDate !== undefined ? { sessionDate: input.sessionDate } : {}),
          ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
          ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
          ...(input.topic !== undefined ? { topic: input.topic } : {}),
          ...(input.room !== undefined ? { room: input.room } : {}),
          ...values,
        })
        .where(eq(cohortSessions.id, state.id))
        .returning()

      return {
        ...updated,
        cohortCode: cohortRow.code,
        courseId: cohortRow.courseId,
        courseTitle: cohortRow.courseTitle,
        instructorName: cohortRow.instructorName,
      }
    })
  },
})
