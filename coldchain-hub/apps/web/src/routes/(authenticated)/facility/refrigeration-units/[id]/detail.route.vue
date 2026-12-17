<script setup lang="ts">
import { computed, ref } from 'vue'
import { DetailView, DialogForm, defineForm, invalidateResourceData, useFrameworkQueryClient } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { useRoute } from 'vue-router'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { refrigerationUnits as resource } from '../refrigerationUnits.resource'

const route = useRoute('facility-refrigeration-units-detail')
const id = computed(() => String(route.params.id))
const queryClient = useFrameworkQueryClient()
const detailKey = ref(0)

const canChangeStatus = computed(() => allowsPermission(api.permission('POST', '/refrigeration-units/{id}/status')))

const statusForm = defineForm({
  schema: z.strictObject({
    status: z.enum(['online', 'in_service', 'retired']),
  }),
  fields: {
    status: {
      label: 'Lifecycle Status',
      renderer: 'select',
      props: {
        data: [
          { id: 'online', name: 'Online' },
          { id: 'in_service', name: 'In Service' },
          { id: 'retired', name: 'Retired' },
        ],
      },
    },
  },
  submit: (body) =>
    api.call('POST', '/refrigeration-units/{id}/status', {
      params: { path: { id: id.value } },
      body,
    }),
})

async function onStatusChanged() {
  await invalidateResourceData(queryClient, { resource: 'refrigeration-units', related: ['storage-zones'] })
  detailKey.value += 1
}
</script>

<template>
  <DetailView :key="detailKey" :resource="resource" :id="id">
    <template #header-actions="{ record }">
      <DialogForm
        v-if="canChangeStatus && record"
        :key="`${record.id}-${record.status}`"
        v-bind="statusForm"
        title="Change Unit Status"
        submit-label="Update Status"
        :initial-data="{ status: record.status }"
        @submitted="onStatusChanged"
      >
        <template #trigger>
          <Button variant="filled">Change Status</Button>
        </template>
      </DialogForm>
    </template>
  </DetailView>
</template>
