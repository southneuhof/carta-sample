import { randomInt } from 'node:crypto'
import { defineRoute, HttpError, notFound, validationError } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { vendorBills, vendorBillSelectSchema } from '../../../vendor-bills/schema'
import { vendors } from '../../../vendors/schema'
import { convertRequestToBillSchema, purchaseRequests, purchaseRequestSelectSchema } from '../../schema'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateBillNumber(): string {
  const year = new Date().getUTCFullYear()
  let suffix = ''
  for (let i = 0; i < 5; i += 1) {
    suffix += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]
  }
  return `BILL-${year}-${suffix}`
}

function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const POST = defineRoute({
  ...requirePermission('write-vendor-bills'),
  params: z.object({ id: z.string().min(1) }),
  input: convertRequestToBillSchema.optional(),
  response: {
    status: 201,
    schema: z.object({
      data: z.object({
        request: purchaseRequestSelectSchema,
        bill: vendorBillSelectSchema,
      }),
    }),
  },
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const result = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(purchaseRequests)
        .where(eq(purchaseRequests.id, params.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Purchase request not found.')

      if (existing.status !== 'approved') {
        throw new HttpError(409, 'INVALID_STATUS_TRANSITION', { message: 'Only approved purchase requests can be converted to a vendor bill.' })
      }

      const [alreadyBilled] = await tx
        .select({ id: vendorBills.id })
        .from(vendorBills)
        .where(eq(vendorBills.sourceRequestId, existing.id))
        .limit(1)
      if (alreadyBilled) {
        throw new HttpError(409, 'REQUEST_ALREADY_BILLED', { message: 'This purchase request already has a linked vendor bill.' })
      }

      const [vend] = await tx
        .select({ paymentTermsDays: vendors.paymentTermsDays })
        .from(vendors)
        .where(eq(vendors.id, existing.vendorId))
        .limit(1)
      if (!vend) throw notFound('Vendor not found.')

      const invoiceDate = input?.invoiceDate ?? new Date().toISOString().slice(0, 10)
      const dueDate = input?.dueDate ?? addDaysIso(invoiceDate, vend.paymentTermsDays)
      if (dueDate < invoiceDate) {
        throw validationError([{ path: ['dueDate'], message: 'Due date must be on or after the invoice date.' }])
      }

      let billNumber = input?.billNumber ? input.billNumber.toUpperCase() : generateBillNumber()
      if (!input?.billNumber) {
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const [collision] = await tx
            .select({ id: vendorBills.id })
            .from(vendorBills)
            .where(eq(vendorBills.billNumber, billNumber))
            .limit(1)
          if (!collision) break
          billNumber = generateBillNumber()
        }
      }

      const now = new Date().toISOString()
      const [bill] = await tx
        .insert(vendorBills)
        .values({
          billNumber,
          vendorId: existing.vendorId,
          departmentId: existing.departmentId,
          sourceRequestId: existing.id,
          invoiceDate,
          dueDate,
          amountCents: existing.totalAmountCents,
          status: 'draft',
          notes: input?.notes?.trim() || `Converted from ${existing.requestNumber}: ${existing.title}`,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      const [updatedRequest] = await tx
        .update(purchaseRequests)
        .set({
          status: 'billed',
          updatedByUserId: actor.userId,
          updatedAt: now,
        })
        .where(eq(purchaseRequests.id, existing.id))
        .returning()

      return { request: updatedRequest, bill }
    })

    return { data: result }
  },
})
