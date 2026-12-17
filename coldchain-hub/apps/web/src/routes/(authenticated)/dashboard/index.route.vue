<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { Icon, Loader, StatusChip, type RemixIconName } from '@southneuhof/loom'
import { Button, Card, IconButton } from '@southneuhof/loom-m3-vue'
import { api } from '@/framework/api'
import { allowsPermission, identity } from '@/framework/identity'
import { excursionAlarmRoutes, inspectionRoutes, maintenanceTicketRoutes, refrigerationUnitRoutes, temperatureReadingRoutes } from '@/framework/routeAccess'
import { inspectionStatusOptions } from '../facility/inspections/inspections.resource'
import { unitStatusOptions } from '../facility/refrigeration-units/refrigerationUnits.resource'
import { readingStateOptions } from '../facility/temperature-readings/temperatureReadings.resource'
import { formatCents, ticketStatusOptions } from '../response/maintenance-tickets/maintenanceTickets.resource'

const loadUnits = api.collection(refrigerationUnitRoutes.list.path)
const loadAlarms = api.collection(excursionAlarmRoutes.list.path)
const loadTickets = api.collection(maintenanceTicketRoutes.list.path)
const loadInspections = api.collection(inspectionRoutes.list.path)
const loadReadings = api.collection(temperatureReadingRoutes.list.path)

type UnitItem = Awaited<ReturnType<typeof loadUnits>>['data'][number]
type AlarmItem = Awaited<ReturnType<typeof loadAlarms>>['data'][number]
type TicketItem = Awaited<ReturnType<typeof loadTickets>>['data'][number]
type InspectionItem = Awaited<ReturnType<typeof loadInspections>>['data'][number]
type ReadingItem = Awaited<ReturnType<typeof loadReadings>>['data'][number]

const alarmSeverityOptions = {
  critical: { label: 'Critical', color: 'error' as const },
  advisory: { label: 'Advisory', color: 'info' as const },
}

const canReadUnits = computed(() => allowsPermission(refrigerationUnitRoutes.list.access.permission))
const canReadAlarms = computed(() => allowsPermission(excursionAlarmRoutes.list.access.permission))
const canReadTickets = computed(() => allowsPermission(maintenanceTicketRoutes.list.access.permission))
const canReadInspections = computed(() => allowsPermission(inspectionRoutes.list.access.permission))
const canReadReadings = computed(() => allowsPermission(temperatureReadingRoutes.list.access.permission))

const units = ref<UnitItem[]>([])
const alarms = ref<AlarmItem[]>([])
const tickets = ref<TicketItem[]>([])
const inspections = ref<InspectionItem[]>([])
const readings = ref<ReadingItem[]>([])

const loading = ref(true)
const loadedOnce = ref(false)
const loadError = ref<string | null>(null)

let activeController: AbortController | null = null

async function loadDashboard() {
  activeController?.abort()
  const controller = new AbortController()
  activeController = controller
  loading.value = true
  loadError.value = null

  const context = { query: { pageSize: 100 }, signal: controller.signal }

  try {
    const [unitRes, alarmRes, ticketRes, inspectionRes, readingRes] = await Promise.all([
      canReadUnits.value ? loadUnits(context) : Promise.resolve(null),
      canReadAlarms.value ? loadAlarms(context) : Promise.resolve(null),
      canReadTickets.value ? loadTickets(context) : Promise.resolve(null),
      canReadInspections.value ? loadInspections(context) : Promise.resolve(null),
      canReadReadings.value ? loadReadings(context) : Promise.resolve(null),
    ])

    if (controller.signal.aborted) return

    units.value = unitRes?.data ?? []
    alarms.value = alarmRes?.data ?? []
    tickets.value = ticketRes?.data ?? []
    inspections.value = inspectionRes?.data ?? []
    readings.value = readingRes?.data ?? []
    loadedOnce.value = true
  } catch (error) {
    if (controller.signal.aborted) return
    loadError.value = error instanceof Error ? error.message : 'Unable to load dashboard data.'
  } finally {
    if (!controller.signal.aborted) {
      loading.value = false
    }
  }
}

watch(
  () => identity.value?.userId,
  () => {
    void loadDashboard()
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  activeController?.abort()
})

const activeUnits = computed(() =>
  units.value
    .filter((unit) => unit.status !== 'retired')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'in_service' ? -1 : 1
      return a.nextCalibrationDueDate.localeCompare(b.nextCalibrationDueDate)
    })
)

const onlineUnitCount = computed(() => activeUnits.value.filter((unit) => unit.status === 'online').length)
const inServiceUnitCount = computed(() => activeUnits.value.filter((unit) => unit.status === 'in_service').length)

const newAlarms = computed(() =>
  alarms.value
    .filter((alarm) => alarm.status === 'new')
    .sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1
      return b.createdAt.localeCompare(a.createdAt)
    })
)

const criticalAlarmCount = computed(() => newAlarms.value.filter((alarm) => alarm.severity === 'critical').length)

const activeTickets = computed(() =>
  tickets.value
    .filter((ticket) => ticket.status === 'open' || ticket.status === 'draft')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1
      return b.createdAt.localeCompare(a.createdAt)
    })
)

const openTicketCount = computed(() => activeTickets.value.filter((ticket) => ticket.status === 'open').length)
const draftTicketCount = computed(() => activeTickets.value.filter((ticket) => ticket.status === 'draft').length)

const scheduledInspections = computed(() => inspections.value.filter((inspection) => inspection.status === 'scheduled').sort((a, b) => a.startsAt.localeCompare(b.startsAt)))

const activeExcursions = computed(() => readings.value.filter((reading) => reading.isExcursion && !reading.voidedAt).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)))

interface KpiCard {
  key: string
  label: string
  value: string
  detail: string
  icon: RemixIconName
  to: RouteLocationRaw
}

const kpiCards = computed<KpiCard[]>(() => {
  const cards: KpiCard[] = []

  if (canReadUnits.value) {
    cards.push({
      key: 'units',
      label: 'Units Online',
      value: `${onlineUnitCount.value} / ${activeUnits.value.length}`,
      detail: inServiceUnitCount.value > 0 ? `${inServiceUnitCount.value} in service` : 'All active units online',
      icon: 'temp-cold',
      to: refrigerationUnitRoutes.list.access.route,
    })
  }

  if (canReadAlarms.value) {
    cards.push({
      key: 'alarms',
      label: 'New Alarms',
      value: String(newAlarms.value.length),
      detail: criticalAlarmCount.value > 0 ? `${criticalAlarmCount.value} critical` : 'No critical alarms',
      icon: 'alarm-warning',
      to: excursionAlarmRoutes.list.access.route,
    })
  }

  if (canReadTickets.value) {
    cards.push({
      key: 'tickets',
      label: 'Open Tickets',
      value: String(openTicketCount.value),
      detail: draftTicketCount.value > 0 ? `${draftTicketCount.value} draft` : 'No drafts pending',
      icon: 'tools',
      to: maintenanceTicketRoutes.list.access.route,
    })
  }

  if (canReadInspections.value) {
    const nextInspection = scheduledInspections.value[0]
    cards.push({
      key: 'inspections',
      label: 'Scheduled Inspections',
      value: String(scheduledInspections.value.length),
      detail: nextInspection ? `Next ${formatDateTime(nextInspection.startsAt)}` : 'None scheduled',
      icon: 'calendar-check',
      to: inspectionRoutes.list.access.route,
    })
  }

  if (canReadReadings.value && !canReadAlarms.value) {
    cards.push({
      key: 'excursions',
      label: 'Active Excursions',
      value: String(activeExcursions.value.length),
      detail: `${readings.value.filter((reading) => !reading.voidedAt).length} active readings`,
      icon: 'thermometer',
      to: temperatureReadingRoutes.list.access.route,
    })
  }

  return cards
})

const kpiGridClass = computed(() => {
  const count = kpiCards.value.length
  if (count <= 1) return 'grid-cols-1'
  if (count === 2) return 'grid-cols-1 sm:grid-cols-2'
  if (count === 3) return 'grid-cols-1 sm:grid-cols-3'
  return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
})

const visibleQueueCount = computed(() => Number(canReadAlarms.value) + Number(canReadTickets.value) + Number(canReadInspections.value) + Number(canReadReadings.value))

const queueGridClass = computed(() => (visibleQueueCount.value > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'))

function formatDate(isoDate: string) {
  const parsed = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return '-'
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(parsed)
}

function formatDateTime(iso: string | null) {
  if (!iso) return '-'
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return '-'
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold text-on-surface">Dashboard</h1>
      <IconButton variant="standard" ariaLabel="Refresh dashboard" :disabled="loading" @click="loadDashboard">
        <Icon name="refresh" />
      </IconButton>
    </header>

    <div v-if="loading && !loadedOnce" class="flex justify-center py-12">
      <Loader />
    </div>

    <Card v-else-if="loadError && !loadedOnce" variant="outlined" class="bg-surface-container p-6 gap-2">
      <div class="text-sm text-error">{{ loadError }}</div>
      <div>
        <Button variant="outlined" @click="loadDashboard">Retry</Button>
      </div>
    </Card>

    <template v-else>
      <Card v-if="loadError" variant="outlined" class="bg-surface-container p-4 gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-error">{{ loadError }}</span>
          <Button variant="outlined" @click="loadDashboard">Retry</Button>
        </div>
      </Card>

      <section v-if="kpiCards.length" class="grid gap-2" :class="kpiGridClass">
        <RouterLink v-for="card in kpiCards" :key="card.key" :to="card.to" class="group block rounded-xl focus-visible:outline-2 focus-visible:outline-primary">
          <Card variant="outlined" class="bg-surface-container p-4 gap-2 h-full transition-colors group-hover:bg-surface-container-high">
            <div class="flex items-center justify-between gap-2 text-on-surface-variant">
              <span class="text-sm font-medium">{{ card.label }}</span>
              <Icon :name="card.icon" class="text-base" />
            </div>
            <div class="text-2xl font-semibold text-on-surface tabular-nums">{{ card.value }}</div>
            <div class="text-xs text-on-surface-variant tabular-nums">{{ card.detail }}</div>
          </Card>
        </RouterLink>
      </section>

      <section v-if="visibleQueueCount > 0" class="grid gap-2" :class="queueGridClass">
        <Card v-if="canReadAlarms" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">New Excursion Alarms</h2>
            <RouterLink :to="excursionAlarmRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Alarm Triage</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!newAlarms.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No untriaged excursion alarms.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="alarm in newAlarms.slice(0, 5)"
              :key="alarm.id"
              :to="excursionAlarmRoutes.list.access.route"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface tabular-nums"> {{ alarm.referenceCode }} · {{ alarm.unitCode }} </span>
                <StatusChip :value="alarm.severity" :options="alarmSeverityOptions" />
              </div>
              <p class="text-sm text-on-surface line-clamp-1">{{ alarm.summary }}</p>
              <div class="text-xs text-on-surface-variant tabular-nums">{{ alarm.bayLocation || '-' }} · {{ alarm.reporterName }} · {{ formatDateTime(alarm.createdAt) }}</div>
            </RouterLink>
          </div>
        </Card>

        <Card v-if="canReadTickets" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">Active Maintenance Tickets</h2>
            <RouterLink :to="maintenanceTicketRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Maintenance Tickets</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!activeTickets.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No open or draft maintenance tickets.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="ticket in activeTickets.slice(0, 5)"
              :key="ticket.id"
              :to="{ name: 'response-maintenance-tickets-detail', params: { id: ticket.id } }"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface tabular-nums"> {{ ticket.ticketNumber }} · {{ ticket.unitCode }} </span>
                <StatusChip :value="ticket.status" :options="ticketStatusOptions" />
              </div>
              <p class="text-sm text-on-surface line-clamp-1">{{ ticket.title }}</p>
              <div class="flex items-center justify-between gap-2 text-xs text-on-surface-variant tabular-nums">
                <span>{{ ticket.unitModelName }}</span>
                <span>{{ formatCents(ticket.totalCostCents) }}</span>
              </div>
            </RouterLink>
          </div>
        </Card>

        <Card v-if="canReadInspections" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">Upcoming Inspections</h2>
            <RouterLink :to="inspectionRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Inspections</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!scheduledInspections.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No inspections scheduled.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="inspection in scheduledInspections.slice(0, 5)"
              :key="inspection.id"
              :to="inspectionRoutes.list.access.route"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface"> {{ inspection.unitCode }} · {{ inspection.unitModelName }} </span>
                <StatusChip :value="inspection.status" :options="inspectionStatusOptions" />
              </div>
              <div class="text-xs text-on-surface-variant tabular-nums">{{ formatDateTime(inspection.startsAt) }} · {{ inspection.inspectorName || inspection.inspectorEmail }}</div>
              <p v-if="inspection.checklistNotes" class="text-sm text-on-surface-variant line-clamp-1">
                {{ inspection.checklistNotes }}
              </p>
            </RouterLink>
          </div>
        </Card>

        <Card v-if="canReadReadings" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-base font-medium text-on-surface">Temperature Excursions</h2>
            <RouterLink :to="temperatureReadingRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <span>Temperature Readings</span>
              <Icon name="arrow-right-up" class="text-base" />
            </RouterLink>
          </div>

          <div v-if="!activeExcursions.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No active temperature excursions.</div>

          <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
            <RouterLink
              v-for="reading in activeExcursions.slice(0, 5)"
              :key="reading.id"
              :to="temperatureReadingRoutes.list.access.route"
              class="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-medium text-on-surface tabular-nums"> {{ reading.unitCode }} · {{ reading.temperatureC.toFixed(2) }} °C </span>
                <StatusChip value="excursion" :options="readingStateOptions" />
              </div>
              <p class="text-sm text-on-surface line-clamp-1">{{ reading.notes || '-' }}</p>
              <div class="text-xs text-on-surface-variant tabular-nums">{{ reading.unitModelName }} · {{ formatDateTime(reading.recordedAt) }}</div>
            </RouterLink>
          </div>
        </Card>
      </section>

      <Card v-if="canReadUnits" variant="outlined" class="bg-surface-container p-4 gap-3 overflow-hidden">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-medium text-on-surface">Refrigeration Units</h2>
          <RouterLink :to="refrigerationUnitRoutes.list.access.route" class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            <span>All Units</span>
            <Icon name="arrow-right-up" class="text-base" />
          </RouterLink>
        </div>

        <div v-if="!activeUnits.length" class="border-t border-outline-variant pt-4 text-sm text-on-surface-variant">No active refrigeration units.</div>

        <div v-else class="-mx-4 -mb-4 border-t border-outline-variant divide-y divide-outline-variant">
          <RouterLink
            v-for="unit in activeUnits"
            :key="unit.id"
            :to="{ name: 'facility-refrigeration-units-detail', params: { id: unit.id } }"
            class="grid grid-cols-1 gap-1 px-4 py-3 transition-colors hover:bg-surface-container-high sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4"
          >
            <div class="min-w-0">
              <div class="text-sm font-medium text-on-surface tabular-nums truncate">{{ unit.code }} · {{ unit.modelName }}</div>
              <div class="text-xs text-on-surface-variant truncate sm:hidden">
                {{ unit.storageZoneCode ? `${unit.storageZoneCode} - ${unit.storageZoneName}` : '-' }}
              </div>
            </div>
            <div class="hidden text-sm text-on-surface-variant truncate sm:block">
              {{ unit.storageZoneCode ? `${unit.storageZoneCode} - ${unit.storageZoneName}` : '-' }}
            </div>
            <div class="text-xs text-on-surface-variant tabular-nums sm:text-sm">Calibration {{ formatDate(unit.nextCalibrationDueDate) }}</div>
            <div class="sm:justify-self-end">
              <StatusChip :value="unit.status" :options="unitStatusOptions" />
            </div>
          </RouterLink>
        </div>
      </Card>
    </template>
  </div>
</template>
