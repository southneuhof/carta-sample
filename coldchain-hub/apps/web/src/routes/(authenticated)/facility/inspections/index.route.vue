<script setup lang="ts">
import { computed, ref } from 'vue'
import { ConfirmationDialog, Icon, ListView, RadioGroupInput, StatusChip, invalidateResourceData, useFrameworkQueryClient, type ListFilters } from '@southneuhof/loom'
import { Button, IconButton, Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@southneuhof/loom-m3-vue'
import { useRouter } from 'vue-router'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { refrigerationUnitRoutes } from '@/framework/routeAccess'
import { inspections as resource, inspectionStatusOptions } from './inspections.resource'

type InspectionRow = {
  id: string
  unitId: string
  unitCode: string
  unitModelName: string
  inspectorUserId: string
  inspectorName: string
  inspectorEmail: string
  startsAt: string
  endsAt: string
  checklistNotes: string | null
  status: 'scheduled' | 'completed' | 'cancelled'
}

const router = useRouter()
const queryClient = useFrameworkQueryClient()
const listKey = ref(0)
const selected = ref<InspectionRow | null>(null)
const sheetOpen = ref(false)
const actionError = ref<string | null>(null)

const loadUnits = api.collection(refrigerationUnitRoutes.list.path)
const canWrite = computed(() => allowsPermission(api.permission('POST', '/inspections/{id}/status')))

const filterSchema = z.strictObject({
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  unitId: z.string().optional(),
  inspectorUserId: z.string().optional(),
})

type InspectionFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<InspectionFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'unitId', 'inspectorUserId'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'scheduled' || query.status === 'completed' || query.status === 'cancelled' ? query.status : undefined,
    unitId: typeof query.unitId === 'string' && query.unitId ? query.unitId : undefined,
    inspectorUserId: typeof query.inspectorUserId === 'string' && query.inspectorUserId ? query.inspectorUserId : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'scheduled', name: 'Scheduled' },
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
          operation: 'inspection-filter-units',
          scope: { pageSize: 200 },
          load: async (context) => (await loadUnits(context)).data.map((unit) => ({ id: unit.id, label: `${unit.code} - ${unit.modelName}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
    inspectorUserId: {
      label: 'Inspector',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All inspectors',
        source: {
          key: 'inspections',
          operation: 'inspection-filter-inspectors',
          load: () => api.call('GET', '/inspections/inspectors', {}),
        },
        pick: 'id',
        view: 'name',
      },
    },
  },
}

function openSheet(record: InspectionRow) {
  selected.value = record
  actionError.value = null
  sheetOpen.value = true
}

function formatUtc(iso: string) {
  return (
    new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(new Date(iso)) + ' UTC'
  )
}

async function updateStatus(status: 'completed' | 'cancelled') {
  if (!selected.value) return
  actionError.value = null
  try {
    const res = await api.call('POST', '/inspections/{id}/status', {
      params: { path: { id: selected.value.id } },
      body: { status },
    })
    selected.value = { ...selected.value, status: res.status }
    await invalidateResourceData(queryClient, { resource: 'inspections', related: ['refrigeration-units'] })
    listKey.value += 1
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Unable to update inspection status.'
  }
}

function goEdit() {
  if (!selected.value) return
  sheetOpen.value = false
  router.push({ name: 'facility-inspections-edit', params: { id: selected.value.id } })
}
</script>

<template>
  <div>
    <ListView :key="listKey" :resource="resource" title="Inspections" :filters="filters">
      <template #inline-filters="{ field }">
        <RadioGroupInput v-bind="field('status').input" />
      </template>
      <template #row-actions="{ record }">
        <IconButton variant="standard" ariaLabel="Inspect details" @click="openSheet(record as InspectionRow)">
          <Icon name="eye" />
        </IconButton>
      </template>
    </ListView>

    <Sheet v-model:open="sheetOpen">
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Inspection Details</SheetTitle>
        </SheetHeader>
        <div v-if="selected" class="flex-1 overflow-y-auto px-6 py-3 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-base font-medium text-on-surface">{{ selected.unitCode }}</div>
              <div class="text-sm text-on-surface-variant">{{ selected.unitModelName }}</div>
            </div>
            <StatusChip :value="selected.status" :options="inspectionStatusOptions" />
          </div>

          <dl class="flex flex-col gap-3 text-sm">
            <div class="flex flex-col gap-0.5">
              <dt class="text-xs text-on-surface-variant">Inspector</dt>
              <dd class="text-on-surface">{{ selected.inspectorName }} ({{ selected.inspectorEmail }})</dd>
            </div>
            <div class="flex flex-col gap-0.5">
              <dt class="text-xs text-on-surface-variant">Start Window (UTC)</dt>
              <dd class="text-on-surface tabular-nums">{{ formatUtc(selected.startsAt) }}</dd>
            </div>
            <div class="flex flex-col gap-0.5">
              <dt class="text-xs text-on-surface-variant">End Window (UTC)</dt>
              <dd class="text-on-surface tabular-nums">{{ formatUtc(selected.endsAt) }}</dd>
            </div>
            <div class="flex flex-col gap-0.5">
              <dt class="text-xs text-on-surface-variant">Checklist Notes</dt>
              <dd class="text-on-surface whitespace-pre-wrap">{{ selected.checklistNotes || '-' }}</dd>
            </div>
          </dl>

          <p v-if="actionError" class="text-sm text-error">{{ actionError }}</p>
        </div>
        <SheetFooter v-if="selected && canWrite && selected.status === 'scheduled'" class="flex flex-wrap gap-2">
          <Button variant="outlined" @click="goEdit">Edit</Button>
          <ConfirmationDialog title="Cancel Inspection" message="Cancel this scheduled inspection and release the time window?" @confirm="updateStatus('cancelled')">
            <template #trigger>
              <Button variant="outlined" tone="error">Cancel</Button>
            </template>
          </ConfirmationDialog>
          <ConfirmationDialog title="Complete Inspection" message="Mark this inspection as completed? Completed inspections cannot be edited." @confirm="updateStatus('completed')">
            <template #trigger>
              <Button variant="filled">Complete</Button>
            </template>
          </ConfirmationDialog>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
