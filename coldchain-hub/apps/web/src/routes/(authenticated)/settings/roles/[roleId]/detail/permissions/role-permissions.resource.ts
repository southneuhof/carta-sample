import { defineResource } from '@southneuhof/loom'
import { api, collectionQueryFields } from '@/framework/api'
import { listRolePermissions, rolePermissionPath } from '@/framework/routeAccess'
import { z } from 'zod/v4'

const changePath = '/roles/{roleId}/permissions/{permissionId}'
const rolePermissionRecordSchema = api.recordSchema(rolePermissionPath)
const querySchema = z.object({ ...collectionQueryFields, sort: z.enum(['permissionCode', 'name', 'description', 'assigned']).optional() })
const loadList = api.collection(rolePermissionPath)
const assign = api.mutate('PUT', changePath)
const unassign = api.mutate('DELETE', changePath)

export type RolePermission = z.output<typeof rolePermissionRecordSchema>

export const rolePermissions = defineResource({
  key: 'role-permissions',
  identity: (record: RolePermission) => record.id,
  fields: {
    permissionCode: { label: 'Permission code' },
    name: { label: 'Permission name' },
    description: { label: 'Description' },
    assigned: { label: 'Assigned' },
  },
  list: {
    permission: listRolePermissions,
    columns: {
      permissionCode: { sortable: true },
      name: { sortable: true },
      description: { class: 'line-clamp-3 text-ellipsis' },
      assigned: { sortable: true },
    },
    querySchema,
    load: loadList,
  },
  actions: {
    set: {
      run: (roleId: string, permissionId: string, assigned: boolean) => (assigned ? assign : unassign)({ params: { path: { roleId, permissionId } } }),
      permission: (_roleId: string, _permissionId: string, assigned: boolean) => api.permission(assigned ? 'PUT' : 'DELETE', changePath),
    },
  },
})
