import { sql } from 'drizzle-orm'
import { check, date, index, pgTable, text } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { cohorts } from '../cohorts/schema'
import { auditFields } from '../users/schema'

export const sessionStatusSchema = z.enum(['scheduled', 'completed', 'cancelled'])
export type SessionStatus = z.infer<typeof sessionStatusSchema>

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/
const hhmmPattern = /^([01]\d|2[0-3]):[0-5]\d$/

function normalizeTimeInput(value: string): string {
  const trimmed = value.trim()
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(trimmed)
  return match ? `${match[1]}:${match[2]}` : trimmed
}

const timeFieldSchema = z.string().transform(normalizeTimeInput).pipe(z.string().regex(hhmmPattern, 'Use HH:mm format.'))

export const cohortSessions = pgTable('cohort_sessions', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  cohortId: text('cohort_id').notNull().references(() => cohorts.id, { onDelete: 'cascade' }),
  sessionDate: date('session_date', { mode: 'string' }).notNull(),
  startTime: text('start_time').notNull(),
  endTime: text('end_time').notNull(),
  topic: text('topic').notNull(),
  room: text('room').notNull(),
  status: text('status').notNull().default('scheduled').$type<SessionStatus>(),
  ...auditFields,
}, (table) => [
  index('cohort_sessions_cohort_id_idx').on(table.cohortId),
  index('cohort_sessions_session_date_idx').on(table.sessionDate),
  index('cohort_sessions_status_idx').on(table.status),
  check('cohort_sessions_status_check', sql`${table.status} in ('scheduled', 'completed', 'cancelled')`),
  check('cohort_sessions_time_order_check', sql`${table.endTime} > ${table.startTime}`),
])

export const sessionSelectSchema = z.object({
  id: z.string(),
  cohortId: z.string(),
  sessionDate: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  topic: z.string(),
  room: z.string(),
  status: sessionStatusSchema,
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const sessionItemSchema = sessionSelectSchema.extend({
  cohortCode: z.string(),
  courseId: z.string(),
  courseTitle: z.string(),
  instructorName: z.string(),
})

export const sessionCreateSchema = z.strictObject({
  cohortId: z.string().trim().min(1),
  sessionDate: z.string().regex(isoDatePattern, 'Use YYYY-MM-DD format.'),
  startTime: timeFieldSchema,
  endTime: timeFieldSchema,
  topic: z.string().trim().min(1).max(200),
  room: z.string().trim().min(1).max(120),
}).superRefine((data, ctx) => {
  if (data.endTime <= data.startTime) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'End time must be after start time.' })
  }
})

export const sessionUpdateSchema = z.strictObject({
  cohortId: z.string().trim().min(1).optional(),
  sessionDate: z.string().regex(isoDatePattern, 'Use YYYY-MM-DD format.').optional(),
  startTime: timeFieldSchema.optional(),
  endTime: timeFieldSchema.optional(),
  topic: z.string().trim().min(1).max(200).optional(),
  room: z.string().trim().min(1).max(120).optional(),
}).superRefine((data, ctx) => {
  if (data.startTime && data.endTime && data.endTime <= data.startTime) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'End time must be after start time.' })
  }
})

export const sessionStatusChangeSchema = z.strictObject({
  status: z.enum(['completed', 'cancelled']),
})

export const cohortSession = defineEntity('cohort_sessions', {
  table: cohortSessions,
  schemas: {
    create: sessionCreateSchema,
    update: sessionUpdateSchema,
    select: sessionSelectSchema,
  },
})
