<script setup lang="ts">
import { ref } from 'vue'
import { ListView, RadioGroupInput, StatusChip, ViewTabs, type ListFilters } from '@southneuhof/loom'
import { Card } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { storageZoneRoutes } from '@/framework/routeAccess'
import { refrigerationUnits as resource, unitStatusOptions } from './refrigerationUnits.resource'

const viewMode = ref<'table' | 'cards'>('table')
const loadZones = api.collection(storageZoneRoutes.list.path)

const filterSchema = z.strictObject({
  status: z.enum(['online', 'in_service', 'retired']).optional(),
  storageZoneId: z.string().optional(),
  calibrationDueFrom: z.string().optional(),
  calibrationDueTo: z.string().optional(),
})

type UnitFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<UnitFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'storageZoneId', 'calibrationDueFrom', 'calibrationDueTo'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'online' || query.status === 'in_service' || query.status === 'retired' ? query.status : undefined,
    storageZoneId: typeof query.storageZoneId === 'string' && query.storageZoneId ? query.storageZoneId : undefined,
    calibrationDueFrom: typeof query.calibrationDueFrom === 'string' && query.calibrationDueFrom ? query.calibrationDueFrom : undefined,
    calibrationDueTo: typeof query.calibrationDueTo === 'string' && query.calibrationDueTo ? query.calibrationDueTo : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'online', name: 'Online' },
          { id: 'in_service', name: 'In Service' },
          { id: 'retired', name: 'Retired' },
        ],
      },
    },
    storageZoneId: {
      label: 'Storage Zone',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All zones',
        source: {
          key: 'storage-zones',
          operation: 'filter-zone-options',
          scope: { pageSize: 200 },
          load: async (context) => (await loadZones(context)).data.map((zone) => ({ id: zone.id, label: `${zone.code} - ${zone.name}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
    calibrationDueFrom: { label: 'Calibration Due From', renderer: 'date', props: {} },
    calibrationDueTo: { label: 'Calibration Due To', renderer: 'date', props: {} },
  },
}
</script>

<template>
  <ListView :resource="resource" title="Refrigeration Units" :filters="filters">
    <template #toolbar>
      <ViewTabs
        v-model="viewMode"
        label="View mode"
        :items="[
          { value: 'table', label: 'Table', icon: 'table' },
          { value: 'cards', label: 'Cards', icon: 'layout-grid' },
        ]"
      />
    </template>
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
    </template>
    <template v-if="viewMode === 'cards'" #collection="{ records }">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <RouterLink v-for="unit in records" :key="unit.id" :to="{ name: 'facility-refrigeration-units-detail', params: { id: unit.id } }" class="block">
          <Card variant="filled" class="bg-surface-container-high p-4 gap-2 hover:bg-surface-container-highest transition-colors">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="font-medium text-on-surface">{{ unit.code }}</div>
                <div class="text-sm text-on-surface-variant">{{ unit.modelName }}</div>
              </div>
              <StatusChip :value="unit.status" :options="unitStatusOptions" />
            </div>
            <div class="text-xs text-on-surface-variant flex flex-col gap-1">
              <div>Zone: {{ unit.storageZoneCode ? `${unit.storageZoneCode} - ${unit.storageZoneName}` : '-' }}</div>
              <div class="tabular-nums">Calibration Due: {{ unit.nextCalibrationDueDate }}</div>
              <div>Tags: {{ unit.sensorTags.length ? unit.sensorTags.join(', ') : '-' }}</div>
            </div>
          </Card>
        </RouterLink>
      </div>
    </template>
  </ListView>
</template>
