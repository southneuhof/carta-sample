import { deleteRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { purchaseRequests } from '../../../purchase-requests/schema'
import { vendorBills } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-vendor-bills'),
  run: async ({ state }) => {
    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(vendorBills)
        .where(and(eq(vendorBills.id, state.id), ...(state.where as SQL[])))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Vendor bill not found.')

      if (existing.status !== 'draft') {
        throw new HttpError(409, 'BILL_LOCKED', { message: 'Posted or paid vendor bills cannot be deleted.' })
      }

      await tx
        .delete(vendorBills)
        .where(eq(vendorBills.id, existing.id))

      if (existing.sourceRequestId) {
        await tx
          .update(purchaseRequests)
          .set({ status: 'approved', updatedAt: new Date().toISOString() })
          .where(and(eq(purchaseRequests.id, existing.sourceRequestId), eq(purchaseRequests.status, 'billed')))
      }

      return true
    })
  },
})
