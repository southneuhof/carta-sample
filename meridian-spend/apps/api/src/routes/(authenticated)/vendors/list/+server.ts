import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { purchaseRequests } from '../../purchase-requests/schema'
import { vendorBills } from '../../vendor-bills/schema'
import { vendorCategorySchema, vendorEnrichedSchema, vendors } from '../schema'

const sortColumns = {
  code: vendors.code,
  name: vendors.name,
  category: vendors.category,
  paymentTermsDays: vendors.paymentTermsDays,
  createdAt: vendors.createdAt,
} as const

export const GET = list({
  ...requirePermission('read-vendors'),
  query: listQuery({
    category: vendorCategorySchema.optional(),
    active: z.enum(['true', 'false']).optional(),
    sort: z.enum(['code', 'name', 'category', 'paymentTermsDays', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(vendorEnrichedSchema),
    meta: listMetaSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const conditions: SQL[] = [...(state.where as SQL[])]

    if (state.query.category) conditions.push(eq(vendors.category, state.query.category))
    if (state.query.active === 'true') conditions.push(eq(vendors.active, true))
    else if (state.query.active === 'false') conditions.push(eq(vendors.active, false))

    const search = state.query.search?.trim()
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(
          ilike(vendors.code, pattern),
          ilike(vendors.name, pattern),
          ilike(vendors.contactName, pattern),
          ilike(vendors.contactEmail, pattern),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const sortCol = sortColumns[state.query.sort ?? 'name']
    const orderBy = state.query.order === 'desc' ? desc(sortCol) : asc(sortCol)

    const [{ total }] = await db
      .select({ total: count() })
      .from(vendors)
      .where(where)

    const rows = await db
      .select()
      .from(vendors)
      .where(where)
      .orderBy(orderBy, asc(vendors.id))
      .limit(state.query.pageSize)
      .offset((state.query.page - 1) * state.query.pageSize)

    const vendorIds = rows.map((row) => row.id)
    const requestCountMap = new Map<string, number>()
    const billCountMap = new Map<string, number>()
    const billedMap = new Map<string, number>()

    if (vendorIds.length > 0) {
      const requestCounts = await db
        .select({ vendorId: purchaseRequests.vendorId, count: count() })
        .from(purchaseRequests)
        .where(inArray(purchaseRequests.vendorId, vendorIds))
        .groupBy(purchaseRequests.vendorId)
      for (const row of requestCounts) requestCountMap.set(row.vendorId, row.count)

      const billStats = await db
        .select({
          vendorId: vendorBills.vendorId,
          count: count(),
          billedCents: sql<number>`coalesce(sum(case when ${vendorBills.status} in ('posted', 'paid') then ${vendorBills.amountCents} else 0 end), 0)::int`,
        })
        .from(vendorBills)
        .where(inArray(vendorBills.vendorId, vendorIds))
        .groupBy(vendorBills.vendorId)
      for (const row of billStats) {
        billCountMap.set(row.vendorId, row.count)
        billedMap.set(row.vendorId, Number(row.billedCents))
      }
    }

    return {
      data: rows.map((row) => ({
        ...row,
        requestCount: requestCountMap.get(row.id) ?? 0,
        billCount: billCountMap.get(row.id) ?? 0,
        totalBilledCents: billedMap.get(row.id) ?? 0,
      })),
      total,
    }
  },
})
