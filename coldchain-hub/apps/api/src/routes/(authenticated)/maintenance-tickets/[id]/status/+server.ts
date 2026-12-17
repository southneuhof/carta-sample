import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { and, count, eq, ne } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { maintenanceTickets, maintenanceTicketSelectSchema, maintenanceTicketStatusChangeSchema } from '../../schema'

const allowedTransitions: Record<string, string[]> = {
  draft: ['open', 'cancelled'],
  open: ['completed', 'cancelled'],
}

export const POST = defineRoute({
  ...requirePermission('write-maintenance-tickets'),
  params: z.object({ id: z.string().min(1) }),
  input: maintenanceTicketStatusChangeSchema,
  response: z.object({ data: maintenanceTicketSelectSchema }),
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const updated = await getDb().transaction(async (tx) => {
      const [probe] = await tx
        .select({ id: maintenanceTickets.id, unitId: maintenanceTickets.unitId })
        .from(maintenanceTickets)
        .where(eq(maintenanceTickets.id, params.id))
        .limit(1)
      if (!probe) throw notFound('Maintenance ticket not found.')

      const [unit] = await tx
        .select()
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.id, probe.unitId))
        .limit(1)
        .for('update')
      if (!unit) throw notFound('Refrigeration unit not found.')

      const [ticket] = await tx
        .select()
        .from(maintenanceTickets)
        .where(eq(maintenanceTickets.id, params.id))
        .limit(1)
        .for('update')
      if (!ticket) throw notFound('Maintenance ticket not found.')

      if (ticket.status === 'completed' || ticket.status === 'cancelled') {
        throw new HttpError(409, 'TICKET_LOCKED', { message: 'Completed or cancelled tickets cannot be changed.' })
      }

      const validTargets = allowedTransitions[ticket.status] ?? []
      if (!validTargets.includes(input.status)) {
        throw new HttpError(409, 'INVALID_TICKET_TRANSITION', {
          message: `Cannot transition ticket from "${ticket.status}" to "${input.status}".`,
        })
      }

      const now = new Date().toISOString()

      if (input.status === 'open') {
        if (unit.status === 'retired') {
          throw new HttpError(409, 'UNIT_RETIRED', { message: 'Cannot open a maintenance ticket for a retired unit.' })
        }
        if (unit.status !== 'in_service') {
          await tx
            .update(refrigerationUnits)
            .set({ status: 'in_service', updatedByUserId: actor.userId, updatedAt: now })
            .where(eq(refrigerationUnits.id, unit.id))
        }
      }

      const isClosing = input.status === 'completed' || input.status === 'cancelled'
      const [row] = await tx
        .update(maintenanceTickets)
        .set({
          status: input.status,
          closedAt: isClosing ? now : null,
          updatedByUserId: actor.userId,
          updatedAt: now,
        })
        .where(eq(maintenanceTickets.id, ticket.id))
        .returning()

      if (ticket.status === 'open' && isClosing && unit.status === 'in_service') {
        const [{ remainingOpen }] = await tx
          .select({ remainingOpen: count() })
          .from(maintenanceTickets)
          .where(
            and(
              eq(maintenanceTickets.unitId, unit.id),
              eq(maintenanceTickets.status, 'open'),
              ne(maintenanceTickets.id, ticket.id),
            ),
          )
        if (remainingOpen === 0) {
          await tx
            .update(refrigerationUnits)
            .set({ status: 'online', updatedByUserId: actor.userId, updatedAt: now })
            .where(eq(refrigerationUnits.id, unit.id))
        }
      }

      return row
    })

    return { data: updated }
  },
})
