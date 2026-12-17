<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckboxInput, DialogForm, ListView, RadioGroupInput, defineForm, invalidateResourceData, useFrameworkQueryClient, type ListFilters } from '@southneuhof/loom'
import { Button, Card } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { refrigerationUnitRoutes } from '@/framework/routeAccess'
import { temperatureReadings as resource } from './temperatureReadings.resource'

const queryClient = useFrameworkQueryClient()
const listKey = ref(0)
const loadUnits = api.collection(refrigerationUnitRoutes.list.path)

const canVoid = computed(() => allowsPermission(api.permission('POST', '/temperature-readings/{id}/void')))

const filterSchema = z.strictObject({
  status: z.enum(['active', 'voided']).optional(),
  excursionOnly: z
    .boolean()
    .transform((value) => (value ? ('true' as const) : undefined))
    .optional(),
  unitId: z.string().optional(),
})

type ReadingFilterQuery = z.output<typeof filterSchema>
type ReadingFilterInput = z.input<typeof filterSchema>

const filters: ListFilters<ReadingFilterQuery, ReadingFilterInput> = {
  schema: filterSchema,
  queryKeys: ['status', 'excursionOnly', 'unitId'],
  inlineKeys: ['status', 'excursionOnly'],
  toDraft: (query) => ({
    status: query.status === 'active' || query.status === 'voided' ? query.status : undefined,
    excursionOnly: query.excursionOnly === 'true',
    unitId: typeof query.unitId === 'string' && query.unitId ? query.unitId : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'active', name: 'Active' },
          { id: 'voided', name: 'Voided' },
        ],
      },
    },
    excursionOnly: {
      label: 'Excursions Only',
      renderer: 'checkbox',
      props: { variant: 'chip' },
    },
    unitId: {
      label: 'Refrigeration Unit',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All units',
        source: {
          key: 'refrigeration-units',
          operation: 'reading-filter-units',
          scope: { pageSize: 200 },
          load: async (context) => (await loadUnits(context)).data.map((unit) => ({ id: unit.id, label: `${unit.code} - ${unit.modelName}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
  },
}

function makeVoidForm(readingId: string) {
  return defineForm({
    schema: z.strictObject({
      reason: z.string().trim().min(1, 'Void reason is required.').max(500),
    }),
    fields: {
      reason: {
        label: 'Void Reason',
        renderer: 'textarea',
        props: { rows: 3, placeholder: 'Explain why this reading is being voided' },
      },
    },
    submit: (body) =>
      api.call('POST', '/temperature-readings/{id}/void', {
        params: { path: { id: readingId } },
        body,
      }),
  })
}

async function onVoided() {
  await invalidateResourceData(queryClient, { resource: 'temperature-readings' })
  listKey.value += 1
}
</script>

<template>
  <ListView :key="listKey" :resource="resource" title="Temperature Readings" :filters="filters">
    <template #above-body="{ context }">
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Card variant="outlined" class="bg-surface-container p-4 gap-1">
          <div class="text-xs text-on-surface-variant">Active Readings</div>
          <div class="text-2xl font-semibold tabular-nums text-on-surface">
            {{ (context as { activeReadingCount?: number } | undefined)?.activeReadingCount ?? 0 }}
          </div>
        </Card>
        <Card variant="outlined" class="bg-surface-container p-4 gap-1">
          <div class="text-xs text-on-surface-variant">Active Excursions</div>
          <div class="text-2xl font-semibold tabular-nums text-error">
            {{ (context as { activeExcursionCount?: number } | undefined)?.activeExcursionCount ?? 0 }}
          </div>
        </Card>
        <Card variant="outlined" class="bg-surface-container p-4 gap-1">
          <div class="text-xs text-on-surface-variant">Voided Readings</div>
          <div class="text-2xl font-semibold tabular-nums text-on-surface-variant">
            {{ (context as { voidedReadingCount?: number } | undefined)?.voidedReadingCount ?? 0 }}
          </div>
        </Card>
      </div>
    </template>
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
      <CheckboxInput v-bind="field('excursionOnly').input" />
    </template>
    <template #row-actions="{ record }">
      <DialogForm v-if="canVoid && !record.voidedAt" :key="record.id" v-bind="makeVoidForm(record.id)" title="Void Temperature Reading" submit-label="Void Reading" @submitted="onVoided">
        <template #trigger>
          <Button variant="text" tone="error">Void</Button>
        </template>
      </DialogForm>
    </template>
  </ListView>
</template>
