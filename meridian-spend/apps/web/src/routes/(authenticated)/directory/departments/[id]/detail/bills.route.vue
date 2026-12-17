<script setup lang="ts">
import { computed } from 'vue'
import { ListView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { vendorBillRoutes } from '@/framework/routeAccess'
import { vendorBills as resource } from '../../../../procurement/vendor-bills/vendorBills.resource'

definePage({ meta: { permission: vendorBillRoutes.list.access.permission } })

const route = useRoute('directory-departments-detail-bills')
const departmentId = computed(() => String(route.params.id))
</script>

<template>
  <ListView title="Vendor Bills" :resource="resource" :scope="{ departmentId }" />
</template>
