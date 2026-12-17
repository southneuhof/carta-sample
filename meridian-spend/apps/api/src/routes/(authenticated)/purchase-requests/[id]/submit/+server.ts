import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { count, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { purchaseRequestLines, purchaseRequests, purchaseRequestSelectSchema } from '../../schema'

export const POST = defineRoute({
  ...requirePermission('write-purchase-requests'),
  params: z.object({ id: z.string().min(1) }),
  response: z.object({ data: purchaseRequestSelectSchema }),
  action: async ({ params, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(purchaseRequests)
        .where(eq(purchaseRequests.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Purchase request not found.')

      if (existing.status !== 'draft') {
        throw new HttpError(409, 'INVALID_STATUS_TRANSITION', { message: 'Only draft purchase requests can be submitted.' })
      }

      const [{ lineCount }] = await tx
        .select({ lineCount: count() })
        .from(purchaseRequestLines)
        .where(eq(purchaseRequestLines.requestId, existing.id))

      if (lineCount < 1 || existing.totalAmountCents <= 0) {
        throw new HttpError(409, 'REQUEST_REQUIRES_LINES', {
          message: 'Add at least one line item with a positive total before submitting.',
        })
      }

      const now = new Date().toISOString()
      const [saved] = await tx
        .update(purchaseRequests)
        .set({
          status: 'submitted',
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
