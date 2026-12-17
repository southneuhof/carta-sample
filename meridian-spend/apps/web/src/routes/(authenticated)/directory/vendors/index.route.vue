<script setup lang="ts">
import { ListView, RadioGroupInput, type ListFilters } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { vendorCategorySelectData, vendors as resource } from './vendors.resource'

const filterSchema = z.strictObject({
  category: z.enum(['software', 'hardware', 'services', 'facilities', 'logistics']).optional(),
  active: z.enum(['true', 'false']).optional(),
})

type VendorFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<VendorFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['category', 'active'],
  inlineKeys: ['category'],
  toDraft: (query) => ({
    category:
      query.category === 'software' || query.category === 'hardware' || query.category === 'services' || query.category === 'facilities' || query.category === 'logistics' ? query.category : undefined,
    active: query.active === 'true' || query.active === 'false' ? query.active : undefined,
  }),
  fields: {
    category: {
      label: 'Category',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: vendorCategorySelectData,
      },
    },
    active: {
      label: 'Status',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All statuses',
        data: [
          { id: 'true', name: 'Active' },
          { id: 'false', name: 'Inactive' },
        ],
      },
    },
  },
}
</script>

<template>
  <ListView :resource="resource" title="Vendors" :filters="filters">
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('category').input" />
    </template>
  </ListView>
</template>
