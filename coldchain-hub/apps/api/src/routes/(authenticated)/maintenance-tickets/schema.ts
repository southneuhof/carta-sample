import { sql } from 'drizzle-orm'
import { type AnyPgColumn, bigint, check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { excursionAlarms } from '../excursion-alarms/schema'
import { refrigerationUnits } from '../refrigeration-units/schema'
import { auditFields } from '../users/schema'

export const maintenanceTicketStatusSchema = z.enum(['draft', 'open', 'completed', 'cancelled'])
export type MaintenanceTicketStatus = z.infer<typeof maintenanceTicketStatusSchema>

export const maintenanceTickets = pgTable('maintenance_tickets', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  ticketNumber: text('ticket_number').notNull(),
  unitId: text('unit_id').notNull().references(() => refrigerationUnits.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  status: text('status').notNull().default('draft').$type<MaintenanceTicketStatus>(),
  notes: text('notes'),
  totalCostCents: bigint('total_cost_cents', { mode: 'number' }).notNull().default(0),
  sourceAlarmId: text('source_alarm_id').references((): AnyPgColumn => excursionAlarms.id, { onDelete: 'set null' }),
  closedAt: timestamp('closed_at', { mode: 'string' }),
  ...auditFields,
}, (table) => [
  uniqueIndex('maintenance_tickets_ticket_number_unique').on(table.ticketNumber),
  index('maintenance_tickets_unit_id_idx').on(table.unitId),
  index('maintenance_tickets_status_idx').on(table.status),
  index('maintenance_tickets_unit_status_idx').on(table.unitId, table.status),
  uniqueIndex('maintenance_tickets_source_alarm_id_unique').on(table.sourceAlarmId).where(sql`${table.sourceAlarmId} IS NOT NULL`),
  check('maintenance_tickets_status_check', sql`${table.status} in ('draft', 'open', 'completed', 'cancelled')`),
  check('maintenance_tickets_total_cost_cents_check', sql`${table.totalCostCents} >= 0`),
])

export const maintenanceTicketLines = pgTable('maintenance_ticket_lines', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  ticketId: text('ticket_id').notNull().references(() => maintenanceTickets.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
  description: text('description').notNull(),
  quantity: integer('quantity').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  lineTotalCents: bigint('line_total_cents', { mode: 'number' }).notNull(),
  ...auditFields,
}, (table) => [
  index('maintenance_ticket_lines_ticket_id_idx').on(table.ticketId),
  check('maintenance_ticket_lines_quantity_check', sql`${table.quantity} > 0`),
  check('maintenance_ticket_lines_unit_price_cents_check', sql`${table.unitPriceCents} >= 0`),
  check('maintenance_ticket_lines_line_total_cents_check', sql`${table.lineTotalCents} = ${table.quantity}::bigint * ${table.unitPriceCents}::bigint`),
])

export const maintenanceTicketLineInputSchema = z.strictObject({
  description: z.string().trim().min(1).max(240),
  quantity: z.number().int().min(1).max(100000),
  unitPriceCents: z.number().int().min(0).max(100000000),
})

export const maintenanceTicketLineSelectSchema = z.object({
  id: z.string(),
  ticketId: z.string(),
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

export const maintenanceTicketSelectSchema = z.object({
  id: z.string(),
  ticketNumber: z.string(),
  unitId: z.string(),
  title: z.string(),
  status: maintenanceTicketStatusSchema,
  notes: z.string().nullable(),
  totalCostCents: z.number().int(),
  sourceAlarmId: z.string().nullable(),
  closedAt: z.string().nullable(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const maintenanceTicketCreateSchema = z.strictObject({
  ticketNumber: z.string().trim().min(1).max(32).transform((value) => value.toUpperCase()),
  unitId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200),
  status: z.enum(['draft', 'open']).default('draft'),
  notes: z.string().trim().max(4000).nullable().optional(),
  lines: z.array(maintenanceTicketLineInputSchema).default([]),
})

export const maintenanceTicketUpdateSchema = z.strictObject({
  ticketNumber: z.string().trim().min(1).max(32).transform((value) => value.toUpperCase()).optional(),
  unitId: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  lines: z.array(maintenanceTicketLineInputSchema).optional(),
})

export const maintenanceTicketStatusChangeSchema = z.strictObject({
  status: maintenanceTicketStatusSchema,
})

export const maintenanceTicketListItemSchema = maintenanceTicketSelectSchema.extend({
  unitCode: z.string(),
  unitModelName: z.string(),
  lineCount: z.number().int(),
})

export const maintenanceTicketDetailSchema = maintenanceTicketListItemSchema.extend({
  lines: z.array(maintenanceTicketLineSelectSchema),
})

export const maintenanceTicket = defineEntity('maintenance_tickets', {
  table: maintenanceTickets,
  schemas: {
    create: maintenanceTicketCreateSchema,
    update: maintenanceTicketUpdateSchema,
    select: maintenanceTicketSelectSchema,
  },
})
