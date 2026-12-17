import { detail, notFound } from '@southneuhof/sprindle'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { maintenanceTicketDetailSchema, maintenanceTicketLines, maintenanceTickets } from '../../schema'

export const GET = detail({
  ...requirePermission('read-maintenance-tickets'),
  response: z.object({ data: maintenanceTicketDetailSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [ticket] = await db
      .select({
        id: maintenanceTickets.id,
        ticketNumber: maintenanceTickets.ticketNumber,
        unitId: maintenanceTickets.unitId,
        title: maintenanceTickets.title,
        status: maintenanceTickets.status,
        notes: maintenanceTickets.notes,
        totalCostCents: maintenanceTickets.totalCostCents,
        sourceAlarmId: maintenanceTickets.sourceAlarmId,
        closedAt: maintenanceTickets.closedAt,
        createdByUserId: maintenanceTickets.createdByUserId,
        updatedByUserId: maintenanceTickets.updatedByUserId,
        createdAt: maintenanceTickets.createdAt,
        updatedAt: maintenanceTickets.updatedAt,
        unitCode: refrigerationUnits.code,
        unitModelName: refrigerationUnits.modelName,
      })
      .from(maintenanceTickets)
      .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, maintenanceTickets.unitId))
      .where(eq(maintenanceTickets.id, state.id))
      .limit(1)

    if (!ticket) throw notFound('Maintenance ticket not found.')

    const lines = await db
      .select()
      .from(maintenanceTicketLines)
      .where(eq(maintenanceTicketLines.ticketId, ticket.id))
      .orderBy(asc(maintenanceTicketLines.sortOrder), asc(maintenanceTicketLines.id))

    return {
      ...ticket,
      lineCount: lines.length,
      lines,
    }
  },
})
