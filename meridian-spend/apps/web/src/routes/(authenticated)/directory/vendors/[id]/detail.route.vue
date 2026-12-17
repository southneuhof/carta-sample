<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { ConfirmationDialog, PageHeader, ViewTabs, invalidateResourceData, useFrameworkQueryClient, type RoutedTabItem } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { useRoute, useRouter } from 'vue-router'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { purchaseRequestRoutes, vendorBillRoutes, vendorRoutes } from '@/framework/routeAccess'
import type { VendorRecord } from '../vendors.resource'

const route = useRoute()
const router = useRouter()
const queryClient = useFrameworkQueryClient()
const id = computed(() => String((route.params as { id: string }).id))
const loadVendor = api.record(vendorRoutes.detail.path)

const vendor = ref<VendorRecord | null>(null)
const deleteError = ref<string | null>(null)

const canUpdate = computed(() => allowsPermission(vendorRoutes.update.access.permission))
const canDelete = computed(() => allowsPermission(api.permission('DELETE', '/vendors/delete/{id}')))

watchEffect(async () => {
  const currentId = id.value
  try {
    vendor.value = (await loadVendor({ id: currentId })) ?? null
  } catch {
    vendor.value = null
  }
})

const pageTitle = computed(() => (vendor.value ? `${vendor.value.code} - ${vendor.value.name}` : 'Vendor Detail'))

const tabs = computed(
  () =>
    [
      { to: { name: 'directory-vendors-detail', params: { id: id.value } }, label: 'Overview' },
      { permission: purchaseRequestRoutes.list.access.permission, to: { name: 'directory-vendors-detail-requests', params: { id: id.value } }, label: 'Requests' },
      { permission: vendorBillRoutes.list.access.permission, to: { name: 'directory-vendors-detail-bills', params: { id: id.value } }, label: 'Bills' },
    ] satisfies readonly RoutedTabItem[]
)

async function handleDelete() {
  deleteError.value = null
  try {
    await api.call('DELETE', '/vendors/delete/{id}', { params: { path: { id: id.value } } })
    await invalidateResourceData(queryClient, { resource: 'vendors' })
    await router.push(vendorRoutes.list.access.route)
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : 'Unable to delete vendor.'
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <PageHeader :title="pageTitle" :back-to="vendorRoutes.list.access.route">
      <template #header-actions>
        <RouterLink v-if="canUpdate" v-slot="{ href, navigate }" custom :to="{ name: 'directory-vendors-edit', params: { id } }">
          <Button variant="outlined" as="a" v-bind="{ href }" @click="navigate">Edit</Button>
        </RouterLink>
        <ConfirmationDialog v-if="canDelete" title="Delete Vendor" message="Delete this vendor? Vendors with purchase requests or vendor bills cannot be deleted." @confirm="handleDelete">
          <template #trigger>
            <Button variant="outlined" tone="error">Delete</Button>
          </template>
        </ConfirmationDialog>
      </template>
    </PageHeader>

    <p v-if="deleteError" class="text-sm text-error">{{ deleteError }}</p>

    <ViewTabs label="Vendor sections" :items="tabs" />
    <AppRouterView />
  </div>
</template>
