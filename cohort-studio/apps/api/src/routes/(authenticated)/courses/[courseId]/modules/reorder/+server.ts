import { defineRoute, HttpError, notFound, validationError } from '@southneuhof/sprindle'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../../identity'
import {
  courses,
  syllabusModuleReorderSchema,
  syllabusModules,
  syllabusModuleSelectSchema,
} from '../../../schema'

const courseParamsSchema = z.object({
  courseId: z.string().trim().min(1),
})

export const POST = defineRoute({
  ...requirePermission('write-courses'),
  params: courseParamsSchema,
  input: syllabusModuleReorderSchema,
  response: z.object({ data: z.array(syllabusModuleSelectSchema) }),
  action: async ({ params, input, c, identity }) => {
    const { userId } = await requireOrgIdentity({ c, identity })
    const now = new Date().toISOString()

    if (new Set(input.moduleIds).size !== input.moduleIds.length) {
      throw validationError('Module IDs must be unique.')
    }

    const reordered = await getDb().transaction(async (tx) => {
      const [courseRow] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.id, params.courseId))
        .limit(1)
        .for('update')
      if (!courseRow) throw notFound('Course not found.')

      const existing = await tx
        .select({ id: syllabusModules.id })
        .from(syllabusModules)
        .where(eq(syllabusModules.courseId, params.courseId))
        .orderBy(asc(syllabusModules.sortOrder), asc(syllabusModules.id))
        .for('update')

      const existingIds = new Set(existing.map((row) => row.id))
      if (existingIds.size !== input.moduleIds.length || input.moduleIds.some((id) => !existingIds.has(id))) {
        throw new HttpError(409, 'MODULE_SET_MISMATCH', {
          message: 'Module order must include every module belonging to this course.',
        })
      }

      for (const [index, moduleId] of input.moduleIds.entries()) {
        await tx
          .update(syllabusModules)
          .set({ sortOrder: index, updatedByUserId: userId, updatedAt: now })
          .where(eq(syllabusModules.id, moduleId))
      }

      return tx
        .select()
        .from(syllabusModules)
        .where(eq(syllabusModules.courseId, params.courseId))
        .orderBy(asc(syllabusModules.sortOrder), asc(syllabusModules.id))
    })

    return { data: reordered }
  },
})
