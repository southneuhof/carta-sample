<script setup lang="ts">
import { computed } from 'vue'
import { ListView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { purchaseRequestRoutes } from '@/framework/routeAccess'
import { purchaseRequests as resource } from '../../../../procurement/purchase-requests/purchaseRequests.resource'

definePage({ meta: { permission: purchaseRequestRoutes.list.access.permission } })

const route = useRoute('directory-departments-detail-requests')
const departmentId = computed(() => String(route.params.id))
</script>

<template>
  <ListView title="Purchase Requests" :resource="resource" :scope="{ departmentId }" />
</template>
