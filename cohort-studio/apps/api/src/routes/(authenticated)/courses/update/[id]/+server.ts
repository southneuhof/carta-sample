import { HttpError, notFound, update } from '@southneuhof/sprindle'
import { and, count, eq, inArray, ne } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { cohorts } from '../../../cohorts/schema'
import {
  courseItemSchema,
  courses,
  syllabusModules,
  type CourseCategory,
  type CourseCoverTone,
  type CourseLevel,
} from '../../schema'

export const PATCH = update({
  ...requirePermission('write-courses'),
  response: z.object({ data: courseItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      code?: string
      title?: string
      category?: CourseCategory
      level?: CourseLevel
      tuitionCents?: number
      durationWeeks?: number
      tags?: string[]
      coverTone?: CourseCoverTone
      summary?: string
      published?: boolean
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(courses)
        .where(eq(courses.id, state.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Course not found.')

      if (input.code !== undefined && input.code !== existing.code) {
        const [duplicate] = await tx
          .select({ id: courses.id })
          .from(courses)
          .where(and(eq(courses.code, input.code), ne(courses.id, state.id)))
          .limit(1)
        if (duplicate) {
          throw new HttpError(409, 'COURSE_CODE_EXISTS', { message: `Course code "${input.code}" already exists.` })
        }
      }

      const [updated] = await tx
        .update(courses)
        .set({
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.level !== undefined ? { level: input.level } : {}),
          ...(input.tuitionCents !== undefined ? { tuitionCents: input.tuitionCents } : {}),
          ...(input.durationWeeks !== undefined ? { durationWeeks: input.durationWeeks } : {}),
          ...(input.tags !== undefined ? { tags: input.tags } : {}),
          ...(input.coverTone !== undefined ? { coverTone: input.coverTone } : {}),
          ...(input.summary !== undefined ? { summary: input.summary } : {}),
          ...(input.published !== undefined ? { published: input.published } : {}),
          ...values,
        })
        .where(eq(courses.id, state.id))
        .returning()

      const [[moduleCountRow], [activeCohortCountRow]] = await Promise.all([
        tx.select({ total: count() }).from(syllabusModules).where(eq(syllabusModules.courseId, updated.id)),
        tx
          .select({ total: count() })
          .from(cohorts)
          .where(and(eq(cohorts.courseId, updated.id), inArray(cohorts.status, ['planned', 'open', 'in_progress']))),
      ])

      return {
        ...updated,
        moduleCount: moduleCountRow.total,
        activeCohortCount: activeCohortCountRow.total,
      }
    })
  },
})
