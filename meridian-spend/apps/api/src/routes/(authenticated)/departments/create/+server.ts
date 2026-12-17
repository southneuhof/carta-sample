import { create, validationError } from '@southneuhof/sprindle'
import { and, eq } from 'drizzle-orm'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { users } from '../../users/schema'
import { departments } from '../schema'

export const POST = create({
  ...requirePermission('write-departments'),
  run: async ({ state }) => {
    const db = getDb()
    const input = state.input as {
      code: string
      name: string
      costCenter: string
      annualBudgetCents: number
      managerUserId?: string | null
      active?: boolean
    }

    const managerUserId = input.managerUserId ?? null
    if (managerUserId) {
      const [manager] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, managerUserId), eq(users.statusCode, 'active')))
        .limit(1)
      if (!manager) throw validationError([{ path: ['managerUserId'], message: 'Selected manager must be an active user.' }])
    }

    const [created] = await db
      .insert(departments)
      .values({
        code: input.code.toUpperCase(),
        name: input.name,
        costCenter: input.costCenter,
        annualBudgetCents: input.annualBudgetCents,
        managerUserId,
        active: input.active ?? true,
        ...state.values,
      })
      .returning()

    return created
  },
})
