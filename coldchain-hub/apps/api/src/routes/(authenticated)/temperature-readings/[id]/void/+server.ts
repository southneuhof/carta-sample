import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { temperatureReadings, temperatureReadingSelectSchema, temperatureReadingVoidSchema } from '../../schema'

export const POST = defineRoute({
  ...requirePermission('write-temperature-readings'),
  params: z.object({ id: z.string().min(1) }),
  input: temperatureReadingVoidSchema,
  response: z.object({ data: temperatureReadingSelectSchema }),
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [reading] = await tx
        .select()
        .from(temperatureReadings)
        .where(eq(temperatureReadings.id, params.id))
        .limit(1)
        .for('update')
      if (!reading) throw notFound('Temperature reading not found.')

      if (reading.voidedAt !== null) {
        throw new HttpError(409, 'READING_ALREADY_VOIDED', { message: 'This temperature reading has already been voided.' })
      }

      const now = new Date().toISOString()
      const [row] = await tx
        .update(temperatureReadings)
        .set({
          voidedAt: now,
          voidedByUserId: actor.userId,
          voidReason: input.reason,
          updatedByUserId: actor.userId,
          updatedAt: now,
        })
        .where(eq(temperatureReadings.id, reading.id))
        .returning()

      return { ...row, temperatureC: Number(row.temperatureC) }
    })

    return { data: updated }
  },
})
