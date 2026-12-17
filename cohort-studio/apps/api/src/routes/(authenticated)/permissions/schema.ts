import { boolean, pgTable, text } from 'drizzle-orm/pg-core'
import { createSelectSchema } from 'drizzle-orm/zod'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { auditFields } from '../users/schema'

export const permissions = pgTable('permissions', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  permissionCode: text('permission_code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  active: boolean('active').notNull().default(true),
  ...auditFields,
})

export const permissionSelectSchema = createSelectSchema(permissions).pick({
  id: true, permissionCode: true, name: true, description: true, active: true,
  createdByUserId: true, updatedByUserId: true, createdAt: true, updatedAt: true,
})

export const permission = defineEntity('permissions', {
  table: permissions,
  schemas: { select: permissionSelectSchema },
})
