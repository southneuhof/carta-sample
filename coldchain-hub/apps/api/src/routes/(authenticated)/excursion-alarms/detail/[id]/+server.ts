import { detail, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { maintenanceTickets } from '../../../maintenance-tickets/schema'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { users } from '../../../users/schema'
import { excursionAlarmItemSchema, excursionAlarms } from '../../schema'

export const GET = detail({
  ...requirePermission('read-excursion-alarms'),
  response: z.object({ data: excursionAlarmItemSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
      .select({
        id: excursionAlarms.id,
        referenceCode: excursionAlarms.referenceCode,
        reporterName: excursionAlarms.reporterName,
        reporterEmail: excursionAlarms.reporterEmail,
        reporterPhone: excursionAlarms.reporterPhone,
        unitCode: excursionAlarms.unitCode,
        resolvedUnitId: excursionAlarms.resolvedUnitId,
        bayLocation: excursionAlarms.bayLocation,
        severity: excursionAlarms.severity,
        summary: excursionAlarms.summary,
        status: excursionAlarms.status,
        triagedByUserId: excursionAlarms.triagedByUserId,
        triagedAt: excursionAlarms.triagedAt,
        dismissReason: excursionAlarms.dismissReason,
        convertedTicketId: excursionAlarms.convertedTicketId,
        createdAt: excursionAlarms.createdAt,
        updatedAt: excursionAlarms.updatedAt,
        resolvedUnitCode: refrigerationUnits.code,
        resolvedUnitModelName: refrigerationUnits.modelName,
        convertedTicketNumber: maintenanceTickets.ticketNumber,
        triagedByName: users.name,
      })
      .from(excursionAlarms)
      .leftJoin(refrigerationUnits, eq(refrigerationUnits.id, excursionAlarms.resolvedUnitId))
      .leftJoin(maintenanceTickets, eq(maintenanceTickets.id, excursionAlarms.convertedTicketId))
      .leftJoin(users, eq(users.id, excursionAlarms.triagedByUserId))
      .where(eq(excursionAlarms.id, state.id))
      .limit(1)

    if (!row) throw notFound('Excursion alarm not found.')
    return row
  },
})
