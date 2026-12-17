import { detail, notFound } from '@southneuhof/sprindle'
import { and, count, eq, inArray } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { courses } from '../../../courses/schema'
import { enrollments } from '../../../enrollments/schema'
import { users } from '../../../users/schema'
import { cohortItemSchema, cohorts } from '../../schema'

export const GET = detail({
  ...requirePermission('read-cohorts'),
  response: z.object({ data: cohortItemSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
      .select({
        id: cohorts.id,
        code: cohorts.code,
        courseId: cohorts.courseId,
        instructorUserId: cohorts.instructorUserId,
        startDate: cohorts.startDate,
        endDate: cohorts.endDate,
        scheduleSummary: cohorts.scheduleSummary,
        capacity: cohorts.capacity,
        registrationOpen: cohorts.registrationOpen,
        status: cohorts.status,
        createdByUserId: cohorts.createdByUserId,
        updatedByUserId: cohorts.updatedByUserId,
        createdAt: cohorts.createdAt,
        updatedAt: cohorts.updatedAt,
        courseCode: courses.code,
        courseTitle: courses.title,
        instructorName: users.name,
      })
      .from(cohorts)
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .innerJoin(users, eq(users.id, cohorts.instructorUserId))
      .where(eq(cohorts.id, state.id))
      .limit(1)

    if (!row) throw notFound('Cohort not found.')

    const grouped = await db
      .select({ status: enrollments.status, total: count() })
      .from(enrollments)
      .where(and(eq(enrollments.cohortId, row.id), inArray(enrollments.status, ['confirmed', 'pending', 'waitlisted'])))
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
      ...row,
      confirmedCount,
      pendingCount,
      waitlistedCount,
      seatsRemaining: Math.max(0, row.capacity - confirmedCount),
    }
  },
})
