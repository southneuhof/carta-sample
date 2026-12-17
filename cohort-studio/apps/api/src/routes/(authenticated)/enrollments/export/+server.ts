import { defineRoute } from '@southneuhof/sprindle'
import { and, asc, desc, eq, ilike, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { cohorts } from '../../cohorts/schema'
import { courses } from '../../courses/schema'
import { users } from '../../users/schema'
import { enrollments, enrollmentStatusSchema, experienceLevelSchema } from '../schema'

const sortColumns = {
  referenceCode: enrollments.referenceCode,
  studentName: enrollments.studentName,
  status: enrollments.status,
  experienceLevel: enrollments.experienceLevel,
  attendancePercent: enrollments.attendancePercent,
  createdAt: enrollments.createdAt,
} as const

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`
  return safe
}

export const GET = defineRoute({
  ...requirePermission('export-enrollments'),
  query: z.object({
    search: z.string().optional(),
    status: enrollmentStatusSchema.optional(),
    cohortId: z.string().trim().min(1).optional(),
    experienceLevel: experienceLevelSchema.optional(),
    sort: z.enum(['referenceCode', 'studentName', 'status', 'experienceLevel', 'attendancePercent', 'createdAt']).optional(),
    order: z.enum(['asc', 'desc']).optional(),
  }),
  response: {
    status: 200,
    contentType: 'text/csv; charset=utf-8',
    schema: z.string(),
  },
  action: async ({ query, c }) => {
    const db = getDb()
    const conditions: SQL[] = []

    if (query.status) conditions.push(eq(enrollments.status, query.status))
    if (query.cohortId) conditions.push(eq(enrollments.cohortId, query.cohortId))
    if (query.experienceLevel) conditions.push(eq(enrollments.experienceLevel, query.experienceLevel))

    const search = query.search?.trim()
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
    const sortCol = sortColumns[query.sort ?? 'createdAt']
    const orderBy = query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const rows = await db
      .select({
        referenceCode: enrollments.referenceCode,
        studentName: enrollments.studentName,
        studentEmail: enrollments.studentEmail,
        studentPhone: enrollments.studentPhone,
        cohortCode: cohorts.code,
        courseTitle: courses.title,
        experienceLevel: enrollments.experienceLevel,
        status: enrollments.status,
        attendancePercent: enrollments.attendancePercent,
        scholarshipNote: enrollments.scholarshipNote,
        reviewNotes: enrollments.reviewNotes,
        reviewedByName: users.name,
        reviewedAt: enrollments.reviewedAt,
        createdAt: enrollments.createdAt,
      })
      .from(enrollments)
      .innerJoin(cohorts, eq(cohorts.id, enrollments.cohortId))
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .leftJoin(users, eq(users.id, enrollments.reviewedByUserId))
      .where(where)
      .orderBy(orderBy, asc(enrollments.id))

    const header = [
      'Reference Code',
      'Student Name',
      'Student Email',
      'Student Phone',
      'Cohort',
      'Course',
      'Experience Level',
      'Status',
      'Attendance (%)',
      'Scholarship Note',
      'Review Notes',
      'Reviewed By',
      'Reviewed At',
      'Applied At',
    ].join(',')

    const lines = rows.map((row) =>
      [
        csvCell(row.referenceCode),
        csvCell(row.studentName),
        csvCell(row.studentEmail),
        csvCell(row.studentPhone ?? ''),
        csvCell(row.cohortCode),
        csvCell(row.courseTitle),
        csvCell(row.experienceLevel),
        csvCell(row.status),
        csvCell(row.attendancePercent),
        csvCell(row.scholarshipNote ?? ''),
        csvCell(row.reviewNotes ?? ''),
        csvCell(row.reviewedByName ?? ''),
        csvCell(row.reviewedAt ?? ''),
        csvCell(row.createdAt),
      ].join(','),
    )

    const body = [header, ...lines].join('\r\n')
    c.header('Content-Type', 'text/csv; charset=utf-8')
    c.header('Content-Disposition', 'attachment; filename="enrollments.csv"')
    return c.body(body)
  },
})
