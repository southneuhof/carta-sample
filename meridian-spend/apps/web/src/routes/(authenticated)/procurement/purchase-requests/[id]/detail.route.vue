<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { ConfirmationDialog, DetailView, DialogForm, Icon, Table, defineForm, defineTable, invalidateResourceData, useFrameworkQueryClient } from '@southneuhof/loom'
import { Button, Card } from '@southneuhof/loom-m3-vue'
import { useRoute, useRouter } from 'vue-router'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { purchaseRequestRoutes, vendorBillRoutes } from '@/framework/routeAccess'
import { formatCents } from '@/utils/format'
import { HIGH_VALUE_THRESHOLD_CENTS, purchaseRequests as resource, type PurchaseRequestDetail } from '../purchaseRequests.resource'

const route = useRoute('procurement-purchase-requests-detail')
const router = useRouter()
const id = computed(() => String(route.params.id))
const queryClient = useFrameworkQueryClient()
const detailKey = ref(0)
const actionError = ref<string | null>(null)
const detailRecord = ref<PurchaseRequestDetail | null>(null)
const loadRequestDetail = api.record(purchaseRequestRoutes.detail.path)

const canSubmit = computed(() => allowsPermission(api.permission('POST', '/purchase-requests/{id}/submit')))
const canApprove = computed(() => allowsPermission(api.permission('POST', '/purchase-requests/{id}/approve')))
const canApproveHighValue = computed(() => allowsPermission('approve-high-value-requests'))
const canConvertBill = computed(() => allowsPermission(api.permission('POST', '/purchase-requests/{id}/convert-bill')))
const canReadBills = computed(() => allowsPermission(vendorBillRoutes.list.access.permission))

type RequestLine = PurchaseRequestDetail['lines'][number]

const linesTable = defineTable<RequestLine>({
  columns: {
    description: { label: 'Description' },
    quantity: { label: 'Qty', align: 'end', format: 'number', class: 'tabular-nums' },
    unitPriceCents: { label: 'Unit Price', align: 'end', read: (row) => formatCents(row.unitPriceCents), class: 'tabular-nums' },
    lineTotalCents: { label: 'Line Total', align: 'end', read: (row) => formatCents(row.lineTotalCents), class: 'tabular-nums' },
  },
})

watchEffect(async () => {
  const currentId = id.value
  void detailKey.value
  try {
    detailRecord.value = (await loadRequestDetail({ id: currentId })) ?? null
  } catch {
    detailRecord.value = null
  }
})

const needsControllerApproval = computed(
  () => detailRecord.value?.status === 'submitted' && detailRecord.value.totalAmountCents > HIGH_VALUE_THRESHOLD_CENTS && canApprove.value && !canApproveHighValue.value
)

const rejectSchema = z.strictObject({
  decisionNote: z.string().trim().max(2000).optional(),
})

const rejectForm = defineForm({
  schema: rejectSchema,
  fields: {
    decisionNote: {
      label: 'Decision Note',
      renderer: 'textarea',
      props: { rows: 3, placeholder: 'Optional reason for rejection' },
    },
  },
  submit: async (values) => {
    await api.call('POST', '/purchase-requests/{id}/reject', {
      params: { path: { id: id.value } },
      body: { decisionNote: values.decisionNote?.trim() || null },
    })
  },
})

async function refreshAfterMutation() {
  await invalidateResourceData(queryClient, { resource: 'purchase-requests', related: ['departments', 'vendors', 'vendor-bills'] })
  detailKey.value += 1
}

async function handleSubmitRequest() {
  actionError.value = null
  try {
    await api.call('POST', '/purchase-requests/{id}/submit', { params: { path: { id: id.value } } })
    await refreshAfterMutation()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Unable to submit purchase request.'
  }
}

async function handleApproveRequest() {
  actionError.value = null
  try {
    await api.call('POST', '/purchase-requests/{id}/approve', {
      params: { path: { id: id.value } },
      body: {},
    })
    await refreshAfterMutation()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Unable to approve purchase request.'
  }
}

async function handleRejected() {
  actionError.value = null
  await refreshAfterMutation()
}

async function handleConvertBill() {
  actionError.value = null
  try {
    const response = await api.call('POST', '/purchase-requests/{id}/convert-bill', {
      params: { path: { id: id.value } },
      body: {},
    })
    await refreshAfterMutation()
    const billId = response.bill.id
    if (canReadBills.value && billId) {
      await router.push({ name: 'procurement-vendor-bills-detail', params: { id: billId } })
    }
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Unable to convert request to vendor bill.'
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <DetailView :key="detailKey" :resource="resource" :id="id">
      <template #header-actions="{ record }">
        <template v-if="record">
          <ConfirmationDialog
            v-if="record.status === 'draft' && canSubmit"
            title="Submit Purchase Request"
            message="Submit this purchase request for approval? Draft edits will be locked after submission."
            @confirm="handleSubmitRequest"
          >
            <template #trigger>
              <Button variant="filled">Submit</Button>
            </template>
          </ConfirmationDialog>

          <template v-if="record.status === 'submitted' && canApprove">
            <DialogForm :key="`reject-${record.id}`" title="Reject Purchase Request" v-bind="rejectForm" @submitted="handleRejected">
              <template #trigger>
                <Button variant="outlined" tone="error">Reject</Button>
              </template>
            </DialogForm>

            <ConfirmationDialog
              v-if="record.totalAmountCents <= HIGH_VALUE_THRESHOLD_CENTS || canApproveHighValue"
              title="Approve Purchase Request"
              :message="`Approve ${record.requestNumber} for ${formatCents(record.totalAmountCents)}?`"
              @confirm="handleApproveRequest"
            >
              <template #trigger>
                <Button variant="filled">Approve</Button>
              </template>
            </ConfirmationDialog>
          </template>

          <ConfirmationDialog
            v-if="record.status === 'approved' && canConvertBill"
            title="Convert to Vendor Bill"
            :message="`Create a draft vendor bill for ${formatCents(record.totalAmountCents)} linked to ${record.requestNumber}?`"
            @confirm="handleConvertBill"
          >
            <template #trigger>
              <Button variant="filled">Convert to Bill</Button>
            </template>
          </ConfirmationDialog>
        </template>
      </template>
    </DetailView>

    <Card v-if="needsControllerApproval" variant="outlined" class="bg-surface-container p-4 gap-1">
      <p class="text-sm text-on-surface-variant">Requests exceeding $5,000.00 require Finance Controller approval.</p>
    </Card>

    <Card v-if="detailRecord?.vendorBillId && canReadBills" variant="outlined" class="bg-surface-container p-4 gap-2">
      <div class="flex items-center justify-between gap-2">
        <span class="text-sm text-on-surface-variant">Linked Vendor Bill</span>
        <RouterLink
          :to="{ name: 'procurement-vendor-bills-detail', params: { id: detailRecord.vendorBillId } }"
          class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline tabular-nums"
        >
          <span>{{ detailRecord.vendorBillNumber }}</span>
          <Icon name="arrow-right-up" class="text-base" />
        </RouterLink>
      </div>
    </Card>

    <p v-if="actionError" class="text-sm text-error">{{ actionError }}</p>

    <Card v-if="detailRecord" variant="outlined" class="bg-surface-container p-4 gap-4">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-base font-medium text-on-surface">Line Items</h2>
        <span class="text-sm font-medium tabular-nums text-on-surface">Total: {{ formatCents(detailRecord.totalAmountCents) }}</span>
      </div>
      <Table v-bind="linesTable" :data="detailRecord.lines" />
    </Card>
  </div>
</template>
