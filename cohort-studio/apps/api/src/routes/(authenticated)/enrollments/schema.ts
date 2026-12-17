import { sql } from 'drizzle-orm'
import { check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { cohorts } from '../cohorts/schema'
import { courseLevelSchema } from '../courses/schema'
import { auditFields, users } from '../users/schema'

export const enrollmentStatusSchema = z.enum(['pending', 'confirmed', 'waitlisted', 'completed', 'withdrawn'])
export type EnrollmentStatus = z.infer<typeof enrollmentStatusSchema>

export const experienceLevelSchema = courseLevelSchema
export type ExperienceLevel = z.infer<typeof experienceLevelSchema>

export const enrollments = pgTable('enrollments', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  referenceCode: text('reference_code').notNull(),
  cohortId: text('cohort_id').notNull().references(() => cohorts.id, { onDelete: 'restrict' }),
  studentName: text('student_name').notNull(),
  studentEmail: text('student_email').notNull(),
  studentPhone: text('student_phone'),
  experienceLevel: text('experience_level').notNull().$type<ExperienceLevel>(),
  scholarshipNote: text('scholarship_note'),
  status: text('status').notNull().default('pending').$type<EnrollmentStatus>(),
  attendancePercent: integer('attendance_percent').notNull().default(0),
  reviewNotes: text('review_notes'),
  reviewedByUserId: text('reviewed_by_user_id').references(() => users.id),
  reviewedAt: timestamp('reviewed_at', { mode: 'string' }),
  ...auditFields,
}, (table) => [
  uniqueIndex('enrollments_reference_code_unique').on(table.referenceCode),
  index('enrollments_cohort_id_idx').on(table.cohortId),
  index('enrollments_status_idx').on(table.status),
  index('enrollments_cohort_status_idx').on(table.cohortId, table.status),
  index('enrollments_experience_level_idx').on(table.experienceLevel),
  check('enrollments_experience_level_check', sql`${table.experienceLevel} in ('beginner', 'intermediate', 'advanced')`),
  check('enrollments_status_check', sql`${table.status} in ('pending', 'confirmed', 'waitlisted', 'completed', 'withdrawn')`),
  check('enrollments_attendance_percent_check', sql`${table.attendancePercent} >= 0 and ${table.attendancePercent} <= 100`),
])

export const enrollmentSelectSchema = z.object({
  id: z.string(),
  referenceCode: z.string(),
  cohortId: z.string(),
  studentName: z.string(),
  studentEmail: z.string(),
  studentPhone: z.string().nullable(),
  experienceLevel: experienceLevelSchema,
  scholarshipNote: z.string().nullable(),
  status: enrollmentStatusSchema,
  attendancePercent: z.number().int(),
  reviewNotes: z.string().nullable(),
  reviewedByUserId: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const enrollmentItemSchema = enrollmentSelectSchema.extend({
  cohortCode: z.string(),
  courseId: z.string(),
  courseCode: z.string(),
  courseTitle: z.string(),
  cohortCapacity: z.number().int(),
  cohortConfirmedCount: z.number().int(),
  cohortSeatsRemaining: z.number().int(),
  reviewedByName: z.string().nullable(),
})

export const enrollmentCreateSchema = z.strictObject({
  cohortId: z.string().trim().min(1),
  studentName: z.string().trim().min(1).max(160),
  studentEmail: z.string().trim().email().max(254),
  studentPhone: z.string().trim().max(40).nullable().optional(),
  experienceLevel: experienceLevelSchema,
  scholarshipNote: z.string().trim().max(1000).nullable().optional(),
  reviewNotes: z.string().trim().max(2000).nullable().optional(),
})

export const enrollmentUpdateSchema = z.strictObject({
  studentName: z.string().trim().min(1).max(160).optional(),
  studentEmail: z.string().trim().email().max(254).optional(),
  studentPhone: z.string().trim().max(40).nullable().optional(),
  experienceLevel: experienceLevelSchema.optional(),
  scholarshipNote: z.string().trim().max(1000).nullable().optional(),
  attendancePercent: z.number().int().min(0).max(100).optional(),
  reviewNotes: z.string().trim().max(2000).nullable().optional(),
})

export const enrollmentStatusActionSchema = z.strictObject({
  action: z.enum(['confirm', 'waitlist', 'complete', 'withdraw']),
  attendancePercent: z.number().int().min(0).max(100).optional(),
  reviewNotes: z.string().trim().max(2000).nullable().optional(),
})

export const publicEnrollmentCreateSchema = z.strictObject({
  cohortId: z.string().trim().min(1),
  studentName: z.string().trim().min(1).max(160),
  studentEmail: z.string().trim().email().max(254),
  studentPhone: z.string().trim().max(40).nullable().optional(),
  experienceLevel: experienceLevelSchema,
  scholarshipNote: z.string().trim().max(1000).nullable().optional(),
})

export const publicEnrollmentReceiptSchema = z.object({
  referenceCode: z.string(),
  status: z.literal('pending'),
  cohortCode: z.string(),
  courseTitle: z.string(),
  createdAt: z.string(),
})

export const enrollment = defineEntity('enrollments', {
  table: enrollments,
  schemas: {
    create: enrollmentCreateSchema,
    update: enrollmentUpdateSchema,
    select: enrollmentSelectSchema,
  },
})
