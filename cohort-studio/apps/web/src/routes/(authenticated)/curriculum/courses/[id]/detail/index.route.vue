<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Detail, Loader, StatusChip, useRecord, type DetailFieldEntry } from '@southneuhof/loom'
import { Card } from '@southneuhof/loom-m3-vue'
import CourseCoverBanner from '@/components/courses/CourseCoverBanner.vue'
import { formatCents, formatDateTime } from '@/utils/format'
import { courseCategoryLabels, courseLevelLabels, coursePublishedOptions, courses as resource, type CourseRecord } from '../../courses.resource'

const route = useRoute('curriculum-courses-detail')
const id = computed(() => String(route.params.id))

const detailFields: Readonly<Record<string, DetailFieldEntry<CourseRecord>>> = {
  code: { label: 'Course Code' },
  published: {
    label: 'Status',
    read: (record) => (record.published ? 'published' : 'draft'),
    renderer: 'chip',
    props: { options: coursePublishedOptions },
  },
  category: { label: 'Category', read: (record) => courseCategoryLabels[record.category] },
  level: { label: 'Level', read: (record) => courseLevelLabels[record.level] },
  durationWeeks: { label: 'Duration', read: (record) => `${record.durationWeeks} ${record.durationWeeks === 1 ? 'week' : 'weeks'}` },
  tuitionCents: { label: 'Tuition', read: (record) => formatCents(record.tuitionCents) },
  moduleCount: { label: 'Syllabus Modules', format: 'number' },
  activeCohortCount: { label: 'Active Cohorts', format: 'number' },
  tags: { label: 'Topic Tags', read: (record) => (record.tags.length ? record.tags.join(', ') : '-') },
  summary: { label: 'Summary' },
  createdAt: { label: 'Created At', read: (record) => formatDateTime(record.createdAt) },
  updatedAt: { label: 'Updated At', read: (record) => formatDateTime(record.updatedAt) },
}

const recordState = useRecord<CourseRecord>(() => ({
  id: id.value,
  fields: detailFields,
  source: {
    key: resource.key,
    operation: 'detail',
    load: resource.detail!.load,
  },
}))

const course = computed(() => recordState.record.value)
</script>

<template>
  <div v-if="recordState.loading.value && !course" class="flex justify-center py-10">
    <Loader />
  </div>

  <Card v-else-if="course" variant="outlined" class="bg-surface-container p-0 gap-0 overflow-hidden">
    <CourseCoverBanner :tone="course.coverTone" :code="course.code" :category-label="courseCategoryLabels[course.category]" />
    <div class="flex flex-col gap-4 p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-lg font-medium text-on-surface">{{ course.title }}</div>
        <StatusChip :value="course.published ? 'published' : 'draft'" :options="coursePublishedOptions" />
      </div>
      <Detail :data="course" :fields="detailFields" />
    </div>
  </Card>
</template>
