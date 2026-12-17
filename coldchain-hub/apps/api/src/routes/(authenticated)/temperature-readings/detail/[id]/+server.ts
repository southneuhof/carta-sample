import { detail, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { users } from '../../../users/schema'
import { temperatureReadingItemSchema, temperatureReadings } from '../../schema'

export const GET = detail({
  ...requirePermission('read-temperature-readings'),
  response: z.object({ data: temperatureReadingItemSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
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
      .where(eq(temperatureReadings.id, state.id))
      .limit(1)

    if (!row) throw notFound('Temperature reading not found.')

    return { ...row, temperatureC: Number(row.temperatureC) }
  },
})
