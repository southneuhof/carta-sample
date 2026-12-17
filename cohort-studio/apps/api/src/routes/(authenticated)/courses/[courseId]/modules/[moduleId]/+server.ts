import { defineRoute, notFound } from '@southneuhof/sprindle'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../../identity'
import {
  courses,
  syllabusModules,
  syllabusModuleSelectSchema,
  syllabusModuleUpdateSchema,
} from '../../../schema'

const moduleParamsSchema = z.object({
  courseId: z.string().trim().min(1),
  moduleId: z.string().trim().min(1),
})

export const PATCH = defineRoute({
  ...requirePermission('write-courses'),
  params: moduleParamsSchema,
  input: syllabusModuleUpdateSchema,
  response: z.object({ data: syllabusModuleSelectSchema }),
  action: async ({ params, input, c, identity }) => {
    const { userId } = await requireOrgIdentity({ c, identity })
    const now = new Date().toISOString()

    const updated = await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(syllabusModules)
        .where(and(eq(syllabusModules.id, params.moduleId), eq(syllabusModules.courseId, params.courseId)))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Syllabus module not found.')

      const [row] = await tx
        .update(syllabusModules)
        .set({
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
          ...(input.summary !== undefined ? { summary: input.summary?.trim() || null } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          updatedByUserId: userId,
          updatedAt: now,
        })
        .where(eq(syllabusModules.id, params.moduleId))
        .returning()

      return row
    })

    return { data: updated }
  },
})

export const DELETE = defineRoute({
  ...requirePermission('write-courses'),
  params: moduleParamsSchema,
  response: z.object({ data: z.object({ id: z.string() }) }),
  action: async ({ params, c, identity }) => {
    const { userId } = await requireOrgIdentity({ c, identity })
    const now = new Date().toISOString()

    await getDb().transaction(async (tx) => {
      const [courseRow] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.id, params.courseId))
        .limit(1)
        .for('update')
      if (!courseRow) throw notFound('Course not found.')

      const deleted = await tx
        .delete(syllabusModules)
        .where(and(eq(syllabusModules.id, params.moduleId), eq(syllabusModules.courseId, params.courseId)))
        .returning({ id: syllabusModules.id })
      if (!deleted[0]) throw notFound('Syllabus module not found.')

      const remaining = await tx
        .select({ id: syllabusModules.id })
        .from(syllabusModules)
        .where(eq(syllabusModules.courseId, params.courseId))
        .orderBy(asc(syllabusModules.sortOrder), asc(syllabusModules.id))

      for (const [index, mod] of remaining.entries()) {
        await tx
          .update(syllabusModules)
          .set({ sortOrder: index, updatedByUserId: userId, updatedAt: now })
          .where(eq(syllabusModules.id, mod.id))
      }
    })

    return { data: { id: params.moduleId } }
  },
})
