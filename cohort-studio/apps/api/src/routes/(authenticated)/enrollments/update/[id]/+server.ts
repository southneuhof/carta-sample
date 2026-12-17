import { notFound, update } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { loadEnrichedEnrollment } from '../../helpers'
import { enrollmentItemSchema, enrollments, type ExperienceLevel } from '../../schema'

export const PATCH = update({
  ...requirePermission('review-enrollments'),
  response: z.object({ data: enrollmentItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      studentName?: string
      studentEmail?: string
      studentPhone?: string | null
      experienceLevel?: ExperienceLevel
      scholarshipNote?: string | null
      attendancePercent?: number
      reviewNotes?: string | null
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: enrollments.id })
        .from(enrollments)
        .where(eq(enrollments.id, state.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Enrollment not found.')

      await tx
        .update(enrollments)
        .set({
          ...(input.studentName !== undefined ? { studentName: input.studentName } : {}),
          ...(input.studentEmail !== undefined ? { studentEmail: input.studentEmail } : {}),
          ...(input.studentPhone !== undefined ? { studentPhone: input.studentPhone?.trim() || null } : {}),
          ...(input.experienceLevel !== undefined ? { experienceLevel: input.experienceLevel } : {}),
          ...(input.scholarshipNote !== undefined ? { scholarshipNote: input.scholarshipNote?.trim() || null } : {}),
          ...(input.attendancePercent !== undefined ? { attendancePercent: input.attendancePercent } : {}),
          ...(input.reviewNotes !== undefined ? { reviewNotes: input.reviewNotes?.trim() || null } : {}),
          ...values,
        })
        .where(eq(enrollments.id, state.id))

      const enriched = await loadEnrichedEnrollment(tx, state.id)
      if (!enriched) throw notFound('Enrollment not found.')
      return enriched
    })
  },
})
