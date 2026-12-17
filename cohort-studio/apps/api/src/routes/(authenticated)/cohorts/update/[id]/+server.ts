import { HttpError, notFound, update, validationError } from '@southneuhof/sprindle'
import { and, count, eq, inArray, ne } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { courses } from '../../../courses/schema'
import { enrollments } from '../../../enrollments/schema'
import { users } from '../../../users/schema'
import { cohortItemSchema, cohorts, type CohortStatus } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-cohorts'),
  response: z.object({ data: cohortItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      code?: string
      courseId?: string
      instructorUserId?: string
      startDate?: string
      endDate?: string
      scheduleSummary?: string
      capacity?: number
      registrationOpen?: boolean
      status?: CohortStatus
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(cohorts)
        .where(eq(cohorts.id, state.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Cohort not found.')

      const nextStartDate = input.startDate ?? existing.startDate
      const nextEndDate = input.endDate ?? existing.endDate
      if (nextEndDate < nextStartDate) {
        throw validationError('End date must be on or after start date.')
      }

      if (input.code !== undefined && input.code !== existing.code) {
        const [duplicate] = await tx
          .select({ id: cohorts.id })
          .from(cohorts)
          .where(and(eq(cohorts.code, input.code), ne(cohorts.id, state.id)))
          .limit(1)
        if (duplicate) {
          throw new HttpError(409, 'COHORT_CODE_EXISTS', { message: `Cohort code "${input.code}" already exists.` })
        }
      }

      const nextCourseId = input.courseId ?? existing.courseId
      const [courseRow] = await tx
        .select({ id: courses.id, code: courses.code, title: courses.title })
        .from(courses)
        .where(eq(courses.id, nextCourseId))
        .limit(1)
      if (!courseRow) throw notFound('Course not found.')

      const nextInstructorId = input.instructorUserId ?? existing.instructorUserId
      const [instructor] = await tx
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(eq(users.id, nextInstructorId))
        .limit(1)
      if (!instructor) throw notFound('Instructor not found.')

      const [updated] = await tx
        .update(cohorts)
        .set({
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.courseId !== undefined ? { courseId: input.courseId } : {}),
          ...(input.instructorUserId !== undefined ? { instructorUserId: input.instructorUserId } : {}),
          ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
          ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
          ...(input.scheduleSummary !== undefined ? { scheduleSummary: input.scheduleSummary } : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.registrationOpen !== undefined ? { registrationOpen: input.registrationOpen } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...values,
        })
        .where(eq(cohorts.id, state.id))
        .returning()

      const grouped = await tx
        .select({ status: enrollments.status, total: count() })
        .from(enrollments)
        .where(and(eq(enrollments.cohortId, updated.id), inArray(enrollments.status, ['confirmed', 'pending', 'waitlisted'])))
        .groupBy(enrollments.status)

      let confirmedCount = 0
      let pendingCount = 0
      let waitlistedCount = 0
      for (const entry of grouped) {
        if (entry.status === 'confirmed') confirmedCount = entry.total
        else if (entry.status === 'pending') pendingCount = entry.total
        else if (entry.status === 'waitlisted') waitlistedCount = entry.total
      }

      return {
        ...updated,
        courseCode: courseRow.code,
        courseTitle: courseRow.title,
        instructorName: instructor.name,
        confirmedCount,
        pendingCount,
        waitlistedCount,
        seatsRemaining: Math.max(0, updated.capacity - confirmedCount),
      }
    })
  },
})
