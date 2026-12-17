import { deleteRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq, ne, sql } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { storageZones } from '../../schema'

export const DELETE = deleteRoute({
  ...requirePermission('write-storage-zones'),
  run: async ({ state }) => {
    await getDb().transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('coldchain_storage_zones_hierarchy'))`)

      const [existing] = await tx
        .select({ id: storageZones.id })
        .from(storageZones)
        .where(eq(storageZones.id, state.id))
        .limit(1)
      if (!existing) throw notFound('Storage zone not found.')

      const [{ activeChildCount }] = await tx
        .select({ activeChildCount: count() })
        .from(storageZones)
        .where(and(eq(storageZones.parentZoneId, state.id), eq(storageZones.active, true)))
      if (activeChildCount > 0) {
        throw new HttpError(409, 'ZONE_HAS_ACTIVE_CHILDREN', {
          message: 'Cannot delete a storage zone with active sub-zones.',
        })
      }

      const [{ activeUnitCount }] = await tx
        .select({ activeUnitCount: count() })
        .from(refrigerationUnits)
        .where(and(eq(refrigerationUnits.storageZoneId, state.id), ne(refrigerationUnits.status, 'retired')))
      if (activeUnitCount > 0) {
        throw new HttpError(409, 'ZONE_HAS_ACTIVE_UNITS', {
          message: 'Cannot delete a storage zone with active refrigeration units.',
        })
      }

      await tx.delete(storageZones).where(eq(storageZones.id, state.id))
    })
  },
})
