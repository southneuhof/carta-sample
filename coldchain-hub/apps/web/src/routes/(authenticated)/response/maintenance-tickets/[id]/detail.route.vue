<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { ConfirmationDialog, DetailView, Table, defineTable, invalidateResourceData, useFrameworkQueryClient } from '@southneuhof/loom'
import { Button, Card } from '@southneuhof/loom-m3-vue'
import { useRoute } from 'vue-router'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { maintenanceTicketRoutes } from '@/framework/routeAccess'
import { formatCents, maintenanceTickets as resource, type MaintenanceTicketDetail } from '../maintenanceTickets.resource'

const route = useRoute('response-maintenance-tickets-detail')
const id = computed(() => String(route.params.id))
const queryClient = useFrameworkQueryClient()
const detailKey = ref(0)
const statusError = ref<string | null>(null)
const detailRecord = ref<MaintenanceTicketDetail | null>(null)
const loadTicketDetail = api.record(maintenanceTicketRoutes.detail.path)

const canWrite = computed(() => allowsPermission(api.permission('POST', '/maintenance-tickets/{id}/status')))

type TicketLine = MaintenanceTicketDetail['lines'][number]

const linesTable = defineTable<TicketLine>({
  columns: {
    description: { label: 'Description' },
    quantity: { label: 'Qty', align: 'end', format: 'number' },
    unitPriceCents: { label: 'Unit Price', align: 'end', read: (row) => formatCents(row.unitPriceCents) },
    lineTotalCents: { label: 'Line Total', align: 'end', read: (row) => formatCents(row.lineTotalCents) },
  },
})

watchEffect(async () => {
  const currentId = id.value
  void detailKey.value
  try {
    detailRecord.value = (await loadTicketDetail({ id: currentId })) ?? null
  } catch {
    detailRecord.value = null
  }
})

async function transition(status: 'open' | 'completed' | 'cancelled') {
  statusError.value = null
  try {
    await api.call('POST', '/maintenance-tickets/{id}/status', {
      params: { path: { id: id.value } },
      body: { status },
    })
    await invalidateResourceData(queryClient, { resource: 'maintenance-tickets', related: ['refrigeration-units'] })
    detailKey.value += 1
  } catch (err) {
    statusError.value = err instanceof Error ? err.message : 'Unable to update ticket status.'
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <DetailView :key="detailKey" :resource="resource" :id="id">
      <template #header-actions="{ record }">
        <template v-if="canWrite && record && (record.status === 'draft' || record.status === 'open')">
          <ConfirmationDialog title="Cancel Ticket" message="Cancel this maintenance ticket? Cancelled tickets cannot be reopened." @confirm="transition('cancelled')">
            <template #trigger>
              <Button variant="outlined" tone="error">Cancel</Button>
            </template>
          </ConfirmationDialog>
          <ConfirmationDialog v-if="record.status === 'draft'" title="Open Maintenance Ticket" message="Opening this ticket sets its refrigeration unit to In Service." @confirm="transition('open')">
            <template #trigger>
              <Button variant="filled">Open Ticket</Button>
            </template>
          </ConfirmationDialog>
          <ConfirmationDialog
            v-if="record.status === 'open'"
            title="Complete Maintenance Ticket"
            message="Completing this ticket locks it and returns the unit to Online if no other open tickets remain."
            @confirm="transition('completed')"
          >
            <template #trigger>
              <Button variant="filled">Complete Ticket</Button>
            </template>
          </ConfirmationDialog>
        </template>
      </template>
    </DetailView>

    <p v-if="statusError" class="text-sm text-error">{{ statusError }}</p>

    <Card v-if="detailRecord" variant="outlined" class="bg-surface-container p-4 gap-4">
      <div class="flex items-center justify-between">
        <h2 class="text-base font-medium text-on-surface">Itemized Work & Parts</h2>
        <span class="text-sm font-medium tabular-nums text-on-surface"> Total: {{ formatCents(detailRecord.totalCostCents) }} </span>
      </div>
      <Table v-bind="linesTable" :data="detailRecord.lines" />
    </Card>
  </div>
</template>
