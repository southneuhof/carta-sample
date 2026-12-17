import { defineResource } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api, collectionQueryFields } from '@/framework/api'
import { departmentRoutes } from '@/framework/routeAccess'
import { formatCents } from '@/utils/format'

const loadDetail = api.record(departmentRoutes.detail.path)

export const activeStatusOptions = {
  true: { label: 'Active', color: 'success' as const },
  false: { label: 'Inactive', color: 'neutral' as const },
}

const querySchema = z.object({
  ...collectionQueryFields,
  active: z.enum(['true', 'false']).optional(),
  sort: z.enum(['code', 'name', 'costCenter', 'annualBudgetCents', 'createdAt']).optional(),
})

const departmentFormSchema = z.strictObject({
  code: z.string().trim().min(1, 'Code is required.').max(24),
  name: z.string().trim().min(1, 'Name is required.').max(160),
  costCenter: z.string().trim().min(1, 'Cost center is required.').max(32),
  annualBudgetCents: z.number().int().min(0, 'Must be 0 or greater.').max(1_000_000_000),
  managerUserId: z.string().trim().nullable().optional(),
  active: z.boolean(),
})

const departmentDetailSchema = api.recordSchema(departmentRoutes.detail.path)
export type DepartmentRecord = z.output<typeof departmentDetailSchema>

export const departments = defineResource({
  key: 'departments',
  identity: (record: DepartmentRecord) => record.id,
  fields: {
    code: { label: 'Code', input: { renderer: 'text', props: { placeholder: 'e.g. ENG' } } },
    name: { label: 'Department', input: { renderer: 'text', props: { placeholder: 'Platform Engineering' } } },
    costCenter: { label: 'Cost Center', input: { renderer: 'text', props: { placeholder: 'CC-1100' } } },
    annualBudgetCents: {
      label: 'Annual Budget',
      display: { read: (record: { annualBudgetCents: number }) => formatCents(record.annualBudgetCents) },
      input: { renderer: 'number', initialValue: 1_000_000, props: { min: 0, step: 10_000, placeholder: 'Amount in cents' } },
    },
    committedCents: {
      label: 'Committed',
      display: { read: (record: { committedCents: number }) => formatCents(record.committedCents) },
    },
    spentCents: {
      label: 'Spent',
      display: { read: (record: { spentCents: number }) => formatCents(record.spentCents) },
    },
    remainingBudgetCents: {
      label: 'Remaining',
      display: { read: (record: { remainingBudgetCents: number }) => formatCents(record.remainingBudgetCents) },
    },
    managerUserId: {
      label: 'Manager',
      display: { read: (record: { managerName: string | null }) => record.managerName ?? '-' },
      input: {
        renderer: 'select',
        props: {
          clearable: true,
          placeholder: 'Select department manager',
          source: {
            key: 'departments',
            operation: 'manager-options',
            load: async () => (await api.call('GET', '/departments/managers')).map((u) => ({ id: u.id, label: `${u.name} (${u.email})` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
    },
    active: {
      label: 'Status',
      display: {
        read: (record: { active: boolean }) => String(record.active),
        renderer: 'chip',
        props: { options: activeStatusOptions },
      },
      input: { renderer: 'switch', initialValue: true },
    },
    createdAt: { label: 'Created At', display: { format: 'datetime' } },
    updatedAt: { label: 'Updated At', display: { format: 'datetime' } },
  },
  list: {
    ...departmentRoutes.list.access,
    querySchema,
    load: api.collection(departmentRoutes.list.path),
    columns: {
      code: { sortable: true },
      name: { sortable: true },
      costCenter: { sortable: true },
      active: { align: 'center' },
      annualBudgetCents: { align: 'end', sortable: true, class: 'tabular-nums' },
      committedCents: { align: 'end', class: 'tabular-nums' },
      spentCents: { align: 'end', class: 'tabular-nums' },
      remainingBudgetCents: { align: 'end', class: 'tabular-nums' },
    },
    footerRows: ({ records }) => {
      if (!records.length) return []
      const budget = records.reduce((sum, row) => sum + row.annualBudgetCents, 0)
      const committed = records.reduce((sum, row) => sum + row.committedCents, 0)
      const spent = records.reduce((sum, row) => sum + row.spentCents, 0)
      const remaining = records.reduce((sum, row) => sum + row.remainingBudgetCents, 0)
      return [
        {
          key: 'totals',
          cells: {
            code: { text: `${records.length} departments` },
            annualBudgetCents: { text: formatCents(budget), align: 'end', class: 'tabular-nums font-medium' },
            committedCents: { text: formatCents(committed), align: 'end', class: 'tabular-nums font-medium' },
            spentCents: { text: formatCents(spent), align: 'end', class: 'tabular-nums font-medium' },
            remainingBudgetCents: { text: formatCents(remaining), align: 'end', class: 'tabular-nums font-medium' },
          },
        },
      ]
    },
  },
  create: {
    ...departmentRoutes.create.access,
    schema: departmentFormSchema,
    fields: ['code', 'name', 'costCenter', 'annualBudgetCents', 'managerUserId', 'active'],
    submit: (body) =>
      api.call(departmentRoutes.create.method, departmentRoutes.create.path, {
        body: {
          code: body.code,
          name: body.name,
          costCenter: body.costCenter,
          annualBudgetCents: body.annualBudgetCents,
          managerUserId: body.managerUserId || null,
          active: body.active,
        },
      }),
  },
  detail: {
    ...departmentRoutes.detail.access,
    title: 'Department Detail',
    load: loadDetail,
    fields: ['code', 'name', 'costCenter', 'managerUserId', 'active', 'annualBudgetCents', 'committedCents', 'spentCents', 'remainingBudgetCents', 'createdAt', 'updatedAt'],
  },
  update: {
    ...departmentRoutes.update.access,
    schema: departmentFormSchema,
    fields: ['code', 'name', 'costCenter', 'annualBudgetCents', 'managerUserId', 'active'],
    load: loadDetail,
    toDraft: (record) => ({
      code: record.code,
      name: record.name,
      costCenter: record.costCenter,
      annualBudgetCents: record.annualBudgetCents,
      managerUserId: record.managerUserId ?? undefined,
      active: record.active,
    }),
    submit: (body, { id }) =>
      api.call(departmentRoutes.update.method, departmentRoutes.update.path, {
        params: { path: { id } },
        body: {
          code: body.code,
          name: body.name,
          costCenter: body.costCenter,
          annualBudgetCents: body.annualBudgetCents,
          managerUserId: body.managerUserId || null,
          active: body.active,
        },
      }),
  },
  delete: {
    permission: api.permission('DELETE', '/departments/delete/{id}'),
    confirmTitle: 'Delete Department',
    confirmMessage: 'Delete this department? Departments with purchase requests or vendor bills cannot be deleted.',
    run: (record) => api.call('DELETE', '/departments/delete/{id}', { params: { path: { id: record.id } } }),
  },
})
