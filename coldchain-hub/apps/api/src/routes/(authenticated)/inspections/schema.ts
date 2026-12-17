import { sql } from 'drizzle-orm'
import { check, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { refrigerationUnits } from '../refrigeration-units/schema'
import { auditFields, users } from '../users/schema'

export const inspectionStatusSchema = z.enum(['scheduled', 'completed', 'cancelled'])
export type InspectionStatus = z.infer<typeof inspectionStatusSchema>

export const inspections = pgTable('inspections', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  unitId: text('unit_id').notNull().references(() => refrigerationUnits.id, { onDelete: 'restrict' }),
  inspectorUserId: text('inspector_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  startsAt: timestamp('starts_at', { withTimezone: true, mode: 'string' }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true, mode: 'string' }).notNull(),
  checklistNotes: text('checklist_notes'),
  status: text('status').notNull().default('scheduled').$type<InspectionStatus>(),
  ...auditFields,
}, (table) => [
  index('inspections_unit_id_idx').on(table.unitId),
  index('inspections_inspector_user_id_idx').on(table.inspectorUserId),
  index('inspections_starts_at_idx').on(table.startsAt),
  index('inspections_status_idx').on(table.status),
  index('inspections_unit_window_scheduled_idx').on(table.unitId, table.startsAt, table.endsAt).where(sql`${table.status} = 'scheduled'`),
  index('inspections_inspector_window_scheduled_idx').on(table.inspectorUserId, table.startsAt, table.endsAt).where(sql`${table.status} = 'scheduled'`),
  check('inspections_status_check', sql`${table.status} in ('scheduled', 'completed', 'cancelled')`),
  check('inspections_window_order_check', sql`${table.endsAt} > ${table.startsAt}`),
])

export const inspectionSelectSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  inspectorUserId: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  checklistNotes: z.string().nullable(),
  status: inspectionStatusSchema,
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const utcIsoDatetimeSchema = z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString())

export const inspectionCreateSchema = z.strictObject({
  unitId: z.string().trim().min(1),
  inspectorUserId: z.string().trim().min(1),
  startsAt: utcIsoDatetimeSchema,
  endsAt: utcIsoDatetimeSchema,
  checklistNotes: z.string().trim().max(2000).nullable().optional(),
}).superRefine((data, ctx) => {
  if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endsAt'], message: 'End time must be after start time.' })
  }
})

export const inspectionUpdateSchema = z.strictObject({
  unitId: z.string().trim().min(1).optional(),
  inspectorUserId: z.string().trim().min(1).optional(),
  startsAt: utcIsoDatetimeSchema.optional(),
  endsAt: utcIsoDatetimeSchema.optional(),
  checklistNotes: z.string().trim().max(2000).nullable().optional(),
}).superRefine((data, ctx) => {
  if (data.startsAt && data.endsAt && new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endsAt'], message: 'End time must be after start time.' })
  }
})

export const inspectionStatusChangeSchema = z.strictObject({
  status: z.enum(['completed', 'cancelled']),
})

export const inspectionItemSchema = inspectionSelectSchema.extend({
  unitCode: z.string(),
  unitModelName: z.string(),
  inspectorName: z.string(),
  inspectorEmail: z.string(),
})

export const inspectorOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
})

export const inspection = defineEntity('inspections', {
  table: inspections,
  schemas: {
    create: inspectionCreateSchema,
    update: inspectionUpdateSchema,
    select: inspectionSelectSchema,
  },
})
