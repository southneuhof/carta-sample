<script setup lang="ts">
import { ListView, RadioGroupInput, type ListFilters } from '@southneuhof/loom'
import { z } from 'zod/v4'
import { api } from '@/framework/api'
import { courseRoutes } from '@/framework/routeAccess'
import { cohorts as resource } from './cohorts.resource'

const loadCourses = api.collection(courseRoutes.list.path)

const filterSchema = z.strictObject({
  status: z.enum(['planned', 'open', 'in_progress', 'completed']).optional(),
  courseId: z.string().optional(),
})

type CohortFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<CohortFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['status', 'courseId'],
  inlineKeys: ['status'],
  toDraft: (query) => ({
    status: query.status === 'planned' || query.status === 'open' || query.status === 'in_progress' || query.status === 'completed' ? query.status : undefined,
    courseId: typeof query.courseId === 'string' && query.courseId ? query.courseId : undefined,
  }),
  fields: {
    status: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'planned', name: 'Planned' },
          { id: 'open', name: 'Open' },
          { id: 'in_progress', name: 'In Progress' },
          { id: 'completed', name: 'Completed' },
        ],
      },
    },
    courseId: {
      label: 'Course',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All courses',
        source: {
          key: 'courses',
          operation: 'cohort-filter-courses',
          scope: { pageSize: 200 },
          load: async (context) => (await loadCourses(context)).data.map((course) => ({ id: course.id, label: `${course.code} - ${course.title}` })),
        },
        pick: 'id',
        view: 'label',
      },
    },
  },
}
</script>

<template>
  <ListView :resource="resource" title="Cohorts" :filters="filters">
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('status').input" />
    </template>
  </ListView>
</template>
