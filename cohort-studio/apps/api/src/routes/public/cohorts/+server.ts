import { defineRoute } from '@southneuhof/sprindle'
import { and, asc, count, eq, inArray } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../db'
import { cohorts, publicCohortItemSchema } from '../../(authenticated)/cohorts/schema'
import { courses } from '../../(authenticated)/courses/schema'
import { enrollments } from '../../(authenticated)/enrollments/schema'
import { users } from '../../(authenticated)/users/schema'

export const GET = defineRoute({
  authorize: [],
  response: z.object({
    data: z.array(publicCohortItemSchema),
  }),
  action: async () => {
    const db = getDb()
    const rows = await db
      .select({
        id: cohorts.id,
        code: cohorts.code,
        courseId: cohorts.courseId,
        courseCode: courses.code,
        courseTitle: courses.title,
        courseCategory: courses.category,
        courseLevel: courses.level,
        durationWeeks: courses.durationWeeks,
        tuitionCents: courses.tuitionCents,
        startDate: cohorts.startDate,
        endDate: cohorts.endDate,
        scheduleSummary: cohorts.scheduleSummary,
        capacity: cohorts.capacity,
        instructorName: users.name,
      })
      .from(cohorts)
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .innerJoin(users, eq(users.id, cohorts.instructorUserId))
      .where(and(eq(cohorts.registrationOpen, true), eq(cohorts.status, 'open'), eq(courses.published, true)))
      .orderBy(asc(cohorts.startDate), asc(cohorts.code))

    const cohortIds = rows.map((row) => row.id)
    const confirmedByCohort = new Map<string, number>()

    if (cohortIds.length > 0) {
      const grouped = await db
        .select({ cohortId: enrollments.cohortId, total: count() })
        .from(enrollments)
        .where(and(inArray(enrollments.cohortId, cohortIds), eq(enrollments.status, 'confirmed')))
        .groupBy(enrollments.cohortId)
      for (const entry of grouped) confirmedByCohort.set(entry.cohortId, entry.total)
    }

    return {
      data: rows.map((row) => {
        const confirmedCount = confirmedByCohort.get(row.id) ?? 0
        return {
          ...row,
          confirmedCount,
          seatsRemaining: Math.max(0, row.capacity - confirmedCount),
        }
      }),
    }
  },
})
