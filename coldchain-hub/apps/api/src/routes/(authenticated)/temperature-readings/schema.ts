import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, numeric, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { refrigerationUnits } from '../refrigeration-units/schema'
import { auditFields, users } from '../users/schema'

export const temperatureReadings = pgTable('temperature_readings', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  unitId: text('unit_id').notNull().references(() => refrigerationUnits.id, { onDelete: 'restrict' }),
  sequenceNumber: integer('sequence_number').notNull(),
  temperatureC: numeric('temperature_c', { precision: 6, scale: 2 }).notNull(),
  isExcursion: boolean('is_excursion').notNull(),
  notes: text('notes'),
  recordedAt: timestamp('recorded_at', { mode: 'string' }).notNull().defaultNow(),
  voidedAt: timestamp('voided_at', { mode: 'string' }),
  voidedByUserId: text('voided_by_user_id').references(() => users.id),
  voidReason: text('void_reason'),
  ...auditFields,
}, (table) => [
  index('temperature_readings_unit_id_idx').on(table.unitId),
  uniqueIndex('temperature_readings_unit_sequence_unique').on(table.unitId, table.sequenceNumber),
  check('temperature_readings_sequence_number_check', sql`${table.sequenceNumber} >= 1`),
  check(
    'temperature_readings_void_consistency_check',
    sql`(${table.voidedAt} IS NULL AND ${table.voidedByUserId} IS NULL AND ${table.voidReason} IS NULL) OR (${table.voidedAt} IS NOT NULL AND ${table.voidReason} IS NOT NULL AND length(trim(${table.voidReason})) > 0)`,
  ),
])

export const temperatureReadingSelectSchema = z.object({
  id: z.string(),
  unitId: z.string(),
  sequenceNumber: z.number().int(),
  temperatureC: z.number(),
  isExcursion: z.boolean(),
  notes: z.string().nullable(),
  recordedAt: z.string(),
  voidedAt: z.string().nullable(),
  voidedByUserId: z.string().nullable(),
  voidReason: z.string().nullable(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const temperatureReadingCreateSchema = z.strictObject({
  unitId: z.string().trim().min(1),
  temperatureC: z.number().min(-100).max(100),
  notes: z.string().trim().max(1000).nullable().optional(),
})

export const temperatureReadingVoidSchema = z.strictObject({
  reason: z.string().trim().min(1).max(500),
})

export const temperatureReadingItemSchema = temperatureReadingSelectSchema.extend({
  unitCode: z.string(),
  unitModelName: z.string(),
  voidedByName: z.string().nullable(),
})

export const temperatureReadingListContextSchema = z.object({
  activeReadingCount: z.number().int(),
  activeExcursionCount: z.number().int(),
  voidedReadingCount: z.number().int(),
})

export const temperatureReading = defineEntity('temperature_readings', {
  table: temperatureReadings,
  schemas: {
    create: temperatureReadingCreateSchema,
    update: temperatureReadingVoidSchema,
    select: temperatureReadingSelectSchema,
  },
})
