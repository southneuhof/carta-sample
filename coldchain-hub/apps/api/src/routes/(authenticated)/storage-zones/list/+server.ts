import { list, listMetaSchema, listQuery } from '@southneuhof/sprindle'
import { count, ne, sql } from 'drizzle-orm'
import { z } from 'zod/v4'
import { getDb } from '../../../../db'
import { requirePermission } from '../../../../identity'
import { refrigerationUnits } from '../../refrigeration-units/schema'
import { storageZoneItemSchema, storageZoneListContextSchema, storageZones } from '../schema'

export const GET = list({
  ...requirePermission('read-storage-zones'),
  query: listQuery({
    active: z.enum(['true', 'false']).optional(),
    sort: z.enum(['code', 'name', 'palletCapacity', 'createdAt']).optional(),
  }),
  response: z.object({
    data: z.array(storageZoneItemSchema),
    meta: listMetaSchema,
    context: storageZoneListContextSchema,
  }),
  run: async ({ state }) => {
    const db = getDb()
    const [allZones, unitCounts] = await Promise.all([
      db.select().from(storageZones).orderBy(storageZones.code),
      db
        .select({
          storageZoneId: refrigerationUnits.storageZoneId,
          activeCount: count(),
        })
        .from(refrigerationUnits)
        .where(ne(refrigerationUnits.status, 'retired'))
        .groupBy(refrigerationUnits.storageZoneId),
    ])

    const directUnitMap = new Map<string, number>()
    for (const row of unitCounts) {
      if (row.storageZoneId) directUnitMap.set(row.storageZoneId, row.activeCount)
    }

    const zoneById = new Map(allZones.map((zone) => [zone.id, zone]))
    const childrenByParent = new Map<string | null, typeof allZones>()
    for (const zone of allZones) {
      const key = zone.parentZoneId ?? null
      const listForParent = childrenByParent.get(key)
      if (listForParent) listForParent.push(zone)
      else childrenByParent.set(key, [zone])
    }

    const rollupMemo = new Map<string, { palletCapacity: number; activeUnitCount: number }>()
    const computeRollup = (zoneId: string, visiting = new Set<string>()): { palletCapacity: number; activeUnitCount: number } => {
      const cached = rollupMemo.get(zoneId)
      if (cached) return cached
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
      const result = { palletCapacity, activeUnitCount }
      rollupMemo.set(zoneId, result)
      return result
    }

    for (const zone of allZones) computeRollup(zone.id)

    const search = state.query.search?.trim().toLowerCase() ?? ''
    const activeFilter = state.query.active

    const matchedIds = new Set<string>()
    for (const zone of allZones) {
      if (activeFilter === 'true' && !zone.active) continue
      if (activeFilter === 'false' && zone.active) continue
      if (search && !zone.code.toLowerCase().includes(search) && !zone.name.toLowerCase().includes(search)) continue
      matchedIds.add(zone.id)
    }

    const includedIds = new Set(matchedIds)
    if (search) {
      for (const id of matchedIds) {
        let current = zoneById.get(id)?.parentZoneId ?? null
        const guard = new Set<string>()
        while (current && !guard.has(current)) {
          guard.add(current)
          includedIds.add(current)
          current = zoneById.get(current)?.parentZoneId ?? null
        }
      }
    }

    const sortField = state.query.sort ?? 'code'
    const sortDir = state.query.order === 'desc' ? -1 : 1

    const enriched = allZones
      .filter((zone) => includedIds.has(zone.id))
      .map((zone) => {
        const parent = zone.parentZoneId ? zoneById.get(zone.parentZoneId) : undefined
        const rollup = rollupMemo.get(zone.id) ?? { palletCapacity: zone.palletCapacity, activeUnitCount: directUnitMap.get(zone.id) ?? 0 }
        return {
          ...zone,
          parentZoneCode: parent?.code ?? null,
          parentZoneName: parent?.name ?? null,
          directActiveUnitCount: directUnitMap.get(zone.id) ?? 0,
          rolledUpPalletCapacity: rollup.palletCapacity,
          rolledUpActiveUnitCount: rollup.activeUnitCount,
        }
      })
      .sort((a, b) => {
        const aVal = a[sortField]
        const bVal = b[sortField]
        if (typeof aVal === 'number' && typeof bVal === 'number') return (aVal - bVal) * sortDir
        return String(aVal).localeCompare(String(bVal)) * sortDir
      })

    const totalPalletCapacity = allZones.reduce((sum, z) => sum + z.palletCapacity, 0)
    const totalActiveUnitCount = allZones.reduce((sum, z) => sum + (directUnitMap.get(z.id) ?? 0), 0)

    const page = state.query.page
    const pageSize = state.query.pageSize
    const start = (page - 1) * pageSize
    const paged = enriched.slice(start, start + pageSize)

    return {
      data: paged,
      total: enriched.length,
      context: {
        totalPalletCapacity,
        totalActiveUnitCount,
      },
    }
  },
})

void sql
