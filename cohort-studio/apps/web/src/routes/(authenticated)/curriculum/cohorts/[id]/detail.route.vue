<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ConfirmationDialog, Icon, PageHeader, ViewTabs, useRecord, useResource, type DetailFieldEntry, type RoutedTabItem } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import { cohortRoutes, enrollmentRoutes, sessionRoutes } from '@/framework/routeAccess'
import { cohorts as resource, type CohortRecord } from '../cohorts.resource'

const route = useRoute('curriculum-cohorts-detail')
const router = useRouter()
const id = computed(() => String(route.params.id))

const headerFields: Readonly<Record<string, DetailFieldEntry<CohortRecord>>> = {
  code: { label: 'Code' },
  courseTitle: { label: 'Course' },
}

const { can, deleteRecord } = useResource(resource)
const recordState = useRecord<CohortRecord>(() => ({
  id: id.value,
  fields: headerFields,
  source: {
    key: resource.key,
    operation: 'detail',
    load: resource.detail!.load,
  },
}))

const cohort = computed(() => recordState.record.value)
const canEdit = computed(() => Boolean(cohort.value) && can('update', cohort.value))
const canDelete = computed(() => Boolean(cohort.value) && can('delete', cohort.value))

const tabs = computed(
  () =>
    [
      { to: { name: 'curriculum-cohorts-detail', params: { id: id.value } }, label: 'Overview', permission: cohortRoutes.detail.access.permission },
      { to: { name: 'curriculum-cohorts-detail-enrollments', params: { id: id.value } }, label: 'Enrollments', permission: enrollmentRoutes.list.access.permission },
      { to: { name: 'curriculum-cohorts-detail-sessions', params: { id: id.value } }, label: 'Sessions', permission: sessionRoutes.list.access.permission },
    ] satisfies readonly RoutedTabItem[]
)

async function handleDelete() {
  if (!cohort.value) return
  await deleteRecord(cohort.value)
  await router.push(cohortRoutes.list.access.route)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <PageHeader :title="cohort ? `${cohort.code} · ${cohort.courseTitle}` : 'Cohort Detail'" :back-to="cohortRoutes.list.access.route" back-label="Back to cohorts">
      <template #header-actions>
        <RouterLink v-if="canEdit" v-slot="{ href, navigate }" custom :to="{ name: 'curriculum-cohorts-edit', params: { id } }">
          <Button as="a" variant="outlined" v-bind="{ href }" @click="navigate">
            <template #leading><Icon name="edit" /></template>
            Edit
          </Button>
        </RouterLink>
        <ConfirmationDialog
          v-if="canDelete && cohort"
          :title="`Delete ${cohort.code}?`"
          :message="`This deletes cohort ${cohort.code} and its scheduled sessions permanently.`"
          :on-confirm="handleDelete"
        >
          <template #trigger>
            <Button variant="outlined" tone="error">
              <template #leading><Icon name="delete-bin" /></template>
              Delete
            </Button>
          </template>
        </ConfirmationDialog>
      </template>
    </PageHeader>

    <ViewTabs label="Cohort sections" :items="tabs" />
    <AppRouterView />
  </div>
</template>
