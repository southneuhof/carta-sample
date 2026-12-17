import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import { z } from 'zod/v4'
import { defineEntity } from '@southneuhof/sprindle/entity'
import { auditFields } from '../users/schema'

export const courseCategorySchema = z.enum(['design', 'engineering', 'craft', 'leadership'])
export type CourseCategory = z.infer<typeof courseCategorySchema>

export const courseLevelSchema = z.enum(['beginner', 'intermediate', 'advanced'])
export type CourseLevel = z.infer<typeof courseLevelSchema>

export const courseCoverToneSchema = z.enum(['plum', 'terracotta', 'sage', 'indigo', 'amber'])
export type CourseCoverTone = z.infer<typeof courseCoverToneSchema>

export const courses = pgTable('courses', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  code: text('code').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().$type<CourseCategory>(),
  level: text('level').notNull().$type<CourseLevel>(),
  tuitionCents: integer('tuition_cents').notNull(),
  durationWeeks: integer('duration_weeks').notNull(),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  coverTone: text('cover_tone').notNull().default('indigo').$type<CourseCoverTone>(),
  summary: text('summary').notNull(),
  published: boolean('published').notNull().default(false),
  ...auditFields,
}, (table) => [
  uniqueIndex('courses_code_unique').on(table.code),
  index('courses_category_idx').on(table.category),
  index('courses_level_idx').on(table.level),
  index('courses_published_idx').on(table.published),
  check('courses_category_check', sql`${table.category} in ('design', 'engineering', 'craft', 'leadership')`),
  check('courses_level_check', sql`${table.level} in ('beginner', 'intermediate', 'advanced')`),
  check('courses_cover_tone_check', sql`${table.coverTone} in ('plum', 'terracotta', 'sage', 'indigo', 'amber')`),
  check('courses_tuition_cents_check', sql`${table.tuitionCents} >= 0`),
  check('courses_duration_weeks_check', sql`${table.durationWeeks} >= 1`),
])

export const syllabusModules = pgTable('syllabus_modules', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  courseId: text('course_id').notNull().references(() => courses.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
  title: text('title').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  summary: text('summary'),
  ...auditFields,
}, (table) => [
  index('syllabus_modules_course_id_idx').on(table.courseId),
  index('syllabus_modules_course_sort_idx').on(table.courseId, table.sortOrder),
  check('syllabus_modules_sort_order_check', sql`${table.sortOrder} >= 0`),
  check('syllabus_modules_duration_minutes_check', sql`${table.durationMinutes} >= 15`),
])

export const courseSelectSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  category: courseCategorySchema,
  level: courseLevelSchema,
  tuitionCents: z.number().int(),
  durationWeeks: z.number().int(),
  tags: z.array(z.string()),
  coverTone: courseCoverToneSchema,
  summary: z.string(),
  published: z.boolean(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const courseItemSchema = courseSelectSchema.extend({
  moduleCount: z.number().int(),
  activeCohortCount: z.number().int(),
})

export const courseCreateSchema = z.strictObject({
  code: z.string().trim().min(1).max(32),
  title: z.string().trim().min(1).max(160),
  category: courseCategorySchema,
  level: courseLevelSchema,
  tuitionCents: z.number().int().min(0).max(50_000_000),
  durationWeeks: z.number().int().min(1).max(52),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  coverTone: courseCoverToneSchema.default('indigo'),
  summary: z.string().trim().min(1).max(2000),
  published: z.boolean().default(false),
})

export const courseUpdateSchema = courseCreateSchema.partial()

export const syllabusModuleSelectSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  sortOrder: z.number().int(),
  title: z.string(),
  durationMinutes: z.number().int(),
  summary: z.string().nullable(),
  createdByUserId: z.string().nullable(),
  updatedByUserId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const syllabusModuleCreateSchema = z.strictObject({
  title: z.string().trim().min(1).max(160),
  durationMinutes: z.number().int().min(15).max(1440),
  summary: z.string().trim().max(1000).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
})

export const syllabusModuleUpdateSchema = z.strictObject({
  title: z.string().trim().min(1).max(160).optional(),
  durationMinutes: z.number().int().min(15).max(1440).optional(),
  summary: z.string().trim().max(1000).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
})

export const syllabusModuleReorderSchema = z.strictObject({
  moduleIds: z.array(z.string().trim().min(1)).min(1),
})

export const course = defineEntity('courses', {
  table: courses,
  schemas: {
    create: courseCreateSchema,
    update: courseUpdateSchema,
    select: courseSelectSchema,
  },
})

export const syllabusModule = defineEntity('syllabus_modules', {
  table: syllabusModules,
  schemas: {
    create: syllabusModuleCreateSchema,
    update: syllabusModuleUpdateSchema,
    select: syllabusModuleSelectSchema,
  },
})
