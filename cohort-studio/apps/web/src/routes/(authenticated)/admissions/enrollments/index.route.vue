<script setup lang="ts">
import { Icon, ListView, RadioGroupInput, type ListFilters } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { cohortRoutes } from '@/framework/routeAccess'
import { enrollments as resource } from './enrollments.resource'

const loadCohorts = api.collection(cohortRoutes.list.path)

const filterSchema = z.strictObject({
  status: z.enum(['pending', 'confirmed', 'waitlisted', 'completed', 'withdrawn']).optional(),
  cohortId: z.string().optional(),
})

type EnrollmentFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<EnrollmentFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'cohortId'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'pending' || query.status === 'confirmed' || query.status === 'waitlisted' || query.status === 'completed' || query.status === 'withdrawn' ? query.status : undefined,
    cohortId: typeof query.cohortId === 'string' && query.cohortId ? query.cohortId : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'pending', name: 'Pending' },
          { id: 'confirmed', name: 'Confirmed' },
          { id: 'waitlisted', name: 'Waitlisted' },
          { id: 'completed', name: 'Completed' },
          { id: 'withdrawn', name: 'Withdrawn' },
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
          operation: 'enrollment-filter-cohorts',
          scope: { pageSize: 200 },
          load: async (context) => (await loadCohorts(context)).data.map((cohort) => ({ id: cohort.id, label: `${cohort.code} - ${cohort.courseTitle}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
  },
}
</script>

<template>
  <ListView :resource="resource" title="Enrollments" :filters="filters">
    <template #header-actions>
      <RouterLink v-slot="{ href, navigate }" custom :to="{ name: 'apply' }">
        <Button as="a" variant="outlined" v-bind="{ href }" @click="navigate">
          Public Form
          <template #trailing><Icon name="arrow-right-up" /></template>
        </Button>
      </RouterLink>
    </template>
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
    </template>
  </ListView>
</template>
