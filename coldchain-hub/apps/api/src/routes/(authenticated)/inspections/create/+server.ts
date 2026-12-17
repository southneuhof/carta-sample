import { create, HttpError, notFound } from '@southneuhof/sprindle'
import { and, eq, gt, lt } from 'drizzle-orm'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { users } from '../../users/schema'
import { inspections } from '../schema'

export const POST = create({
  ...requirePermission('write-inspections'),
  run: async ({ state }) => {
    const input = state.input as {
      unitId: string
      inspectorUserId: string
      startsAt: string
      endsAt: string
      checklistNotes?: string | null
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [unit] = await tx
        .select({ id: refrigerationUnits.id, status: refrigerationUnits.status })
        .from(refrigerationUnits)
        .where(eq(refrigerationUnits.id, input.unitId))
        .limit(1)
        .for('update')
      if (!unit) throw notFound('Refrigeration unit not found.')

      const [inspector] = await tx
        .select({ id: users.id, statusCode: users.statusCode })
        .from(users)
        .where(eq(users.id, input.inspectorUserId))
        .limit(1)
        .for('update')
      if (!inspector) throw notFound('Inspector not found.')

      if (unit.status === 'retired') {
        throw new HttpError(409, 'UNIT_RETIRED', { message: 'Cannot schedule an inspection for a retired unit.' })
      }
      if (inspector.statusCode !== 'active') {
        throw new HttpError(409, 'INSPECTOR_INACTIVE', { message: 'Selected inspector is not active.' })
      }

      const [unitConflict] = await tx
        .select({ id: inspections.id })
        .from(inspections)
        .where(
          and(
            eq(inspections.status, 'scheduled'),
            eq(inspections.unitId, unit.id),
            lt(inspections.startsAt, input.endsAt),
            gt(inspections.endsAt, input.startsAt),
          ),
        )
        .limit(1)
      if (unitConflict) {
        throw new HttpError(409, 'UNIT_SCHEDULE_CONFLICT', {
          message: 'This refrigeration unit already has an overlapping scheduled inspection.',
        })
      }

      const [inspectorConflict] = await tx
        .select({ id: inspections.id })
        .from(inspections)
        .where(
          and(
            eq(inspections.status, 'scheduled'),
            eq(inspections.inspectorUserId, inspector.id),
            lt(inspections.startsAt, input.endsAt),
            gt(inspections.endsAt, input.startsAt),
          ),
        )
        .limit(1)
      if (inspectorConflict) {
        throw new HttpError(409, 'INSPECTOR_SCHEDULE_CONFLICT', {
          message: 'The selected inspector already has an overlapping scheduled inspection.',
        })
      }

      const [created] = await tx
        .insert(inspections)
        .values({
          unitId: unit.id,
          inspectorUserId: inspector.id,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          checklistNotes: input.checklistNotes ?? null,
          status: 'scheduled',
          ...values,
        })
        .returning()

      return created
    })
  },
})
