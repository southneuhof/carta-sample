import { defineResource } from '@southneuhof/loom'
import { appDisplayPresets, appLabels } from '@/configs/fields'
import { api } from '@/framework/api'
import { listRoleAssignments, roleAssignmentPath } from '@/framework/routeAccess'
import { z } from 'zod/v4'

const changePath = '/users/{userId}/role-assignments/{roleId}'
const roleAssignmentRecordSchema = api.recordSchema(roleAssignmentPath)
const querySchema = z.object({ search: z.string().optional() })
const loadList = api.collection(roleAssignmentPath)
const assign = api.mutate('PUT', changePath)
const unassign = api.mutate('DELETE', changePath)

export type RoleAssignment = z.output<typeof roleAssignmentRecordSchema>

export const roleAssignments = defineResource({
  key: 'role-assignments',
  identity: (record: RoleAssignment) => record.id,
  fields: {
    roleCode: { label: 'Code' },
    name: { label: appLabels.name },
    description: { label: 'Description' },
    active: { label: appLabels.active, display: appDisplayPresets.active },
  },
  list: {
    permission: listRoleAssignments,
    columns: { roleCode: {}, name: {}, description: { class: 'line-clamp-3 text-ellipsis' }, active: {} },
    querySchema,
    pagination: false,
    async load({ query, signal, searchParameters }) {
      const { data } = await loadList({ query: {}, signal, searchParameters })
      const search = query.search?.trim().toLowerCase()
      return { data: search ? data.filter((row) => [row.roleCode, row.name, row.description].some((value) => value?.toLowerCase().includes(search))) : data }
    },
  },
  actions: {
    set: {
      run: (userId: string, roleId: string, assigned: boolean) => (assigned ? assign : unassign)({ params: { path: { userId, roleId } } }),
      permission: (_userId: string, _roleId: string, assigned: boolean) => api.permission(assigned ? 'PUT' : 'DELETE', changePath),
    },
  },
})
