import { create, HttpError, notFound } from '@southneuhof/sprindle'
import { eq, sql } from 'drizzle-orm'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { storageZones } from '../schema'

export const POST = create({
  ...requirePermission('write-storage-zones'),
  run: async ({ state }) => {
    const input = state.input as {
      code: string
      name: string
      parentZoneId?: string | null
      palletCapacity: number
      active?: boolean
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('coldchain_storage_zones_hierarchy'))`)

      const parentZoneId = input.parentZoneId ?? null
      if (parentZoneId) {
        const [parent] = await tx
          .select({ id: storageZones.id, active: storageZones.active })
          .from(storageZones)
          .where(eq(storageZones.id, parentZoneId))
          .limit(1)
        if (!parent) throw notFound('Parent storage zone not found.')
        if (!parent.active) {
          throw new HttpError(409, 'PARENT_ZONE_INACTIVE', { message: 'Parent storage zone is inactive.' })
        }
      }

      const [existingCode] = await tx
        .select({ id: storageZones.id })
        .from(storageZones)
        .where(eq(storageZones.code, input.code))
        .limit(1)
      if (existingCode) {
        throw new HttpError(409, 'ZONE_CODE_EXISTS', { message: `Storage zone code "${input.code}" already exists.` })
      }

      const [created] = await tx
        .insert(storageZones)
        .values({
          code: input.code,
          name: input.name,
          parentZoneId,
          palletCapacity: input.palletCapacity,
          active: input.active ?? true,
          ...values,
        })
        .returning()

      return created
    })
  },
})
