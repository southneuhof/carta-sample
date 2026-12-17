import { deleteRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { purchaseRequests } from '../../../purchase-requests/schema'
import { vendorBills } from '../../../vendor-bills/schema'
import { departments } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-departments'),
  run: async ({ state }) => {
    const db = getDb()
    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(departments)
        .where(and(eq(departments.id, state.id), ...(state.where as SQL[])))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Department not found.')

      const [{ requestTotal }] = await tx
        .select({ requestTotal: count() })
        .from(purchaseRequests)
        .where(eq(purchaseRequests.departmentId, existing.id))
      if (requestTotal > 0) {
        throw new HttpError(409, 'DEPARTMENT_IN_USE', { message: 'Cannot delete a department that has purchase requests.' })
      }

      const [{ billTotal }] = await tx
        .select({ billTotal: count() })
        .from(vendorBills)
        .where(eq(vendorBills.departmentId, existing.id))
      if (billTotal > 0) {
        throw new HttpError(409, 'DEPARTMENT_IN_USE', { message: 'Cannot delete a department that has vendor bills.' })
      }

      await tx
        .delete(departments)
        .where(eq(departments.id, existing.id))
      return true
    })
  },
})
