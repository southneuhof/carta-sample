<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ListView } from '@southneuhof/loom'
import { enrollmentRoutes } from '@/framework/routeAccess'
import { enrollments as resource } from '../../../../admissions/enrollments/enrollments.resource'

definePage({ meta: { permission: enrollmentRoutes.list.access.permission } })

const route = useRoute('curriculum-cohorts-detail-enrollments')
const cohortId = computed(() => String(route.params.id))
</script>

<template>
  <ListView :resource="resource" :scope="{ cohortId }" namespace="cohort-enrollments" title="Enrollments" />
</template>
