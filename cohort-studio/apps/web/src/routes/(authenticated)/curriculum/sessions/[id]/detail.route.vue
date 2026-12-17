<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ConfirmationDialog, DetailView, Icon, invalidateResourceData, useFrameworkQueryClient } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { writeSessionsPermission } from '@/framework/routeAccess'
import { sessions as resource, type SessionRecord } from '../sessions.resource'

const route = useRoute('curriculum-sessions-detail')
const id = computed(() => String(route.params.id))
const queryClient = useFrameworkQueryClient()
const canWrite = computed(() => allowsPermission(writeSessionsPermission))

async function changeStatus(record: SessionRecord, status: 'completed' | 'cancelled') {
  await api.call('POST', '/sessions/{id}/status', {
    params: { path: { id: record.id } },
    body: { status },
  })
  await invalidateResourceData(queryClient, { resource: resource.key, id: record.id })
}
</script>

<template>
  <DetailView :resource="resource" :id="id">
    <template v-if="canWrite" #header-actions="{ record }">
      <template v-if="record && record.status === 'scheduled'">
        <ConfirmationDialog title="Cancel session?" :message="`Cancel '${record.topic}' for ${record.cohortCode}.`" :on-confirm="() => changeStatus(record, 'cancelled')">
          <template #trigger>
            <Button variant="outlined" tone="error">Cancel Session</Button>
          </template>
        </ConfirmationDialog>
        <ConfirmationDialog title="Complete session?" :message="`Mark '${record.topic}' as completed.`" :on-confirm="() => changeStatus(record, 'completed')">
          <template #trigger>
            <Button variant="filled">
              <template #leading><Icon name="check" /></template>
              Mark Completed
            </Button>
          </template>
        </ConfirmationDialog>
      </template>
    </template>
  </DetailView>
</template>
