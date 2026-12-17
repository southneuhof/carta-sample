import { create, HttpError } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import {
  courseItemSchema,
  courses,
  type CourseCategory,
  type CourseCoverTone,
  type CourseLevel,
} from '../schema'

export const POST = create({
  ...requirePermission('write-courses'),
  response: z.object({ data: courseItemSchema }),
  run: async ({ state }) => {
    const input = state.input as {
      code: string
      title: string
      category: CourseCategory
      level: CourseLevel
      tuitionCents: number
      durationWeeks: number
      tags: string[]
      coverTone: CourseCoverTone
      summary: string
      published: boolean
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.code, input.code))
        .limit(1)
      if (existing) {
        throw new HttpError(409, 'COURSE_CODE_EXISTS', { message: `Course code "${input.code}" already exists.` })
      }

      const [created] = await tx
        .insert(courses)
        .values({
          code: input.code,
          title: input.title,
          category: input.category,
          level: input.level,
          tuitionCents: input.tuitionCents,
          durationWeeks: input.durationWeeks,
          tags: input.tags,
          coverTone: input.coverTone,
          summary: input.summary,
          published: input.published,
          ...values,
        })
        .returning()

      return {
        ...created,
        moduleCount: 0,
        activeCohortCount: 0,
      }
    })
  },
})
