<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { ConfirmationDialog, PageHeader, ViewTabs, invalidateResourceData, useFrameworkQueryClient, type RoutedTabItem } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { useRoute, useRouter } from 'vue-router'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { departmentRoutes, purchaseRequestRoutes, vendorBillRoutes } from '@/framework/routeAccess'
import type { DepartmentRecord } from '../departments.resource'

const route = useRoute()
const router = useRouter()
const queryClient = useFrameworkQueryClient()
const id = computed(() => String((route.params as { id: string }).id))
const loadDepartment = api.record(departmentRoutes.detail.path)

const department = ref<DepartmentRecord | null>(null)
const deleteError = ref<string | null>(null)

const canUpdate = computed(() => allowsPermission(departmentRoutes.update.access.permission))
const canDelete = computed(() => allowsPermission(api.permission('DELETE', '/departments/delete/{id}')))

watchEffect(async () => {
  const currentId = id.value
  try {
    department.value = (await loadDepartment({ id: currentId })) ?? null
  } catch {
    department.value = null
  }
})

const pageTitle = computed(() => (department.value ? `${department.value.code} - ${department.value.name}` : 'Department Detail'))

const tabs = computed(
  () =>
    [
      { to: { name: 'directory-departments-detail', params: { id: id.value } }, label: 'Overview' },
      { permission: purchaseRequestRoutes.list.access.permission, to: { name: 'directory-departments-detail-requests', params: { id: id.value } }, label: 'Purchase Requests' },
      { permission: vendorBillRoutes.list.access.permission, to: { name: 'directory-departments-detail-bills', params: { id: id.value } }, label: 'Vendor Bills' },
    ] satisfies readonly RoutedTabItem[]
)

async function handleDelete() {
  deleteError.value = null
  try {
    await api.call('DELETE', '/departments/delete/{id}', { params: { path: { id: id.value } } })
    await invalidateResourceData(queryClient, { resource: 'departments' })
    await router.push(departmentRoutes.list.access.route)
  } catch (err) {
    deleteError.value = err instanceof Error ? err.message : 'Unable to delete department.'
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <PageHeader :title="pageTitle" :back-to="departmentRoutes.list.access.route">
      <template #header-actions>
        <RouterLink v-if="canUpdate" v-slot="{ href, navigate }" custom :to="{ name: 'directory-departments-edit', params: { id } }">
          <Button variant="outlined" as="a" v-bind="{ href }" @click="navigate">Edit</Button>
        </RouterLink>
        <ConfirmationDialog v-if="canDelete" title="Delete Department" message="Delete this department? Departments with purchase requests or vendor bills cannot be deleted." @confirm="handleDelete">
          <template #trigger>
            <Button variant="outlined" tone="error">Delete</Button>
          </template>
        </ConfirmationDialog>
      </template>
    </PageHeader>

    <p v-if="deleteError" class="text-sm text-error">{{ deleteError }}</p>

    <ViewTabs label="Department sections" :items="tabs" />
    <AppRouterView />
  </div>
</template>
