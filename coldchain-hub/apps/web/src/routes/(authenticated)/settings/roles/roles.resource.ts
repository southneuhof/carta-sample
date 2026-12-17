import { defineResource } from '@southneuhof/loom'
import { appDisplayPresets, appInputPresets, appLabels } from '@/configs/fields'
import { api, collectionQueryFields } from '@/framework/api'
import { roleRoutes } from '@/framework/routeAccess'
import { z } from 'zod/v4'

const recordSchema = api.recordSchema(roleRoutes.detail.path)
const loadDetail = api.record(roleRoutes.detail.path)
const querySchema = z.object({ ...collectionQueryFields, sort: z.enum(['roleCode', 'name']).optional() })
const createSchema = api.bodySchema(roleRoutes.create.method, roleRoutes.create.path)
const updateSchema = api.bodySchema(roleRoutes.update.method, roleRoutes.update.path)
const deletePath = '/roles/delete/{id}'
const editableFields = ['roleCode', 'name', 'description', 'active'] as const

export const roles = defineResource({
  key: 'roles',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    roleCode: { label: 'Role Code', input: appInputPresets.code },
    name: { label: 'Role Name', input: appInputPresets.name },
    description: { label: 'Description', input: appInputPresets.description },
    active: { label: appLabels.active, display: appDisplayPresets.active, input: appInputPresets.active },
    createdAt: { label: 'Created At' },
  },
  list: {
    ...roleRoutes.list.access,
    querySchema,
    load: api.collection(roleRoutes.list.path),
    columns: { roleCode: { sortable: true }, name: { sortable: true }, active: {} },
  },
  create: {
    ...roleRoutes.create.access,
    schema: createSchema,
    fields: editableFields,
    submit: (body: z.output<typeof createSchema>) => api.call(roleRoutes.create.method, roleRoutes.create.path, { body }),
  },
  detail: {
    ...roleRoutes.detail.access,
    title: 'Detail Role',
    load: loadDetail,
    fields: [...editableFields, 'createdAt'],
  },
  update: {
    ...roleRoutes.update.access,
    schema: updateSchema,
    fields: editableFields,
    load: loadDetail,
    toDraft: ({ roleCode, name, description, active }) => ({ roleCode, name, description, active }),
    submit: (body: z.output<typeof updateSchema>, { id }) => api.call(roleRoutes.update.method, roleRoutes.update.path, { params: { path: { id } }, body }),
  },
  delete: { permission: api.permission('DELETE', deletePath), run: (record) => api.call('DELETE', deletePath, { params: { path: { id: record.id } } }) },
})
