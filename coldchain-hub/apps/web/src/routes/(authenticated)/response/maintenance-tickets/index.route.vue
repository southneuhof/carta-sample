<script setup lang="ts">
import { ListView, RadioGroupInput, type ListFilters } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { refrigerationUnitRoutes } from '@/framework/routeAccess'
import { maintenanceTickets as resource } from './maintenanceTickets.resource'

const loadUnits = api.collection(refrigerationUnitRoutes.list.path)

const filterSchema = z.strictObject({
  status: z.enum(['draft', 'open', 'completed', 'cancelled']).optional(),
  unitId: z.string().optional(),
})

type TicketFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<TicketFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'unitId'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'draft' || query.status === 'open' || query.status === 'completed' || query.status === 'cancelled' ? query.status : undefined,
    unitId: typeof query.unitId === 'string' && query.unitId ? query.unitId : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'draft', name: 'Draft' },
          { id: 'open', name: 'Open' },
          { id: 'completed', name: 'Completed' },
          { id: 'cancelled', name: 'Cancelled' },
        ],
      },
    },
    unitId: {
      label: 'Refrigeration Unit',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All units',
        source: {
          key: 'refrigeration-units',
          operation: 'ticket-filter-units',
          scope: { pageSize: 200 },
          load: async (context) => (await loadUnits(context)).data.map((unit) => ({ id: unit.id, label: `${unit.code} - ${unit.modelName}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
  },
}
</script>

<template>
  <ListView :resource="resource" title="Maintenance Tickets" :filters="filters">
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
    </template>
  </ListView>
</template>
