import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { users } from '../../users/schema'
import { inspectionItemSchema, inspections, inspectionStatusSchema } from '../schema'

const sortColumns = {
  startsAt: inspections.startsAt,
  endsAt: inspections.endsAt,
  status: inspections.status,
  createdAt: inspections.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-inspections'),
  query: listQuery({
    status: inspectionStatusSchema.optional(),
    unitId: z.string().trim().min(1).optional(),
    inspectorUserId: z.string().trim().min(1).optional(),
    sort: z.enum(['startsAt', 'endsAt', 'status', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(inspectionItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(inspections.status, state.query.status))
    if (state.query.unitId) conditions.push(eq(inspections.unitId, state.query.unitId))
    if (state.query.inspectorUserId) conditions.push(eq(inspections.inspectorUserId, state.query.inspectorUserId))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(refrigerationUnits.code, pattern),
          ilike(refrigerationUnits.modelName, pattern),
          ilike(users.name, pattern),
          ilike(users.email, pattern),
          ilike(inspections.checklistNotes, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'startsAt']
    const orderBy = state.query.order === 'desc' ? desc(sortCol) : asc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(inspections)
      .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, inspections.unitId))
      .innerJoin(users, eq(users.id, inspections.inspectorUserId))
      .where(where)

    const rows = await db
      .select({
        id: inspections.id,
        unitId: inspections.unitId,
        inspectorUserId: inspections.inspectorUserId,
        startsAt: inspections.startsAt,
        endsAt: inspections.endsAt,
        checklistNotes: inspections.checklistNotes,
        status: inspections.status,
        createdByUserId: inspections.createdByUserId,
        updatedByUserId: inspections.updatedByUserId,
        createdAt: inspections.createdAt,
        updatedAt: inspections.updatedAt,
        unitCode: refrigerationUnits.code,
        unitModelName: refrigerationUnits.modelName,
        inspectorName: users.name,
        inspectorEmail: users.email,
      })
      .from(inspections)
      .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, inspections.unitId))
      .innerJoin(users, eq(users.id, inspections.inspectorUserId))
      .where(where)
      .orderBy(orderBy, asc(inspections.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    return { data: rows, total }
  },
})
