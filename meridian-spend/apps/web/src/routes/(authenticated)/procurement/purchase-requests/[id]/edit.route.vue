<script setup lang="ts">
import { computed } from 'vue'
import { FormView } from '@southneuhof/loom'
import { useRoute } from 'vue-router'
import { purchaseRequests as resource } from '../purchaseRequests.resource'

const route = useRoute('procurement-purchase-requests-edit')
const id = computed(() => String(route.params.id))
</script>

<template>
  <FormView :resource="resource" mode="edit" :id="id" title="Edit Purchase Request" />
</template>
