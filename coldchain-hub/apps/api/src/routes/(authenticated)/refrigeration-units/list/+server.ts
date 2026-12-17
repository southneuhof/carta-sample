import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { storageZones } from '../../storage-zones/schema'
import { refrigerationUnitListItemSchema, refrigerationUnits, refrigerationUnitStatusSchema } from '../schema'

const sortColumns = {
  code: refrigerationUnits.code,
  modelName: refrigerationUnits.modelName,
  status: refrigerationUnits.status,
  nextCalibrationDueDate: refrigerationUnits.nextCalibrationDueDate,
  createdAt: refrigerationUnits.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-refrigeration-units'),
  query: listQuery({
    status: refrigerationUnitStatusSchema.optional(),
    storageZoneId: z.string().trim().min(1).optional(),
    calibrationDueFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    calibrationDueTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    sort: z.enum(['code', 'modelName', 'status', 'nextCalibrationDueDate', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(refrigerationUnitListItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(refrigerationUnits.status, state.query.status))
    if (state.query.storageZoneId) conditions.push(eq(refrigerationUnits.storageZoneId, state.query.storageZoneId))
    if (state.query.calibrationDueFrom) conditions.push(gte(refrigerationUnits.nextCalibrationDueDate, state.query.calibrationDueFrom))
    if (state.query.calibrationDueTo) conditions.push(lte(refrigerationUnits.nextCalibrationDueDate, state.query.calibrationDueTo))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(refrigerationUnits.code, pattern),
          ilike(refrigerationUnits.modelName, pattern),
          sql`array_to_string(${refrigerationUnits.sensorTags}, ' ') ILIKE ${pattern}`,
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'code']
    const orderBy = state.query.order === 'desc' ? desc(sortCol) : asc(sortCol)

    const [{ total }] = await db.select({ total: count() }).from(refrigerationUnits).where(where)
    const rows = await db
      .select({
        id: refrigerationUnits.id,
        code: refrigerationUnits.code,
        modelName: refrigerationUnits.modelName,
        storageZoneId: refrigerationUnits.storageZoneId,
        nextCalibrationDueDate: refrigerationUnits.nextCalibrationDueDate,
        sensorTags: refrigerationUnits.sensorTags,
        specSummary: refrigerationUnits.specSummary,
        status: refrigerationUnits.status,
        createdByUserId: refrigerationUnits.createdByUserId,
        updatedByUserId: refrigerationUnits.updatedByUserId,
        createdAt: refrigerationUnits.createdAt,
        updatedAt: refrigerationUnits.updatedAt,
        storageZoneCode: storageZones.code,
        storageZoneName: storageZones.name,
      })
      .from(refrigerationUnits)
      .leftJoin(storageZones, eq(storageZones.id, refrigerationUnits.storageZoneId))
      .where(where)
      .orderBy(orderBy, asc(refrigerationUnits.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    return { data: rows, total }
  },
})
