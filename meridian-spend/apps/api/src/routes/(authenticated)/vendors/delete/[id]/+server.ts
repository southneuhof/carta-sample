import { deleteRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { purchaseRequests } from '../../../purchase-requests/schema'
import { vendorBills } from '../../../vendor-bills/schema'
import { vendors } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-vendors'),
  run: async ({ state }) => {
    const db = getDb()
    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(vendors)
        .where(and(eq(vendors.id, state.id), ...(state.where as SQL[])))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Vendor not found.')

      const [{ requestTotal }] = await tx
        .select({ requestTotal: count() })
        .from(purchaseRequests)
        .where(eq(purchaseRequests.vendorId, existing.id))
      if (requestTotal > 0) {
        throw new HttpError(409, 'VENDOR_IN_USE', { message: 'Cannot delete a vendor that has purchase requests.' })
      }

      const [{ billTotal }] = await tx
        .select({ billTotal: count() })
        .from(vendorBills)
        .where(eq(vendorBills.vendorId, existing.id))
      if (billTotal > 0) {
        throw new HttpError(409, 'VENDOR_IN_USE', { message: 'Cannot delete a vendor that has vendor bills.' })
      }

      await tx
        .delete(vendors)
        .where(eq(vendors.id, existing.id))
      return true
    })
  },
})
