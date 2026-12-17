import { detail, notFound } from '@southneuhof/sprindle'
import { and, count, eq, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { purchaseRequests } from '../../../purchase-requests/schema'
import { vendorBills } from '../../../vendor-bills/schema'
import { vendorEnrichedSchema, vendors } from '../../schema'

export const GET = detail({
  ...requirePermission('read-vendors'),
  response: z.object({ data: vendorEnrichedSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
      .select()
      .from(vendors)
      .where(and(eq(vendors.id, state.id), ...(state.where as SQL[])))
      .limit(1)

    if (!row) throw notFound('Vendor not found.')

    const [{ requestCount }] = await db
      .select({ requestCount: count() })
      .from(purchaseRequests)
      .where(eq(purchaseRequests.vendorId, row.id))

    const [billStats] = await db
      .select({
        billCount: count(),
        billedCents: sql<number>`coalesce(sum(case when ${vendorBills.status} in ('posted', 'paid') then ${vendorBills.amountCents} else 0 end), 0)::int`,
      })
      .from(vendorBills)
      .where(eq(vendorBills.vendorId, row.id))

    return {
      ...row,
      requestCount,
      billCount: billStats?.billCount ?? 0,
      totalBilledCents: Number(billStats?.billedCents ?? 0),
    }
  },
})
