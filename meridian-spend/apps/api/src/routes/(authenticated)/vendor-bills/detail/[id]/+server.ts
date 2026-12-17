import { detail, notFound } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { departments } from '../../../departments/schema'
import { purchaseRequests } from '../../../purchase-requests/schema'
import { vendors } from '../../../vendors/schema'
import { vendorBillEnrichedSchema, vendorBills } from '../../schema'

export const GET = detail({
  ...requirePermission('read-vendor-bills'),
  response: z.object({ data: vendorBillEnrichedSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
      .select({
        id: vendorBills.id,
        billNumber: vendorBills.billNumber,
        vendorId: vendorBills.vendorId,
        departmentId: vendorBills.departmentId,
        sourceRequestId: vendorBills.sourceRequestId,
        invoiceDate: vendorBills.invoiceDate,
        dueDate: vendorBills.dueDate,
        amountCents: vendorBills.amountCents,
        status: vendorBills.status,
        postedAt: vendorBills.postedAt,
        paidAt: vendorBills.paidAt,
        notes: vendorBills.notes,
        createdByUserId: vendorBills.createdByUserId,
        updatedByUserId: vendorBills.updatedByUserId,
        createdAt: vendorBills.createdAt,
        updatedAt: vendorBills.updatedAt,
        vendorCode: vendors.code,
        vendorName: vendors.name,
        departmentCode: departments.code,
        departmentName: departments.name,
        sourceRequestNumber: purchaseRequests.requestNumber,
      })
      .from(vendorBills)
      .innerJoin(vendors, eq(vendors.id, vendorBills.vendorId))
      .innerJoin(departments, eq(departments.id, vendorBills.departmentId))
      .leftJoin(purchaseRequests, eq(purchaseRequests.id, vendorBills.sourceRequestId))
      .where(and(eq(vendorBills.id, state.id), ...(state.where as SQL[])))
      .limit(1)

    if (!row) throw notFound('Vendor bill not found.')
    return row
  },
})
