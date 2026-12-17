import { defineResource } from '@southneuhof/loom'
import { appDisplayPresets, appInputPresets, appLabels } from '@/configs/fields'
import { api, collectionQueryFields } from '@/framework/api'
import { roleRoutes, userRoutes } from '@/framework/routeAccess'
import { z } from 'zod/v4'
import { createUserFormSchema, userUpdateFormSchema } from './users.schema'

const recordSchema = api.recordSchema(userRoutes.detail.path)
const loadDetail = api.record(userRoutes.detail.path)
const querySchema = z.object({ ...collectionQueryFields, sort: z.enum(['name', 'email']).optional() })
const loadRoleOptions = api.collection(roleRoutes.list.path)

export const users = defineResource({
  key: 'users',
  identity: (record: z.output<typeof recordSchema>) => record.id,
  fields: {
    name: { label: appLabels.name, input: appInputPresets.name },
    email: { label: appLabels.email, input: appInputPresets.email },
    statusCode: { label: appLabels.statusCode, display: appDisplayPresets.statusCode, input: appInputPresets.statusCode },
    createdAt: { label: 'Created At', display: appDisplayPresets.createdAt },
    updatedAt: { label: 'Updated At', display: appDisplayPresets.updatedAt },
    password: { label: 'Password', input: { renderer: 'text', props: { type: 'password' } } },
    roleIds: {
      label: 'Roles',
      input: {
        renderer: 'checkbox-group',
        props: {
          source: { key: 'roles', operation: 'active-options', scope: { pageSize: 200 }, load: async (context) => (await loadRoleOptions(context)).data.filter((role) => role.active) },
          pick: 'id',
          view: 'name',
        },
      },
    },
  },
  list: {
    ...userRoutes.list.access,
    querySchema,
    load: api.collection(userRoutes.list.path),
    columns: {
      name: { sortable: true },
      email: { sortable: true },
      statusCode: { align: 'center' },
      createdAt: { class: 'min-w-max whitespace-nowrap' },
    },
  },
  create: {
    ...userRoutes.create.access,
    schema: createUserFormSchema,
    fields: ['name', 'email', 'password', 'roleIds'],
    submit: (body: z.output<typeof createUserFormSchema>) => api.call(userRoutes.create.method, userRoutes.create.path, { body }),
  },
  detail: {
    ...userRoutes.detail.access,
    title: 'User Detail',
    load: loadDetail,
    fields: ['name', 'email', 'statusCode', 'createdAt', 'updatedAt'],
  },
  update: {
    ...userRoutes.update.access,
    schema: userUpdateFormSchema,
    fields: ['name', 'statusCode'],
    load: loadDetail,
    toDraft: ({ name, statusCode }) => ({ name, statusCode }),
    submit: (body: z.output<typeof userUpdateFormSchema>, { id }) => api.call(userRoutes.update.method, userRoutes.update.path, { params: { path: { id } }, body }),
  },
})
