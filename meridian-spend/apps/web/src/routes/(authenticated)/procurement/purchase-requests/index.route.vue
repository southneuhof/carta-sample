<script setup lang="ts">
import { ListView, RadioGroupInput, type ListFilters } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { departmentRoutes, vendorRoutes } from '@/framework/routeAccess'
import { purchaseRequests as resource } from './purchaseRequests.resource'

const loadDepartments = api.collection(departmentRoutes.list.path)
const loadVendors = api.collection(vendorRoutes.list.path)

const filterSchema = z.strictObject({
  status: z.enum(['draft', 'submitted', 'approved', 'rejected', 'billed']).optional(),
  departmentId: z.string().optional(),
  vendorId: z.string().optional(),
})

type RequestFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<RequestFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'departmentId', 'vendorId'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'draft' || query.status === 'submitted' || query.status === 'approved' || query.status === 'rejected' || query.status === 'billed' ? query.status : undefined,
    departmentId: typeof query.departmentId === 'string' && query.departmentId ? query.departmentId : undefined,
    vendorId: typeof query.vendorId === 'string' && query.vendorId ? query.vendorId : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'draft', name: 'Draft' },
          { id: 'submitted', name: 'Submitted' },
          { id: 'approved', name: 'Approved' },
          { id: 'rejected', name: 'Rejected' },
          { id: 'billed', name: 'Billed' },
        ],
      },
    },
    departmentId: {
      label: 'Department',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All departments',
        source: {
          key: 'departments',
          operation: 'request-filter-departments',
          scope: { pageSize: 200 },
          load: async (context) => (await loadDepartments(context)).data.map((dept) => ({ id: dept.id, label: `${dept.code} - ${dept.name}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
    vendorId: {
      label: 'Vendor',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All vendors',
        source: {
          key: 'vendors',
          operation: 'request-filter-vendors',
          scope: { pageSize: 200 },
          load: async (context) => (await loadVendors(context)).data.map((vend) => ({ id: vend.id, label: `${vend.code} - ${vend.name}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
  },
}
</script>

<template>
  <ListView :resource="resource" title="Purchase Requests" :filters="filters">
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
    </template>
  </ListView>
</template>
