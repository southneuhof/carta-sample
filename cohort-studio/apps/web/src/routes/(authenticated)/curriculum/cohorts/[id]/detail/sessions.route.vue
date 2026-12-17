<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ListView } from '@southneuhof/loom'
import { sessionRoutes } from '@/framework/routeAccess'
import { sessions as resource } from '../../../sessions/sessions.resource'

definePage({ meta: { permission: sessionRoutes.list.access.permission } })

const route = useRoute('curriculum-cohorts-detail-sessions')
const cohortId = computed(() => String(route.params.id))
</script>

<template>
  <ListView :resource="resource" :scope="{ cohortId }" namespace="cohort-sessions" title="Sessions" />
</template>
