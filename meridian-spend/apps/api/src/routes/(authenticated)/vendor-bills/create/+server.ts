import { create, validationError } from '@southneuhof/sprindle'
import { and, eq } from 'drizzle-orm'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { departments } from '../../departments/schema'
import { vendors } from '../../vendors/schema'
import { vendorBills } from '../schema'

export const POST = create({
  ...requirePermission('write-vendor-bills'),
  run: async ({ state }) => {
    const db = getDb()
    const input = state.input as {
      billNumber: string
      vendorId: string
      departmentId: string
      invoiceDate: string
      dueDate: string
      amountCents: number
      notes?: string | null
    }

    if (input.dueDate < input.invoiceDate) {
      throw validationError([{ path: ['dueDate'], message: 'Due date must be on or after the invoice date.' }])
    }

    const [vend] = await db
      .select({ id: vendors.id })
      .from(vendors)
      .where(and(eq(vendors.id, input.vendorId), eq(vendors.active, true)))
      .limit(1)
    if (!vend) throw validationError([{ path: ['vendorId'], message: 'Select an active vendor.' }])

    const [dept] = await db
      .select({ id: departments.id })
      .from(departments)
      .where(and(eq(departments.id, input.departmentId), eq(departments.active, true)))
      .limit(1)
    if (!dept) throw validationError([{ path: ['departmentId'], message: 'Select an active department.' }])

    const [created] = await db
      .insert(vendorBills)
      .values({
        billNumber: input.billNumber.toUpperCase(),
        vendorId: vend.id,
        departmentId: dept.id,
        invoiceDate: input.invoiceDate,
        dueDate: input.dueDate,
        amountCents: input.amountCents,
        status: 'draft',
        notes: input.notes?.trim() || null,
        ...state.values,
      })
      .returning()

    return created
  },
})
