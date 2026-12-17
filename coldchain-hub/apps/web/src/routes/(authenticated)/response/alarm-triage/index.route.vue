<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ConfirmationDialog,
  DialogForm,
  FilterPopover,
  Loader,
  SearchBox,
  StatusChip,
  defineForm,
  invalidateResourceData,
  useCollection,
  useFrameworkQueryClient,
  type ListFilters,
} from '@southneuhof/loom'
import { Button, Card, ListItem } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { excursionAlarmRoutes, refrigerationUnitRoutes } from '@/framework/routeAccess'

const queryClient = useFrameworkQueryClient()
const canTriage = computed(() => allowsPermission(api.permission('POST', '/excursion-alarms/{id}/dismiss')))

const loadAlarms = api.collection(excursionAlarmRoutes.list.path)
const loadUnits = api.collection(refrigerationUnitRoutes.list.path)

const collection = useCollection(() => ({
  source: {
    key: 'excursion-alarms',
    operation: 'triage-queue',
    load: (context) => loadAlarms({ ...context, query: { ...context.query, pageSize: 100 } }),
  },
}))

const searchValue = computed({
  get: () => String((collection.query.value as Record<string, unknown>).search ?? ''),
  set: (value: string) => {
    collection.updateQuery({ search: value.trim() || undefined })
  },
})

const filterSchema = z.strictObject({
  status: z.enum(['new', 'converted', 'dismissed']).optional(),
  severity: z.enum(['advisory', 'critical']).optional(),
})

type AlarmFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<AlarmFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'severity'],
  toDraft: (query) => ({
    status: query.status === 'new' || query.status === 'converted' || query.status === 'dismissed' ? query.status : undefined,
    severity: query.severity === 'advisory' || query.severity === 'critical' ? query.severity : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All statuses',
        data: [
          { id: 'new', name: 'New' },
          { id: 'converted', name: 'Converted' },
          { id: 'dismissed', name: 'Dismissed' },
        ],
      },
    },
    severity: {
      label: 'Severity',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All severities',
        data: [
          { id: 'critical', name: 'Critical' },
          { id: 'advisory', name: 'Advisory' },
        ],
      },
    },
  },
}

const alarmStatusOptions = {
  new: { label: 'New', color: 'warning' as const },
  converted: { label: 'Converted', color: 'success' as const },
  dismissed: { label: 'Dismissed', color: 'neutral' as const },
}

const alarmSeverityOptions = {
  critical: { label: 'Critical', color: 'error' as const },
  advisory: { label: 'Advisory', color: 'info' as const },
}

const selectedId = ref<string | null>(null)
const triageError = ref<string | null>(null)

watch(
  () => collection.records.value,
  (records) => {
    if (!records.length) {
      selectedId.value = null
      return
    }
    if (!selectedId.value || !records.some((r) => r.id === selectedId.value)) {
      selectedId.value = records[0].id
    }
  },
  { immediate: true }
)

const selectedAlarm = computed(() => collection.records.value.find((r) => r.id === selectedId.value) ?? null)

function formatDateTime(iso: string | null) {
  if (!iso) return '-'
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

async function dismissSelected() {
  if (!selectedAlarm.value) return
  triageError.value = null
  try {
    await api.call('POST', '/excursion-alarms/{id}/dismiss', {
      params: { path: { id: selectedAlarm.value.id } },
      body: {},
    })
    await collection.refresh()
  } catch (err) {
    triageError.value = err instanceof Error ? err.message : 'Unable to dismiss alarm.'
  }
}

function makeConvertForm(alarmId: string) {
  return defineForm({
    schema: z.strictObject({
      unitId: z.string().trim().min(1, 'Select a refrigeration unit.'),
      title: z.string().trim().max(200).optional(),
      notes: z.string().trim().max(4000).optional(),
    }),
    fields: {
      unitId: {
        label: 'Refrigeration Unit',
        renderer: 'select',
        props: {
          placeholder: 'Select refrigeration unit',
          source: {
            key: 'refrigeration-units',
            operation: 'alarm-convert-units',
            scope: { pageSize: 200 },
            load: async (context) => (await loadUnits(context)).data.filter((u) => u.status !== 'retired').map((unit) => ({ id: unit.id, label: `${unit.code} - ${unit.modelName}` })),
          },
          pick: 'id',
          view: 'label',
        },
      },
      title: {
        label: 'Ticket Title (Optional)',
        renderer: 'text',
        props: { placeholder: 'Leave blank for default alarm title' },
      },
      notes: {
        label: 'Additional Notes (Optional)',
        renderer: 'textarea',
        props: { rows: 3, placeholder: 'Leave blank to include alarm details automatically' },
      },
    },
    submit: (body) =>
      api.call('POST', '/excursion-alarms/{id}/convert', {
        params: { path: { id: alarmId } },
        body: {
          unitId: body.unitId,
          ...(body.title?.trim() ? { title: body.title.trim() } : {}),
          ...(body.notes?.trim() ? { notes: body.notes.trim() } : {}),
        },
      }),
  })
}

async function onConverted() {
  await invalidateResourceData(queryClient, { resource: 'maintenance-tickets' })
  await collection.refresh()
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold text-on-surface">Alarm Triage</h1>
      <div class="flex items-center gap-2">
        <SearchBox v-model="searchValue" placeholder="Search alarms..." />
        <FilterPopover :filters="filters" :query="collection.query.value" @update:query="collection.replaceQuery" />
      </div>
    </header>

    <div v-if="collection.loading.value && !collection.records.value.length" class="flex justify-center py-12">
      <Loader />
    </div>

    <Card v-else-if="collection.error.value" variant="outlined" class="bg-surface-container p-6 gap-2">
      <div class="text-sm text-error">Unable to load excursion alarms.</div>
      <div>
        <Button variant="outlined" @click="collection.refresh()">Retry</Button>
      </div>
    </Card>

    <Card v-else-if="collection.empty.value" variant="outlined" class="bg-surface-container p-8 text-center text-sm text-on-surface-variant"> No excursion alarms match the current filters. </Card>

    <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr] items-start">
      <Card variant="outlined" class="bg-surface-container p-0 overflow-hidden">
        <div class="divide-y divide-outline-variant">
          <ListItem v-for="alarm in collection.records.value" :key="alarm.id" as="button" :selected="selectedId === alarm.id" class="w-full text-left" @click="selectedId = alarm.id">
            <div class="flex flex-col gap-1 w-full">
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium text-sm text-on-surface tabular-nums">{{ alarm.referenceCode }}</span>
                <StatusChip :value="alarm.status" :options="alarmStatusOptions" />
              </div>
              <div class="text-xs text-on-surface-variant truncate">{{ alarm.unitCode }} · {{ alarm.severity === 'critical' ? 'Critical' : 'Advisory' }} · {{ alarm.reporterName }}</div>
            </div>
          </ListItem>
        </div>
      </Card>

      <Card v-if="selectedAlarm" variant="outlined" class="bg-surface-container p-6 gap-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <div class="flex items-center gap-2">
              <h2 class="text-xl font-semibold text-on-surface tabular-nums">{{ selectedAlarm.referenceCode }}</h2>
              <StatusChip :value="selectedAlarm.severity" :options="alarmSeverityOptions" />
              <StatusChip :value="selectedAlarm.status" :options="alarmStatusOptions" />
            </div>
            <div class="text-sm text-on-surface-variant">Reported {{ formatDateTime(selectedAlarm.createdAt) }}</div>
          </div>

          <div v-if="canTriage && selectedAlarm.status === 'new'" class="flex items-center gap-2">
            <ConfirmationDialog title="Dismiss Excursion Alarm" message="Dismiss this alarm without creating a maintenance ticket?" @confirm="dismissSelected">
              <template #trigger>
                <Button variant="outlined" tone="error">Dismiss</Button>
              </template>
            </ConfirmationDialog>

            <DialogForm
              :key="selectedAlarm.id"
              v-bind="makeConvertForm(selectedAlarm.id)"
              title="Convert to Draft Ticket"
              submit-label="Create Draft Ticket"
              :initial-data="{ unitId: selectedAlarm.resolvedUnitId ?? '', title: '', notes: '' }"
              @submitted="onConverted"
            >
              <template #trigger>
                <Button variant="filled">Convert to Ticket</Button>
              </template>
            </DialogForm>
          </div>
        </div>

        <p v-if="triageError" class="text-sm text-error">{{ triageError }}</p>

        <div class="rounded-lg bg-surface-container-high p-4 text-sm text-on-surface whitespace-pre-wrap">
          {{ selectedAlarm.summary }}
        </div>

        <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
          <div>
            <dt class="text-xs text-on-surface-variant">Reporter</dt>
            <dd class="text-on-surface">{{ selectedAlarm.reporterName }}</dd>
          </div>
          <div>
            <dt class="text-xs text-on-surface-variant">Email</dt>
            <dd class="text-on-surface">{{ selectedAlarm.reporterEmail }}</dd>
          </div>
          <div>
            <dt class="text-xs text-on-surface-variant">Phone</dt>
            <dd class="text-on-surface">{{ selectedAlarm.reporterPhone || '-' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-on-surface-variant">Bay Location</dt>
            <dd class="text-on-surface">{{ selectedAlarm.bayLocation || '-' }}</dd>
          </div>
          <div>
            <dt class="text-xs text-on-surface-variant">Reported Unit Code</dt>
            <dd class="text-on-surface">{{ selectedAlarm.unitCode }}</dd>
          </div>
          <div>
            <dt class="text-xs text-on-surface-variant">Matched Asset</dt>
            <dd class="text-on-surface">
              {{ selectedAlarm.resolvedUnitCode ? `${selectedAlarm.resolvedUnitCode} - ${selectedAlarm.resolvedUnitModelName}` : 'Unmatched' }}
            </dd>
          </div>
          <div v-if="selectedAlarm.triagedAt">
            <dt class="text-xs text-on-surface-variant">Triaged</dt>
            <dd class="text-on-surface">{{ selectedAlarm.triagedByName || 'Staff' }} · {{ formatDateTime(selectedAlarm.triagedAt) }}</dd>
          </div>
          <div v-if="selectedAlarm.dismissReason">
            <dt class="text-xs text-on-surface-variant">Dismissal Reason</dt>
            <dd class="text-on-surface">{{ selectedAlarm.dismissReason }}</dd>
          </div>
          <div v-if="selectedAlarm.convertedTicketId">
            <dt class="text-xs text-on-surface-variant">Linked Maintenance Ticket</dt>
            <dd>
              <RouterLink :to="{ name: 'response-maintenance-tickets-detail', params: { id: selectedAlarm.convertedTicketId } }" class="text-primary underline">
                {{ selectedAlarm.convertedTicketNumber || 'View Ticket' }}
              </RouterLink>
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  </div>
</template>
