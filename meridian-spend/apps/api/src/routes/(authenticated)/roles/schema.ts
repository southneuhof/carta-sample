import { boolean, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { createSelectSchema } from 'drizzle-orm/zod'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { permissions, permissionSelectSchema } from '../permissions/schema'
import { auditFields, users } from '../users/schema'

export const roles = pgTable('roles', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  roleCode: text('role_code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  active: boolean('active').notNull().default(true),
  ...auditFields,
})

export const rolePermissions = pgTable('role_permissions', {
  roleId: text('role_id').notNull().references(() => roles.id, { onDelete: 'cascade' }),
  permissionId: text('permission_id').notNull().references(() => permissions.id, { onDelete: 'restrict' }),
  active: boolean('active').notNull().default(true),
  ...auditFields,
}, (table) => [primaryKey({ columns: [table.roleId, table.permissionId] })])

export const roleAssignments = pgTable('role_assignments', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  roleId: text('role_id').notNull().references(() => roles.id, { onDelete: 'restrict' }),
  active: boolean('active').notNull().default(true),
  ...auditFields,
}, (table) => [
  uniqueIndex('role_assignments_user_role_idx').on(table.userId, table.roleId),
])

export const roleSelectSchema = createSelectSchema(roles).pick({
  id: true, roleCode: true, name: true, description: true, active: true,
  createdByUserId: true, updatedByUserId: true, createdAt: true, updatedAt: true,
})

export const roleCreateSchema = roleSelectSchema.pick({ roleCode: true, name: true, description: true, active: true }).partial({ description: true, active: true })
export const roleUpdateSchema = roleCreateSchema.partial()

export const rolePermissionSchema = permissionSelectSchema.pick({ id: true, permissionCode: true, name: true, description: true })
  .extend({ assigned: z.boolean() })

export const role = defineEntity('roles', {
  table: roles,
  schemas: { create: roleCreateSchema, update: roleUpdateSchema, select: roleSelectSchema },
})
