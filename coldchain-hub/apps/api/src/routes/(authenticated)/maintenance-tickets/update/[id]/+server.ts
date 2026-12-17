import { HttpError, notFound, update } from '@southneuhof/sprindle'
import { and, eq, inArray, ne } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { maintenanceTicketLines, maintenanceTickets } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-maintenance-tickets'),
  run: async ({ state }) => {
    const input = state.input as {
      ticketNumber?: string
      unitId?: string
      title?: string
      notes?: string | null
      lines?: Array<{ description: string; quantity: number; unitPriceCents: number }>
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [probe] = await tx
        .select({ id: maintenanceTickets.id, unitId: maintenanceTickets.unitId })
        .from(maintenanceTickets)
        .where(eq(maintenanceTickets.id, state.id))
        .limit(1)
      if (!probe) throw notFound('Maintenance ticket not found.')

      const unitIdsToLock = Array.from(new Set([probe.unitId, ...(input.unitId ? [input.unitId] : [])])).sort()
      const lockedUnits = await tx
        .select()
        .from(refrigerationUnits)
        .where(inArray(refrigerationUnits.id, unitIdsToLock))
        .orderBy(refrigerationUnits.id)
        .for('update')
      const unitMap = new Map(lockedUnits.map((u) => [u.id, u]))

      const [existing] = await tx
        .select()
        .from(maintenanceTickets)
        .where(eq(maintenanceTickets.id, state.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Maintenance ticket not found.')

      if (existing.status === 'completed' || existing.status === 'cancelled') {
        throw new HttpError(409, 'TICKET_LOCKED', { message: 'Completed or cancelled tickets cannot be edited.' })
      }

      if (input.unitId !== undefined && input.unitId !== existing.unitId) {
        if (existing.status === 'open') {
          throw new HttpError(409, 'TICKET_UNIT_IMMUTABLE', { message: 'Cannot change the unit of an open ticket.' })
        }
        if (!unitMap.has(input.unitId)) throw notFound('Refrigeration unit not found.')
      }

      if (input.ticketNumber !== undefined && input.ticketNumber !== existing.ticketNumber) {
        const [duplicate] = await tx
          .select({ id: maintenanceTickets.id })
          .from(maintenanceTickets)
          .where(and(eq(maintenanceTickets.ticketNumber, input.ticketNumber), ne(maintenanceTickets.id, state.id)))
          .limit(1)
        if (duplicate) {
          throw new HttpError(409, 'TICKET_NUMBER_EXISTS', { message: `Ticket number "${input.ticketNumber}" already exists.` })
        }
      }

      let totalCostCents = existing.totalCostCents
      if (input.lines !== undefined) {
        const computedLines = input.lines.map((line, index) => ({
          sortOrder: index,
          description: line.description,
          quantity: line.quantity,
          unitPriceCents: line.unitPriceCents,
          lineTotalCents: line.quantity * line.unitPriceCents,
        }))
        totalCostCents = computedLines.reduce((sum, line) => sum + line.lineTotalCents, 0)
        await tx.delete(maintenanceTicketLines).where(eq(maintenanceTicketLines.ticketId, existing.id))
        if (computedLines.length > 0) {
          await tx.insert(maintenanceTicketLines).values(
            computedLines.map((line) => ({
              ticketId: existing.id,
              ...line,
              ...values,
            })),
          )
        }
      }

      const [updated] = await tx
        .update(maintenanceTickets)
        .set({
          ...(input.ticketNumber !== undefined ? { ticketNumber: input.ticketNumber } : {}),
          ...(input.unitId !== undefined ? { unitId: input.unitId } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          totalCostCents,
          ...values,
        })
        .where(eq(maintenanceTickets.id, existing.id))
        .returning()

      return updated
    })
  },
})
