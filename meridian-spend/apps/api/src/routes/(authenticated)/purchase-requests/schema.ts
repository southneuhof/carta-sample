import { defineEntity } from '@southneuhof/sprindle/entity'
import { sql } from 'drizzle-orm'
import { check, date, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { departments } from '../departments/schema'
import { auditFields, users } from '../users/schema'
import { vendors } from '../vendors/schema'

export const HIGH_VALUE_APPROVAL_THRESHOLD_CENTS = 500_000

export const purchaseRequestStatusSchema = z.enum(['draft', 'submitted', 'approved', 'rejected', 'billed'])
export type PurchaseRequestStatus = z.infer<typeof purchaseRequestStatusSchema>

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.')

export const purchaseRequests = pgTable(
  'purchase_requests',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    requestNumber: text('request_number').notNull(),
    departmentId: text('department_id').notNull().references(() => departments.id, { onDelete: 'restrict' }),
    vendorId: text('vendor_id').notNull().references(() => vendors.id, { onDelete: 'restrict' }),
    requesterUserId: text('requester_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    justification: text('justification'),
    neededByDate: date('needed_by_date', { mode: 'string' }).notNull(),
    status: text('status').notNull().default('draft').$type<PurchaseRequestStatus>(),
    totalAmountCents: integer('total_amount_cents').notNull().default(0),
    approvedByUserId: text('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at', { mode: 'string' }),
    decisionNote: text('decision_note'),
    ...auditFields,
  },
  (table) => [
    uniqueIndex('purchase_requests_request_number_unique').on(table.requestNumber),
    index('purchase_requests_department_id_idx').on(table.departmentId),
    index('purchase_requests_vendor_id_idx').on(table.vendorId),
    index('purchase_requests_requester_user_id_idx').on(table.requesterUserId),
    index('purchase_requests_status_idx').on(table.status),
    index('purchase_requests_department_status_idx').on(table.departmentId, table.status),
    check('purchase_requests_status_check', sql`${table.status} in ('draft', 'submitted', 'approved', 'rejected', 'billed')`),
    check('purchase_requests_total_amount_cents_check', sql`${table.totalAmountCents} >= 0`),
  ],
)

export const purchaseRequestLines = pgTable(
  'purchase_request_lines',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    requestId: text('request_id').notNull().references(() => purchaseRequests.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    lineTotalCents: integer('line_total_cents').notNull(),
    ...auditFields,
  },
  (table) => [
    index('purchase_request_lines_request_id_idx').on(table.requestId),
    check('purchase_request_lines_quantity_check', sql`${table.quantity} >= 1`),
    check('purchase_request_lines_unit_price_cents_check', sql`${table.unitPriceCents} >= 0`),
    check('purchase_request_lines_line_total_cents_check', sql`${table.lineTotalCents} = ${table.quantity} * ${table.unitPriceCents}`),
  ],
)

export const purchaseRequestLineInputSchema = z.object({
  description: z.string().trim().min(1).max(240),
  quantity: z.number().int().min(1).max(100_000),
  unitPriceCents: z.number().int().min(0).max(100_000_000),
})

export const purchaseRequestLineSelectSchema = z.object({
  id: z.string(),
  requestId: z.string(),
  sortOrder: z.number().int(),
  description: z.string(),
  quantity: z.number().int(),
  unitPriceCents: z.number().int(),
  lineTotalCents: z.number().int(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const purchaseRequestSelectSchema = z.object({
  id: z.string(),
  requestNumber: z.string(),
  departmentId: z.string(),
  vendorId: z.string(),
  requesterUserId: z.string(),
  title: z.string(),
  justification: z.string().nullable(),
  neededByDate: z.string(),
  status: purchaseRequestStatusSchema,
  totalAmountCents: z.number().int(),
  approvedByUserId: z.string().nullable(),
  approvedAt: z.string().nullable(),
  decisionNote: z.string().nullable(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const purchaseRequestListItemSchema = purchaseRequestSelectSchema.extend({
  departmentCode: z.string(),
  departmentName: z.string(),
  vendorCode: z.string(),
  vendorName: z.string(),
  requesterName: z.string(),
  requesterEmail: z.string(),
  approvedByName: z.string().nullable(),
  lineCount: z.number().int(),
})

export const purchaseRequestDetailSchema = purchaseRequestListItemSchema.extend({
  lines: z.array(purchaseRequestLineSelectSchema),
  vendorBillId: z.string().nullable(),
  vendorBillNumber: z.string().nullable(),
})

export const purchaseRequestCreateSchema = z.object({
  requestNumber: z.string().trim().min(1).max(32),
  departmentId: z.string().trim().min(1),
  vendorId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200),
  justification: z.string().trim().max(4000).nullable().optional(),
  neededByDate: isoDateSchema,
  lines: z.array(purchaseRequestLineInputSchema),
})

export const purchaseRequestUpdateSchema = purchaseRequestCreateSchema.partial()

export const purchaseRequestDecisionSchema = z.object({
  decisionNote: z.string().trim().max(2000).nullable().optional(),
})

export const convertRequestToBillSchema = z.object({
  billNumber: z.string().trim().min(1).max(32).optional(),
  invoiceDate: isoDateSchema.optional(),
  dueDate: isoDateSchema.optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
})

export const purchaseRequest = defineEntity('purchase_requests', {
  table: purchaseRequests,
  schemas: {
    create: purchaseRequestCreateSchema,
    update: purchaseRequestUpdateSchema,
    select: purchaseRequestSelectSchema,
  },
})
