import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { departments } from '../../departments/schema'
import { users } from '../../users/schema'
import { vendors } from '../../vendors/schema'
import { purchaseRequestLines, purchaseRequestListItemSchema, purchaseRequests, purchaseRequestStatusSchema } from '../schema'

const sortColumns = {
  requestNumber: purchaseRequests.requestNumber,
  title: purchaseRequests.title,
  status: purchaseRequests.status,
  neededByDate: purchaseRequests.neededByDate,
  totalAmountCents: purchaseRequests.totalAmountCents,
  createdAt: purchaseRequests.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-purchase-requests'),
  query: listQuery({
    status: purchaseRequestStatusSchema.optional(),
    departmentId: z.string().trim().min(1).optional(),
    vendorId: z.string().trim().min(1).optional(),
    sort: z.enum(['requestNumber', 'title', 'status', 'neededByDate', 'totalAmountCents', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(purchaseRequestListItemSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.status) conditions.push(eq(purchaseRequests.status, state.query.status))
    if (state.query.departmentId) conditions.push(eq(purchaseRequests.departmentId, state.query.departmentId))
    if (state.query.vendorId) conditions.push(eq(purchaseRequests.vendorId, state.query.vendorId))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(purchaseRequests.requestNumber, pattern),
          ilike(purchaseRequests.title, pattern),
          ilike(departments.code, pattern),
          ilike(departments.name, pattern),
          ilike(vendors.code, pattern),
          ilike(vendors.name, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'createdAt']
    const orderBy = state.query.order === 'asc' ? asc(sortCol) : desc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(purchaseRequests)
      .innerJoin(departments, eq(departments.id, purchaseRequests.departmentId))
      .innerJoin(vendors, eq(vendors.id, purchaseRequests.vendorId))
      .innerJoin(users, eq(users.id, purchaseRequests.requesterUserId))
      .where(where)

    const rows = await db
      .select({
        id: purchaseRequests.id,
        requestNumber: purchaseRequests.requestNumber,
        departmentId: purchaseRequests.departmentId,
        vendorId: purchaseRequests.vendorId,
        requesterUserId: purchaseRequests.requesterUserId,
        title: purchaseRequests.title,
        justification: purchaseRequests.justification,
        neededByDate: purchaseRequests.neededByDate,
        status: purchaseRequests.status,
        totalAmountCents: purchaseRequests.totalAmountCents,
        approvedByUserId: purchaseRequests.approvedByUserId,
        approvedAt: purchaseRequests.approvedAt,
        decisionNote: purchaseRequests.decisionNote,
        createdByUserId: purchaseRequests.createdByUserId,
        updatedByUserId: purchaseRequests.updatedByUserId,
        createdAt: purchaseRequests.createdAt,
        updatedAt: purchaseRequests.updatedAt,
        departmentCode: departments.code,
        departmentName: departments.name,
        vendorCode: vendors.code,
        vendorName: vendors.name,
        requesterName: users.name,
        requesterEmail: users.email,
      })
      .from(purchaseRequests)
      .innerJoin(departments, eq(departments.id, purchaseRequests.departmentId))
      .innerJoin(vendors, eq(vendors.id, purchaseRequests.vendorId))
      .innerJoin(users, eq(users.id, purchaseRequests.requesterUserId))
      .where(where)
      .orderBy(orderBy, asc(purchaseRequests.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    const requestIds = rows.map((row) => row.id)
    const lineCountMap = new Map<string, number>()
    if (requestIds.length > 0) {
      const lineCounts = await db
        .select({ requestId: purchaseRequestLines.requestId, count: count() })
        .from(purchaseRequestLines)
        .where(inArray(purchaseRequestLines.requestId, requestIds))
        .groupBy(purchaseRequestLines.requestId)
      for (const lc of lineCounts) lineCountMap.set(lc.requestId, lc.count)
    }

    const approverIds = [...new Set(rows.map((row) => row.approvedByUserId).filter((id): id is string => Boolean(id)))]
    const approverNameMap = new Map<string, string>()
    if (approverIds.length > 0) {
      const approvers = await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, approverIds))
      for (const approver of approvers) approverNameMap.set(approver.id, approver.name)
    }

    return {
      data: rows.map((row) => ({
        ...row,
        approvedByName: row.approvedByUserId ? (approverNameMap.get(row.approvedByUserId) ?? null) : null,
        lineCount: lineCountMap.get(row.id) ?? 0,
      })),
      total,
    }
  },
})
