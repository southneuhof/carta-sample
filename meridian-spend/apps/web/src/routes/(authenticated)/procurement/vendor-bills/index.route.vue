<script setup lang="ts">
import { ListView, RadioGroupInput, type ListFilters } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { departmentRoutes, vendorRoutes } from '@/framework/routeAccess'
import { vendorBills as resource } from './vendorBills.resource'

const loadDepartments = api.collection(departmentRoutes.list.path)
const loadVendors = api.collection(vendorRoutes.list.path)

const filterInputSchema = z.strictObject({
  status: z.enum(['draft', 'posted', 'paid']).optional(),
  vendorId: z.string().optional(),
  departmentId: z.string().optional(),
  invoiceDateRange: z.array(z.string()).optional(),
})

const filterSchema = filterInputSchema.transform(({ invoiceDateRange, ...rest }): BillFilterQuery => ({
  ...rest,
  ...(invoiceDateRange?.[0] ? { invoiceDateFrom: invoiceDateRange[0] } : {}),
  ...(invoiceDateRange?.[1] ? { invoiceDateTo: invoiceDateRange[1] } : {}),
}))

type BillFilterInput = z.input<typeof filterInputSchema>
type BillFilterQuery = {
  status?: 'draft' | 'posted' | 'paid'
  vendorId?: string
  departmentId?: string
  invoiceDateFrom?: string
  invoiceDateTo?: string
}

const filters: ListFilters<BillFilterQuery, BillFilterInput> = {
  schema: filterSchema,
  queryKeys: ['status', 'vendorId', 'departmentId', 'invoiceDateFrom', 'invoiceDateTo'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'draft' || query.status === 'posted' || query.status === 'paid' ? query.status : undefined,
    vendorId: typeof query.vendorId === 'string' && query.vendorId ? query.vendorId : undefined,
    departmentId: typeof query.departmentId === 'string' && query.departmentId ? query.departmentId : undefined,
    invoiceDateRange:
      typeof query.invoiceDateFrom === 'string' && query.invoiceDateFrom && typeof query.invoiceDateTo === 'string' && query.invoiceDateTo ? [query.invoiceDateFrom, query.invoiceDateTo] : [],
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'draft', name: 'Draft' },
          { id: 'posted', name: 'Posted' },
          { id: 'paid', name: 'Paid' },
        ],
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
          operation: 'bill-filter-vendors',
          scope: { pageSize: 200 },
          load: async (context) => (await loadVendors(context)).data.map((vend) => ({ id: vend.id, label: `${vend.code} - ${vend.name}` })),
        },
        pick: 'id',
        view: 'label',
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
          operation: 'bill-filter-departments',
          scope: { pageSize: 200 },
          load: async (context) => (await loadDepartments(context)).data.map((dept) => ({ id: dept.id, label: `${dept.code} - ${dept.name}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
    invoiceDateRange: {
      label: 'Invoice Date',
      renderer: 'daterange',
      props: {
        placeholder: 'Select invoice date range',
      },
    },
  },
}
</script>

<template>
  <ListView :resource="resource" title="Vendor Bills" :filters="filters">
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
    </template>
  </ListView>
</template>
