<script setup lang="ts">
import { computed } from 'vue'
import { listRoleAssignments } from '@/framework/routeAccess'
import { useRoute } from 'vue-router'
import { DetailView, ViewTabs, type RoutedTabItem } from '@southneuhof/loom'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import { users as resource } from '../users.resource'

const route = useRoute('settings-users-detail')
const userId = computed(() => route.params.userId)

const tabs = computed(
  () =>
    [
      { permission: listRoleAssignments, to: { name: 'settings-users-detail-role-assignments', params: { userId: String(userId.value) } }, label: 'Role Assignments' },
    ] satisfies readonly RoutedTabItem[]
)
</script>

<template>
  <div class="flex flex-col gap-2">
    <DetailView :resource="resource" :id="userId" />
    <ViewTabs label="Users" :items="tabs" />
    <AppRouterView />
  </div>
</template>
