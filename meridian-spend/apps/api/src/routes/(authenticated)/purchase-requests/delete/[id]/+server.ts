import { deleteRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { purchaseRequests } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-purchase-requests'),
  run: async ({ state }) => {
    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(purchaseRequests)
        .where(and(eq(purchaseRequests.id, state.id), ...(state.where as SQL[])))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Purchase request not found.')

      if (existing.status !== 'draft') {
        throw new HttpError(409, 'REQUEST_LOCKED', { message: 'Only draft purchase requests can be deleted.' })
      }

      await tx
        .delete(purchaseRequests)
        .where(eq(purchaseRequests.id, existing.id))
      return true
    })
  },
})
