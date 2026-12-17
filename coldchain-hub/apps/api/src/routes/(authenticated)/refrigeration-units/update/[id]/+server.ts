import { HttpError, notFound, update } from '@southneuhof/sprindle'
import { and, eq, ne } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { storageZones } from '../../../storage-zones/schema'
import { refrigerationUnits } from '../../schema'
import { parseSpecFileContent } from '../../spec-parser'

export const PATCH = update({
  ...requirePermission('write-refrigeration-units'),
  run: async ({ state }) => {
    const input = state.input as {
      code?: string
      modelName?: string
      storageZoneId?: string | null
      nextCalibrationDueDate?: string
      sensorTags?: string[]
      specSummary?: string | null
      specFileContent?: string
    }
    const values = state.values as Record<string, unknown>

    const parsedSpecSummary = input.specFileContent !== undefined
      ? parseSpecFileContent(input.specFileContent)
      : undefined

    return getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.id, state.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Refrigeration unit not found.')

      if (input.code !== undefined && input.code !== existing.code) {
        const [duplicate] = await tx
          .select({ id: refrigerationUnits.id })
          .from(refrigerationUnits)
          .where(and(eq(refrigerationUnits.code, input.code), ne(refrigerationUnits.id, state.id)))
          .limit(1)
        if (duplicate) {
          throw new HttpError(409, 'UNIT_CODE_EXISTS', { message: `Refrigeration unit code "${input.code}" already exists.` })
        }
      }

      if (input.storageZoneId !== undefined) {
        if (input.storageZoneId === null && existing.status !== 'retired') {
          throw new HttpError(409, 'STORAGE_ZONE_REQUIRED', { message: 'Active refrigeration units require a storage zone.' })
        }
        if (input.storageZoneId !== null && input.storageZoneId !== existing.storageZoneId) {
          const [zone] = await tx
            .select({ id: storageZones.id, active: storageZones.active })
            .from(storageZones)
            .where(eq(storageZones.id, input.storageZoneId))
            .limit(1)
          if (!zone) throw notFound('Storage zone not found.')
          if (!zone.active) {
            throw new HttpError(409, 'STORAGE_ZONE_INACTIVE', { message: 'Selected storage zone is inactive.' })
          }
        }
      }

      const nextSpecSummary = parsedSpecSummary !== undefined
        ? parsedSpecSummary
        : input.specSummary !== undefined
          ? input.specSummary
          : existing.specSummary

      const [updated] = await tx
        .update(refrigerationUnits)
        .set({
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.modelName !== undefined ? { modelName: input.modelName } : {}),
          ...(input.storageZoneId !== undefined ? { storageZoneId: input.storageZoneId } : {}),
          ...(input.nextCalibrationDueDate !== undefined ? { nextCalibrationDueDate: input.nextCalibrationDueDate } : {}),
          ...(input.sensorTags !== undefined ? { sensorTags: input.sensorTags } : {}),
          specSummary: nextSpecSummary,
          ...values,
        })
        .where(eq(refrigerationUnits.id, state.id))
        .returning()

      return updated
    })
  },
})
