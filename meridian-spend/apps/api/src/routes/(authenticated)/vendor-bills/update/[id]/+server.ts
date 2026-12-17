import { HttpError, notFound, update, validationError } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { departments } from '../../../departments/schema'
import { vendors } from '../../../vendors/schema'
import { vendorBills } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-vendor-bills'),
  run: async ({ state }) => {
    const db = getDb()
    const input = state.input as {
      billNumber?: string
      vendorId?: string
      departmentId?: string
      invoiceDate?: string
      dueDate?: string
      amountCents?: number
      notes?: string | null
    }

    return db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(vendorBills)
        .where(and(eq(vendorBills.id, state.id), ...(state.where as SQL[])))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Vendor bill not found.')

      if (existing.status !== 'draft') {
        throw new HttpError(409, 'BILL_LOCKED', { message: 'Posted or paid vendor bills cannot be edited.' })
      }

      const invoiceDate = input.invoiceDate ?? existing.invoiceDate
      const dueDate = input.dueDate ?? existing.dueDate
      if (dueDate < invoiceDate) {
        throw validationError([{ path: ['dueDate'], message: 'Due date must be on or after the invoice date.' }])
      }

      if (input.vendorId) {
        const [vend] = await tx
          .select({ id: vendors.id })
          .from(vendors)
          .where(and(eq(vendors.id, input.vendorId), eq(vendors.active, true)))
          .limit(1)
        if (!vend) throw validationError([{ path: ['vendorId'], message: 'Select an active vendor.' }])
      }

      if (input.departmentId) {
        const [dept] = await tx
          .select({ id: departments.id })
          .from(departments)
          .where(and(eq(departments.id, input.departmentId), eq(departments.active, true)))
          .limit(1)
        if (!dept) throw validationError([{ path: ['departmentId'], message: 'Select an active department.' }])
      }

      const patch: Record<string, unknown> = {}
      if (input.billNumber !== undefined) patch.billNumber = input.billNumber.toUpperCase()
      if (input.vendorId !== undefined) patch.vendorId = input.vendorId
      if (input.departmentId !== undefined) patch.departmentId = input.departmentId
      if (input.invoiceDate !== undefined) patch.invoiceDate = input.invoiceDate
      if (input.dueDate !== undefined) patch.dueDate = input.dueDate
      if (input.amountCents !== undefined) patch.amountCents = input.amountCents
      if (input.notes !== undefined) patch.notes = input.notes?.trim() || null

      const [updated] = await tx
        .update(vendorBills)
        .set({ ...patch, ...state.values })
        .where(eq(vendorBills.id, existing.id))
        .returning()

      return updated
    })
  },
})
