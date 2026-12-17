import { detail, notFound } from '@southneuhof/sprindle'
import { and, count, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { inspections } from '../../../inspections/schema'
import { maintenanceTickets } from '../../../maintenance-tickets/schema'
import { storageZones } from '../../../storage-zones/schema'
import { refrigerationUnitDetailSchema, refrigerationUnits } from '../../schema'

export const GET = detail({
  ...requirePermission('read-refrigeration-units'),
  response: z.object({ data: refrigerationUnitDetailSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [unit] = await db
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
      .where(eq(refrigerationUnits.id, state.id))
      .limit(1)

    if (!unit) throw notFound('Refrigeration unit not found.')

    const [[openTicketRow], [totalTicketRow], [scheduledInspectionRow]] = await Promise.all([
      db
        .select({ count: count() })
        .from(maintenanceTickets)
        .where(and(eq(maintenanceTickets.unitId, unit.id), eq(maintenanceTickets.status, 'open'))),
      db
        .select({ count: count() })
        .from(maintenanceTickets)
        .where(eq(maintenanceTickets.unitId, unit.id)),
      db
        .select({ count: count() })
        .from(inspections)
        .where(and(eq(inspections.unitId, unit.id), eq(inspections.status, 'scheduled'))),
    ])

    return {
      ...unit,
      openTicketCount: openTicketRow.count,
      totalTicketCount: totalTicketRow.count,
      scheduledInspectionCount: scheduledInspectionRow.count,
    }
  },
})
