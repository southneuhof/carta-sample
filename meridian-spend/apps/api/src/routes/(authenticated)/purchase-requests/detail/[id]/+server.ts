import { detail, notFound } from '@southneuhof/sprindle'
import { and, asc, eq, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { departments } from '../../../departments/schema'
import { users } from '../../../users/schema'
import { vendorBills } from '../../../vendor-bills/schema'
import { vendors } from '../../../vendors/schema'
import { purchaseRequestDetailSchema, purchaseRequestLines, purchaseRequests } from '../../schema'

export const GET = detail({
  ...requirePermission('read-purchase-requests'),
  response: z.object({ data: purchaseRequestDetailSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
      .select({
        id: purchaseRequests.id,
        requestNumber: purchaseRequests.requestNumber,
        departmentId: purchaseRequests.departmentId,
        vendorId: purchaseRequests.vendorId,
        requesterUserId: purchaseRequests.requesterUserId,
        title: purchaseRequests.title,
        justification: purchaseRequests.justification,
        neededByDate: purchaseRequests.neededByDate,
        status: purchaseRequests.status,
        totalAmountCents: purchaseRequests.totalAmountCents,
        approvedByUserId: purchaseRequests.approvedByUserId,
        approvedAt: purchaseRequests.approvedAt,
        decisionNote: purchaseRequests.decisionNote,
        createdByUserId: purchaseRequests.createdByUserId,
        updatedByUserId: purchaseRequests.updatedByUserId,
        createdAt: purchaseRequests.createdAt,
        updatedAt: purchaseRequests.updatedAt,
        departmentCode: departments.code,
        departmentName: departments.name,
        vendorCode: vendors.code,
        vendorName: vendors.name,
        requesterName: users.name,
        requesterEmail: users.email,
      })
      .from(purchaseRequests)
      .innerJoin(departments, eq(departments.id, purchaseRequests.departmentId))
      .innerJoin(vendors, eq(vendors.id, purchaseRequests.vendorId))
      .innerJoin(users, eq(users.id, purchaseRequests.requesterUserId))
      .where(and(eq(purchaseRequests.id, state.id), ...(state.where as SQL[])))
      .limit(1)

    if (!row) throw notFound('Purchase request not found.')

    const lines = await db
      .select()
      .from(purchaseRequestLines)
      .where(eq(purchaseRequestLines.requestId, row.id))
      .orderBy(asc(purchaseRequestLines.sortOrder), asc(purchaseRequestLines.id))

    let approvedByName: string | null = null
    if (row.approvedByUserId) {
      const [approver] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, row.approvedByUserId))
        .limit(1)
      approvedByName = approver?.name ?? null
    }

    const [linkedBill] = await db
      .select({ id: vendorBills.id, billNumber: vendorBills.billNumber })
      .from(vendorBills)
      .where(eq(vendorBills.sourceRequestId, row.id))
      .limit(1)

    return {
      ...row,
      approvedByName,
      lineCount: lines.length,
      lines,
      vendorBillId: linkedBill?.id ?? null,
      vendorBillNumber: linkedBill?.billNumber ?? null,
    }
  },
})
