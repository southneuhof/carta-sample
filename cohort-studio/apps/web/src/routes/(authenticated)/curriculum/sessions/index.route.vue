<script setup lang="ts">
import { computed } from 'vue'
import { ConfirmationDialog, Icon, ListView, RadioGroupInput, invalidateResourceData, useFrameworkQueryClient, type ListFilters } from '@southneuhof/loom'
import { IconButton } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { allowsPermission } from '@/framework/identity'
import { cohortRoutes, writeSessionsPermission } from '@/framework/routeAccess'
import { sessions as resource, type SessionRecord } from './sessions.resource'

const loadCohorts = api.collection(cohortRoutes.list.path)
const queryClient = useFrameworkQueryClient()
const canWrite = computed(() => allowsPermission(writeSessionsPermission))

const filterSchema = z.strictObject({
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  cohortId: z.string().optional(),
})

type SessionFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<SessionFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'cohortId'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'scheduled' || query.status === 'completed' || query.status === 'cancelled' ? query.status : undefined,
    cohortId: typeof query.cohortId === 'string' && query.cohortId ? query.cohortId : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'scheduled', name: 'Scheduled' },
          { id: 'completed', name: 'Completed' },
          { id: 'cancelled', name: 'Cancelled' },
        ],
      },
    },
    cohortId: {
      label: 'Cohort',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All cohorts',
        source: {
          key: 'cohorts',
          operation: 'session-filter-cohorts',
          scope: { pageSize: 200 },
          load: async (context) => (await loadCohorts(context)).data.map((cohort) => ({ id: cohort.id, label: `${cohort.code} - ${cohort.courseTitle}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
  },
}

async function changeStatus(record: SessionRecord, status: 'completed' | 'cancelled') {
  await api.call('POST', '/sessions/{id}/status', {
    params: { path: { id: record.id } },
    body: { status },
  })
  await invalidateResourceData(queryClient, { resource: resource.key, id: record.id })
}
</script>

<template>
  <ListView :resource="resource" title="Sessions" :filters="filters">
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
    </template>
    <template v-if="canWrite" #row-actions="{ record }">
      <template v-if="record.status === 'scheduled'">
        <ConfirmationDialog :title="`Complete session?`" :message="`Mark '${record.topic}' as completed.`" :on-confirm="() => changeStatus(record, 'completed')">
          <template #trigger>
            <IconButton variant="standard" ariaLabel="Mark session completed">
              <Icon name="check" size="base" />
            </IconButton>
          </template>
        </ConfirmationDialog>
        <ConfirmationDialog :title="`Cancel session?`" :message="`Cancel '${record.topic}' for ${record.cohortCode}.`" :on-confirm="() => changeStatus(record, 'cancelled')">
          <template #trigger>
            <IconButton variant="standard" tone="error" ariaLabel="Cancel session">
              <Icon name="close-circle" size="base" />
            </IconButton>
          </template>
        </ConfirmationDialog>
      </template>
    </template>
  </ListView>
</template>
