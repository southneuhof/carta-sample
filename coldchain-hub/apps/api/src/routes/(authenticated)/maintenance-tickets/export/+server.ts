import { defineRoute } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { maintenanceTicketLines, maintenanceTickets, maintenanceTicketStatusSchema } from '../schema'

const sortColumns = {
  ticketNumber: maintenanceTickets.ticketNumber,
  title: maintenanceTickets.title,
  status: maintenanceTickets.status,
  totalCostCents: maintenanceTickets.totalCostCents,
  createdAt: maintenanceTickets.createdAt,
} as const

function csvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`
  return safe
}

export const GET = defineRoute({
  ...requirePermission('export-maintenance-tickets'),
  query: z.object({
    search: z.string().optional(),
    status: maintenanceTicketStatusSchema.optional(),
    unitId: z.string().trim().min(1).optional(),
    sort: z.enum(['ticketNumber', 'title', 'status', 'totalCostCents', 'createdAt']).optional(),
    order: z.enum(['asc', 'desc']).optional(),
  }),
  response: {
    status: 200,
    contentType: 'text/csv; charset=utf-8',
    schema: z.string(),
  },
  action: async ({ query, c }) => {
    const db = getDb()
    const conditions: SQL[] = []

    if (query.status) conditions.push(eq(maintenanceTickets.status, query.status))
    if (query.unitId) conditions.push(eq(maintenanceTickets.unitId, query.unitId))

    const search = query.search?.trim()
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
    const sortCol = sortColumns[query.sort ?? 'createdAt']
    const orderBy = query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const rows = await db
      .select({
        id: maintenanceTickets.id,
        ticketNumber: maintenanceTickets.ticketNumber,
        title: maintenanceTickets.title,
        unitCode: refrigerationUnits.code,
        unitModelName: refrigerationUnits.modelName,
        status: maintenanceTickets.status,
        totalCostCents: maintenanceTickets.totalCostCents,
        createdAt: maintenanceTickets.createdAt,
        closedAt: maintenanceTickets.closedAt,
        notes: maintenanceTickets.notes,
      })
      .from(maintenanceTickets)
      .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, maintenanceTickets.unitId))
      .where(where)
      .orderBy(orderBy, asc(maintenanceTickets.id))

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

    const header = [
      'Ticket Number',
      'Title',
      'Unit Code',
      'Unit Model',
      'Status',
      'Line Count',
      'Total Cost (USD)',
      'Total Cost (Cents)',
      'Created At',
      'Closed At',
      'Notes',
    ].join(',')

    const lines = rows.map((row) =>
      [
        csvCell(row.ticketNumber),
        csvCell(row.title),
        csvCell(row.unitCode),
        csvCell(row.unitModelName),
        csvCell(row.status),
        csvCell(lineCountMap.get(row.id) ?? 0),
        csvCell((row.totalCostCents / 100).toFixed(2)),
        csvCell(row.totalCostCents),
        csvCell(row.createdAt),
        csvCell(row.closedAt ?? ''),
        csvCell(row.notes ?? ''),
      ].join(','),
    )

    const body = [header, ...lines].join('\r\n')
    c.header('Content-Type', 'text/csv; charset=utf-8')
    c.header('Content-Disposition', 'attachment; filename="maintenance-tickets.csv"')
    return c.body(body)
  },
})
