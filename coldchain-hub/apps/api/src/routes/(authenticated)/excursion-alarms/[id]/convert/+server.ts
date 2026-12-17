import { randomInt } from 'node:crypto'
import { defineRoute, HttpError, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requireOrgIdentity, requirePermission } from '../../../../../identity'
import { maintenanceTickets, maintenanceTicketSelectSchema } from '../../../maintenance-tickets/schema'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { convertExcursionAlarmSchema, excursionAlarms, excursionAlarmSelectSchema } from '../../schema'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateTicketNumber(): string {
  const year = new Date().getUTCFullYear()
  let suffix = ''
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]
  }
  return `MT-${year}-${suffix}`
}

export const POST = defineRoute({
  ...requirePermission('triage-excursion-alarms'),
  params: z.object({ id: z.string().min(1) }),
  input: convertExcursionAlarmSchema,
  response: {
    status: 201,
    schema: z.object({
      data: z.object({
        alarm: excursionAlarmSelectSchema,
        ticket: maintenanceTicketSelectSchema,
      }),
    }),
  },
  action: async ({ params, input, c, identity }) => {
    const actor = await requireOrgIdentity({ c, identity })

    const result = await getDb().transaction(async (tx) => {
      const [probe] = await tx
        .select({ id: excursionAlarms.id, resolvedUnitId: excursionAlarms.resolvedUnitId })
        .from(excursionAlarms)
        .where(eq(excursionAlarms.id, params.id))
        .limit(1)
      if (!probe) throw notFound('Excursion alarm not found.')

      const targetUnitId = input.unitId ?? probe.resolvedUnitId
      if (!targetUnitId) {
        throw new HttpError(422, 'UNIT_REQUIRED', {
          message: 'Select a refrigeration unit before converting this alarm.',
          issues: [{ path: ['unitId'], message: 'A refrigeration unit is required.' }],
        })
      }

      const [unit] = await tx
        .select()
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.id, targetUnitId))
        .limit(1)
        .for('update')
      if (!unit) throw notFound('Refrigeration unit not found.')

      const [alarm] = await tx
        .select()
        .from(excursionAlarms)
        .where(eq(excursionAlarms.id, params.id))
        .limit(1)
        .for('update')
      if (!alarm) throw notFound('Excursion alarm not found.')

      if (alarm.status !== 'new') {
        throw new HttpError(409, 'ALARM_ALREADY_TRIAGED', { message: 'This excursion alarm has already been triaged.' })
      }

      if (unit.status === 'retired') {
        throw new HttpError(409, 'UNIT_RETIRED', { message: 'Cannot convert an alarm to a retired unit.' })
      }

      let ticketNumber = generateTicketNumber()
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const [collision] = await tx
          .select({ id: maintenanceTickets.id })
          .from(maintenanceTickets)
          .where(eq(maintenanceTickets.ticketNumber, ticketNumber))
          .limit(1)
        if (!collision) break
        ticketNumber = generateTicketNumber()
      }

      const now = new Date().toISOString()
      const defaultTitle = `[Alarm ${alarm.referenceCode}] ${alarm.unitCode} (${alarm.severity})`
      const contactParts = [alarm.reporterEmail, alarm.reporterPhone].filter(Boolean).join(', ')
      const locationPart = alarm.bayLocation ? ` | Bay: ${alarm.bayLocation}` : ''
      const defaultNotes = `Reporter: ${alarm.reporterName} (${contactParts})${locationPart} | ${alarm.summary}`

      const [ticket] = await tx
        .insert(maintenanceTickets)
        .values({
          ticketNumber,
          unitId: unit.id,
          title: input.title?.trim() || defaultTitle,
          status: 'draft',
          notes: input.notes?.trim() || defaultNotes,
          totalCostCents: 0,
          sourceAlarmId: alarm.id,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      const [updatedAlarm] = await tx
        .update(excursionAlarms)
        .set({
          status: 'converted',
          resolvedUnitId: unit.id,
          convertedTicketId: ticket.id,
          triagedByUserId: actor.userId,
          triagedAt: now,
          updatedAt: now,
        })
        .where(eq(excursionAlarms.id, alarm.id))
        .returning()

      return { alarm: updatedAlarm, ticket }
    })

    return { data: result }
  },
})
