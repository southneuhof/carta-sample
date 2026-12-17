import { detail, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { cohorts } from '../../../cohorts/schema'
import { courses } from '../../../courses/schema'
import { users } from '../../../users/schema'
import { cohortSessions, sessionItemSchema } from '../../schema'

export const GET = detail({
  ...requirePermission('read-sessions'),
  response: z.object({ data: sessionItemSchema }),
  run: async ({ state }) => {
    const [row] = await getDb()
      .select({
        id: cohortSessions.id,
        cohortId: cohortSessions.cohortId,
        sessionDate: cohortSessions.sessionDate,
        startTime: cohortSessions.startTime,
        endTime: cohortSessions.endTime,
        topic: cohortSessions.topic,
        room: cohortSessions.room,
        status: cohortSessions.status,
        createdByUserId: cohortSessions.createdByUserId,
        updatedByUserId: cohortSessions.updatedByUserId,
        createdAt: cohortSessions.createdAt,
        updatedAt: cohortSessions.updatedAt,
        cohortCode: cohorts.code,
        courseId: courses.id,
        courseTitle: courses.title,
        instructorName: users.name,
      })
      .from(cohortSessions)
      .innerJoin(cohorts, eq(cohorts.id, cohortSessions.cohortId))
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .innerJoin(users, eq(users.id, cohorts.instructorUserId))
      .where(eq(cohortSessions.id, state.id))
      .limit(1)

    if (!row) throw notFound('Session not found.')
    return row
  },
})
