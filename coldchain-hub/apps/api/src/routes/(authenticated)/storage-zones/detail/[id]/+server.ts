import { detail, notFound } from '@southneuhof/sprindle'
import { count, ne } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../../db'
import { requirePermission } from '../../../../../identity'
import { refrigerationUnits } from '../../../refrigeration-units/schema'
import { storageZoneItemSchema, storageZones } from '../../schema'

export const GET = detail({
  ...requirePermission('read-storage-zones'),
  response: z.object({ data: storageZoneItemSchema }),
  run: async ({ state }) => {
    const db = getDb()
    const [allZones, unitCounts] = await Promise.all([
      db.select().from(storageZones),
      db
        .select({
          storageZoneId: refrigerationUnits.storageZoneId,
          activeCount: count(),
        })
        .from(refrigerationUnits)
        .where(ne(refrigerationUnits.status, 'retired'))
        .groupBy(refrigerationUnits.storageZoneId),
    ])

    const zoneById = new Map(allZones.map((zone) => [zone.id, zone]))
    const target = zoneById.get(state.id)
    if (!target) throw notFound('Storage zone not found.')

    const directUnitMap = new Map<string, number>()
    for (const row of unitCounts) {
      if (row.storageZoneId) directUnitMap.set(row.storageZoneId, row.activeCount)
    }

    const childrenByParent = new Map<string | null, typeof allZones>()
    for (const zone of allZones) {
      const key = zone.parentZoneId ?? null
      const listForParent = childrenByParent.get(key)
      if (listForParent) listForParent.push(zone)
      else childrenByParent.set(key, [zone])
    }

    const computeRollup = (zoneId: string, visiting = new Set<string>()): { palletCapacity: number; activeUnitCount: number } => {
      if (visiting.has(zoneId)) return { palletCapacity: 0, activeUnitCount: 0 }
      visiting.add(zoneId)
      const zone = zoneById.get(zoneId)
      if (!zone) return { palletCapacity: 0, activeUnitCount: 0 }
      let palletCapacity = zone.palletCapacity
      let activeUnitCount = directUnitMap.get(zoneId) ?? 0
      for (const child of childrenByParent.get(zoneId) ?? []) {
        const childRollup = computeRollup(child.id, visiting)
        palletCapacity += childRollup.palletCapacity
        activeUnitCount += childRollup.activeUnitCount
      }
      return { palletCapacity, activeUnitCount }
    }

    const rollup = computeRollup(target.id)
    const parent = target.parentZoneId ? zoneById.get(target.parentZoneId) : undefined

    return {
      ...target,
      parentZoneCode: parent?.code ?? null,
      parentZoneName: parent?.name ?? null,
      directActiveUnitCount: directUnitMap.get(target.id) ?? 0,
      rolledUpPalletCapacity: rollup.palletCapacity,
      rolledUpActiveUnitCount: rollup.activeUnitCount,
    }
  },
})
