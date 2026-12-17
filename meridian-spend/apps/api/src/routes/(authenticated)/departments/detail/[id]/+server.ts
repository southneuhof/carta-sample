import { detail, notFound } from '@southneuhof/sprindle'
import { and, eq, inArray, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { purchaseRequests } from '../../../purchase-requests/schema'
import { users } from '../../../users/schema'
import { vendorBills } from '../../../vendor-bills/schema'
import { departmentEnrichedSchema, departments } from '../../schema'

export const GET = detail({
  ...requirePermission('read-departments'),
  response: z.object({ data: departmentEnrichedSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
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
      .where(and(eq(departments.id, state.id), ...(state.where as SQL[])))
      .limit(1)

    if (!row) throw notFound('Department not found.')

    const [committedRow] = await db
      .select({
        total: sql<number>`coalesce(sum(${purchaseRequests.totalAmountCents}), 0)::int`,
      })
      .from(purchaseRequests)
      .where(
        and(
          eq(purchaseRequests.departmentId, row.id),
          inArray(purchaseRequests.status, ['submitted', 'approved']),
        ),
      )

    const [spentRow] = await db
      .select({
        total: sql<number>`coalesce(sum(${vendorBills.amountCents}), 0)::int`,
      })
      .from(vendorBills)
      .where(
        and(
          eq(vendorBills.departmentId, row.id),
          inArray(vendorBills.status, ['posted', 'paid']),
        ),
      )

    const committedCents = Number(committedRow?.total ?? 0)
    const spentCents = Number(spentRow?.total ?? 0)

    return {
      ...row,
      committedCents,
      spentCents,
      remainingBudgetCents: row.annualBudgetCents - committedCents - spentCents,
    }
  },
})
