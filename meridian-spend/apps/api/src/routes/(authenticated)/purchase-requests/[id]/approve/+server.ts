import { defineRoute, forbidden, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import {
  HIGH_VALUE_APPROVAL_THRESHOLD_CENTS,
  purchaseRequestDecisionSchema,
  purchaseRequests,
  purchaseRequestSelectSchema,
} from '../../schema'

export const POST = defineRoute({
  ...requirePermission('approve-purchase-requests'),
  params: z.object({ id: z.string().min(1) }),
  input: purchaseRequestDecisionSchema.optional(),
  response: z.object({ data: purchaseRequestSelectSchema }),
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(purchaseRequests)
        .where(eq(purchaseRequests.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Purchase request not found.')

      if (existing.status !== 'submitted') {
        throw new HttpError(409, 'INVALID_STATUS_TRANSITION', { message: 'Only submitted purchase requests can be approved.' })
      }

      if (existing.totalAmountCents > HIGH_VALUE_APPROVAL_THRESHOLD_CENTS && !actor.permissions.has('approve-high-value-requests')) {
        throw forbidden('Requests over $5,000.00 require Finance Controller approval (approve-high-value-requests).')
      }

      const now = new Date().toISOString()
      const [saved] = await tx
        .update(purchaseRequests)
        .set({
          status: 'approved',
          approvedByUserId: actor.userId,
          approvedAt: now,
          decisionNote: input?.decisionNote?.trim() || null,
          updatedByUserId: actor.userId,
          updatedAt: now,
        })
        .where(eq(purchaseRequests.id, existing.id))
        .returning()

      return saved
    })

    return { data: updated }
  },
})
