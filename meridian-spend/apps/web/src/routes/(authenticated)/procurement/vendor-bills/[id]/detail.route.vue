<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { ConfirmationDialog, DetailView, Icon, invalidateResourceData, useFrameworkQueryClient } from '@southneuhof/loom'
import { Button, Card } from '@southneuhof/loom-m3-vue'
import { useRoute } from 'vue-router'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { purchaseRequestRoutes, vendorBillRoutes } from '@/framework/routeAccess'
import { formatCents } from '@/utils/format'
import { vendorBills as resource, type VendorBillRecord } from '../vendorBills.resource'

const route = useRoute('procurement-vendor-bills-detail')
const id = computed(() => String(route.params.id))
const queryClient = useFrameworkQueryClient()
const detailKey = ref(0)
const actionError = ref<string | null>(null)
const detailRecord = ref<VendorBillRecord | null>(null)
const loadBillDetail = api.record(vendorBillRoutes.detail.path)

const canPost = computed(() => allowsPermission(api.permission('POST', '/vendor-bills/{id}/post')))
const canPay = computed(() => allowsPermission(api.permission('POST', '/vendor-bills/{id}/pay')))
const canReadRequests = computed(() => allowsPermission(purchaseRequestRoutes.list.access.permission))

watchEffect(async () => {
  const currentId = id.value
  void detailKey.value
  try {
    detailRecord.value = (await loadBillDetail({ id: currentId })) ?? null
  } catch {
    detailRecord.value = null
  }
})

async function refreshAfterMutation() {
  await invalidateResourceData(queryClient, { resource: 'vendor-bills', related: ['departments', 'vendors'] })
  detailKey.value += 1
}

async function handlePostBill() {
  actionError.value = null
  try {
    await api.call('POST', '/vendor-bills/{id}/post', { params: { path: { id: id.value } } })
    await refreshAfterMutation()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Unable to post vendor bill.'
  }
}

async function handlePayBill() {
  actionError.value = null
  try {
    await api.call('POST', '/vendor-bills/{id}/pay', { params: { path: { id: id.value } } })
    await refreshAfterMutation()
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Unable to mark vendor bill as paid.'
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <DetailView :key="detailKey" :resource="resource" :id="id">
      <template #header-actions="{ record }">
        <template v-if="record">
          <ConfirmationDialog
            v-if="record.status === 'draft' && canPost"
            title="Post Vendor Bill"
            :message="`Post ${record.billNumber} for ${formatCents(record.amountCents)}? Posted bills cannot be edited or deleted.`"
            @confirm="handlePostBill"
          >
            <template #trigger>
              <Button variant="filled">Post Bill</Button>
            </template>
          </ConfirmationDialog>

          <ConfirmationDialog
            v-if="record.status === 'posted' && canPay"
            title="Mark Vendor Bill Paid"
            :message="`Mark ${record.billNumber} (${formatCents(record.amountCents)}) as paid?`"
            @confirm="handlePayBill"
          >
            <template #trigger>
              <Button variant="filled">Mark Paid</Button>
            </template>
          </ConfirmationDialog>
        </template>
      </template>
    </DetailView>

    <p v-if="actionError" class="text-sm text-error">{{ actionError }}</p>

    <Card v-if="detailRecord?.sourceRequestId && canReadRequests" variant="outlined" class="bg-surface-container p-4 gap-2">
      <div class="flex items-center justify-between gap-2">
        <span class="text-sm text-on-surface-variant">Source Purchase Request</span>
        <RouterLink
          :to="{ name: 'procurement-purchase-requests-detail', params: { id: detailRecord.sourceRequestId } }"
          class="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline tabular-nums"
        >
          <span>{{ detailRecord.sourceRequestNumber }}</span>
          <Icon name="arrow-right-up" class="text-base" />
        </RouterLink>
      </div>
    </Card>
  </div>
</template>
