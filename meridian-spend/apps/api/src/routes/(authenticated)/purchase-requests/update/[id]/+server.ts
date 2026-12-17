import { defineRoute, HttpError, notFound, validationError } from '@southneuhof/sprindle'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { departments } from '../../../departments/schema'
import { users } from '../../../users/schema'
import { vendors } from '../../../vendors/schema'
import {
  purchaseRequestDetailSchema,
  purchaseRequestLines,
  purchaseRequests,
  purchaseRequestUpdateSchema,
} from '../../schema'

export const PATCH = defineRoute({
  ...requirePermission('write-purchase-requests'),
  params: z.object({ id: z.string().min(1) }),
  input: purchaseRequestUpdateSchema,
  response: z.object({ data: purchaseRequestDetailSchema }),
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })
    const db = getDb()

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(purchaseRequests)
        .where(eq(purchaseRequests.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Purchase request not found.')

      if (existing.status !== 'draft') {
        throw new HttpError(409, 'REQUEST_LOCKED', { message: 'Only draft purchase requests can be edited.' })
      }

      const targetDepartmentId = input.departmentId ?? existing.departmentId
      const [dept] = await tx
        .select({ id: departments.id, code: departments.code, name: departments.name })
        .from(departments)
        .where(and(eq(departments.id, targetDepartmentId), eq(departments.active, true)))
        .limit(1)
      if (!dept) throw validationError([{ path: ['departmentId'], message: 'Select an active department.' }])

      const targetVendorId = input.vendorId ?? existing.vendorId
      const [vend] = await tx
        .select({ id: vendors.id, code: vendors.code, name: vendors.name })
        .from(vendors)
        .where(and(eq(vendors.id, targetVendorId), eq(vendors.active, true)))
        .limit(1)
      if (!vend) throw validationError([{ path: ['vendorId'], message: 'Select an active vendor.' }])

      const now = new Date().toISOString()
      let totalAmountCents = existing.totalAmountCents
      let lines

      if (input.lines !== undefined) {
        const normalizedLines = input.lines.map((line, index) => ({
          sortOrder: index,
          description: line.description.trim(),
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          lineTotalCents: line.quantity * line.unitPriceCents,
        }))
        totalAmountCents = normalizedLines.reduce((sum, line) => sum + line.lineTotalCents, 0)
        await tx.delete(purchaseRequestLines).where(eq(purchaseRequestLines.requestId, existing.id))
        lines =
          normalizedLines.length > 0
            ? await tx
                .insert(purchaseRequestLines)
                .values(
                  normalizedLines.map((line) => ({
                    requestId: existing.id,
                    ...line,
                    createdByUserId: actor.userId,
                    updatedByUserId: actor.userId,
                    createdAt: now,
                    updatedAt: now,
                  })),
                )
                .returning()
            : []
      } else {
        lines = await tx
          .select()
          .from(purchaseRequestLines)
          .where(eq(purchaseRequestLines.requestId, existing.id))
          .orderBy(asc(purchaseRequestLines.sortOrder), asc(purchaseRequestLines.id))
      }

      const [updated] = await tx
        .update(purchaseRequests)
        .set({
          requestNumber: input.requestNumber ? input.requestNumber.toUpperCase() : existing.requestNumber,
          departmentId: dept.id,
          vendorId: vend.id,
          title: input.title ?? existing.title,
          justification: input.justification !== undefined ? input.justification?.trim() || null : existing.justification,
          neededByDate: input.neededByDate ?? existing.neededByDate,
          totalAmountCents,
          updatedByUserId: actor.userId,
          updatedAt: now,
        })
        .where(eq(purchaseRequests.id, existing.id))
        .returning()

      const [requester] = await tx
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, updated.requesterUserId))
        .limit(1)

      return {
        ...updated,
        departmentCode: dept.code,
        departmentName: dept.name,
        vendorCode: vend.code,
        vendorName: vend.name,
        requesterName: requester?.name ?? actor.user.name,
        requesterEmail: requester?.email ?? actor.user.email,
        approvedByName: null,
        lineCount: lines.length,
        lines,
        vendorBillId: null,
        vendorBillNumber: null,
      }
    })

    return { data: result }
  },
})
