<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { Detail, Loader, defineDetail } from '@southneuhof/loom'
import { Card } from '@southneuhof/loom-m3-vue'
import { useRoute } from 'vue-router'
import { api } from '@/framework/api'
import { departmentRoutes } from '@/framework/routeAccess'
import { formatCents } from '@/utils/format'
import { activeStatusOptions, type DepartmentRecord } from '../../departments.resource'

const route = useRoute('directory-departments-detail')
const id = computed(() => String(route.params.id))
const loadDepartment = api.record(departmentRoutes.detail.path)

const record = ref<DepartmentRecord | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)

watchEffect(async () => {
  const currentId = id.value
  loading.value = true
  error.value = null
  try {
    record.value = (await loadDepartment({ id: currentId })) ?? null
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Unable to load department.'
    record.value = null
  } finally {
    loading.value = false
  }
})

const overviewDetail = defineDetail<DepartmentRecord>({
  fields: {
    code: { label: 'Code' },
    name: { label: 'Department' },
    costCenter: { label: 'Cost Center' },
    managerName: { label: 'Manager', read: (row) => (row.managerName ? `${row.managerName} (${row.managerEmail})` : '-') },
    active: { label: 'Status', read: (row) => String(row.active), renderer: 'chip', props: { options: activeStatusOptions } },
    annualBudgetCents: { label: 'Annual Budget', read: (row) => formatCents(row.annualBudgetCents) },
    committedCents: { label: 'Committed Requests', read: (row) => formatCents(row.committedCents) },
    spentCents: { label: 'Posted & Paid Bills', read: (row) => formatCents(row.spentCents) },
    remainingBudgetCents: { label: 'Remaining Budget', read: (row) => formatCents(row.remainingBudgetCents) },
    createdAt: { label: 'Created At', format: 'datetime' },
    updatedAt: { label: 'Updated At', format: 'datetime' },
  },
})

const utilizationPct = computed(() => {
  if (!record.value || record.value.annualBudgetCents <= 0) return 0
  return Math.min(100, Math.round(((record.value.spentCents + record.value.committedCents) / record.value.annualBudgetCents) * 100))
})
</script>

<template>
  <div class="flex flex-col gap-2">
    <div v-if="loading && !record" class="flex justify-center py-8">
      <Loader />
    </div>

    <Card v-else-if="error && !record" variant="outlined" class="bg-surface-container p-4 gap-2">
      <p class="text-sm text-error">{{ error }}</p>
    </Card>

    <template v-else-if="record">
      <section class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Card variant="outlined" class="bg-surface-container p-4 gap-1">
          <span class="text-xs font-medium text-on-surface-variant">Annual Budget</span>
          <span class="text-xl font-semibold tabular-nums text-on-surface">{{ formatCents(record.annualBudgetCents) }}</span>
        </Card>
        <Card variant="outlined" class="bg-surface-container p-4 gap-1">
          <span class="text-xs font-medium text-on-surface-variant">Committed</span>
          <span class="text-xl font-semibold tabular-nums text-on-surface">{{ formatCents(record.committedCents) }}</span>
        </Card>
        <Card variant="outlined" class="bg-surface-container p-4 gap-1">
          <span class="text-xs font-medium text-on-surface-variant">Spent</span>
          <span class="text-xl font-semibold tabular-nums text-on-surface">{{ formatCents(record.spentCents) }}</span>
        </Card>
        <Card variant="outlined" class="bg-surface-container p-4 gap-1">
          <span class="text-xs font-medium text-on-surface-variant">Remaining ({{ utilizationPct }}% utilized)</span>
          <span class="text-xl font-semibold tabular-nums text-on-surface">{{ formatCents(record.remainingBudgetCents) }}</span>
        </Card>
      </section>

      <Card variant="outlined" class="bg-surface-container p-4 gap-4">
        <Detail v-bind="overviewDetail" :data="record" />
      </Card>
    </template>
  </div>
</template>
