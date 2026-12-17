import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { cohorts } from '../../cohorts/schema'
import { courses } from '../../courses/schema'
import { users } from '../../users/schema'
import {
  enrollmentItemSchema,
  enrollments,
  enrollmentStatusSchema,
  experienceLevelSchema,
} from '../schema'

const sortColumns = {
  referenceCode: enrollments.referenceCode,
  studentName: enrollments.studentName,
  status: enrollments.status,
  experienceLevel: enrollments.experienceLevel,
  attendancePercent: enrollments.attendancePercent,
  createdAt: enrollments.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-enrollments'),
  query: listQuery({
    status: enrollmentStatusSchema.optional(),
    cohortId: z.string().trim().min(1).optional(),
    experienceLevel: experienceLevelSchema.optional(),
    sort: z.enum(['referenceCode', 'studentName', 'status', 'experienceLevel', 'attendancePercent', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(enrollmentItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(enrollments.status, state.query.status))
    if (state.query.cohortId) conditions.push(eq(enrollments.cohortId, state.query.cohortId))
    if (state.query.experienceLevel) conditions.push(eq(enrollments.experienceLevel, state.query.experienceLevel))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(enrollments.referenceCode, pattern),
          ilike(enrollments.studentName, pattern),
          ilike(enrollments.studentEmail, pattern),
          ilike(cohorts.code, pattern),
          ilike(courses.title, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'createdAt']
    const orderBy = state.query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(enrollments)
      .innerJoin(cohorts, eq(cohorts.id, enrollments.cohortId))
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .where(where)

    const rows = await db
      .select({
        id: enrollments.id,
        referenceCode: enrollments.referenceCode,
        cohortId: enrollments.cohortId,
        studentName: enrollments.studentName,
        studentEmail: enrollments.studentEmail,
        studentPhone: enrollments.studentPhone,
        experienceLevel: enrollments.experienceLevel,
        scholarshipNote: enrollments.scholarshipNote,
        status: enrollments.status,
        attendancePercent: enrollments.attendancePercent,
        reviewNotes: enrollments.reviewNotes,
        reviewedByUserId: enrollments.reviewedByUserId,
        reviewedAt: enrollments.reviewedAt,
        createdByUserId: enrollments.createdByUserId,
        updatedByUserId: enrollments.updatedByUserId,
        createdAt: enrollments.createdAt,
        updatedAt: enrollments.updatedAt,
        cohortCode: cohorts.code,
        cohortCapacity: cohorts.capacity,
        courseId: courses.id,
        courseCode: courses.code,
        courseTitle: courses.title,
        reviewedByName: users.name,
      })
      .from(enrollments)
      .innerJoin(cohorts, eq(cohorts.id, enrollments.cohortId))
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .leftJoin(users, eq(users.id, enrollments.reviewedByUserId))
      .where(where)
      .orderBy(orderBy, asc(enrollments.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    const cohortIds = [...new Set(rows.map((row) => row.cohortId))]
    const confirmedByCohort = new Map<string, number>()

    if (cohortIds.length > 0) {
      const counts = await db
        .select({ cohortId: enrollments.cohortId, total: count() })
        .from(enrollments)
        .where(and(inArray(enrollments.cohortId, cohortIds), eq(enrollments.status, 'confirmed')))
        .groupBy(enrollments.cohortId)
      for (const entry of counts) confirmedByCohort.set(entry.cohortId, entry.total)
    }

    return {
      data: rows.map((row) => {
        const confirmed = confirmedByCohort.get(row.cohortId) ?? 0
        return {
          ...row,
          cohortConfirmedCount: confirmed,
          cohortSeatsRemaining: Math.max(0, row.cohortCapacity - confirmed),
        }
      }),
      total,
    }
  },
})
