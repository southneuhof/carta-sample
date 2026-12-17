import { defineRoute, validationError } from '@southneuhof/sprindle'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../identity'
import { departments } from '../../departments/schema'
import { vendors } from '../../vendors/schema'
import {
  purchaseRequestCreateSchema,
  purchaseRequestDetailSchema,
  purchaseRequestLines,
  purchaseRequests,
} from '../schema'

export const POST = defineRoute({
  ...requirePermission('write-purchase-requests'),
  input: purchaseRequestCreateSchema,
  response: {
    status: 201,
    schema: z.object({ data: purchaseRequestDetailSchema }),
  },
  action: async ({ input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })
    const db = getDb()

    const [dept] = await db
      .select({ id: departments.id, code: departments.code, name: departments.name })
      .from(departments)
      .where(and(eq(departments.id, input.departmentId), eq(departments.active, true)))
      .limit(1)
    if (!dept) throw validationError([{ path: ['departmentId'], message: 'Select an active department.' }])

    const [vend] = await db
      .select({ id: vendors.id, code: vendors.code, name: vendors.name })
      .from(vendors)
      .where(and(eq(vendors.id, input.vendorId), eq(vendors.active, true)))
      .limit(1)
    if (!vend) throw validationError([{ path: ['vendorId'], message: 'Select an active vendor.' }])

    const normalizedLines = input.lines.map((line, index) => ({
      sortOrder: index,
      description: line.description.trim(),
      quantity: line.quantity,
      unitPriceCents: line.unitPriceCents,
      lineTotalCents: line.quantity * line.unitPriceCents,
    }))
    const totalAmountCents = normalizedLines.reduce((sum, line) => sum + line.lineTotalCents, 0)
    const now = new Date().toISOString()

    const result = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(purchaseRequests)
        .values({
          requestNumber: input.requestNumber.toUpperCase(),
          departmentId: dept.id,
          vendorId: vend.id,
          requesterUserId: actor.userId,
          title: input.title,
          justification: input.justification?.trim() || null,
          neededByDate: input.neededByDate,
          status: 'draft',
          totalAmountCents,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      const insertedLines =
        normalizedLines.length > 0
          ? await tx
              .insert(purchaseRequestLines)
              .values(
                normalizedLines.map((line) => ({
                  requestId: created.id,
                  ...line,
                  createdByUserId: actor.userId,
                  updatedByUserId: actor.userId,
                  createdAt: now,
                  updatedAt: now,
                })),
              )
              .returning()
          : []

      return { created, lines: insertedLines }
    })

    return {
      data: {
        ...result.created,
        departmentCode: dept.code,
        departmentName: dept.name,
        vendorCode: vend.code,
        vendorName: vend.name,
        requesterName: actor.user.name,
        requesterEmail: actor.user.email,
        approvedByName: null,
        lineCount: result.lines.length,
        lines: result.lines,
        vendorBillId: null,
        vendorBillNumber: null,
      },
    }
  },
})
