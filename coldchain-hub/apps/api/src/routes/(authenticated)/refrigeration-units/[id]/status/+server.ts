import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { maintenanceTickets } from '../../../maintenance-tickets/schema'
import { storageZones } from '../../../storage-zones/schema'
import { refrigerationUnits, refrigerationUnitSelectSchema, refrigerationUnitStatusChangeSchema } from '../../schema'

export const POST = defineRoute({
  ...requirePermission('write-refrigeration-units'),
  params: z.object({ id: z.string().min(1) }),
  input: refrigerationUnitStatusChangeSchema,
  response: z.object({ data: refrigerationUnitSelectSchema }),
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [unit] = await tx
        .select()
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.id, params.id))
        .limit(1)
        .for('update')
      if (!unit) throw notFound('Refrigeration unit not found.')

      if (input.status === 'retired') {
        const [{ openCount }] = await tx
          .select({ openCount: count() })
          .from(maintenanceTickets)
          .where(and(eq(maintenanceTickets.unitId, unit.id), eq(maintenanceTickets.status, 'open')))
        if (openCount > 0) {
          throw new HttpError(409, 'UNIT_HAS_OPEN_TICKETS', {
            message: 'Cannot retire a refrigeration unit with open maintenance tickets.',
          })
        }
      }

      if (unit.status === 'retired' && input.status !== 'retired') {
        if (!unit.storageZoneId) {
          throw new HttpError(409, 'STORAGE_ZONE_REQUIRED', {
            message: 'Assign an active storage zone before reactivating this unit.',
          })
        }
        const [zone] = await tx
          .select({ id: storageZones.id, active: storageZones.active })
          .from(storageZones)
          .where(eq(storageZones.id, unit.storageZoneId))
          .limit(1)
        if (!zone || !zone.active) {
          throw new HttpError(409, 'STORAGE_ZONE_REQUIRED', {
            message: 'Assign an active storage zone before reactivating this unit.',
          })
        }
      }

      const [row] = await tx
        .update(refrigerationUnits)
        .set({
          status: input.status,
          updatedByUserId: actor.userId,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(refrigerationUnits.id, unit.id))
        .returning()

      return row
    })

    return { data: updated }
  },
})
