import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { maintenanceTicketLines, maintenanceTicketListItemSchema, maintenanceTickets, maintenanceTicketStatusSchema } from '../schema'

const sortColumns = {
  ticketNumber: maintenanceTickets.ticketNumber,
  title: maintenanceTickets.title,
  status: maintenanceTickets.status,
  totalCostCents: maintenanceTickets.totalCostCents,
  createdAt: maintenanceTickets.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-maintenance-tickets'),
  query: listQuery({
    status: maintenanceTicketStatusSchema.optional(),
    unitId: z.string().trim().min(1).optional(),
    sort: z.enum(['ticketNumber', 'title', 'status', 'totalCostCents', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(maintenanceTicketListItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(maintenanceTickets.status, state.query.status))
    if (state.query.unitId) conditions.push(eq(maintenanceTickets.unitId, state.query.unitId))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(maintenanceTickets.ticketNumber, pattern),
          ilike(maintenanceTickets.title, pattern),
          ilike(refrigerationUnits.code, pattern),
          ilike(refrigerationUnits.modelName, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'createdAt']
    const orderBy = state.query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(maintenanceTickets)
      .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, maintenanceTickets.unitId))
      .where(where)

    const rows = await db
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
      .where(where)
      .orderBy(orderBy, asc(maintenanceTickets.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    const ticketIds = rows.map((r) => r.id)
    const lineCountMap = new Map<string, number>()
    if (ticketIds.length > 0) {
      const lineCounts = await db
        .select({ ticketId: maintenanceTicketLines.ticketId, count: count() })
        .from(maintenanceTicketLines)
        .where(inArray(maintenanceTicketLines.ticketId, ticketIds))
        .groupBy(maintenanceTicketLines.ticketId)
      for (const lc of lineCounts) lineCountMap.set(lc.ticketId, lc.count)
    }

    return {
      data: rows.map((row) => ({ ...row, lineCount: lineCountMap.get(row.id) ?? 0 })),
      total,
    }
  },
})
