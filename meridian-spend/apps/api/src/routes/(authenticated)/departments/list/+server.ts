import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { purchaseRequests } from '../../purchase-requests/schema'
import { users } from '../../users/schema'
import { vendorBills } from '../../vendor-bills/schema'
import { departmentEnrichedSchema, departments } from '../schema'

const sortColumns = {
  code: departments.code,
  name: departments.name,
  costCenter: departments.costCenter,
  annualBudgetCents: departments.annualBudgetCents,
  createdAt: departments.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-departments'),
  query: listQuery({
    active: z.enum(['true', 'false']).optional(),
    sort: z.enum(['code', 'name', 'costCenter', 'annualBudgetCents', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(departmentEnrichedSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.active === 'true') conditions.push(eq(departments.active, true))
    else if (state.query.active === 'false') conditions.push(eq(departments.active, false))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(departments.code, pattern),
          ilike(departments.name, pattern),
          ilike(departments.costCenter, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'code']
    const orderBy = state.query.order === 'desc' ? desc(sortCol) : asc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(departments)
      .where(where)

    const rows = await db
      .select({
        id: departments.id,
        code: departments.code,
        name: departments.name,
        costCenter: departments.costCenter,
        annualBudgetCents: departments.annualBudgetCents,
        managerUserId: departments.managerUserId,
        active: departments.active,
        createdByUserId: departments.createdByUserId,
        updatedByUserId: departments.updatedByUserId,
        createdAt: departments.createdAt,
        updatedAt: departments.updatedAt,
        managerName: users.name,
        managerEmail: users.email,
      })
      .from(departments)
      .leftJoin(users, eq(users.id, departments.managerUserId))
      .where(where)
      .orderBy(orderBy, asc(departments.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    const departmentIds = rows.map((row) => row.id)
    const committedMap = new Map<string, number>()
    const spentMap = new Map<string, number>()

    if (departmentIds.length > 0) {
      const committedRows = await db
        .select({
          departmentId: purchaseRequests.departmentId,
          total: sql<number>`coalesce(sum(${purchaseRequests.totalAmountCents}), 0)::int`,
        })
        .from(purchaseRequests)
        .where(
          and(
            inArray(purchaseRequests.departmentId, departmentIds),
            inArray(purchaseRequests.status, ['submitted', 'approved']),
          ),
        )
        .groupBy(purchaseRequests.departmentId)
      for (const row of committedRows) committedMap.set(row.departmentId, Number(row.total))

      const spentRows = await db
        .select({
          departmentId: vendorBills.departmentId,
          total: sql<number>`coalesce(sum(${vendorBills.amountCents}), 0)::int`,
        })
        .from(vendorBills)
        .where(
          and(
            inArray(vendorBills.departmentId, departmentIds),
            inArray(vendorBills.status, ['posted', 'paid']),
          ),
        )
        .groupBy(vendorBills.departmentId)
      for (const row of spentRows) spentMap.set(row.departmentId, Number(row.total))
    }

    return {
      data: rows.map((row) => {
        const committedCents = committedMap.get(row.id) ?? 0
        const spentCents = spentMap.get(row.id) ?? 0
        return {
          ...row,
          committedCents,
          spentCents,
          remainingBudgetCents: row.annualBudgetCents - committedCents - spentCents,
        }
      }),
      total,
    }
  },
})
