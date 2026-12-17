import { sql } from 'drizzle-orm'
import { type AnyPgColumn, check, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { maintenanceTickets } from '../maintenance-tickets/schema'
import { refrigerationUnits } from '../refrigeration-units/schema'
import { users } from '../users/schema'

export const alarmSeveritySchema = z.enum(['advisory', 'critical'])
export type AlarmSeverity = z.infer<typeof alarmSeveritySchema>

export const alarmStatusSchema = z.enum(['new', 'converted', 'dismissed'])
export type AlarmStatus = z.infer<typeof alarmStatusSchema>

export const excursionAlarms = pgTable('excursion_alarms', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  referenceCode: text('reference_code').notNull(),
  reporterName: text('reporter_name').notNull(),
  reporterEmail: text('reporter_email').notNull(),
  reporterPhone: text('reporter_phone'),
  unitCode: text('unit_code').notNull(),
  resolvedUnitId: text('resolved_unit_id').references(() => refrigerationUnits.id, { onDelete: 'set null' }),
  bayLocation: text('bay_location'),
  severity: text('severity').notNull().$type<AlarmSeverity>(),
  summary: text('summary').notNull(),
  status: text('status').notNull().default('new').$type<AlarmStatus>(),
  triagedByUserId: text('triaged_by_user_id').references(() => users.id),
  triagedAt: timestamp('triaged_at', { mode: 'string' }),
  dismissReason: text('dismiss_reason'),
  convertedTicketId: text('converted_ticket_id').references((): AnyPgColumn => maintenanceTickets.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('excursion_alarms_reference_code_unique').on(table.referenceCode),
  index('excursion_alarms_resolved_unit_id_idx').on(table.resolvedUnitId),
  index('excursion_alarms_severity_idx').on(table.severity),
  index('excursion_alarms_status_idx').on(table.status),
  check('excursion_alarms_severity_check', sql`${table.severity} in ('advisory', 'critical')`),
  check('excursion_alarms_status_check', sql`${table.status} in ('new', 'converted', 'dismissed')`),
  check(
    'excursion_alarms_critical_contact_check',
    sql`${table.severity} <> 'critical' OR (${table.reporterPhone} IS NOT NULL AND length(trim(${table.reporterPhone})) > 0 AND ${table.bayLocation} IS NOT NULL AND length(trim(${table.bayLocation})) > 0)`,
  ),
])

export const excursionAlarmSelectSchema = z.object({
  id: z.string(),
  referenceCode: z.string(),
  reporterName: z.string(),
  reporterEmail: z.string(),
  reporterPhone: z.string().nullable(),
  unitCode: z.string(),
  resolvedUnitId: z.string().nullable(),
  bayLocation: z.string().nullable(),
  severity: alarmSeveritySchema,
  summary: z.string(),
  status: alarmStatusSchema,
  triagedByUserId: z.string().nullable(),
  triagedAt: z.string().nullable(),
  dismissReason: z.string().nullable(),
  convertedTicketId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const excursionAlarmItemSchema = excursionAlarmSelectSchema.extend({
  resolvedUnitCode: z.string().nullable(),
  resolvedUnitModelName: z.string().nullable(),
  convertedTicketNumber: z.string().nullable(),
  triagedByName: z.string().nullable(),
})

export const publicExcursionAlarmCreateSchema = z.strictObject({
  reporterName: z.string().trim().min(1).max(160),
  reporterEmail: z.string().trim().email().max(254),
  reporterPhone: z.string().trim().max(40).nullable().optional(),
  unitCode: z.string().trim().min(1).max(32).transform((value) => value.toUpperCase()),
  bayLocation: z.string().trim().max(120).nullable().optional(),
  severity: alarmSeveritySchema,
  summary: z.string().trim().min(1).max(2000),
}).superRefine((data, ctx) => {
  if (data.severity === 'critical') {
    if (!data.reporterPhone || data.reporterPhone.trim().length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reporterPhone'], message: 'Phone number is required for critical alarms.' })
    }
    if (!data.bayLocation || data.bayLocation.trim().length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['bayLocation'], message: 'Bay location is required for critical alarms.' })
    }
  }
})

export const publicExcursionAlarmReceiptSchema = z.object({
  referenceCode: z.string(),
  status: z.literal('new'),
  severity: alarmSeveritySchema,
  createdAt: z.string(),
})

export const dismissExcursionAlarmSchema = z.strictObject({
  dismissReason: z.string().trim().max(500).nullable().optional(),
})

export const convertExcursionAlarmSchema = z.strictObject({
  unitId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
})

export const excursionAlarm = defineEntity('excursion_alarms', {
  table: excursionAlarms,
  schemas: {
    create: publicExcursionAlarmCreateSchema,
    update: dismissExcursionAlarmSchema,
    select: excursionAlarmSelectSchema,
  },
})
