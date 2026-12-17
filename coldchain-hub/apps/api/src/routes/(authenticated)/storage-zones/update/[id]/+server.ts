import { HttpError, notFound, update } from '@southneuhof/sprindle'
import { and, eq, ne, sql } from 'drizzle-orm'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { storageZones } from '../../schema'

export const PATCH = update({
  ...requirePermission('write-storage-zones'),
  run: async ({ state }) => {
    const input = state.input as {
      code?: string
      name?: string
      parentZoneId?: string | null
      palletCapacity?: number
      active?: boolean
    }
    const values = state.values as Record<string, unknown>

    return getDb().transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('coldchain_storage_zones_hierarchy'))`)

      const [existing] = await tx
        .select()
        .from(storageZones)
        .where(eq(storageZones.id, state.id))
        .limit(1)
      if (!existing) throw notFound('Storage zone not found.')

      if (input.code !== undefined && input.code !== existing.code) {
        const [duplicate] = await tx
          .select({ id: storageZones.id })
          .from(storageZones)
          .where(and(eq(storageZones.code, input.code), ne(storageZones.id, state.id)))
          .limit(1)
        if (duplicate) {
          throw new HttpError(409, 'ZONE_CODE_EXISTS', { message: `Storage zone code "${input.code}" already exists.` })
        }
      }

      if (input.parentZoneId !== undefined && input.parentZoneId !== null) {
        if (input.parentZoneId === state.id) {
          throw new HttpError(409, 'ZONE_HIERARCHY_CYCLE', { message: 'A storage zone cannot be its own parent.' })
        }

        const [parent] = await tx
          .select({ id: storageZones.id, active: storageZones.active })
          .from(storageZones)
          .where(eq(storageZones.id, input.parentZoneId))
          .limit(1)
        if (!parent) throw notFound('Parent storage zone not found.')

        if (input.parentZoneId !== existing.parentZoneId && !parent.active) {
          throw new HttpError(409, 'PARENT_ZONE_INACTIVE', { message: 'Parent storage zone is inactive.' })
        }

        const cycleCheck = await tx.execute<{ id: string }>(sql`
          WITH RECURSIVE ancestors AS (
            SELECT id, parent_zone_id FROM storage_zones WHERE id = ${input.parentZoneId}
            UNION ALL
            SELECT sz.id, sz.parent_zone_id FROM storage_zones sz
            INNER JOIN ancestors a ON sz.id = a.parent_zone_id
          )
          SELECT id FROM ancestors WHERE id = ${state.id} LIMIT 1
        `)
        if (cycleCheck.rows.length > 0) {
          throw new HttpError(409, 'ZONE_HIERARCHY_CYCLE', { message: 'Reparenting would create a hierarchy cycle.' })
        }
      }

      const [updated] = await tx
        .update(storageZones)
        .set({
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.parentZoneId !== undefined ? { parentZoneId: input.parentZoneId } : {}),
          ...(input.palletCapacity !== undefined ? { palletCapacity: input.palletCapacity } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
          ...values,
        })
        .where(eq(storageZones.id, state.id))
        .returning()

      return updated
    })
  },
})
