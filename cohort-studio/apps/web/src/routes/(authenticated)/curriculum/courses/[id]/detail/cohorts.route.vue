<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ListView } from '@southneuhof/loom'
import { cohortRoutes } from '@/framework/routeAccess'
import { cohorts as resource } from '../../../cohorts/cohorts.resource'

definePage({ meta: { permission: cohortRoutes.list.access.permission } })

const route = useRoute('curriculum-courses-detail-cohorts')
const courseId = computed(() => String(route.params.id))
</script>

<template>
  <ListView :resource="resource" :scope="{ courseId }" namespace="course-cohorts" title="Cohorts" />
</template>
