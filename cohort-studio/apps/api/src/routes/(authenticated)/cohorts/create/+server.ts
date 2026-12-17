import { create, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { courses } from '../../courses/schema'
import { users } from '../../users/schema'
import { cohortItemSchema, cohorts, type CohortStatus } from '../schema'

export const POST = create({
  ...requirePermission('write-cohorts'),
  response: z.object({ data: cohortItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      code: string
      courseId: string
      instructorUserId: string
      startDate: string
      endDate: string
      scheduleSummary: string
      capacity: number
      registrationOpen: boolean
      status: CohortStatus
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [courseRow] = await tx
        .select({ id: courses.id, code: courses.code, title: courses.title })
        .from(courses)
        .where(eq(courses.id, input.courseId))
        .limit(1)
      if (!courseRow) throw notFound('Course not found.')

      const [instructor] = await tx
        .select({ id: users.id, name: users.name, statusCode: users.statusCode })
        .from(users)
        .where(eq(users.id, input.instructorUserId))
        .limit(1)
      if (!instructor) throw notFound('Instructor not found.')

      const [duplicate] = await tx
        .select({ id: cohorts.id })
        .from(cohorts)
        .where(eq(cohorts.code, input.code))
        .limit(1)
      if (duplicate) {
        throw new HttpError(409, 'COHORT_CODE_EXISTS', { message: `Cohort code "${input.code}" already exists.` })
      }

      const [created] = await tx
        .insert(cohorts)
        .values({
          code: input.code,
          courseId: input.courseId,
          instructorUserId: input.instructorUserId,
          startDate: input.startDate,
          endDate: input.endDate,
          scheduleSummary: input.scheduleSummary,
          capacity: input.capacity,
          registrationOpen: input.registrationOpen,
          status: input.status,
          ...values,
        })
        .returning()

      return {
        ...created,
        courseCode: courseRow.code,
        courseTitle: courseRow.title,
        instructorName: instructor.name,
        confirmedCount: 0,
        pendingCount: 0,
        waitlistedCount: 0,
        seatsRemaining: created.capacity,
      }
    })
  },
})
