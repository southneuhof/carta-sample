import { randomInt } from 'node:crypto'
import { and, count, eq } from 'drizzle-orm'
import type { DbOrTx } from '../../../db'
import { cohorts } from '../cohorts/schema'
import { courses } from '../courses/schema'
import { users } from '../users/schema'
import { enrollments } from './schema'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function randomReferenceCode(): string {
  let suffix = ''
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]
  }
  return `ENR-${suffix}`
}

export async function generateUniqueEnrollmentCode(db: DbOrTx): Promise<string> {
  let code = randomReferenceCode()
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const [existing] = await db
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(eq(enrollments.referenceCode, code))
      .limit(1)
    if (!existing) return code
    code = randomReferenceCode()
  }
  return code
}

export async function loadEnrichedEnrollment(db: DbOrTx, id: string) {
  const [row] = await db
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
    .where(eq(enrollments.id, id))
    .limit(1)

  if (!row) return null

  const [{ total: confirmedCount }] = await db
    .select({ total: count() })
    .from(enrollments)
    .where(and(eq(enrollments.cohortId, row.cohortId), eq(enrollments.status, 'confirmed')))

  return {
    ...row,
    cohortConfirmedCount: confirmedCount,
    cohortSeatsRemaining: Math.max(0, row.cohortCapacity - confirmedCount),
  }
}
