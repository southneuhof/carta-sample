import { HttpError, notFound, update } from '@southneuhof/sprindle'
import { and, eq, gt, inArray, lt, ne } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { users } from '../../../users/schema'
import { inspections } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-inspections'),
  run: async ({ state }) => {
    const input = state.input as {
      unitId?: string
      inspectorUserId?: string
      startsAt?: string
      endsAt?: string
      checklistNotes?: string | null
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      const [probe] = await tx
        .select({ id: inspections.id, unitId: inspections.unitId, inspectorUserId: inspections.inspectorUserId })
        .from(inspections)
        .where(eq(inspections.id, state.id))
        .limit(1)
      if (!probe) throw notFound('Inspection not found.')

      const unitIds = Array.from(new Set([probe.unitId, ...(input.unitId ? [input.unitId] : [])])).sort()
      const lockedUnits = await tx
        .select({ id: refrigerationUnits.id, status: refrigerationUnits.status })
        .from(refrigerationUnits)
        .where(inArray(refrigerationUnits.id, unitIds))
        .orderBy(refrigerationUnits.id)
        .for('update')
      const unitMap = new Map(lockedUnits.map((u) => [u.id, u]))

      const userIds = Array.from(new Set([probe.inspectorUserId, ...(input.inspectorUserId ? [input.inspectorUserId] : [])])).sort()
      const lockedUsers = await tx
        .select({ id: users.id, statusCode: users.statusCode })
        .from(users)
        .where(inArray(users.id, userIds))
        .orderBy(users.id)
        .for('update')
      const userMap = new Map(lockedUsers.map((u) => [u.id, u]))

      const [existing] = await tx
        .select()
        .from(inspections)
        .where(eq(inspections.id, state.id))
        .limit(1)
        .for('update')
      if (!existing) throw notFound('Inspection not found.')

      if (existing.status !== 'scheduled') {
        throw new HttpError(409, 'INSPECTION_LOCKED', { message: 'Completed or cancelled inspections cannot be edited.' })
      }

      const nextUnitId = input.unitId ?? existing.unitId
      const nextInspectorId = input.inspectorUserId ?? existing.inspectorUserId
      const nextStartsAt = input.startsAt ?? existing.startsAt
      const nextEndsAt = input.endsAt ?? existing.endsAt

      if (new Date(nextEndsAt).getTime() <= new Date(nextStartsAt).getTime()) {
        throw new HttpError(422, 'validation_error', {
          message: 'End time must be after start time.',
          issues: [{ path: ['endsAt'], message: 'End time must be after start time.' }],
        })
      }

      const targetUnit = unitMap.get(nextUnitId)
      if (!targetUnit) throw notFound('Refrigeration unit not found.')
      if (targetUnit.status === 'retired') {
        throw new HttpError(409, 'UNIT_RETIRED', { message: 'Cannot schedule an inspection for a retired unit.' })
      }

      const targetInspector = userMap.get(nextInspectorId)
      if (!targetInspector) throw notFound('Inspector not found.')
      if (targetInspector.statusCode !== 'active') {
        throw new HttpError(409, 'INSPECTOR_INACTIVE', { message: 'Selected inspector is not active.' })
      }

      const [unitConflict] = await tx
        .select({ id: inspections.id })
        .from(inspections)
        .where(
          and(
            eq(inspections.status, 'scheduled'),
            ne(inspections.id, existing.id),
            eq(inspections.unitId, nextUnitId),
            lt(inspections.startsAt, nextEndsAt),
            gt(inspections.endsAt, nextStartsAt),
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
            ne(inspections.id, existing.id),
            eq(inspections.inspectorUserId, nextInspectorId),
            lt(inspections.startsAt, nextEndsAt),
            gt(inspections.endsAt, nextStartsAt),
          ),
        )
        .limit(1)
      if (inspectorConflict) {
        throw new HttpError(409, 'INSPECTOR_SCHEDULE_CONFLICT', {
          message: 'The selected inspector already has an overlapping scheduled inspection.',
        })
      }

      const [updated] = await tx
        .update(inspections)
        .set({
          unitId: nextUnitId,
          inspectorUserId: nextInspectorId,
          startsAt: nextStartsAt,
          endsAt: nextEndsAt,
          ...(input.checklistNotes !== undefined ? { checklistNotes: input.checklistNotes } : {}),
          ...values,
        })
        .where(eq(inspections.id, existing.id))
        .returning()

      return updated
    })
  },
})
