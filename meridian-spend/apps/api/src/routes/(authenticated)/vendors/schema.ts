import { defineEntity } from '@southneuhof/sprindle/entity'
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { auditFields } from '../users/schema'

export const vendorCategorySchema = z.enum(['software', 'hardware', 'services', 'facilities', 'logistics'])
export type VendorCategory = z.infer<typeof vendorCategorySchema>

export const vendors = pgTable(
  'vendors',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull().$type<VendorCategory>(),
    paymentTermsDays: integer('payment_terms_days').notNull().default(30),
    contactName: text('contact_name').notNull(),
    contactEmail: text('contact_email').notNull(),
    taxId: text('tax_id'),
    active: boolean('active').notNull().default(true),
    ...auditFields,
  },
  (table) => [
    uniqueIndex('vendors_code_unique').on(table.code),
    index('vendors_category_idx').on(table.category),
    index('vendors_active_idx').on(table.active),
    check('vendors_category_check', sql`${table.category} in ('software', 'hardware', 'services', 'facilities', 'logistics')`),
    check('vendors_payment_terms_days_check', sql`${table.paymentTermsDays} >= 0`),
  ],
)

export const vendorSelectSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  category: vendorCategorySchema,
  paymentTermsDays: z.number().int(),
  contactName: z.string(),
  contactEmail: z.string(),
  taxId: z.string().nullable(),
  active: z.boolean(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const vendorEnrichedSchema = vendorSelectSchema.extend({
  requestCount: z.number().int(),
  billCount: z.number().int(),
  totalBilledCents: z.number().int(),
})

export const vendorCreateSchema = z.object({
  code: z.string().trim().min(1).max(24),
  name: z.string().trim().min(1).max(160),
  category: vendorCategorySchema,
  paymentTermsDays: z.number().int().min(0).max(365),
  contactName: z.string().trim().min(1).max(160),
  contactEmail: z.string().trim().email().max(240),
  taxId: z.string().trim().max(64).nullable().optional(),
  active: z.boolean().optional(),
})

export const vendorUpdateSchema = vendorCreateSchema.partial()

export const vendor = defineEntity('vendors', {
  table: vendors,
  schemas: {
    create: vendorCreateSchema,
    update: vendorUpdateSchema,
    select: vendorSelectSchema,
  },
})
