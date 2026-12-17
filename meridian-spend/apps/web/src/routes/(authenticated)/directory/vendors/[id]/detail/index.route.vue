<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { Detail, Loader, defineDetail } from '@southneuhof/loom'
import { Card } from '@southneuhof/loom-m3-vue'
import { useRoute } from 'vue-router'
import { api } from '@/framework/api'
import { vendorRoutes } from '@/framework/routeAccess'
import { formatCents } from '@/utils/format'
import { activeStatusOptions } from '../../../departments/departments.resource'
import { vendorCategoryOptions, type VendorRecord } from '../../vendors.resource'

const route = useRoute('directory-vendors-detail')
const id = computed(() => String(route.params.id))
const loadVendor = api.record(vendorRoutes.detail.path)

const record = ref<VendorRecord | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)

watchEffect(async () => {
  const currentId = id.value
  loading.value = true
  error.value = null
  try {
    record.value = (await loadVendor({ id: currentId })) ?? null
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Unable to load vendor.'
    record.value = null
  } finally {
    loading.value = false
  }
})

const overviewDetail = defineDetail<VendorRecord>({
  fields: {
    code: { label: 'Code' },
    name: { label: 'Vendor' },
    category: { label: 'Category', renderer: 'chip', props: { options: vendorCategoryOptions } },
    active: { label: 'Status', read: (row) => String(row.active), renderer: 'chip', props: { options: activeStatusOptions } },
    paymentTermsDays: { label: 'Payment Terms', read: (row) => (row.paymentTermsDays === 0 ? 'Due on Receipt' : `Net ${row.paymentTermsDays}`) },
    contactName: { label: 'Contact' },
    contactEmail: { label: 'Email' },
    taxId: { label: 'Tax ID', read: (row) => row.taxId ?? '-' },
    requestCount: { label: 'Purchase Requests', format: 'number' },
    billCount: { label: 'Vendor Bills', format: 'number' },
    totalBilledCents: { label: 'Posted & Paid Spend', read: (row) => formatCents(row.totalBilledCents) },
    createdAt: { label: 'Created At', format: 'datetime' },
    updatedAt: { label: 'Updated At', format: 'datetime' },
  },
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

    <Card v-else-if="record" variant="outlined" class="bg-surface-container p-4 gap-4">
      <Detail v-bind="overviewDetail" :data="record" />
    </Card>
  </div>
</template>
