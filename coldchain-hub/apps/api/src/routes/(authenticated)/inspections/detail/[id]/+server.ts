import { detail, notFound } from '@southneuhof/sprindle'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { users } from '../../../users/schema'
import { inspectionItemSchema, inspections } from '../../schema'

export const GET = detail({
  ...requirePermission('read-inspections'),
  response: z.object({ data: inspectionItemSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [row] = await db
      .select({
        id: inspections.id,
        unitId: inspections.unitId,
        inspectorUserId: inspections.inspectorUserId,
        startsAt: inspections.startsAt,
        endsAt: inspections.endsAt,
        checklistNotes: inspections.checklistNotes,
        status: inspections.status,
        createdByUserId: inspections.createdByUserId,
        updatedByUserId: inspections.updatedByUserId,
        createdAt: inspections.createdAt,
        updatedAt: inspections.updatedAt,
        unitCode: refrigerationUnits.code,
        unitModelName: refrigerationUnits.modelName,
        inspectorName: users.name,
        inspectorEmail: users.email,
      })
      .from(inspections)
      .innerJoin(refrigerationUnits, eq(refrigerationUnits.id, inspections.unitId))
      .innerJoin(users, eq(users.id, inspections.inspectorUserId))
      .where(eq(inspections.id, state.id))
      .limit(1)

    if (!row) throw notFound('Inspection not found.')
    return row
  },
})
