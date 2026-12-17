import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { storageZoneRoutes } from '@/framework/routeAccess'

const recordSchema = api.recordSchema(storageZoneRoutes.detail.path)
export type StorageZoneRecord = z.output<typeof recordSchema>
export type StorageZoneNode = StorageZoneRecord & { children: StorageZoneNode[] }

const loadZonesRaw = api.collection(storageZoneRoutes.list.path)
const loadDetail = api.record(storageZoneRoutes.detail.path)

const querySchema = z.object({
  ...collectionQueryFields,
  active: z.enum(['true', 'false']).optional(),
  sort: z.enum(['code', 'name', 'palletCapacity', 'createdAt']).optional(),
})

const storageZoneFormSchema = z.strictObject({
  code: z.string().trim().min(1, 'Code is required.').max(32),
  name: z.string().trim().min(1, 'Name is required.').max(160),
  parentZoneId: z.string().nullable().optional(),
  palletCapacity: z.number().int().min(0, 'Pallet capacity must be 0 or greater.'),
  active: z.boolean(),
})

function buildZoneTree(rows: StorageZoneRecord[]): StorageZoneNode[] {
  const byId = new Map<string, StorageZoneNode>()
  for (const row of rows) {
    byId.set(row.id, { ...row, children: [] })
  }
  const roots: StorageZoneNode[] = []
  for (const node of byId.values()) {
    if (node.parentZoneId && byId.has(node.parentZoneId)) {
      byId.get(node.parentZoneId)!.children.push(node)
    } else {
      roots.push(node)
    }
  }
  return roots
}

const activeStatusOptions = {
  true: { label: 'Active', color: 'success' as const },
  false: { label: 'Inactive', color: 'neutral' as const },
}

export const storageZones = defineResource({
  key: 'storage-zones',
  identity: (record: StorageZoneNode) => record.id,
  fields: {
    code: { label: 'Code', input: { renderer: 'text', props: { placeholder: 'e.g. BF-03' } } },
    name: { label: 'Name', input: { renderer: 'text', props: { placeholder: 'Zone name' } } },
    parentZoneId: {
      label: 'Parent Zone',
      display: {
        read: (record: StorageZoneRecord) => (record.parentZoneCode ? `${record.parentZoneCode} - ${record.parentZoneName}` : '-'),
      },
      input: {
        renderer: 'select',
        props: {
          clearable: true,
          placeholder: 'None (top-level)',
          source: {
            key: 'storage-zones',
            operation: 'parent-options',
            scope: { pageSize: 200 },
            load: async (context) => (await loadZonesRaw(context)).data.filter((zone) => zone.active).map((zone) => ({ id: zone.id, label: `${zone.code} - ${zone.name}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    palletCapacity: {
      label: 'Pallet Capacity',
      display: { format: 'number' },
      input: { renderer: 'number', props: { min: 0, step: 1 } },
    },
    directActiveUnitCount: {
      label: 'Direct Active Units',
      display: { format: 'number' },
    },
    rolledUpPalletCapacity: {
      label: 'Rolled-Up Capacity',
      display: { format: 'number' },
    },
    rolledUpActiveUnitCount: {
      label: 'Rolled-Up Units',
      display: { format: 'number' },
    },
    active: {
      label: 'Status',
      display: {
        renderer: 'chip',
        read: (record: StorageZoneRecord) => String(record.active),
        props: { options: activeStatusOptions },
      },
      input: { renderer: 'checkbox', props: {}, initialValue: true },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...storageZoneRoutes.list.access,
    querySchema,
    load: async (context) => {
      const response = await loadZonesRaw({
        ...context,
        query: { ...context.query, pageSize: 200 },
      })
      return {
        ...response,
        data: buildZoneTree(response.data),
      }
    },
    columns: {
      name: { label: 'Zone', sortable: true },
      code: { sortable: true },
      active: { align: 'center' },
      palletCapacity: { label: 'Own Pallets', align: 'end', sortable: true },
      directActiveUnitCount: { label: 'Direct Units', align: 'end' },
      rolledUpPalletCapacity: { label: 'Total Pallets', align: 'end' },
      rolledUpActiveUnitCount: { label: 'Total Units', align: 'end' },
    },
    footerRows: ({ context }) => {
      const ctx = context as { totalPalletCapacity?: number; totalActiveUnitCount?: number } | undefined
      if (!ctx) return []
      return [
        {
          key: 'facility-total',
          cells: {
            name: { text: 'Facility Total' },
            rolledUpPalletCapacity: { text: String(ctx.totalPalletCapacity ?? 0) },
            rolledUpActiveUnitCount: { text: String(ctx.totalActiveUnitCount ?? 0) },
          },
        },
      ]
    },
  },
  create: {
    ...storageZoneRoutes.create.access,
    schema: storageZoneFormSchema,
    fields: ['code', 'name', 'parentZoneId', 'palletCapacity', 'active'],
    submit: (body) =>
      api.call(storageZoneRoutes.create.method, storageZoneRoutes.create.path, {
        body: {
          code: body.code,
          name: body.name,
          parentZoneId: body.parentZoneId || null,
          palletCapacity: body.palletCapacity,
          active: body.active,
        },
      }),
  },
  detail: {
    ...storageZoneRoutes.detail.access,
    title: 'Storage Zone Detail',
    load: async (context) => {
      const record = await loadDetail(context)
      return record ? { ...record, children: [] as StorageZoneNode[] } : record
    },
    fields: ['code', 'name', 'parentZoneId', 'active', 'palletCapacity', 'directActiveUnitCount', 'rolledUpPalletCapacity', 'rolledUpActiveUnitCount', 'createdAt', 'updatedAt'],
  },
  update: {
    ...storageZoneRoutes.update.access,
    schema: storageZoneFormSchema,
    fields: ['code', 'name', 'parentZoneId', 'palletCapacity', 'active'],
    load: async (context) => {
      const record = await loadDetail(context)
      return record ? { ...record, children: [] as StorageZoneNode[] } : record
    },
    toDraft: (record) => ({
      code: record.code,
      name: record.name,
      parentZoneId: record.parentZoneId,
      palletCapacity: record.palletCapacity,
      active: record.active,
    }),
    submit: (body, { id }) =>
      api.call(storageZoneRoutes.update.method, storageZoneRoutes.update.path, {
        params: { path: { id } },
        body: {
          code: body.code,
          name: body.name,
          parentZoneId: body.parentZoneId || null,
          palletCapacity: body.palletCapacity,
          active: body.active,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/storage-zones/delete/{id}'),
    confirmTitle: 'Delete Storage Zone',
    confirmMessage: (record) => `Delete storage zone "${record.code} - ${record.name}"? Zones with active sub-zones or active units cannot be deleted.`,
    run: (record) => api.call('DELETE', '/storage-zones/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
