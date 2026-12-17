import { create, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { maintenanceTicketLines, maintenanceTickets } from '../schema'

export const POST = create({
  ...requirePermission('write-maintenance-tickets'),
  run: async ({ state }) => {
    const input = state.input as {
      ticketNumber: string
      unitId: string
      title: string
      status: 'draft' | 'open'
      notes?: string | null
      lines: Array<{ description: string; quantity: number; unitPriceCents: number }>
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [unit] = await tx
        .select()
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.id, input.unitId))
        .limit(1)
        .for('update')
      if (!unit) throw notFound('Refrigeration unit not found.')

      if (input.status === 'open' && unit.status === 'retired') {
        throw new HttpError(409, 'UNIT_RETIRED', { message: 'Cannot open a maintenance ticket for a retired unit.' })
      }

      const [existingNumber] = await tx
        .select({ id: maintenanceTickets.id })
        .from(maintenanceTickets)
        .where(eq(maintenanceTickets.ticketNumber, input.ticketNumber))
        .limit(1)
      if (existingNumber) {
        throw new HttpError(409, 'TICKET_NUMBER_EXISTS', { message: `Ticket number "${input.ticketNumber}" already exists.` })
      }

      const computedLines = input.lines.map((line, index) => ({
        sortOrder: index,
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        lineTotalCents: line.quantity * line.unitPriceCents,
      }))
      const totalCostCents = computedLines.reduce((sum, line) => sum + line.lineTotalCents, 0)

      const [created] = await tx
        .insert(maintenanceTickets)
        .values({
          ticketNumber: input.ticketNumber,
          unitId: input.unitId,
          title: input.title,
          status: input.status,
          notes: input.notes ?? null,
          totalCostCents,
          ...values,
        })
        .returning()

      if (computedLines.length > 0) {
        await tx.insert(maintenanceTicketLines).values(
          computedLines.map((line) => ({
            ticketId: created.id,
            ...line,
            ...values,
          })),
        )
      }

      if (input.status === 'open' && unit.status !== 'in_service') {
        await tx
          .update(refrigerationUnits)
          .set({ status: 'in_service', updatedAt: new Date().toISOString() })
          .where(eq(refrigerationUnits.id, unit.id))
      }

      return created
    })
  },
})
