import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { cohorts } from '../../cohorts/schema'
import {
  courseCategorySchema,
  courseItemSchema,
  courseLevelSchema,
  courses,
  syllabusModules,
} from '../schema'

const sortColumns = {
  code: courses.code,
  title: courses.title,
  category: courses.category,
  level: courses.level,
  tuitionCents: courses.tuitionCents,
  durationWeeks: courses.durationWeeks,
  createdAt: courses.createdAt,
} as const

const publishedQuerySchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional()

export const GET = list({
  ...requirePermission('read-courses'),
  query: listQuery({
    category: courseCategorySchema.optional(),
    level: courseLevelSchema.optional(),
    published: publishedQuerySchema,
    sort: z.enum(['code', 'title', 'category', 'level', 'tuitionCents', 'durationWeeks', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(courseItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.category) conditions.push(eq(courses.category, state.query.category))
    if (state.query.level) conditions.push(eq(courses.level, state.query.level))
    if (state.query.published !== undefined) conditions.push(eq(courses.published, state.query.published))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(courses.code, pattern),
          ilike(courses.title, pattern),
          ilike(courses.summary, pattern),
          sql`array_to_string(${courses.tags}, ' ') ILIKE ${pattern}`,
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'code']
    const orderBy = state.query.order === 'desc' ? desc(sortCol) : asc(sortCol)

    const [{ total }] = await db.select({ total: count() }).from(courses).where(where)
    const rows = await db
      .select()
      .from(courses)
      .where(where)
      .orderBy(orderBy, asc(courses.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    const courseIds = rows.map((row) => row.id)
    const moduleCountMap = new Map<string, number>()
    const activeCohortCountMap = new Map<string, number>()

    if (courseIds.length > 0) {
      const [moduleCounts, cohortCounts] = await Promise.all([
        db
          .select({ courseId: syllabusModules.courseId, total: count() })
          .from(syllabusModules)
          .where(inArray(syllabusModules.courseId, courseIds))
          .groupBy(syllabusModules.courseId),
        db
          .select({ courseId: cohorts.courseId, total: count() })
          .from(cohorts)
          .where(and(inArray(cohorts.courseId, courseIds), inArray(cohorts.status, ['planned', 'open', 'in_progress'])))
          .groupBy(cohorts.courseId),
      ])
      for (const row of moduleCounts) moduleCountMap.set(row.courseId, row.total)
      for (const row of cohortCounts) activeCohortCountMap.set(row.courseId, row.total)
    }

    return {
      data: rows.map((row) => ({
        ...row,
        moduleCount: moduleCountMap.get(row.id) ?? 0,
        activeCohortCount: activeCohortCountMap.get(row.id) ?? 0,
      })),
      total,
    }
  },
})
