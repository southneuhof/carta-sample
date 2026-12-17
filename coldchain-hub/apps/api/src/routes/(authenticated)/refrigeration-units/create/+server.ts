import { create, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { storageZones } from '../../storage-zones/schema'
import { refrigerationUnits } from '../schema'
import { parseSpecFileContent } from '../spec-parser'

export const POST = create({
  ...requirePermission('write-refrigeration-units'),
  run: async ({ state }) => {
    const input = state.input as {
      code: string
      modelName: string
      storageZoneId: string
      nextCalibrationDueDate: string
      sensorTags: string[]
      specSummary?: string | null
      specFileContent?: string
    }
    const values = state.values as Record<string, unknown>

    const specSummary = input.specFileContent !== undefined
      ? parseSpecFileContent(input.specFileContent)
      : (input.specSummary ?? null)

    return getDb().transaction(async (tx) => {
      const [zone] = await tx
        .select({ id: storageZones.id, active: storageZones.active })
        .from(storageZones)
        .where(eq(storageZones.id, input.storageZoneId))
        .limit(1)
      if (!zone) throw notFound('Storage zone not found.')
      if (!zone.active) {
        throw new HttpError(409, 'STORAGE_ZONE_INACTIVE', { message: 'Selected storage zone is inactive.' })
      }

      const [existingCode] = await tx
        .select({ id: refrigerationUnits.id })
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.code, input.code))
        .limit(1)
      if (existingCode) {
        throw new HttpError(409, 'UNIT_CODE_EXISTS', { message: `Refrigeration unit code "${input.code}" already exists.` })
      }

      const [created] = await tx
        .insert(refrigerationUnits)
        .values({
          code: input.code,
          modelName: input.modelName,
          storageZoneId: input.storageZoneId,
          nextCalibrationDueDate: input.nextCalibrationDueDate,
          sensorTags: input.sensorTags,
          specSummary,
          status: 'online',
          ...values,
        })
        .returning()

      return created
    })
  },
})
