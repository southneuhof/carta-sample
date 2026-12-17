<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Detail, Loader, StatusChip, useRecord, type DetailFieldEntry } from '@southneuhof/loom'
import { Card } from '@southneuhof/loom-m3-vue'
import { formatDate, formatDateTime } from '@/utils/format'
import { cohortStatusOptions, cohorts as resource, type CohortRecord } from '../../cohorts.resource'

const route = useRoute('curriculum-cohorts-detail')
const id = computed(() => String(route.params.id))

const detailFields: Readonly<Record<string, DetailFieldEntry<CohortRecord>>> = {
  code: { label: 'Cohort Code' },
  courseTitle: { label: 'Course', read: (record) => `${record.courseCode} · ${record.courseTitle}` },
  status: { label: 'Status', renderer: 'chip', props: { options: cohortStatusOptions } },
  instructorName: { label: 'Instructor' },
  startDate: { label: 'Start Date', read: (record) => formatDate(record.startDate) },
  endDate: { label: 'End Date', read: (record) => formatDate(record.endDate) },
  scheduleSummary: { label: 'Schedule' },
  capacity: { label: 'Seats Filled', read: (record) => `${record.confirmedCount} / ${record.capacity}` },
  seatsRemaining: { label: 'Seats Remaining', format: 'number' },
  pendingCount: { label: 'Pending Applications', format: 'number' },
  waitlistedCount: { label: 'Waitlisted', format: 'number' },
  registrationOpen: { label: 'Public Registration', read: (record) => (record.registrationOpen ? 'Open' : 'Closed') },
  createdAt: { label: 'Created At', read: (record) => formatDateTime(record.createdAt) },
  updatedAt: { label: 'Updated At', read: (record) => formatDateTime(record.updatedAt) },
}

const recordState = useRecord<CohortRecord>(() => ({
  id: id.value,
  fields: detailFields,
  source: {
    key: resource.key,
    operation: 'detail',
    load: resource.detail!.load,
  },
}))

const cohort = computed(() => recordState.record.value)
const fillPercent = computed(() => {
  if (!cohort.value || cohort.value.capacity <= 0) return 0
  return Math.min(100, Math.round((cohort.value.confirmedCount / cohort.value.capacity) * 100))
})
</script>

<template>
  <div v-if="recordState.loading.value && !cohort" class="flex justify-center py-10">
    <Loader />
  </div>

  <Card v-else-if="cohort" variant="outlined" class="bg-surface-container p-5 gap-4">
    <div class="flex flex-col gap-2 pb-3 border-b border-outline-variant">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-sm font-medium text-on-surface tabular-nums">Seat Occupancy: {{ cohort.confirmedCount }} / {{ cohort.capacity }} confirmed ({{ cohort.seatsRemaining }} remaining)</div>
        <StatusChip :value="cohort.status" :options="cohortStatusOptions" />
      </div>
      <div class="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest">
        <div class="h-full rounded-full transition-all" :class="cohort.seatsRemaining === 0 ? 'bg-error' : 'bg-primary'" :style="{ width: `${fillPercent}%` }" />
      </div>
    </div>

    <Detail :data="cohort" :fields="detailFields" />
  </Card>
</template>
