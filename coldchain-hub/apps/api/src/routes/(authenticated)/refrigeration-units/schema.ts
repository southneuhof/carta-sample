import { sql } from 'drizzle-orm'
import { check, date, index, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { storageZones } from '../storage-zones/schema'
import { auditFields } from '../users/schema'

export const refrigerationUnitStatusSchema = z.enum(['online', 'in_service', 'retired'])
export type RefrigerationUnitStatus = z.infer<typeof refrigerationUnitStatusSchema>

export const refrigerationUnits = pgTable('refrigeration_units', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  code: text('code').notNull(),
  modelName: text('model_name').notNull(),
  storageZoneId: text('storage_zone_id').references(() => storageZones.id, { onDelete: 'set null' }),
  nextCalibrationDueDate: date('next_calibration_due_date', { mode: 'string' }).notNull(),
  sensorTags: text('sensor_tags').array().notNull().default(sql`'{}'::text[]`),
  specSummary: text('spec_summary'),
  status: text('status').notNull().default('online').$type<RefrigerationUnitStatus>(),
  ...auditFields,
}, (table) => [
  uniqueIndex('refrigeration_units_code_unique').on(table.code),
  index('refrigeration_units_storage_zone_id_idx').on(table.storageZoneId),
  index('refrigeration_units_next_calibration_due_date_idx').on(table.nextCalibrationDueDate),
  index('refrigeration_units_status_idx').on(table.status),
  check('refrigeration_units_status_check', sql`${table.status} in ('online', 'in_service', 'retired')`),
])

const sensorTagsInputSchema = z.array(z.string().trim().min(1).max(48)).max(30).transform((tags) => {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of tags) {
    if (!seen.has(tag)) {
      seen.add(tag)
      result.push(tag)
    }
  }
  return result
})

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be a YYYY-MM-DD date.')

export const refrigerationUnitSelectSchema = z.object({
  id: z.string(),
  code: z.string(),
  modelName: z.string(),
  storageZoneId: z.string().nullable(),
  nextCalibrationDueDate: z.string(),
  sensorTags: z.array(z.string()),
  specSummary: z.string().nullable(),
  status: refrigerationUnitStatusSchema,
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const refrigerationUnitCreateSchema = z.strictObject({
  code: z.string().trim().min(1).max(32).transform((value) => value.toUpperCase()),
  modelName: z.string().trim().min(1).max(160),
  storageZoneId: z.string().trim().min(1),
  nextCalibrationDueDate: isoDateSchema,
  sensorTags: sensorTagsInputSchema.default([]),
  specSummary: z.string().trim().max(2000).nullable().optional(),
  specFileContent: z.string().optional(),
})

export const refrigerationUnitUpdateSchema = z.strictObject({
  code: z.string().trim().min(1).max(32).transform((value) => value.toUpperCase()).optional(),
  modelName: z.string().trim().min(1).max(160).optional(),
  storageZoneId: z.string().trim().min(1).nullable().optional(),
  nextCalibrationDueDate: isoDateSchema.optional(),
  sensorTags: sensorTagsInputSchema.optional(),
  specSummary: z.string().trim().max(2000).nullable().optional(),
  specFileContent: z.string().optional(),
})

export const refrigerationUnitStatusChangeSchema = z.strictObject({
  status: refrigerationUnitStatusSchema,
})

export const refrigerationUnitListItemSchema = refrigerationUnitSelectSchema.extend({
  storageZoneCode: z.string().nullable(),
  storageZoneName: z.string().nullable(),
})

export const refrigerationUnitDetailSchema = refrigerationUnitListItemSchema.extend({
  openTicketCount: z.number().int(),
  totalTicketCount: z.number().int(),
  scheduledInspectionCount: z.number().int(),
})

export const refrigerationUnit = defineEntity('refrigeration_units', {
  table: refrigerationUnits,
  schemas: {
    create: refrigerationUnitCreateSchema,
    update: refrigerationUnitUpdateSchema,
    select: refrigerationUnitSelectSchema,
  },
})
