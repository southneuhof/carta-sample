import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { maintenanceTickets } from '../../maintenance-tickets/schema'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { users } from '../../users/schema'
import { alarmSeveritySchema, alarmStatusSchema, excursionAlarmItemSchema, excursionAlarms } from '../schema'

const sortColumns = {
  createdAt: excursionAlarms.createdAt,
  severity: excursionAlarms.severity,
  status: excursionAlarms.status,
  referenceCode: excursionAlarms.referenceCode,
} as const

export const GET = list({
  ...requirePermission('read-excursion-alarms'),
  query: listQuery({
    status: alarmStatusSchema.optional(),
    severity: alarmSeveritySchema.optional(),
    sort: z.enum(['createdAt', 'severity', 'status', 'referenceCode']).optional(),
  }),
  response: z.object({
    data: z.array(excursionAlarmItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(excursionAlarms.status, state.query.status))
    if (state.query.severity) conditions.push(eq(excursionAlarms.severity, state.query.severity))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(excursionAlarms.referenceCode, pattern),
          ilike(excursionAlarms.unitCode, pattern),
          ilike(excursionAlarms.reporterName, pattern),
          ilike(excursionAlarms.reporterEmail, pattern),
          ilike(excursionAlarms.summary, pattern),
          ilike(excursionAlarms.bayLocation, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'createdAt']
    const orderBy = state.query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const [{ total }] = await db.select({ total: count() }).from(excursionAlarms).where(where)
    const rows = await db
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
      .where(where)
      .orderBy(orderBy, asc(excursionAlarms.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    return { data: rows, total }
  },
})
