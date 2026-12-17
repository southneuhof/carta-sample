import { defineResource } from '@southneuhof/loom'
import { appDisplayPresets, appLabels } from '@/configs/fields'
import { api, collectionQueryFields } from '@/framework/api'
import { permissionRoutes } from '@/framework/routeAccess'
import { z } from 'zod/v4'

const recordSchema = api.recordSchema(permissionRoutes.detail.path)
const querySchema = z.object({ ...collectionQueryFields, sort: z.enum(['permissionCode', 'name']).optional() })

export const permissionResource = defineResource({
  key: 'permissions',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    permissionCode: { label: 'Code' },
    name: { label: appLabels.name },
    description: { label: 'Description' },
    active: { label: appLabels.active, display: appDisplayPresets.active },
  },
  list: {
    ...permissionRoutes.list.access,
    querySchema,
    load: api.collection(permissionRoutes.list.path),
    columns: {
      permissionCode: { sortable: true },
      name: { sortable: true },
      description: { class: 'line-clamp-3 text-ellipsis' },
      active: {},
    },
  },
  detail: {
    ...permissionRoutes.detail.access,
    title: 'Permission',
    load: api.record(permissionRoutes.detail.path),
    fields: ['permissionCode', 'name', 'description', 'active'],
  },
})
