import { defineEntity } from '@southneuhof/sprindle/entity'
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { auditFields, users } from '../users/schema'

export const departments = pgTable(
  'departments',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    code: text('code').notNull(),
    name: text('name').notNull(),
    costCenter: text('cost_center').notNull(),
    annualBudgetCents: integer('annual_budget_cents').notNull(),
    managerUserId: text('manager_user_id').references(() => users.id, { onDelete: 'set null' }),
    active: boolean('active').notNull().default(true),
    ...auditFields,
  },
  (table) => [
    uniqueIndex('departments_code_unique').on(table.code),
    index('departments_manager_user_id_idx').on(table.managerUserId),
    index('departments_active_idx').on(table.active),
    check('departments_annual_budget_cents_check', sql`${table.annualBudgetCents} >= 0`),
  ],
)

export const departmentSelectSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  costCenter: z.string(),
  annualBudgetCents: z.number().int(),
  managerUserId: z.string().nullable(),
  active: z.boolean(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const departmentEnrichedSchema = departmentSelectSchema.extend({
  managerName: z.string().nullable(),
  managerEmail: z.string().nullable(),
  committedCents: z.number().int(),
  spentCents: z.number().int(),
  remainingBudgetCents: z.number().int(),
})

export const departmentCreateSchema = z.object({
  code: z.string().trim().min(1).max(24),
  name: z.string().trim().min(1).max(160),
  costCenter: z.string().trim().min(1).max(32),
  annualBudgetCents: z.number().int().min(0).max(1_000_000_000),
  managerUserId: z.string().trim().min(1).nullable().optional(),
  active: z.boolean().optional(),
})

export const departmentUpdateSchema = departmentCreateSchema.partial()

export const department = defineEntity('departments', {
  table: departments,
  schemas: {
    create: departmentCreateSchema,
    update: departmentUpdateSchema,
    select: departmentSelectSchema,
  },
})
