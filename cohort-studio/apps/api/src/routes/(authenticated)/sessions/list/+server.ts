import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { cohorts } from '../../cohorts/schema'
import { courses } from '../../courses/schema'
import { users } from '../../users/schema'
import { cohortSessions, sessionItemSchema, sessionStatusSchema } from '../schema'

const sortColumns = {
  sessionDate: cohortSessions.sessionDate,
  startTime: cohortSessions.startTime,
  topic: cohortSessions.topic,
  room: cohortSessions.room,
  status: cohortSessions.status,
  createdAt: cohortSessions.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-sessions'),
  query: listQuery({
    status: sessionStatusSchema.optional(),
    cohortId: z.string().trim().min(1).optional(),
    sort: z.enum(['sessionDate', 'startTime', 'topic', 'room', 'status', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(sessionItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(cohortSessions.status, state.query.status))
    if (state.query.cohortId) conditions.push(eq(cohortSessions.cohortId, state.query.cohortId))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(cohortSessions.topic, pattern),
          ilike(cohortSessions.room, pattern),
          ilike(cohorts.code, pattern),
          ilike(courses.title, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'sessionDate']
    const orderBy = state.query.order === 'desc' ? desc(sortCol) : asc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(cohortSessions)
      .innerJoin(cohorts, eq(cohorts.id, cohortSessions.cohortId))
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .where(where)

    const rows = await db
      .select({
        id: cohortSessions.id,
        cohortId: cohortSessions.cohortId,
        sessionDate: cohortSessions.sessionDate,
        startTime: cohortSessions.startTime,
        endTime: cohortSessions.endTime,
        topic: cohortSessions.topic,
        room: cohortSessions.room,
        status: cohortSessions.status,
        createdByUserId: cohortSessions.createdByUserId,
        updatedByUserId: cohortSessions.updatedByUserId,
        createdAt: cohortSessions.createdAt,
        updatedAt: cohortSessions.updatedAt,
        cohortCode: cohorts.code,
        courseId: courses.id,
        courseTitle: courses.title,
        instructorName: users.name,
      })
      .from(cohortSessions)
      .innerJoin(cohorts, eq(cohorts.id, cohortSessions.cohortId))
      .innerJoin(courses, eq(courses.id, cohorts.courseId))
      .innerJoin(users, eq(users.id, cohorts.instructorUserId))
      .where(where)
      .orderBy(orderBy, asc(cohortSessions.startTime), asc(cohortSessions.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    return { data: rows, total }
  },
})
