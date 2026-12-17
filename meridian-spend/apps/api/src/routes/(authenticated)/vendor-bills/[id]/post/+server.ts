import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { vendorBills, vendorBillSelectSchema } from '../../schema'

export const POST = defineRoute({
  ...requirePermission('post-vendor-bills'),
  params: z.object({ id: z.string().min(1) }),
  response: z.object({ data: vendorBillSelectSchema }),
  action: async ({ params, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(vendorBills)
        .where(eq(vendorBills.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Vendor bill not found.')

      if (existing.status !== 'draft') {
        throw new HttpError(409, 'INVALID_STATUS_TRANSITION', { message: 'Only draft vendor bills can be posted.' })
      }

      if (existing.amountCents <= 0) {
        throw new HttpError(409, 'BILL_AMOUNT_REQUIRED', { message: 'Bill amount must be greater than zero before posting.' })
      }

      const now = new Date().toISOString()
      const [saved] = await tx
        .update(vendorBills)
        .set({
          status: 'posted',
          postedAt: now,
          updatedByUserId: actor.userId,
          updatedAt: now,
        })
        .where(eq(vendorBills.id, existing.id))
        .returning()

      return saved
    })

    return { data: updated }
  },
})
