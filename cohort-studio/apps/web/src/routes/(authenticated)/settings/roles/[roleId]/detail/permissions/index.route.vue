<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ListView, useResource } from '@southneuhof/loom'
import { Switch } from '@southneuhof/loom-m3-vue'
import { listRolePermissions } from '@/framework/routeAccess'
import { useAssignment } from '../../../../useAssignment'
import { rolePermissions as resource } from './role-permissions.resource'

definePage({ meta: { permission: listRolePermissions } })

const route = useRoute('settings-roles-detail-permissions')
const roleId = computed(() => String(route.params.roleId))
const { commands } = useResource(resource)
const { disabled, toggle, assigned } = useAssignment(roleId, commands.set, (row) => `${roleId.value}:${row.id}`, 'Permission update failed.')
</script>

<template>
  <ListView :resource="resource" :scope="{ roleId }" title="Permissions" :export="false">
    <template #cell:assigned="{ record }">
      <Switch :model-value="assigned(record)" v-bind="{ 'aria-label': `Permission ${record.name}`, 'data-permission': record.id }" :disabled="disabled(record)" @update:model-value="toggle(record)" />
    </template>
  </ListView>
</template>
