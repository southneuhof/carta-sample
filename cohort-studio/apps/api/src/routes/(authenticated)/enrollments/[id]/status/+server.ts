import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { cohorts } from '../../../cohorts/schema'
import { loadEnrichedEnrollment } from '../../helpers'
import {
  enrollmentItemSchema,
  enrollments,
  enrollmentStatusActionSchema,
  type EnrollmentStatus,
} from '../../schema'

const paramsSchema = z.object({
  id: z.string().trim().min(1),
})

const actionToStatus: Record<'confirm' | 'waitlist' | 'complete' | 'withdraw', EnrollmentStatus> = {
  confirm: 'confirmed',
  waitlist: 'waitlisted',
  complete: 'completed',
  withdraw: 'withdrawn',
}

export const POST = defineRoute({
  ...requirePermission('review-enrollments'),
  params: paramsSchema,
  input: enrollmentStatusActionSchema,
  response: z.object({ data: enrollmentItemSchema }),
  action: async ({ params, input, c, identity }) => {
    const { userId } = await requireOrgIdentity({ c, identity })
    const now = new Date().toISOString()
    const nextStatus = actionToStatus[input.action]

    const updated = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(enrollments)
        .where(eq(enrollments.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Enrollment not found.')

      const [cohortRow] = await tx
        .select({ id: cohorts.id, capacity: cohorts.capacity })
        .from(cohorts)
        .where(eq(cohorts.id, existing.cohortId))
        .limit(1)
        .for('update')
      if (!cohortRow) throw notFound('Cohort not found.')

      if (input.action === 'confirm' && existing.status !== 'confirmed') {
        const [{ total: confirmedCount }] = await tx
          .select({ total: count() })
          .from(enrollments)
          .where(and(eq(enrollments.cohortId, existing.cohortId), eq(enrollments.status, 'confirmed')))

        if (confirmedCount >= cohortRow.capacity) {
          throw new HttpError(409, 'COHORT_AT_CAPACITY', {
            message: 'This cohort is at full capacity. Waitlist this application instead.',
          })
        }
      }

      await tx
        .update(enrollments)
        .set({
          status: nextStatus,
          reviewedByUserId: userId,
          reviewedAt: now,
          ...(input.attendancePercent !== undefined ? { attendancePercent: input.attendancePercent } : {}),
          ...(input.reviewNotes !== undefined ? { reviewNotes: input.reviewNotes?.trim() || null } : {}),
          updatedByUserId: userId,
          updatedAt: now,
        })
        .where(eq(enrollments.id, params.id))

      const enriched = await loadEnrichedEnrollment(tx, params.id)
      if (!enriched) throw notFound('Enrollment not found.')
      return enriched
    })

    return { data: updated }
  },
})
