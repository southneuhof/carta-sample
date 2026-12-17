<script setup lang="ts">
import { ListView, RadioGroupInput, type ListFilters } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { departments as resource } from './departments.resource'

const filterSchema = z.strictObject({
  active: z.enum(['true', 'false']).optional(),
})

type DepartmentFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<DepartmentFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['active'],
  inlineKeys: ['active'],
  toDraft: (query) => ({
    active: query.active === 'true' || query.active === 'false' ? query.active : undefined,
  }),
  fields: {
    active: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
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
  <ListView :resource="resource" title="Departments" :filters="filters">
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('active').input" />
    </template>
  </ListView>
</template>
