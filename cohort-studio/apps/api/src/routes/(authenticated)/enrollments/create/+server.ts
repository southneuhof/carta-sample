import { create, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { cohorts } from '../../cohorts/schema'
import { generateUniqueEnrollmentCode, loadEnrichedEnrollment } from '../helpers'
import { enrollmentItemSchema, enrollments, type ExperienceLevel } from '../schema'

export const POST = create({
  ...requirePermission('review-enrollments'),
  response: z.object({ data: enrollmentItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      cohortId: string
      studentName: string
      studentEmail: string
      studentPhone?: string | null
      experienceLevel: ExperienceLevel
      scholarshipNote?: string | null
      reviewNotes?: string | null
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [cohortRow] = await tx
        .select({ id: cohorts.id })
        .from(cohorts)
        .where(eq(cohorts.id, input.cohortId))
        .limit(1)
      if (!cohortRow) throw notFound('Cohort not found.')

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
          reviewNotes: input.reviewNotes?.trim() || null,
          status: 'pending',
          attendancePercent: 0,
          ...values,
        })
        .returning({ id: enrollments.id })

      const enriched = await loadEnrichedEnrollment(tx, created.id)
      if (!enriched) throw notFound('Enrollment not found.')
      return enriched
    })
  },
})
