import { sql } from 'drizzle-orm'
import { type AnyPgColumn, boolean, check, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { auditFields } from '../users/schema'

export const storageZones = pgTable('storage_zones', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  code: text('code').notNull(),
  name: text('name').notNull(),
  parentZoneId: text('parent_zone_id').references((): AnyPgColumn => storageZones.id, { onDelete: 'set null' }),
  palletCapacity: integer('pallet_capacity').notNull(),
  active: boolean('active').notNull().default(true),
  ...auditFields,
}, (table) => [
  uniqueIndex('storage_zones_code_unique').on(table.code),
  index('storage_zones_parent_zone_id_idx').on(table.parentZoneId),
  check('storage_zones_pallet_capacity_check', sql`${table.palletCapacity} >= 0`),
  check('storage_zones_not_self_parent_check', sql`${table.parentZoneId} IS NULL OR ${table.parentZoneId} <> ${table.id}`),
])

export const storageZoneSelectSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  parentZoneId: z.string().nullable(),
  palletCapacity: z.number().int(),
  active: z.boolean(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const storageZoneCreateSchema = z.strictObject({
  code: z.string().trim().min(1).max(32).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1).max(160),
  parentZoneId: z.string().trim().min(1).nullable().optional(),
  palletCapacity: z.number().int().min(0),
  active: z.boolean().optional(),
})

export const storageZoneUpdateSchema = z.strictObject({
  code: z.string().trim().min(1).max(32).transform((value) => value.toUpperCase()).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  parentZoneId: z.string().trim().min(1).nullable().optional(),
  palletCapacity: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
})

export const storageZoneItemSchema = storageZoneSelectSchema.extend({
  parentZoneCode: z.string().nullable(),
  parentZoneName: z.string().nullable(),
  directActiveUnitCount: z.number().int(),
  rolledUpPalletCapacity: z.number().int(),
  rolledUpActiveUnitCount: z.number().int(),
})

export const storageZoneListContextSchema = z.object({
  totalPalletCapacity: z.number().int(),
  totalActiveUnitCount: z.number().int(),
})

export const storageZone = defineEntity('storage_zones', {
  table: storageZones,
  schemas: {
    create: storageZoneCreateSchema,
    update: storageZoneUpdateSchema,
    select: storageZoneSelectSchema,
  },
})
