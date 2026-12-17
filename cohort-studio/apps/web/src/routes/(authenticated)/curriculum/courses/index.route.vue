<script setup lang="ts">
import { ref } from 'vue'
import { ListView, RadioGroupInput, StatusChip, ViewTabs, type ListFilters, type ViewTabsItem } from '@southneuhof/loom'
import { Card } from '@southneuhof/loom-m3-vue'
import { z } from 'zod/v4'
import CourseCoverBanner from '@/components/courses/CourseCoverBanner.vue'
import { formatCents } from '@/utils/format'
import { courseCategoryLabels, courseCategorySelectData, courseLevelLabels, coursePublishedOptions, courses as resource } from './courses.resource'

type ViewMode = 'table' | 'cards'

const viewMode = ref<ViewMode>('table')

const viewTabs: readonly ViewTabsItem<ViewMode>[] = [
  { value: 'table', label: 'Table', icon: 'table' },
  { value: 'cards', label: 'Cards', icon: 'layout-grid' },
]

const filterSchema = z.strictObject({
  level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  published: z.enum(['true', 'false']).optional(),
  category: z.enum(['design', 'engineering', 'craft', 'leadership']).optional(),
})

type CourseFilterQuery = z.output<typeof filterSchema>

const filters: ListFilters<CourseFilterQuery> = {
  schema: filterSchema,
  queryKeys: ['level', 'published', 'category'],
  inlineKeys: ['level', 'published'],
  toDraft: (query) => ({
    level: query.level === 'beginner' || query.level === 'intermediate' || query.level === 'advanced' ? query.level : undefined,
    published: query.published === 'true' || query.published === 'false' ? query.published : undefined,
    category: query.category === 'design' || query.category === 'engineering' || query.category === 'craft' || query.category === 'leadership' ? query.category : undefined,
  }),
  fields: {
    level: {
      label: 'Level',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'beginner', name: 'Beginner' },
          { id: 'intermediate', name: 'Intermediate' },
          { id: 'advanced', name: 'Advanced' },
        ],
      },
    },
    published: {
      label: 'Status',
      renderer: 'radio',
      props: {
        variant: 'chip',
        data: [
          { id: 'true', name: 'Published' },
          { id: 'false', name: 'Draft' },
        ],
      },
    },
    category: {
      label: 'Category',
      renderer: 'select',
      props: {
        clearable: true,
        placeholder: 'All categories',
        data: courseCategorySelectData,
      },
    },
  },
}
</script>

<template>
  <ListView v-if="viewMode === 'table'" :resource="resource" title="Courses" :filters="filters">
    <template #toolbar>
      <ViewTabs v-model="viewMode" label="Course view mode" :items="viewTabs" compact />
    </template>
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('level').input" />
      <RadioGroupInput v-bind="field('published').input" />
    </template>
  </ListView>

  <ListView v-else :resource="resource" title="Courses" :filters="filters" :column-controls="false">
    <template #toolbar>
      <ViewTabs v-model="viewMode" label="Course view mode" :items="viewTabs" compact />
    </template>
    <template #inline-filters="{ field }">
      <RadioGroupInput v-bind="field('level').input" />
      <RadioGroupInput v-bind="field('published').input" />
    </template>
    <template #collection="{ records, rowActions }">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="courses-card-grid">
        <Card v-for="course in records" :key="course.id" variant="filled" class="bg-surface-container-high p-0 gap-0 overflow-hidden flex flex-col justify-between">
          <div>
            <RouterLink :to="{ name: 'curriculum-courses-detail', params: { id: course.id } }" class="block focus-visible:outline-2 focus-visible:outline-primary">
              <CourseCoverBanner :tone="course.coverTone" :code="course.code" :category-label="courseCategoryLabels[course.category]" compact />
            </RouterLink>
            <div class="flex flex-col gap-2 p-4">
              <div class="flex items-start justify-between gap-2">
                <RouterLink :to="{ name: 'curriculum-courses-detail', params: { id: course.id } }" class="text-base font-medium text-on-surface hover:text-primary hover:underline line-clamp-2">
                  {{ course.title }}
                </RouterLink>
                <StatusChip :value="course.published ? 'published' : 'draft'" :options="coursePublishedOptions" class="shrink-0" />
              </div>

              <p class="text-sm text-on-surface-variant line-clamp-2">{{ course.summary }}</p>

              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant tabular-nums">
                <span>{{ courseLevelLabels[course.level] }}</span>
                <span>{{ course.durationWeeks }} {{ course.durationWeeks === 1 ? 'week' : 'weeks' }}</span>
                <span class="font-medium text-on-surface">{{ formatCents(course.tuitionCents) }}</span>
              </div>

              <div v-if="course.tags.length" class="flex flex-wrap gap-1.5 pt-1">
                <span v-for="tag in course.tags" :key="tag" class="rounded-md bg-surface-container-highest px-2 py-0.5 text-xs text-on-surface-variant">
                  {{ tag }}
                </span>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 border-t border-outline-variant/60 px-4 py-2 text-xs text-on-surface-variant tabular-nums">
            <span>{{ course.moduleCount }} modules · {{ course.activeCohortCount }} active cohorts</span>
            <component :is="rowActions" :record="course" />
          </div>
        </Card>
      </div>
    </template>
  </ListView>
</template>
