import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { users } from '../../users/schema'
import { temperatureReadingItemSchema, temperatureReadingListContextSchema, temperatureReadings } from '../schema'

const sortColumns = {
  recordedAt: temperatureReadings.recordedAt,
  sequenceNumber: temperatureReadings.sequenceNumber,
  temperatureC: temperatureReadings.temperatureC,
} as const

export const GET = list({
  ...requirePermission('read-temperature-readings'),
  query: listQuery({
    unitId: z.string().trim().min(1).optional(),
    status: z.enum(['active', 'voided']).optional(),
    excursionOnly: z.enum(['true', 'false']).optional(),
    sort: z.enum(['recordedAt', 'sequenceNumber', 'temperatureC']).optional(),
  }),
  response: z.object({
    data: z.array(temperatureReadingItemSchema),
    meta: listMetaSchema,
    context: temperatureReadingListContextSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const baseConditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.unitId) baseConditions.push(eq(temperatureReadings.unitId, state.query.unitId))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      baseConditions.push(
        or(
          ilike(refrigerationUnits.code, pattern),
          ilike(refrigerationUnits.modelName, pattern),
          ilike(temperatureReadings.notes, pattern),
          ilike(temperatureReadings.voidReason, pattern),
        )!,
      )
    }

    const filterConditions: SQL[] = [...baseConditions]
    if (state.query.status === 'active') filterConditions.push(isNull(temperatureReadings.voidedAt))
    if (state.query.status === 'voided') filterConditions.push(isNotNull(temperatureReadings.voidedAt))
    if (state.query.excursionOnly === 'true') filterConditions.push(eq(temperatureReadings.isExcursion, true))

    const baseWhere = baseConditions.length > 0 ? and(...baseConditions) : undefined
    const where = filterConditions.length > 0 ? and(...filterConditions) : undefined

    const sortCol = sortColumns[state.query.sort ?? 'recordedAt']
    const orderBy = state.query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const [[{ total }], [summary], rows] = await Promise.all([
      db
        .select({ total: count() })
        .from(temperatureReadings)
        .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, temperatureReadings.unitId))
        .where(where),
      db
        .select({
          activeReadingCount: sql<number>`count(*) filter (where ${temperatureReadings.voidedAt} is null)::int`,
          activeExcursionCount: sql<number>`count(*) filter (where ${temperatureReadings.voidedAt} is null and ${temperatureReadings.isExcursion} = true)::int`,
          voidedReadingCount: sql<number>`count(*) filter (where ${temperatureReadings.voidedAt} is not null)::int`,
        })
        .from(temperatureReadings)
        .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, temperatureReadings.unitId))
        .where(baseWhere),
      db
        .select({
          id: temperatureReadings.id,
          unitId: temperatureReadings.unitId,
          sequenceNumber: temperatureReadings.sequenceNumber,
          temperatureC: temperatureReadings.temperatureC,
          isExcursion: temperatureReadings.isExcursion,
          notes: temperatureReadings.notes,
          recordedAt: temperatureReadings.recordedAt,
          voidedAt: temperatureReadings.voidedAt,
          voidedByUserId: temperatureReadings.voidedByUserId,
          voidReason: temperatureReadings.voidReason,
          createdByUserId: temperatureReadings.createdByUserId,
          updatedByUserId: temperatureReadings.updatedByUserId,
          createdAt: temperatureReadings.createdAt,
          updatedAt: temperatureReadings.updatedAt,
          unitCode: refrigerationUnits.code,
          unitModelName: refrigerationUnits.modelName,
          voidedByName: users.name,
        })
        .from(temperatureReadings)
        .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, temperatureReadings.unitId))
        .leftJoin(users, eq(users.id, temperatureReadings.voidedByUserId))
        .where(where)
        .orderBy(orderBy, desc(temperatureReadings.sequenceNumber))
        .limit(state.query.pageSize)
        .offset((state.query.page - 1) * state.query.pageSize),
    ])

    return {
      data: rows.map((row) => ({ ...row, temperatureC: Number(row.temperatureC) })),
      total,
      context: {
        activeReadingCount: summary?.activeReadingCount ?? 0,
        activeExcursionCount: summary?.activeExcursionCount ?? 0,
        voidedReadingCount: summary?.voidedReadingCount ?? 0,
      },
    }
  },
})
