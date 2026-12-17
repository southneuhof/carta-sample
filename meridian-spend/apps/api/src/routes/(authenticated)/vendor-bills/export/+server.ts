import { defineRoute } from '@southneuhof/sprindle'
import { and, asc, desc, eq, gte, ilike, lte, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { departments } from '../../departments/schema'
import { isoDateSchema, purchaseRequests } from '../../purchase-requests/schema'
import { vendors } from '../../vendors/schema'
import { vendorBills, vendorBillStatusSchema } from '../schema'

const sortColumns = {
  billNumber: vendorBills.billNumber,
  invoiceDate: vendorBills.invoiceDate,
  dueDate: vendorBills.dueDate,
  amountCents: vendorBills.amountCents,
  status: vendorBills.status,
  createdAt: vendorBills.createdAt,
} as const

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`
  return safe
}

export const GET = defineRoute({
  ...requirePermission('export-vendor-bills'),
  query: z.object({
    search: z.string().optional(),
    status: vendorBillStatusSchema.optional(),
    vendorId: z.string().trim().min(1).optional(),
    departmentId: z.string().trim().min(1).optional(),
    invoiceDateFrom: isoDateSchema.optional(),
    invoiceDateTo: isoDateSchema.optional(),
    sort: z.enum(['billNumber', 'invoiceDate', 'dueDate', 'amountCents', 'status', 'createdAt']).optional(),
    order: z.enum(['asc', 'desc']).optional(),
  }),
  response: {
    status: 200,
    contentType: 'text/csv; charset=utf-8',
    schema: z.string(),
  },
  action: async ({ query, c }) => {
    const db = getDb()
    const conditions: SQL[] = []

    if (query.status) conditions.push(eq(vendorBills.status, query.status))
    if (query.vendorId) conditions.push(eq(vendorBills.vendorId, query.vendorId))
    if (query.departmentId) conditions.push(eq(vendorBills.departmentId, query.departmentId))
    if (query.invoiceDateFrom) conditions.push(gte(vendorBills.invoiceDate, query.invoiceDateFrom))
    if (query.invoiceDateTo) conditions.push(lte(vendorBills.invoiceDate, query.invoiceDateTo))

    const search = query.search?.trim()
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
    const sortCol = sortColumns[query.sort ?? 'invoiceDate']
    const orderBy = query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const rows = await db
      .select({
        billNumber: vendorBills.billNumber,
        vendorCode: vendors.code,
        vendorName: vendors.name,
        departmentCode: departments.code,
        departmentName: departments.name,
        sourceRequestNumber: purchaseRequests.requestNumber,
        invoiceDate: vendorBills.invoiceDate,
        dueDate: vendorBills.dueDate,
        amountCents: vendorBills.amountCents,
        status: vendorBills.status,
        postedAt: vendorBills.postedAt,
        paidAt: vendorBills.paidAt,
        notes: vendorBills.notes,
      })
      .from(vendorBills)
      .innerJoin(vendors, eq(vendors.id, vendorBills.vendorId))
      .innerJoin(departments, eq(departments.id, vendorBills.departmentId))
      .leftJoin(purchaseRequests, eq(purchaseRequests.id, vendorBills.sourceRequestId))
      .where(where)
      .orderBy(orderBy, asc(vendorBills.id))

    const header = [
      'Bill Number',
      'Vendor Code',
      'Vendor Name',
      'Department Code',
      'Department Name',
      'Source Request',
      'Invoice Date',
      'Due Date',
      'Amount (USD)',
      'Amount (Cents)',
      'Status',
      'Posted At',
      'Paid At',
      'Notes',
    ].join(',')

    const lines = rows.map((row) =>
      [
        csvCell(row.billNumber),
        csvCell(row.vendorCode),
        csvCell(row.vendorName),
        csvCell(row.departmentCode),
        csvCell(row.departmentName),
        csvCell(row.sourceRequestNumber ?? ''),
        csvCell(row.invoiceDate),
        csvCell(row.dueDate),
        csvCell((row.amountCents / 100).toFixed(2)),
        csvCell(row.amountCents),
        csvCell(row.status),
        csvCell(row.postedAt ?? ''),
        csvCell(row.paidAt ?? ''),
        csvCell(row.notes ?? ''),
      ].join(','),
    )

    const body = [header, ...lines].join('\r\n')
    c.header('Content-Type', 'text/csv; charset=utf-8')
    c.header('Content-Disposition', 'attachment; filename="vendor-bills.csv"')
    return c.body(body)
  },
})
