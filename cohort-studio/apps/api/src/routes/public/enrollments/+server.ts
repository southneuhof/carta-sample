import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../db'
import { cohorts } from '../../(authenticated)/cohorts/schema'
import { courses } from '../../(authenticated)/courses/schema'
import { generateUniqueEnrollmentCode } from '../../(authenticated)/enrollments/helpers'
import {
  enrollments,
  publicEnrollmentCreateSchema,
  publicEnrollmentReceiptSchema,
} from '../../(authenticated)/enrollments/schema'

export const POST = defineRoute({
  authorize: [],
  input: publicEnrollmentCreateSchema,
  response: {
    status: 201,
    schema: z.object({ data: publicEnrollmentReceiptSchema }),
  },
  action: async ({ input }) => {
    const now = new Date().toISOString()

    const receipt = await getDb().transaction(async (tx) => {
      const [cohortRow] = await tx
        .select({
          id: cohorts.id,
          code: cohorts.code,
          status: cohorts.status,
          registrationOpen: cohorts.registrationOpen,
          courseTitle: courses.title,
        })
        .from(cohorts)
        .innerJoin(courses, eq(courses.id, cohorts.courseId))
        .where(eq(cohorts.id, input.cohortId))
        .limit(1)

      if (!cohortRow) throw notFound('Cohort not found.')
      if (!cohortRow.registrationOpen || cohortRow.status !== 'open') {
        throw new HttpError(409, 'COHORT_REGISTRATION_CLOSED', {
          message: 'Registration is not open for this cohort.',
        })
      }

      const referenceCode = await generateUniqueEnrollmentCode(tx)
      const [created] = await tx
        .insert(enrollments)
        .values({
          referenceCode,
          cohortId: input.cohortId,
          studentName: input.studentName,
          studentEmail: input.studentEmail,
          studentPhone: input.studentPhone?.trim() || null,
          experienceLevel: input.experienceLevel,
          scholarshipNote: input.scholarshipNote?.trim() || null,
          status: 'pending',
          attendancePercent: 0,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      return {
        referenceCode: created.referenceCode,
        status: 'pending' as const,
        cohortCode: cohortRow.code,
        courseTitle: cohortRow.courseTitle,
        createdAt: created.createdAt,
      }
    })

    return { data: receipt }
  },
})
