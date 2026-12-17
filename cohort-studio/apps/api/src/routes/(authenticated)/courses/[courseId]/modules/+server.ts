import { defineRoute, listMetaSchema, notFound } from '@southneuhof/sprindle'
import { and, asc, eq, ilike, max, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import {
  courses,
  syllabusModuleCreateSchema,
  syllabusModules,
  syllabusModuleSelectSchema,
} from '../../schema'

const courseParamsSchema = z.object({
  courseId: z.string().trim().min(1),
})

export const GET = defineRoute({
  ...requirePermission('read-courses'),
  params: courseParamsSchema,
  query: z.object({
    search: z.string().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(100),
  }),
  response: z.object({
    data: z.array(syllabusModuleSelectSchema),
    meta: listMetaSchema,
  }),
  action: async ({ params, query }) => {
    const db = getDb()
    const [courseRow] = await db.select({ id: courses.id }).from(courses).where(eq(courses.id, params.courseId)).limit(1)
    if (!courseRow) throw notFound('Course not found.')

    const conditions: SQL[] = [eq(syllabusModules.courseId, params.courseId)]
    const search = query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(or(ilike(syllabusModules.title, pattern), ilike(syllabusModules.summary, pattern))!)
    }

    const allRows = await db
      .select()
      .from(syllabusModules)
      .where(and(...conditions))
      .orderBy(asc(syllabusModules.sortOrder), asc(syllabusModules.id))

    const total = allRows.length
    const start = (query.page - 1) * query.pageSize
    const data = allRows.slice(start, start + query.pageSize)
    const totalPage = Math.max(1, Math.ceil(total / query.pageSize))

    return {
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPage,
      },
    }
  },
})

export const POST = defineRoute({
  ...requirePermission('write-courses'),
  params: courseParamsSchema,
  input: syllabusModuleCreateSchema,
  response: {
    status: 201,
    schema: z.object({ data: syllabusModuleSelectSchema }),
  },
  action: async ({ params, input, c, identity }) => {
    const { userId } = await requireOrgIdentity({ c, identity })
    const now = new Date().toISOString()

    const created = await getDb().transaction(async (tx) => {
      const [courseRow] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.id, params.courseId))
        .limit(1)
        .for('update')
      if (!courseRow) throw notFound('Course not found.')

      let sortOrder = input.sortOrder
      if (sortOrder === undefined) {
        const [maxRow] = await tx
          .select({ maxSort: max(syllabusModules.sortOrder) })
          .from(syllabusModules)
          .where(eq(syllabusModules.courseId, params.courseId))
        sortOrder = maxRow?.maxSort !== null && maxRow?.maxSort !== undefined ? maxRow.maxSort + 1 : 0
      }

      const [row] = await tx
        .insert(syllabusModules)
        .values({
          courseId: params.courseId,
          sortOrder,
          title: input.title,
          durationMinutes: input.durationMinutes,
          summary: input.summary?.trim() || null,
          createdByUserId: userId,
          updatedByUserId: userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      return row
    })

    return { data: created }
  },
})
