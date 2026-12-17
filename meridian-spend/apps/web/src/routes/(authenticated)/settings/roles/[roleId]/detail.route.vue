<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { DetailView, useResource } from '@southneuhof/loom'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import PermissionList from './detail/permissions/index.route.vue'
import { rolePermissions as permissionsDefinition } from './detail/permissions/role-permissions.resource'
import { roles as resource } from '../roles.resource'

const rolePermissions = useResource(permissionsDefinition)

const route = useRoute('settings-roles-detail')
const roleId = computed(() => route.params.roleId)

const canListPermissions = computed(() => rolePermissions.can('list'))
</script>

<template>
  <div class="flex flex-col gap-2">
    <DetailView :resource="resource" :id="roleId" />
    <PermissionList v-if="route.name === 'settings-roles-detail' && canListPermissions" />
    <AppRouterView />
  </div>
</template>
