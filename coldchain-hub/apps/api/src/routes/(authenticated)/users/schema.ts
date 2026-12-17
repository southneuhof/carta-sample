import { sql } from 'drizzle-orm'
import { boolean, check, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { storedAssetSchema } from '../../../storage/assets'

export const userStatusCodeSchema = z.enum(['active', 'non_active', 'expired', 'expiring_soon'])
export type UserStatusCode = z.infer<typeof userStatusCodeSchema>

export const users = pgTable('users', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  statusCode: text('status_code').notNull().default('active').$type<UserStatusCode>(),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
}, (table) => [check('users_status_code_check', sql`${table.statusCode} in ('active', 'non_active', 'expired', 'expiring_soon')`)])

export const auditFields = {
  createdByUserId: text('created_by_user_id').references(() => users.id),
  updatedByUserId: text('updated_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
}

export const userSelectSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  image: z.union([storedAssetSchema, z.string()]).nullable(),
  statusCode: userStatusCodeSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const userCreateSchema = userSelectSchema.pick({ name: true, email: true, statusCode: true }).partial({ statusCode: true })
export const userUpdateSchema = userCreateSchema.omit({ email: true }).partial()

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email(),
  password: z.string().min(8).max(200),
  roleIds: z.array(z.string().trim().min(1)).min(1).superRefine((ids, context) => {
    if (new Set(ids).size !== ids.length) context.addIssue({ code: z.ZodIssueCode.custom, message: 'Roles must be unique.' })
  }),
})

export const user = defineEntity('users', {
  table: users,
  schemas: {
    create: userCreateSchema,
    update: userUpdateSchema,
    select: userSelectSchema.extend({ image: z.string().nullable() }),
  },
})
