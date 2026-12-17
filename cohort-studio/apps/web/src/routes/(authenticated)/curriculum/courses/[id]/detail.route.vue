<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ConfirmationDialog, Icon, PageHeader, ViewTabs, useRecord, useResource, type DetailFieldEntry, type RoutedTabItem } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import { cohortRoutes, courseRoutes, listCourseModules } from '@/framework/routeAccess'
import { courses as resource, type CourseRecord } from '../courses.resource'

const route = useRoute('curriculum-courses-detail')
const router = useRouter()
const id = computed(() => String(route.params.id))

const headerFields: Readonly<Record<string, DetailFieldEntry<CourseRecord>>> = {
  code: { label: 'Code' },
  title: { label: 'Title' },
}

const { can, deleteRecord } = useResource(resource)
const recordState = useRecord<CourseRecord>(() => ({
  id: id.value,
  fields: headerFields,
  source: {
    key: resource.key,
    operation: 'detail',
    load: resource.detail!.load,
  },
}))

const course = computed(() => recordState.record.value)
const canEdit = computed(() => Boolean(course.value) && can('update', course.value))
const canDelete = computed(() => Boolean(course.value) && can('delete', course.value))

const tabs = computed(
  () =>
    [
      { to: { name: 'curriculum-courses-detail', params: { id: id.value } }, label: 'Overview', permission: courseRoutes.detail.access.permission },
      { to: { name: 'curriculum-courses-detail-syllabus', params: { id: id.value } }, label: 'Syllabus', permission: listCourseModules },
      { to: { name: 'curriculum-courses-detail-cohorts', params: { id: id.value } }, label: 'Cohorts', permission: cohortRoutes.list.access.permission },
    ] satisfies readonly RoutedTabItem[]
)

async function handleDelete() {
  if (!course.value) return
  await deleteRecord(course.value)
  await router.push(courseRoutes.list.access.route)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <PageHeader :title="course ? `${course.code} · ${course.title}` : 'Course Detail'" :back-to="courseRoutes.list.access.route" back-label="Back to courses">
      <template #header-actions>
        <RouterLink v-if="canEdit" v-slot="{ href, navigate }" custom :to="{ name: 'curriculum-courses-edit', params: { id } }">
          <Button as="a" variant="outlined" v-bind="{ href }" @click="navigate">
            <template #leading><Icon name="edit" /></template>
            Edit
          </Button>
        </RouterLink>
        <ConfirmationDialog v-if="canDelete && course" :title="`Delete ${course.code}?`" :message="`This deletes ${course.title} and all syllabus modules permanently.`" :on-confirm="handleDelete">
          <template #trigger>
            <Button variant="outlined" tone="error">
              <template #leading><Icon name="delete-bin" /></template>
              Delete
            </Button>
          </template>
        </ConfirmationDialog>
      </template>
    </PageHeader>

    <ViewTabs label="Course sections" :items="tabs" />
    <AppRouterView />
  </div>
</template>
