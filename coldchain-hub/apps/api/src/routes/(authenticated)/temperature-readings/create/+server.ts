import { create, HttpError, notFound } from '@southneuhof/sprindle'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { temperatureReadings } from '../schema'

export const POST = create({
  ...requirePermission('write-temperature-readings'),
  run: async ({ state }) => {
    const input = state.input as {
      unitId: string
      temperatureC: number
      notes?: string | null
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [unit] = await tx
        .select({ id: refrigerationUnits.id, status: refrigerationUnits.status })
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.id, input.unitId))
        .limit(1)
        .for('update')
      if (!unit) throw notFound('Refrigeration unit not found.')
      if (unit.status === 'retired') {
        throw new HttpError(409, 'UNIT_RETIRED', { message: 'Cannot log temperature readings for a retired unit.' })
      }

      const [seqRow] = await tx
        .select({ nextSeq: sql<number>`coalesce(max(${temperatureReadings.sequenceNumber}), 0)::int + 1` })
        .from(temperatureReadings)
        .where(eq(temperatureReadings.unitId, unit.id))

      const isExcursion = input.temperatureC < -25.0 || input.temperatureC > 8.0

      const [created] = await tx
        .insert(temperatureReadings)
        .values({
          unitId: unit.id,
          sequenceNumber: seqRow.nextSeq,
          temperatureC: input.temperatureC.toFixed(2),
          isExcursion,
          notes: input.notes ?? null,
          ...values,
        })
        .returning()

      return { ...created, temperatureC: Number(created.temperatureC) }
    })
  },
})
