import { notFound, update, validationError } from '@southneuhof/sprindle'
import { and, eq, type SQL } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { users } from '../../../users/schema'
import { departments } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-departments'),
  run: async ({ state }) => {
    const db = getDb()
    const input = state.input as {
      code?: string
      name?: string
      costCenter?: string
      annualBudgetCents?: number
      managerUserId?: string | null
      active?: boolean
    }

    if (input.managerUserId) {
      const [manager] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, input.managerUserId), eq(users.statusCode, 'active')))
        .limit(1)
      if (!manager) throw validationError([{ path: ['managerUserId'], message: 'Selected manager must be an active user.' }])
    }

    const patch: Record<string, unknown> = {}
    if (input.code !== undefined) patch.code = input.code.toUpperCase()
    if (input.name !== undefined) patch.name = input.name
    if (input.costCenter !== undefined) patch.costCenter = input.costCenter
    if (input.annualBudgetCents !== undefined) patch.annualBudgetCents = input.annualBudgetCents
    if (input.managerUserId !== undefined) patch.managerUserId = input.managerUserId
    if (input.active !== undefined) patch.active = input.active

    const [updated] = await db
      .update(departments)
      .set({ ...patch, ...state.values })
      .where(and(eq(departments.id, state.id), ...(state.where as SQL[])))
      .returning()

    if (!updated) throw notFound('Department not found.')
    return updated
  },
})
