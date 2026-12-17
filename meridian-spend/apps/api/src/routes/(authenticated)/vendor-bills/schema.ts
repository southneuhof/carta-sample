import { defineEntity } from '@southneuhof/sprindle/entity'
import { sql } from 'drizzle-orm'
import { check, date, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { departments } from '../departments/schema'
import { isoDateSchema, purchaseRequests } from '../purchase-requests/schema'
import { auditFields } from '../users/schema'
import { vendors } from '../vendors/schema'

export const vendorBillStatusSchema = z.enum(['draft', 'posted', 'paid'])
export type VendorBillStatus = z.infer<typeof vendorBillStatusSchema>

export const vendorBills = pgTable(
  'vendor_bills',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    billNumber: text('bill_number').notNull(),
    vendorId: text('vendor_id').notNull().references(() => vendors.id, { onDelete: 'restrict' }),
    departmentId: text('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
    sourceRequestId: text('source_request_id').references(() => purchaseRequests.id, { onDelete: 'set null' }),
    invoiceDate: date('invoice_date', { mode: 'string' }).notNull(),
    dueDate: date('due_date', { mode: 'string' }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    status: text('status').notNull().default('draft').$type<VendorBillStatus>(),
    postedAt: timestamp('posted_at', { mode: 'string' }),
    paidAt: timestamp('paid_at', { mode: 'string' }),
    notes: text('notes'),
    ...auditFields,
  },
  (table) => [
    uniqueIndex('vendor_bills_bill_number_unique').on(table.billNumber),
    uniqueIndex('vendor_bills_source_request_id_unique').on(table.sourceRequestId).where(sql`${table.sourceRequestId} is not null`),
    index('vendor_bills_vendor_id_idx').on(table.vendorId),
    index('vendor_bills_department_id_idx').on(table.departmentId),
    index('vendor_bills_status_idx').on(table.status),
    index('vendor_bills_invoice_date_idx').on(table.invoiceDate),
    index('vendor_bills_department_status_idx').on(table.departmentId, table.status),
    check('vendor_bills_status_check', sql`${table.status} in ('draft', 'posted', 'paid')`),
    check('vendor_bills_amount_cents_check', sql`${table.amountCents} >= 0`),
    check('vendor_bills_due_date_check', sql`${table.dueDate} >= ${table.invoiceDate}`),
  ],
)

export const vendorBillSelectSchema = z.object({
  id: z.string(),
  billNumber: z.string(),
  vendorId: z.string(),
  departmentId: z.string(),
  sourceRequestId: z.string().nullable(),
  invoiceDate: z.string(),
  dueDate: z.string(),
  amountCents: z.number().int(),
  status: vendorBillStatusSchema,
  postedAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  notes: z.string().nullable(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const vendorBillEnrichedSchema = vendorBillSelectSchema.extend({
  vendorCode: z.string(),
  vendorName: z.string(),
  departmentCode: z.string(),
  departmentName: z.string(),
  sourceRequestNumber: z.string().nullable(),
})

export const vendorBillCreateSchema = z.object({
  billNumber: z.string().trim().min(1).max(32),
  vendorId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  invoiceDate: isoDateSchema,
  dueDate: isoDateSchema,
  amountCents: z.number().int().min(0).max(1_000_000_000),
  notes: z.string().trim().max(4000).nullable().optional(),
})

export const vendorBillUpdateSchema = vendorBillCreateSchema.partial()

export const vendorBill = defineEntity('vendor_bills', {
  table: vendorBills,
  schemas: {
    create: vendorBillCreateSchema,
    update: vendorBillUpdateSchema,
    select: vendorBillSelectSchema,
  },
})
