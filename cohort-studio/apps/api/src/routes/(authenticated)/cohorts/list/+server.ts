import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { courses } from '../../courses/schema'
import { enrollments } from '../../enrollments/schema'
import { users } from '../../users/schema'
import { cohortItemSchema, cohorts, cohortStatusSchema } from '../schema'

const sortColumns = {
  code: cohorts.code,
  startDate: cohorts.startDate,
  endDate: cohorts.endDate,
  capacity: cohorts.capacity,
  status: cohorts.status,
  createdAt: cohorts.createdAt,
} as const

const registrationOpenQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional()

export const GET = list({
  ...requirePermission('read-cohorts'),
  query: listQuery({
    status: cohortStatusSchema.optional(),
    courseId: z.string().trim().min(1).optional(),
    registrationOpen: registrationOpenQuerySchema,
    sort: z.enum(['code', 'startDate', 'endDate', 'capacity', 'status', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(cohortItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(cohorts.status, state.query.status))
    if (state.query.courseId) conditions.push(eq(cohorts.courseId, state.query.courseId))
    if (state.query.registrationOpen !== undefined) conditions.push(eq(cohorts.registrationOpen, state.query.registrationOpen))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(cohorts.code, pattern),
          ilike(cohorts.scheduleSummary, pattern),
          ilike(courses.code, pattern),
          ilike(courses.title, pattern),
          ilike(users.name, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'startDate']
    const orderBy = state.query.order === 'desc' ? desc(sortCol) : asc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(cohorts)
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .innerJoin(users, eq(users.id, cohorts.instructorUserId))
      .where(where)

    const rows = await db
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
      .where(where)
      .orderBy(orderBy, asc(cohorts.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    const cohortIds = rows.map((row) => row.id)
    const countsByCohort = new Map<string, { confirmed: number; pending: number; waitlisted: number }>()

    if (cohortIds.length > 0) {
      const grouped = await db
        .select({
          cohortId: enrollments.cohortId,
          status: enrollments.status,
          total: count(),
        })
        .from(enrollments)
        .where(and(inArray(enrollments.cohortId, cohortIds), inArray(enrollments.status, ['confirmed', 'pending', 'waitlisted'])))
        .groupBy(enrollments.cohortId, enrollments.status)

      for (const entry of grouped) {
        const bucket = countsByCohort.get(entry.cohortId) ?? { confirmed: 0, pending: 0, waitlisted: 0 }
        if (entry.status === 'confirmed') bucket.confirmed = entry.total
        else if (entry.status === 'pending') bucket.pending = entry.total
        else if (entry.status === 'waitlisted') bucket.waitlisted = entry.total
        countsByCohort.set(entry.cohortId, bucket)
      }
    }

    return {
      data: rows.map((row) => {
        const counts = countsByCohort.get(row.id) ?? { confirmed: 0, pending: 0, waitlisted: 0 }
        return {
          ...row,
          confirmedCount: counts.confirmed,
          pendingCount: counts.pending,
          waitlistedCount: counts.waitlisted,
          seatsRemaining: Math.max(0, row.capacity - counts.confirmed),
        }
      }),
      total,
    }
  },
})
