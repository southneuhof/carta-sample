import { sql } from 'drizzle-orm'
import { boolean, check, date, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { courseCategorySchema, courseLevelSchema, courses } from '../courses/schema'
import { auditFields, users } from '../users/schema'

export const cohortStatusSchema = z.enum(['planned', 'open', 'in_progress', 'completed'])
export type CohortStatus = z.infer<typeof cohortStatusSchema>

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/

export const cohorts = pgTable('cohorts', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  code: text('code').notNull(),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'restrict' }),
  instructorUserId: text('instructor_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }).notNull(),
  scheduleSummary: text('schedule_summary').notNull(),
  capacity: integer('capacity').notNull(),
  registrationOpen: boolean('registration_open').notNull().default(true),
  status: text('status').notNull().default('planned').$type<CohortStatus>(),
  ...auditFields,
}, (table) => [
  uniqueIndex('cohorts_code_unique').on(table.code),
  index('cohorts_course_id_idx').on(table.courseId),
  index('cohorts_instructor_user_id_idx').on(table.instructorUserId),
  index('cohorts_status_idx').on(table.status),
  index('cohorts_start_date_idx').on(table.startDate),
  check('cohorts_status_check', sql`${table.status} in ('planned', 'open', 'in_progress', 'completed')`),
  check('cohorts_capacity_check', sql`${table.capacity} >= 1`),
  check('cohorts_date_order_check', sql`${table.endDate} >= ${table.startDate}`),
])

export const cohortSelectSchema = z.object({
  id: z.string(),
  code: z.string(),
  courseId: z.string(),
  instructorUserId: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  scheduleSummary: z.string(),
  capacity: z.number().int(),
  registrationOpen: z.boolean(),
  status: cohortStatusSchema,
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const cohortItemSchema = cohortSelectSchema.extend({
  courseCode: z.string(),
  courseTitle: z.string(),
  instructorName: z.string(),
  confirmedCount: z.number().int(),
  pendingCount: z.number().int(),
  waitlistedCount: z.number().int(),
  seatsRemaining: z.number().int(),
})

export const publicCohortItemSchema = z.object({
  id: z.string(),
  code: z.string(),
  courseId: z.string(),
  courseCode: z.string(),
  courseTitle: z.string(),
  courseCategory: courseCategorySchema,
  courseLevel: courseLevelSchema,
  durationWeeks: z.number().int(),
  tuitionCents: z.number().int(),
  startDate: z.string(),
  endDate: z.string(),
  scheduleSummary: z.string(),
  capacity: z.number().int(),
  confirmedCount: z.number().int(),
  seatsRemaining: z.number().int(),
  instructorName: z.string(),
})

export const instructorOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
})

export const cohortCreateSchema = z.strictObject({
  code: z.string().trim().min(1).max(32),
  courseId: z.string().trim().min(1),
  instructorUserId: z.string().trim().min(1),
  startDate: z.string().regex(isoDatePattern, 'Use YYYY-MM-DD format.'),
  endDate: z.string().regex(isoDatePattern, 'Use YYYY-MM-DD format.'),
  scheduleSummary: z.string().trim().min(1).max(160),
  capacity: z.number().int().min(1).max(500),
  registrationOpen: z.boolean().default(true),
  status: cohortStatusSchema.default('planned'),
}).superRefine((data, ctx) => {
  if (data.endDate < data.startDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date must be on or after start date.' })
  }
})

export const cohortUpdateSchema = z.strictObject({
  code: z.string().trim().min(1).max(32).optional(),
  courseId: z.string().trim().min(1).optional(),
  instructorUserId: z.string().trim().min(1).optional(),
  startDate: z.string().regex(isoDatePattern, 'Use YYYY-MM-DD format.').optional(),
  endDate: z.string().regex(isoDatePattern, 'Use YYYY-MM-DD format.').optional(),
  scheduleSummary: z.string().trim().min(1).max(160).optional(),
  capacity: z.number().int().min(1).max(500).optional(),
  registrationOpen: z.boolean().optional(),
  status: cohortStatusSchema.optional(),
}).superRefine((data, ctx) => {
  if (data.startDate && data.endDate && data.endDate < data.startDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date must be on or after start date.' })
  }
})

export const cohort = defineEntity('cohorts', {
  table: cohorts,
  schemas: {
    create: cohortCreateSchema,
    update: cohortUpdateSchema,
    select: cohortSelectSchema,
  },
})
