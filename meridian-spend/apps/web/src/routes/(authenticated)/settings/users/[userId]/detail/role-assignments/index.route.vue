<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ListView, useResource } from '@southneuhof/loom'
import { Switch } from '@southneuhof/loom-m3-vue'
import { listRoleAssignments } from '@/framework/routeAccess'
import { useAssignment } from '../../../../useAssignment'
import { roleAssignments as resource } from './role-assignments.resource'

definePage({ meta: { permission: listRoleAssignments } })

const route = useRoute('settings-users-detail-role-assignments')
const userId = computed(() => String(route.params.userId))
const { commands } = useResource(resource)
const { disabled, toggle } = useAssignment(userId, commands.set, (row) => row.id, 'Role assignment update failed.')
</script>

<template>
  <div class="flex flex-col gap-2">
    <ListView title="Role Assignments" :resource="resource" :scope="{ userId }">
      <template #row-actions="{ record }">
        <Switch :model-value="record.assigned" v-bind="{ 'data-role': record.id, 'aria-label': `Role ${record.name}` }" :disabled="disabled(record)" @update:model-value="toggle(record)" />
      </template>
    </ListView>
  </div>
</template>
