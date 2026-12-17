import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, gte, ilike, lte, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { departments } from '../../departments/schema'
import { isoDateSchema, purchaseRequests } from '../../purchase-requests/schema'
import { vendors } from '../../vendors/schema'
import { vendorBillEnrichedSchema, vendorBills, vendorBillStatusSchema } from '../schema'

const sortColumns = {
  billNumber: vendorBills.billNumber,
  invoiceDate: vendorBills.invoiceDate,
  dueDate: vendorBills.dueDate,
  amountCents: vendorBills.amountCents,
  status: vendorBills.status,
  createdAt: vendorBills.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-vendor-bills'),
  query: listQuery({
    status: vendorBillStatusSchema.optional(),
    vendorId: z.string().trim().min(1).optional(),
    departmentId: z.string().trim().min(1).optional(),
    invoiceDateFrom: isoDateSchema.optional(),
    invoiceDateTo: isoDateSchema.optional(),
    sort: z.enum(['billNumber', 'invoiceDate', 'dueDate', 'amountCents', 'status', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(vendorBillEnrichedSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(vendorBills.status, state.query.status))
    if (state.query.vendorId) conditions.push(eq(vendorBills.vendorId, state.query.vendorId))
    if (state.query.departmentId) conditions.push(eq(vendorBills.departmentId, state.query.departmentId))
    if (state.query.invoiceDateFrom) conditions.push(gte(vendorBills.invoiceDate, state.query.invoiceDateFrom))
    if (state.query.invoiceDateTo) conditions.push(lte(vendorBills.invoiceDate, state.query.invoiceDateTo))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(vendorBills.billNumber, pattern),
          ilike(vendors.code, pattern),
          ilike(vendors.name, pattern),
          ilike(departments.code, pattern),
          ilike(departments.name, pattern),
          ilike(vendorBills.notes, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'invoiceDate']
    const orderBy = state.query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(vendorBills)
      .innerJoin(vendors, eq(vendors.id, vendorBills.vendorId))
      .innerJoin(departments, eq(departments.id, vendorBills.departmentId))
      .where(where)

    const rows = await db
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
      .where(where)
      .orderBy(orderBy, asc(vendorBills.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    return {
      data: rows,
      total,
    }
  },
})
